import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { track, assignVariant } from "@/lib/analytics";
import { ApiError, apiErrorMessage, callFunction, QUIET_AI_ERRORS } from "@/lib/api";
import type { Database } from "@/integrations/supabase/types";
import { Icon } from "@/components/app/icon";
import { AI_ON_MEANS, aiEnabledPatch, canLeaveAiStep, type AiChoice } from "@/lib/ai-consent";
import { isNativePlatform, nativePlatform } from "@/lib/native";
import { laterSignInHint } from "@/lib/auth/messages";
import { signInProviders } from "@/lib/auth/native-sign-in";
import { getLocalizedPricing, TRIAL_DAYS } from "@/lib/pricing";
import {
  ONBOARDING_STEPS,
  onboardingBackButtonGoesBack,
  onboardingHasBack,
  onboardingResumeStep,
} from "@/lib/onboarding";
import { useBackButton } from "@/hooks/use-back-button";
import { setUpDailyReminder } from "@/lib/native-reminders";
import { OFFERED_TRADITIONS, TRADITION_LABELS, type Tradition } from "@/lib/traditions";

type Variant = "A" | "B";

// ---------------------------------------------------------------------------
// Static option sets
// ---------------------------------------------------------------------------
const GOALS = [
  { value: "grow_faith", label: "Grow my faith", icon: "auto_awesome" },
  { value: "understand_bible", label: "Understand the Bible better", icon: "menu_book" },
  { value: "peace_anxiety", label: "Find peace / manage anxiety", icon: "self_improvement" },
  { value: "habit", label: "Build a consistent habit", icon: "calendar_month" },
  { value: "reconnect", label: "Reconnect with God", icon: "favorite" },
] as const;

const STAGES = [
  { value: "new", label: "New to faith" },
  { value: "returning", label: "Returning after a while" },
  { value: "deeper", label: "Steady — want to go deeper" },
  { value: "leading", label: "Leading others" },
];

const STRUGGLES = [
  { value: "consistency", label: "Staying consistent" },
  { value: "understanding", label: "Understanding what I read" },
  { value: "doubt", label: "Doubt & hard questions" },
  { value: "anxiety", label: "Anxiety / stress" },
  { value: "loneliness", label: "Loneliness" },
  { value: "time", label: "Finding time" },
];

const MINUTES = [3, 5, 10, 15];

// Maps a struggle into the first study question we pre-fill.
const FIRST_QUESTIONS: Record<string, string> = {
  anxiety: "What does the Bible say about worry?",
  doubt: "How can I trust God when I have hard questions?",
  loneliness: "Where is God when I feel alone?",
  consistency: "What does the Bible say about perseverance?",
  understanding: "How should I read the Bible?",
  time: "What does Jesus say about rest?",
};

// Maps goal → human phrase used in the paywall / reveal copy.
const GOAL_PHRASE: Record<string, string> = {
  grow_faith: "grow your faith",
  understand_bible: "understand the Bible better",
  peace_anxiety: "find peace day by day",
  habit: "build a daily habit that lasts",
  reconnect: "reconnect with God",
};

// ---------------------------------------------------------------------------
// Route
// ---------------------------------------------------------------------------
export const Route = createFileRoute("/_authenticated/onboarding")({
  head: () => ({ meta: [{ title: "Welcome · Candlelit Word" }] }),
  component: Onboarding,
});

const TOTAL_STEPS = ONBOARDING_STEPS;

