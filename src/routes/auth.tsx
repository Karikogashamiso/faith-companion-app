import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AuthCard, AuthField, AuthMessage, AuthPrimaryButton } from "@/components/auth/auth-card";
import { EmailCodeForm } from "@/components/auth/email-code-form";
import { NewPasswordForm } from "@/components/auth/new-password-form";
import { useBackButton } from "@/hooks/use-back-button";
import { ProviderButtons } from "@/components/auth/provider-buttons";
import { pathAfterSignIn } from "@/lib/auth/after-sign-in";
import {
  requestPasswordReset,
  resendSignUpCode,
  signInWithEmail,
  signUpWithEmail,
  startOAuth,
} from "@/lib/auth/flows";
import { AUTH_MESSAGES, type OAuthProvider } from "@/lib/auth/messages";
import { signInNatively, signInProviders } from "@/lib/auth/native-sign-in";
import { isNativePlatform, nativePlatform } from "@/lib/native";
import { takeAuthNotice } from "@/lib/auth/notice";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/password";
import { DISPLAY_NAME_HINT } from "@/lib/shown-name";
import { SITE_PAGES } from "@/lib/site-pages";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Sign in · Candlelit Word" },
      { name: "description", content: "Sign in or create your account." },
    ],
    // The Google button's font (Google's branding guidelines).
    links: [
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Google+Sans:wght@500&display=swap",
      },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "forgot";

const TITLES: Record<Mode, { h: string; sub: string }> = {
  signin: { h: "Welcome back", sub: "Continue your reading rhythm." },
  signup: { h: "Create your account", sub: "A quiet companion for daily Scripture." },
  forgot: { h: "Reset your password", sub: "We'll email you a code to choose a new one." },
};

type Busy = "email" | OAuthProvider | null;

