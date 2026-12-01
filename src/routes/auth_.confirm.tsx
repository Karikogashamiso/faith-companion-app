import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AuthCard, AuthField, AuthMessage, AuthPrimaryButton } from "@/components/auth/auth-card";
import { pathAfterSignIn } from "@/lib/auth/after-sign-in";
import {
  exchangeEmailLinkCode,
  parseEmailLink,
  setRecoveredPassword,
  verifyEmailLink,
  type EmailLinkParams,
} from "@/lib/auth/flows";
import { AUTH_MESSAGES } from "@/lib/auth/messages";
import { setAuthNotice } from "@/lib/auth/notice";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/password";

export const Route = createFileRoute("/auth_/confirm")({
  ssr: false,
  head: () => ({ meta: [{ title: "Confirm · Candlelit Word" }] }),
  component: AuthConfirmPage,
});

type Step =
  | { name: "loading" }
  | { name: "ready"; link: Extract<EmailLinkParams, { kind: "token" }> }
  | { name: "failed"; message: string }
  | { name: "new-password" };

function AuthConfirmPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>({ name: "loading" });
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const link = parseEmailLink(window.location.href);
    // The token or code is held in memory only; the address bar and history keep no copy.
    window.history.replaceState(window.history.state, "", window.location.pathname);

    if (link.kind === "token") {
      setStep({ name: "ready", link });
    } else if (link.kind === "code") {
      void exchangeEmailLinkCode(link.code).then(async (result) => {
        if (result.ok) {
          navigate({ to: await pathAfterSignIn(), replace: true });
        } else {
          setAuthNotice({ kind: "error", text: result.message });
          navigate({ to: "/auth", replace: true });
        }
      });
    } else {
      setStep({
        name: "failed",
        message: link.kind === "error" ? AUTH_MESSAGES.linkInvalid : AUTH_MESSAGES.linkIncomplete,
      });
    }
  }, [navigate]);

  // Verification waits for a click: mail scanners that open links must not use them up.
  async function confirm() {
    if (step.name !== "ready") return;
    setBusy(true);
    const result = await verifyEmailLink(step.link.tokenHash, step.link.type);
    setBusy(false);
    if (!result.ok) {
      setStep({ name: "failed", message: result.message });
    } else if (step.link.type === "recovery") {
      setStep({ name: "new-password" });
    } else {
      toast.success(AUTH_MESSAGES.emailConfirmed);
      navigate({ to: await pathAfterSignIn(), replace: true });
    }
  }

  async function saveNewPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const result = await setRecoveredPassword(password);
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    toast.success(AUTH_MESSAGES.passwordUpdated);
    navigate({ to: await pathAfterSignIn(), replace: true });
  }

  if (step.name === "new-password") {
    return (
      <AuthCard title="Set a new password" subtitle="Choose something memorable.">
        <form onSubmit={saveNewPassword} className="space-y-3">
          <AuthField
            id="new-password"
            label="New password"
            type="password"
            autoComplete="new-password"
            required
            minLength={PASSWORD_MIN_LENGTH}
            value={password}
            onChange={setPassword}
            hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
            invalid={Boolean(error)}
          />
          {error && <AuthMessage kind="error">{error}</AuthMessage>}
          <AuthPrimaryButton busy={busy} busyLabel="Saving…">
            Save new password
          </AuthPrimaryButton>
        </form>
      </AuthCard>
    );
  }

  if (step.name === "ready") {
    const recovery = step.link.type === "recovery";
    return (
      <AuthCard
        title={recovery ? "Reset your password" : "Confirm your email"}
        subtitle={
          recovery
            ? "Continue to choose a new password for your account."
            : "One last step to finish creating your account."
        }
      >
        <AuthPrimaryButton type="button" onClick={confirm} busy={busy} busyLabel="Checking…">
          {recovery ? "Continue" : "Confirm my email"}
        </AuthPrimaryButton>
      </AuthCard>
    );
  }

  if (step.name === "failed") {
    return (
      <AuthCard
        title="This link didn't work"
        subtitle="Links from our emails work once and expire."
      >
        <AuthMessage kind="error">{step.message}</AuthMessage>
        <p className="text-center text-sm">
          <Link
            to="/auth"
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            Back to sign in
          </Link>
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="One moment" subtitle="Checking your link…">
      <span className="sr-only" role="status">
        Checking your link
      </span>
    </AuthCard>
  );
}