function Onboarding() {
  const navigate = useNavigate();
  const { user } = Route.useRouteContext();
  const [signInHint] = useState(() =>
    laterSignInHint(signInProviders(nativePlatform()), user.app_metadata?.providers ?? []),
  );

  const [step, setStep] = useState(1);
  // The saved answers decide the first screen; nothing is shown until they are read.
  const [ready, setReady] = useState(false);
  const [name, setName] = useState<string>("");
  const [goal, setGoal] = useState<string | null>(null);
  const [tradition, setTradition] = useState<Tradition | null>(null);
  const [stage, setStage] = useState<string | null>(null);
  const [struggles, setStruggles] = useState<string[]>([]);
  const [dailyMinutes, setDailyMinutes] = useState(5);
  const [reminderTime, setReminderTime] = useState("07:30");
  // Nothing is pre-selected: AI stays off unless the person picks Yes on the AI screen.
  const [aiChoice, setAiChoice] = useState<AiChoice>(null);
  const [joinCode, setJoinCode] = useState("");
  const [saving, setSaving] = useState(false);
  const [variantScreen1, setVariantScreen1] = useState<Variant>("A");
  const [variantScreen10, setVariantScreen10] = useState<Variant>("A");
  const screen1ViewedRef = useRef(false);
  const paywallViewedRef = useRef(false);

  // Load any prior partial answers + the user's display name.
  useEffect(() => {
    void (async () => {
      try {
        await loadSaved();
      } catch (e) {
        console.error("[onboarding] loading saved answers failed", e);
      } finally {
        setReady(true);
      }
    })();

    async function loadSaved() {
      const { data: prof } = await supabase
        .from("profiles")
        .select("display_name, tradition, daily_minutes, reminder_time")
        .eq("id", user.id)
        .maybeSingle();
      if (prof?.display_name) setName(prof.display_name);
      if (prof?.tradition) setTradition(prof.tradition);
      if (prof?.daily_minutes) setDailyMinutes(prof.daily_minutes);
      if (prof?.reminder_time) setReminderTime(String(prof.reminder_time).slice(0, 5));

      const { data: ans, error: ansError } = await supabase
        .from("onboarding_answers")
        .select(
          "goal, journey_stage, struggles, daily_minutes, reminder_time, join_code, variant_screen1, variant_screen10, completed_at",
        )
        .eq("user_id", user.id)
        .maybeSingle();
      if (ansError) console.error("[onboarding] reading saved answers failed", ansError);
      setStep(onboardingResumeStep(ans));
      if (ans?.goal) setGoal(ans.goal);
      if (ans?.journey_stage) setStage(ans.journey_stage);
      if (ans?.struggles?.length) setStruggles(ans.struggles);
      if (ans?.daily_minutes) setDailyMinutes(ans.daily_minutes);
      if (ans?.reminder_time) setReminderTime(String(ans.reminder_time).slice(0, 5));
      if (ans?.join_code) setJoinCode(ans.join_code);

      // Assign A/B variants once and persist them so the same user always
      // sees the same variant across sessions.
      const v1 = (ans?.variant_screen1 as Variant | null) ?? assignVariant();
      const v10 = (ans?.variant_screen10 as Variant | null) ?? assignVariant();
      setVariantScreen1(v1);
      setVariantScreen10(v10);
      if (!ans?.variant_screen1 || !ans?.variant_screen10) {
        await supabase.from("onboarding_answers").upsert(
          {
            user_id: user.id,
            variant_screen1: v1,
            variant_screen10: v10,
          },
          { onConflict: "user_id" },
        );
        void track("onboarding_started", { variant_screen1: v1, variant_screen10: v10 });
      }
    }
  }, [user.id]);

  // Fire screen-view events once per screen so trial-start (Screen 1) and
  // trial-to-paid (Screen 10) funnels can be computed per variant.
  useEffect(() => {
    if (!ready) return;
    if (step === 1 && !screen1ViewedRef.current) {
      screen1ViewedRef.current = true;
      void track("screen1_viewed", { variant_screen1: variantScreen1 });
    }
    if (step === 10 && !paywallViewedRef.current) {
      paywallViewedRef.current = true;
      void track("paywall_viewed", { variant_screen10: variantScreen10 }, { goal });
    }
  }, [ready, step, variantScreen1, variantScreen10, goal]);

  // Persist on every step transition (best-effort, fire-and-forget).
  async function persist() {
    const profilePatch: Database["public"]["Tables"]["profiles"]["Update"] = {
      ...aiEnabledPatch(aiChoice),
      daily_minutes: dailyMinutes,
      reminder_time: reminderTime + ":00",
    };
    if (tradition) profilePatch.tradition = tradition;
    await supabase.from("profiles").update(profilePatch).eq("id", user.id);

    await supabase.from("onboarding_answers").upsert(
      {
        user_id: user.id,
        goal,
        journey_stage: stage,
        struggles,
        daily_minutes: dailyMinutes,
        reminder_time: reminderTime + ":00",
        join_code: joinCode || null,
        variant_screen1: variantScreen1,
        variant_screen10: variantScreen10,
      },
      { onConflict: "user_id" },
    );
  }

  // Saved before the screen changes: its study question needs AI on in the profile.
  async function chooseAi(on: boolean) {
    const { error } = await supabase.from("profiles").update(aiEnabledPatch(on)).eq("id", user.id);
    if (error) console.error("[onboarding] saving the AI choice failed", error);
    setAiChoice(on);
  }

  async function next() {
    await persist();
    setStep((s) => Math.min(TOTAL_STEPS, s + 1));
  }
  function back() {
    setStep((s) => Math.max(1, s - 1));
  }
  // Android back goes to the screen before, also from the offer, which has no arrow; on
  // the first screen it leaves the app. Ignored while the end of onboarding is saved.
  useBackButton(() => {
    if (!saving) back();
  }, onboardingBackButtonGoesBack(step));
  async function finish(toCompanion: boolean) {
    setSaving(true);
    try {
      await persist();
      await supabase
        .from("onboarding_answers")
        .update({ completed_at: new Date().toISOString() })
        .eq("user_id", user.id);
      void track(
        toCompanion ? "paywall_start_companion" : "paywall_continue_free",
        { variant_screen1: variantScreen1, variant_screen10: variantScreen10 },
        { goal, from_step: step },
      );
    } catch (e) {
      // Best-effort: don't trap the user on the paywall if a write fails.
      console.error("[onboarding] saving the end of onboarding failed", e);
    } finally {
      setSaving(false);
      navigate({ to: toCompanion ? "/companion" : "/home" });
    }
  }

  if (!ready) return <div className="min-h-screen bg-scripture-cream" aria-busy="true" />;

  return (
    <div className="flex min-h-screen flex-col bg-scripture-cream">
      {/* Progress + back/skip */}
      <header className="space-y-3 px-margin-mobile pt-[calc(1.5rem+var(--safe-top))]">
        <div className="flex items-center justify-between">
          {onboardingHasBack(step) ? (
            <button
              onClick={back}
              aria-label="Back"
              className="flex h-8 w-8 items-center justify-center text-primary hover:text-wood-warm"
            >
              <Icon name="arrow_back_ios_new" className="text-lg" />
            </button>
          ) : (
            <span className="h-8 w-8" />
          )}
          <span className="text-sm font-semibold uppercase tracking-widest text-wood-warm">
            Onboarding Progress
          </span>
          {step < TOTAL_STEPS ? (
            <button
              onClick={() => finish(false)}
              className="h-8 text-xs font-medium text-on-surface-variant hover:text-primary"
            >
              Skip
            </button>
          ) : (
            <span className="h-8 w-8" />
          )}
        </div>
        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
          <div
            className="h-full rounded-full bg-wood-warm transition-all"
            style={{ width: `${(step / TOTAL_STEPS) * 100}%` }}
          />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-margin-mobile pb-[calc(2.5rem+var(--safe-bottom))] pt-8">
        {step === 1 && (
          <Screen1
            variant={variantScreen1}
            name={name}
            signInHint={signInHint}
            onContinue={() => {
              void track("screen1_cta_clicked", { variant_screen1: variantScreen1 });
              void next();
            }}
          />
        )}

        {step === 2 && (
          <Pane
            title="What brings you here today?"
            subtitle="We'll use your answer to shape what shows up first."
            primary={{
              label: "Continue",
              onClick: next,
              disabled: !goal,
            }}
          >
            <div className="space-y-3">
              {GOALS.map((g) => (
                <Card key={g.value} selected={goal === g.value} onClick={() => setGoal(g.value)}>
                  <div className="flex items-center gap-4">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-crisis-blue text-primary">
                      <Icon name={g.icon} />
                    </span>
                    <span className="font-semibold text-primary">{g.label}</span>
                  </div>
                </Card>
              ))}
            </div>
          </Pane>
        )}

        {step === 3 && (
          <Pane
            title="Which tradition do you call home?"
            subtitle="This shapes how the AI frames things. There's no wrong answer."
            primary={{
              label: "Continue",
              onClick: next,
              disabled: !tradition,
            }}
          >
            <div className="grid grid-cols-2 gap-2">
              {OFFERED_TRADITIONS.map((t) => (
                <Card key={t} selected={tradition === t} onClick={() => setTradition(t)}>
                  <span className="text-sm">{TRADITION_LABELS[t]}</span>
                </Card>
              ))}
            </div>
          </Pane>
        )}

        {step === 4 && (
          <Pane
            title="How would you describe your walk right now?"
            subtitle="So we pick the right pace for you."
            primary={{
              label: "Continue",
              onClick: next,
              disabled: !stage,
            }}
          >
            <div className="space-y-2">
              {STAGES.map((s) => (
                <Card key={s.value} selected={stage === s.value} onClick={() => setStage(s.value)}>
                  <span className="text-sm">{s.label}</span>
                </Card>
              ))}
            </div>
          </Pane>
        )}

        {step === 5 && (
          <Pane
            title="What's been hardest lately?"
            subtitle="Pick any that apply. We'll start your plan from here."
            primary={{ label: "Continue", onClick: next }}
          >
            <div className="flex flex-wrap gap-2">
              {STRUGGLES.map((s) => {
                const on = struggles.includes(s.value);
                return (
                  <button
                    key={s.value}
                    onClick={() =>
                      setStruggles((cur) =>
                        cur.includes(s.value)
                          ? cur.filter((x) => x !== s.value)
                          : [...cur, s.value],
                      )
                    }
                    className={`rounded-full border px-3 py-1.5 text-sm transition ${
                      on
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-input hover:bg-accent"
                    }`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
          </Pane>
        )}

        {step === 6 && (
          <Pane
            title="How much time a day?"
            subtitle="A small commitment you can actually keep beats a big one you won't."
            primary={{ label: "Continue", onClick: next }}
          >
            <div className="space-y-6">
              <div className="grid grid-cols-4 gap-2">
                {MINUTES.map((m) => (
                  <button
                    key={m}
                    onClick={() => setDailyMinutes(m)}
                    className={`rounded-lg border py-3 text-sm font-medium transition ${
                      dailyMinutes === m
                        ? "border-primary bg-primary/10"
                        : "border-input hover:bg-accent"
                    }`}
                  >
                    {m} min
                  </button>
                ))}
              </div>
              <div>
                <label className="mb-2 block text-xs uppercase tracking-wider text-muted-foreground">
                  Daily reminder
                </label>
                <input
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
                />
              </div>
            </div>
          </Pane>
        )}

        {step === 7 && (
          <AhaScreen
            struggles={struggles}
            aiChoice={aiChoice}
            onChooseAi={chooseAi}
            onContinue={next}
          />
        )}

        {step === 8 && (
          <Pane
            title="The promise — in writing."
            subtitle="Why people stay."
            primary={{ label: "Continue", onClick: next }}
          >
            <div className="space-y-3">
              <Quote
                text="The first Bible app I actually trust. It never makes things up."
                author="Beta tester"
              />
              <Quote
                text="The daily plan is short enough that I actually do it."
                author="Beta tester"
              />
              <div className="rounded-md border bg-muted/40 p-4 text-sm">
                <p className="font-medium">Our trust guarantee</p>
                <p className="mt-1 text-muted-foreground">
                  Every AI answer quotes only verses we actually retrieve — with the reference
                  linked. If a verse isn't really there, it won't appear.
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                Better with people: do it alongside your group or church.
              </p>
            </div>
          </Pane>
        )}

        {step === 9 && (
          <Pane
            title={`Your plan is ready${name ? `, ${name}` : ""}.`}
            subtitle="Here's what we're starting you with."
            primary={{ label: "Looks good", onClick: next }}
          >
            <div className="space-y-3">
              <SummaryRow
                label="Goal"
                value={goal ? (GOALS.find((g) => g.value === goal)?.label ?? goal) : "Not set"}
              />
              <SummaryRow
                label="Tradition"
                value={tradition ? TRADITION_LABELS[tradition] : "Not set"}
              />
              <SummaryRow label="Daily time" value={`${dailyMinutes} min @ ${reminderTime}`} />
              <ReminderButton userId={user.id} time={reminderTime} />
              <div>
                <label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">
                  Group join code (optional)
                </label>
                <input
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="e.g. ABC123"
                  className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
                />
              </div>
            </div>
          </Pane>
        )}

        {step === 10 && (
          <PaywallScreen
            variant={variantScreen10}
            name={name}
            goal={goal}
            saving={saving}
            onStartCompanion={() => finish(true)}
            onContinueFree={() => finish(false)}
          />
        )}
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SCREEN 7 — Aha moment
// ---------------------------------------------------------------------------
function AhaScreen({
  struggles,
  aiChoice,
  onChooseAi,
  onContinue,
}: {
  struggles: string[];
  aiChoice: AiChoice;
  onChooseAi: (on: boolean) => Promise<void>;
  onContinue: () => void;
}) {
  const firstQuestion = useMemo(() => {
    const key = struggles[0];
    return FIRST_QUESTIONS[key] ?? "What does the Bible say about hope?";
  }, [struggles]);

  type Result = {
    answer: string;
    candidates: { book: string; chapter: number; verse: number }[];
  };
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // The real study assistant, with the same daily limit and messages as the Study screen.
  async function run() {
    setLoading(true);
    setErr(null);
    try {
      const res = await callFunction<Result>("ask-study", { question: firstQuestion });
      setResult({ answer: res.answer, candidates: res.candidates ?? [] });
    } catch (e) {
      if (!(e instanceof ApiError) || !QUIET_AI_ERRORS.has(e.code)) {
        console.error("[onboarding] study question failed", e);
      }
      setErr(apiErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  if (aiChoice === null) {
    return (
      <Pane
        title="Would you like AI study help?"
        subtitle="Optional. Scripture, reading plans, search, and prayer all work without it."
        primary={{ label: "Continue", onClick: onContinue, disabled: !canLeaveAiStep(aiChoice) }}
      >
        <div className="space-y-3">
          <Card selected={false} onClick={() => void onChooseAi(true)}>
            <p className="font-semibold text-primary">Yes, turn on AI study</p>
            <p className="mt-1 text-sm text-on-surface-variant">
              Ask questions and get answers that quote only verses we retrieve. {AI_ON_MEANS}
            </p>
          </Card>
          <Card selected={false} onClick={() => void onChooseAi(false)}>
            <p className="font-semibold text-primary">No, keep it Scripture-only</p>
            <p className="mt-1 text-sm text-on-surface-variant">
              No AI answers. You can turn AI on at any time in Settings.
            </p>
          </Card>
        </div>
      </Pane>
    );
  }

  return (
    <Pane
      title="Try it now."
      subtitle="Ask the study assistant something close to what you shared. It counts as one of today's study questions."
      primary={{ label: "Continue", onClick: onContinue }}
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-divider-soft bg-card p-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-wood-warm">
            Sample question
          </p>
          <p className="mt-1 font-medium text-primary">{firstQuestion}</p>
        </div>

        {!aiChoice ? (
          <div className="rounded-xl border border-divider-soft bg-card p-4 text-sm">
            <p className="font-semibold text-primary">AI is off — that's fine.</p>
            <p className="mt-1 text-on-surface-variant">
              We'll guide you with a curated devotional path instead. Scripture, reading plans,
              search, and prayer all work without the AI. You can turn it on at any time in
              Settings.
            </p>
          </div>
        ) : !result ? (
          <button
            onClick={run}
            disabled={loading}
            className="w-full rounded-lg bg-primary py-3 text-sm font-semibold text-on-primary transition-colors hover:bg-navy-deep disabled:opacity-40"
          >
            {loading ? "Searching Scripture…" : "Show me the answer"}
          </button>
        ) : (
          <div className="space-y-3 rounded-xl border border-divider-soft bg-card p-4">
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-on-surface">
              {result.answer}
            </p>
            {result.candidates?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {result.candidates.slice(0, 4).map((c) => (
                  <span
                    key={`${c.book}-${c.chapter}-${c.verse}`}
                    className="flex items-center gap-1 rounded-lg bg-crisis-blue px-2.5 py-1 text-xs font-bold text-primary"
                  >
                    <Icon name="verified" filled className="text-sm" />
                    {c.book} {c.chapter}:{c.verse}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {err && <p className="text-xs text-destructive">{err}</p>}

        {aiChoice && (
          <button
            onClick={() => void onChooseAi(false)}
            className="block text-xs text-on-surface-variant underline-offset-2 hover:text-primary hover:underline"
          >
            I'd rather not use AI
          </button>
        )}
      </div>
    </Pane>
  );
}

// ---------------------------------------------------------------------------
// SCREEN 10 — Paywall (Calm-style, honest)
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// SCREEN 1 — Welcome (A/B variants)
//
// Variant A is the existing copy ("copy bank"). Variant B is an alternate
// outcome-led headline to test against it. Both share the same CTA so the
// trial-start funnel is comparable per variant.
// ---------------------------------------------------------------------------
function Screen1({
  variant,
  name,
  signInHint,
  onContinue,
}: {
  variant: Variant;
  name: string;
  signInHint: string | null;
  onContinue: () => void;
}) {
  const greeting = name ? `, ${name}` : "";
  const copy =
    variant === "A"
      ? {
          title: `Understand the Bible, build a daily habit, and never feel alone in it.`,
          subtitle: "Answers grounded in real Scripture — it never makes things up.",
          cta: "Get started",
        }
      : {
          title: `Welcome${greeting}. Five minutes a day. Real Scripture. No guesswork.`,
          subtitle:
            "A gentle daily rhythm with a study companion that only quotes verses it can show you.",
          cta: "Start my 5-minute day",
        };

  return (
    <Pane
      title={copy.title}
      subtitle={copy.subtitle}
      primary={{ label: copy.cta, onClick: onContinue }}
    >
      {signInHint && <p className="pt-4 text-xs text-muted-foreground">{signInHint}</p>}
    </Pane>
  );
}

// ---------------------------------------------------------------------------
// SCREEN 10 — Paywall (A/B variants)
//
// Variant A: outcome-led, yearly highlighted (existing copy bank).
// Variant B: trust-led, identical pricing, different headline + ordering.
// In BOTH variants the "Continue with the free version" link is always
// visible and tappable. No countdown timers, no pre-checked upsells.
// ---------------------------------------------------------------------------
function PaywallScreen({
  variant,
  name,
  goal,
  saving,
  onStartCompanion,
  onContinueFree,
}: {
  variant: Variant;
  name: string;
  goal: string | null;
  saving: boolean;
  onStartCompanion: () => void;
  onContinueFree: () => void;
}) {
  const phrase = goal ? (GOAL_PHRASE[goal] ?? "go deeper") : "go deeper";
  const greeting = name ? `${name}, ` : "";
  const pricing = getLocalizedPricing();

  const headline =
    variant === "A"
      ? `To ${phrase}, unlock your full plan.`
      : `${greeting}your plan to ${phrase} is ready.`;

  const subtitle =
    variant === "A"
      ? "Outcomes, not features. Pick what fits — or stay on the free plan."
      : `Try Companion free for ${TRIAL_DAYS} days. Bible reading, search, and community stay free, forever.`;

  // In a browser nothing can be bought; the button opens the Companion screen, which says where to get it.
  const ctaLabel = !isNativePlatform()
    ? "See Companion plans"
    : variant === "A"
      ? "Start my plan"
      : `Start ${TRIAL_DAYS}-day free trial`;

  return (
    <div className="flex flex-1 flex-col">
      <div className="space-y-2 pb-6 pt-2 text-center">
        <p className="text-xs font-bold uppercase tracking-widest text-wood-warm">You're all set</p>
        <h1 className="font-serif text-3xl font-semibold leading-tight tracking-tight text-primary">
          {headline}
        </h1>
        <p className="text-on-surface-variant">{subtitle}</p>
      </div>

      <div className="space-y-3">
        <div className="rounded-xl border-2 border-primary bg-card p-5">
          <div className="flex items-baseline justify-between">
            <p className="font-semibold text-primary">Yearly · recommended</p>
            <span className="rounded-lg bg-crisis-blue px-2 py-0.5 text-xs font-bold text-primary">
              {TRIAL_DAYS}-day free trial
            </span>
          </div>
          <p className="mt-1 font-serif text-3xl text-primary">{pricing.yearly} / year</p>
          <p className="text-xs text-on-surface-variant">
            ≈ {pricing.yearlyPerMonth} / month · best value
          </p>
        </div>
        <div className="rounded-xl border border-divider-soft bg-card p-5">
          <div className="flex items-baseline justify-between">
            <p className="font-semibold text-primary">Monthly</p>
            <span className="rounded-lg bg-crisis-blue px-2 py-0.5 text-xs font-bold text-primary">
              {TRIAL_DAYS}-day free trial
            </span>
          </div>
          <p className="mt-1 font-serif text-3xl text-primary">{pricing.monthly} / month</p>
        </div>
      </div>

      <button
        onClick={onStartCompanion}
        disabled={saving}
        className="mt-6 h-14 w-full rounded-lg bg-primary text-sm font-semibold uppercase tracking-wide text-on-primary transition-colors hover:bg-navy-deep disabled:opacity-40"
      >
        {saving ? "One moment…" : ctaLabel}
      </button>

      <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-on-surface-variant">
        <Icon name="lock_open" className="text-sm text-wood-warm" />
        Cancel anytime · The Bible &amp; community are always free.
      </p>

      {/* Free path: ALWAYS visible & tappable. No interstitial nag. */}
      <button
        onClick={onContinueFree}
        disabled={saving}
        className="mt-6 self-center text-sm font-medium text-on-surface-variant underline underline-offset-2 hover:text-primary"
        data-testid="continue-free"
      >
        Continue with the free version
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Small UI primitives
// ---------------------------------------------------------------------------
function Pane({
  title,
  subtitle,
  children,
  primary,
}: {
  title: string;
  subtitle: string;
  children?: React.ReactNode;
  primary: { label: string; onClick: () => void; disabled?: boolean };
}) {
  return (
    <div className="flex flex-1 flex-col">
      <div className="space-y-2 pb-8 pt-2 text-center">
        <h1 className="font-serif text-3xl font-semibold leading-tight tracking-tight text-primary">
          {title}
        </h1>
        <p className="text-on-surface-variant">{subtitle}</p>
      </div>
      <div className="flex-1">{children}</div>
      <button
        onClick={primary.onClick}
        disabled={primary.disabled}
        className="mt-8 h-14 w-full rounded-lg bg-primary text-sm font-semibold uppercase tracking-wide text-on-primary transition-colors hover:bg-navy-deep disabled:opacity-40"
      >
        {primary.label}
      </button>
    </div>
  );
}

function Card({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full rounded-xl border bg-card p-4 text-left transition-all ${
        selected
          ? "border-2 border-primary shadow-sm"
          : "border border-divider-soft hover:border-wood-warm"
      }`}
    >
      {children}
    </button>
  );
}

type ReminderState = "busy" | "set" | "denied" | "unsupported" | "failed";

/**
 * "Turn on reminders": asks for notifications and adds one daily reminder at the time
 * picked on screen 6 (src/lib/native-reminders.ts). Onboarding goes on whatever the
 * answer; a time changed afterwards shows the button again.
 */
function ReminderButton({ userId, time }: { userId: string; time: string }) {
  const [state, setState] = useState<{ status: ReminderState; time: string } | null>(null);
  const status = state?.time === time ? state.status : null;

  async function turnOn() {
    setState({ status: "busy", time });
    try {
      setState({ status: await setUpDailyReminder(userId, time), time });
    } catch (err) {
      console.error("[onboarding] reminder setup failed", err);
      setState({ status: "failed", time });
    }
  }

  const note =
    status === "denied"
      ? "Notifications are off. You can turn reminders on later in Settings > Reminders or in your device settings."
      : status === "unsupported"
        ? "You can set reminders later in Settings > Reminders."
        : status === "failed"
          ? "Couldn't turn on reminders. Try again, or set them later in Settings > Reminders."
          : null;

  return (
    <div className="space-y-2">
      <button
        onClick={() => void turnOn()}
        disabled={status === "busy" || status === "set"}
        aria-live="polite"
        className="w-full rounded-md border border-input p-3 text-left text-sm hover:bg-accent disabled:hover:bg-transparent"
      >
        <span className="flex items-center gap-2 font-medium">
          {status === "set" && <Icon name="check_circle" className="text-base text-primary" />}
          {status === "set"
            ? `Reminder set for ${time}`
            : status === "busy"
              ? "Turning on reminders…"
              : "Turn on reminders"}
        </span>
        <span className="block text-xs text-muted-foreground">
          {status === "set"
            ? "Every day. Change it any time in Settings > Reminders."
            : `We'll nudge you at ${time}. No spammy follow-ups.`}
        </span>
      </button>
      {note && <p className="text-xs text-on-surface-variant">{note}</p>}
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-divider-soft bg-card p-4 text-sm">
      <span className="text-on-surface-variant">{label}</span>
      <span className="font-semibold text-primary">{value}</span>
    </div>
  );
}

function Quote({ text, author }: { text: string; author: string }) {
  return (
    <figure className="rounded-xl border border-divider-soft bg-card p-4">
      <blockquote className="font-serif italic text-on-surface">&ldquo;{text}&rdquo;</blockquote>
      <figcaption className="mt-2 text-xs uppercase tracking-wide text-wood-warm">
        — {author}
      </figcaption>
    </figure>
  );
}