/** After the form: the emailed code, then (after a reset code) the new password. */
type Step =
  | { name: "form" }
  | {
      name: "code";
      purpose: "signup" | "recovery";
      /** The form to go back to when the email needs changing. */
      from: Mode;
      sentAt: number | null;
      notice?: string;
    }
  | { name: "new-password" };

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [step, setStep] = useState<Step>({ name: "form" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  // True once the system sheet has closed and the session is being created.
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const handedOver = takeAuthNotice();
    if (handedOver?.kind === "error") setError(handedOver.text);
    else if (handedOver) setNotice(handedOver.text);

    let active = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!active || !data.session) return;
      const to = await pathAfterSignIn();
      if (active) navigate({ to, replace: true });
    });
    return () => {
      active = false;
    };
  }, [navigate]);

  // Android back on the create-account and reset forms returns to sign in, as their own
  // links do; on the sign-in form it leaves the app.
  useBackButton(
    () => {
      if (busy === null) switchMode("signin");
    },
    step.name === "form" && mode !== "signin",
  );

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setNotice(null);
    setPassword("");
  }

  async function handleEmail(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy("email");
    if (mode === "signup") {
      const result = await signUpWithEmail({ email, password, displayName });
      setBusy(null);
      if (!result.ok) return setError(result.message);
      if (result.signedIn) return navigate({ to: await pathAfterSignIn() });
      setPassword("");
      setStep({ name: "code", purpose: "signup", from: "signup", sentAt: Date.now() });
    } else {
      const result = await signInWithEmail(email, password);
      setBusy(null);
      if (!result.ok && result.message === AUTH_MESSAGES.emailNotConfirmed) {
        // Only the right password gets this answer: let the user confirm with a code.
        setPassword("");
        return setStep({
          name: "code",
          purpose: "signup",
          from: "signin",
          sentAt: null,
          notice: result.message,
        });
      }
      if (!result.ok) return setError(result.message);
      navigate({ to: await pathAfterSignIn() });
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy("email");
    const result = await requestPasswordReset(email);
    setBusy(null);
    if (!result.ok) return setError(result.message);
    setStep({ name: "code", purpose: "recovery", from: "forgot", sentAt: Date.now() });
  }

  async function codeVerified(purpose: "signup" | "recovery") {
    if (purpose === "recovery") return setStep({ name: "new-password" });
    toast.success(AUTH_MESSAGES.emailConfirmed);
    navigate({ to: await pathAfterSignIn(), replace: true });
  }

  async function handleOAuth(provider: OAuthProvider) {
    setError(null);
    setNotice(null);
    setBusy(provider);
    setSigningIn(false);
    if (isNativePlatform()) {
      const result = await signInNatively(provider, () => setSigningIn(true));
      if (!result.ok) {
        setBusy(null);
        setSigningIn(false);
        if (result.message !== null) setError(result.message);
        return;
      }
      navigate({ to: await pathAfterSignIn(), replace: true });
      return;
    }
    const result = await startOAuth(provider);
    if (!result.ok) {
      setError(result.message);
      setBusy(null);
    }
  }

  const isBusy = busy !== null;
  const [providers] = useState(() => signInProviders(nativePlatform()));

  if (step.name === "new-password") {
    return (
      <NewPasswordForm
        onCancel={() => {
          setStep({ name: "form" });
          switchMode("signin");
        }}
      />
    );
  }
  if (step.name === "code") {
    return (
      <EmailCodeForm
        email={email}
        purpose={step.purpose}
        sentAt={step.sentAt}
        notice={step.notice}
        onResend={() =>
          step.purpose === "signup" ? resendSignUpCode(email) : requestPasswordReset(email)
        }
        onVerified={() => void codeVerified(step.purpose)}
        onChangeEmail={() => {
          setStep({ name: "form" });
          switchMode(step.from);
        }}
      />
    );
  }

  return (
    <AuthCard title={TITLES[mode].h} subtitle={TITLES[mode].sub}>
      {mode !== "forgot" && providers.length > 0 && (
        <>
          <ProviderButtons
            mode={mode === "signup" ? "signup" : "signin"}
            providers={providers}
            busy={busy === "google" || busy === "apple" ? busy : null}
            signingIn={signingIn}
            disabled={isBusy}
            onSelect={handleOAuth}
          />

          <div className="flex items-center gap-3" aria-hidden="true">
            <div className="h-px flex-1 bg-divider-soft" />
            <span className="text-xs uppercase tracking-wider text-on-surface-variant">
              or email
            </span>
            <div className="h-px flex-1 bg-divider-soft" />
          </div>
        </>
      )}

      {notice && <AuthMessage kind="info">{notice}</AuthMessage>}

      {mode === "forgot" ? (
        <form onSubmit={handleForgot} className="space-y-3">
          <AuthField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
            value={email}
            onChange={setEmail}
          />
          {error && <AuthMessage kind="error">{error}</AuthMessage>}
          <AuthPrimaryButton busy={busy === "email"} disabled={isBusy} busyLabel="Sending…">
            Send code
          </AuthPrimaryButton>
        </form>
      ) : (
        <form onSubmit={handleEmail} className="space-y-3">
          {mode === "signup" && (
            <AuthField
              id="display-name"
              label="Display name (optional)"
              type="text"
              autoComplete="nickname"
              hint={DISPLAY_NAME_HINT}
              value={displayName}
              onChange={setDisplayName}
            />
          )}
          <AuthField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
            value={email}
            onChange={setEmail}
          />
          <AuthField
            id="password"
            label="Password"
            type="password"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            required
            // Existing accounts may have shorter passwords; the minimum applies to new ones only.
            minLength={mode === "signup" ? PASSWORD_MIN_LENGTH : undefined}
            hint={mode === "signup" ? `At least ${PASSWORD_MIN_LENGTH} characters.` : undefined}
            value={password}
            onChange={setPassword}
          />
          {mode === "signin" && (
            <button
              type="button"
              onClick={() => switchMode("forgot")}
              className="block text-left text-xs font-semibold text-primary hover:underline"
            >
              Forgot password?
            </button>
          )}
          {error && <AuthMessage kind="error">{error}</AuthMessage>}
          <AuthPrimaryButton busy={busy === "email"} disabled={isBusy} busyLabel="Working…">
            {mode === "signin" ? "Sign in" : "Create account"}
          </AuthPrimaryButton>
        </form>
      )}

      {/* Also on sign in: a first Apple or Google sign-in from there creates an account. */}
      {mode !== "forgot" && (
        <p className="text-center text-xs text-on-surface-variant">
          By continuing, you agree to our{" "}
          <a
            href={SITE_PAGES.terms.url}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-primary"
          >
            {SITE_PAGES.terms.label}
          </a>{" "}
          and{" "}
          <a
            href={SITE_PAGES.privacy.url}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-primary"
          >
            {SITE_PAGES.privacy.label}
          </a>
          .
        </p>
      )}

      {mode === "forgot" ? (
        <p className="text-center text-sm text-on-surface-variant">
          <button
            type="button"
            onClick={() => switchMode("signin")}
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            Back to sign in
          </button>
        </p>
      ) : (
        <p className="text-center text-sm text-on-surface-variant">
          {mode === "signin" ? "New here? " : "Already have an account? "}
          <button
            type="button"
            onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            {mode === "signin" ? "Create an account" : "Sign in"}
          </button>
        </p>
      )}
    </AuthCard>
  );
}
