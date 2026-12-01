import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AuthCard, AuthField, AuthMessage, AuthPrimaryButton } from "@/components/auth/auth-card";
import {
  requestPasswordReset,
  signInWithEmail,
  signUpWithEmail,
  startOAuth,
} from "@/lib/auth/flows";
import { AUTH_MESSAGES, type OAuthProvider } from "@/lib/auth/messages";
import { takeAuthNotice } from "@/lib/auth/notice";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/password";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Sign in · Candlelit Word" },
      { name: "description", content: "Sign in or create your account." },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "forgot";

const TITLES: Record<Mode, { h: string; sub: string }> = {
  signin: { h: "Welcome back", sub: "Continue your reading rhythm." },
  signup: { h: "Create your account", sub: "A quiet companion for daily Scripture." },
  forgot: { h: "Reset your password", sub: "We'll email you a secure reset link." },
};

type Busy = "email" | OAuthProvider | null;

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const handedOver = takeAuthNotice();
    if (handedOver?.kind === "error") setError(handedOver.text);
    else if (handedOver) setNotice(handedOver.text);

    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active && data.session) navigate({ to: "/onboarding", replace: true });
    });
    return () => {
      active = false;
    };
  }, [navigate]);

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
      if (result.signedIn) return navigate({ to: "/onboarding" });
      setNotice(AUTH_MESSAGES.signUpSent);
      setPassword("");
      setMode("signin");
    } else {
      const result = await signInWithEmail(email, password);
      setBusy(null);
      if (!result.ok) return setError(result.message);
      navigate({ to: "/onboarding" });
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
    setNotice(AUTH_MESSAGES.resetSent);
  }

  async function handleOAuth(provider: OAuthProvider) {
    setError(null);
    setNotice(null);
    setBusy(provider);
    const result = await startOAuth(provider);
    if (!result.ok) {
      setError(result.message);
      setBusy(null);
    }
  }

  const isBusy = busy !== null;

  return (
    <AuthCard title={TITLES[mode].h} subtitle={TITLES[mode].sub}>
      {mode !== "forgot" && (
        <>
          <div className="space-y-2">
            <button
              onClick={() => handleOAuth("google")}
              disabled={isBusy}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-lg border border-divider-soft bg-card text-sm font-semibold text-primary transition-colors hover:border-wood-warm disabled:opacity-50"
            >
              Continue with Google
            </button>
            <button
              onClick={() => handleOAuth("apple")}
              disabled={isBusy}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-lg border border-divider-soft bg-card text-sm font-semibold text-primary transition-colors hover:border-wood-warm disabled:opacity-50"
            >
              Continue with Apple
            </button>
          </div>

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
            Send reset link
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
