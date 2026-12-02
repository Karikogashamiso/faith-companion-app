import { supabase } from "@/integrations/supabase/client";
import { isNativePlatform } from "./native";
import { hasEqualReminder, onboardingReminder } from "./onboarding-reminder";
import { reminderNotifications, type ReminderRow } from "./reminder-notifications";

/**
 * Reminders in the iOS and Android apps: the user's enabled reminders are kept
 * scheduled as local notifications on the device. No-ops in a browser.
 */

export type ReminderPermission = "granted" | "denied" | "prompt" | "unsupported";

// Resolve to the plugin object only inside an `await`, never as a promise's value: a
// Capacitor plugin answers every property, `then` included, so a promise that
// resolves to it never settles.
async function plugin() {
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  return { LocalNotifications };
}

// Syncs run one after another, so a cancel never lands between another sync's steps.
let queue: Promise<void> = Promise.resolve();
function serialized(task: () => Promise<void>): Promise<void> {
  queue = queue.then(task).catch((err) => console.error("[reminders] sync failed", err));
  return queue;
}

async function cancelAll(): Promise<void> {
  const { LocalNotifications } = await plugin();
  const { notifications } = await LocalNotifications.getPending();
  if (notifications.length) {
    await LocalNotifications.cancel({ notifications: notifications.map(({ id }) => ({ id })) });
  }
}

export async function reminderPermission(): Promise<ReminderPermission> {
  if (!isNativePlatform()) return "unsupported";
  const { LocalNotifications } = await plugin();
  const { display } = await LocalNotifications.checkPermissions();
  return display === "granted" ? "granted" : display === "denied" ? "denied" : "prompt";
}

/** Asks for notification permission if it was never asked; returns the outcome. */
export async function ensureReminderPermission(): Promise<ReminderPermission> {
  const current = await reminderPermission();
  if (current !== "prompt") return current;
  const { LocalNotifications } = await plugin();
  const { display } = await LocalNotifications.requestPermissions();
  return display === "granted" ? "granted" : "denied";
}

/** Replaces the scheduled notifications with the signed-in user's enabled reminders. */
export function syncReminderNotifications(): Promise<void> {
  if (!isNativePlatform()) return Promise.resolve();
  return serialized(async () => {
    const { data, error } = await supabase
      .from("reminders")
      .select("id, kind, label, at_time, days, enabled")
      .eq("enabled", true);
    if (error) throw error;
    await cancelAll();
    if ((await reminderPermission()) !== "granted") return;
    const notifications = reminderNotifications((data ?? []) as ReminderRow[]);
    if (!notifications.length) return;
    const { LocalNotifications } = await plugin();
    await LocalNotifications.schedule({ notifications });
  });
}

/** Removes every scheduled reminder, e.g. after sign-out. */
export function clearReminderNotifications(): Promise<void> {
  if (!isNativePlatform()) return Promise.resolve();
  return serialized(cancelAll);
}

export type DailyReminderResult = "set" | "denied" | "unsupported";

/**
 * "Turn on reminders" in onboarding: asks for notifications as the Reminders screen
 * does, then adds one daily reminder at `hhmm` unless an equal one exists, and
 * schedules it at once. Adds nothing when notifications are refused.
 */
export async function setUpDailyReminder(
  userId: string,
  hhmm: string,
): Promise<DailyReminderResult> {
  const permission = await ensureReminderPermission();
  if (permission !== "granted") return permission === "unsupported" ? "unsupported" : "denied";
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const wanted = onboardingReminder(hhmm, tz);
  const { data, error } = await supabase
    .from("reminders")
    .select("kind, at_time, days, enabled")
    .eq("enabled", true);
  if (error) throw error;
  if (!hasEqualReminder(data ?? [], wanted)) {
    const { error: insertError } = await supabase
      .from("reminders")
      .insert({ ...wanted, user_id: userId });
    if (insertError) throw insertError;
  }
  await syncReminderNotifications();
  return "set";
}
