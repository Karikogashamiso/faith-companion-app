import { createFileRoute, Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AuthCard, AuthMessage, AuthPrimaryButton } from "@/components/auth/auth-card";
import { NewPasswordForm } from "@/components/auth/new-password-form";
import { pathAfterSignIn } from "@/lib/auth/after-sign-in";
import {
  exchangeEmailLinkCode,
  parseEmailLink,
  verifyEmailLink,
  type EmailLinkParams,
} from "@/lib/auth/flows";
import { AUTH_MESSAGES } from "@/lib/auth/messages";
import { setAuthNotice } from "@/lib/auth/notice";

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
  // In the apps another link can open while this screen is up; only the address tells.
  const address = useLocation({ select: (location) => location.href });
  const linksOpened = useRef(0);
  const [step, setStep] = useState<Step>({ name: "loading" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const link = parseEmailLink(window.location.href);
    // Clearing the address below changes it too.
    if (link.kind === "none" && linksOpened.current > 0) return;
    const opened = ++linksOpened.current;
    // The token or code is held in memory only; the address bar and history keep no copy.
    window.history.replaceState(window.history.state, "", window.location.pathname);

    if (link.kind === "token") {
      setStep({ name: "ready", link });
    } else if (link.kind === "code") {
      setStep({ name: "loading" });
      void exchangeEmailLinkCode(link.code).then(async (result) => {
        if (result.ok) {
          navigate({ to: await pathAfterSignIn(), replace: true });
        } else if (opened === linksOpened.current) {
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
  }, [navigate, address]);

  // Verification waits for a click: mail scanners that open links must not use them up.
  async function confirm() {
    if (step.name !== "ready") return;
    const opened = linksOpened.current;
    setBusy(true);
    const result = await verifyEmailLink(step.link.tokenHash, step.link.type);
    if (!result.ok) {
      setBusy(false);
      // A link opened meanwhile keeps the screen.
      if (opened === linksOpened.current) setStep({ name: "failed", message: result.message });
    } else if (step.link.type === "recovery") {
      setBusy(false);
      setStep({ name: "new-password" });
    } else {
      // The button stays busy until the app moves on: the link is used up.
      toast.success(AUTH_MESSAGES.emailConfirmed);
      navigate({ to: await pathAfterSignIn(), replace: true });
    }
  }

  if (step.name === "new-password") {
    return <NewPasswordForm onCancel={() => navigate({ to: "/auth", replace: true })} />;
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
