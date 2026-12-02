import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { isNativePlatform } from "@/lib/native";
import { reminderMessage } from "@/lib/reminder-notifications";
import { nextOccurrence } from "@/lib/reminders";

/**
 * Fires in-app notifications for enabled reminders while the web app is open.
 * RLS scopes the query to the signed-in user. Renders nothing. The iOS and
 * Android apps schedule local notifications instead (src/lib/native-reminders.ts).
 */
export function ReminderScheduler() {
  useEffect(() => {
    if (isNativePlatform()) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    function fire(r: { kind: "verse" | "prayer"; label: string }) {
      if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
      const { title, body } = reminderMessage(r);
      try {
        new Notification(title, { body });
      } catch (err) {
        console.error("[reminders] notification failed", err);
      }
    }

    async function arm() {
      if (cancelled) return;
      const { data } = await (supabase as any)
        .from("reminders")
        .select("id, kind, label, at_time, days, enabled")
        .eq("enabled", true);
      if (cancelled || !data?.length) return;

      const now = new Date();
      let soonest: { when: Date; r: any } | null = null;
      for (const r of data as any[]) {
        const when = nextOccurrence(now, String(r.at_time).slice(0, 5), r.days ?? []);
        if (when && (!soonest || when < soonest.when)) soonest = { when, r };
      }
      if (!soonest) return;

      const ms = soonest.when.getTime() - now.getTime();
      // setTimeout is unreliable for very long delays — re-check every ≤6h.
      if (ms > 6 * 3600 * 1000) {
        timer = setTimeout(arm, 6 * 3600 * 1000);
        return;
      }
      timer = setTimeout(() => {
        fire(soonest!.r);
        void arm();
      }, ms);
    }

    void arm();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, []);

  return null;
}
