import { useEffect, useRef, useState } from "react";
import { AuthCard, AuthField, AuthMessage, AuthPrimaryButton } from "./auth-card";
import { useBackButton } from "@/hooks/use-back-button";
import {
  EMAIL_CODE_LENGTH,
  isCompleteEmailCode,
  normalizeEmailCode,
  secondsUntilResend,
} from "@/lib/auth/email-code";
import { verifyEmailCode, type AuthResult } from "@/lib/auth/flows";
import { AUTH_MESSAGES } from "@/lib/auth/messages";

/**
 * Asks for the code from the confirmation ("signup") or reset ("recovery") email.
 * A complete code is checked as soon as it is typed, pasted or filled in from the
 * keyboard's suggestion.
 */
export function EmailCodeForm({
  email,
  purpose,
  sentAt,
  notice,
  onResend,
  onVerified,
  onChangeEmail,
}: {
  email: string;
  purpose: "signup" | "recovery";
  /** When the last code was sent; null when none was sent from this screen yet. */
  sentAt: number | null;
  notice?: string;
  onResend: () => Promise<AuthResult>;
  onVerified: () => void;
  onChangeEmail: () => void;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"verify" | "resend" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string>(
    notice ?? (purpose === "signup" ? AUTH_MESSAGES.signUpCodeHint : AUTH_MESSAGES.resetCodeHint),
  );
  const [lastSentAt, setLastSentAt] = useState(sentAt);
  const [now, setNow] = useState(() => Date.now());
  const lastTried = useRef<string | null>(null);

  // Android back does what "Change email" does; ignored while a request is running.
  useBackButton(() => {
    if (busy === null) onChangeEmail();
  });

  const wait = secondsUntilResend(lastSentAt, now);
  useEffect(() => {
    if (wait === 0) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [wait]);

  async function verify(value: string) {
    if (!isCompleteEmailCode(value)) {
      setError(AUTH_MESSAGES.codeIncomplete);
      return;
    }
    lastTried.current = value;
    setError(null);
    setBusy("verify");
    const result = await verifyEmailCode(email, value, purpose === "signup" ? "email" : "recovery");
    setBusy(null);
    if (result.ok) onVerified();
    else setError(result.message);
  }

  function change(value: string) {
    const next = normalizeEmailCode(value);
    setCode(next);
    if (isCompleteEmailCode(next) && next !== lastTried.current && busy === null) {
      void verify(next);
    }
  }

  async function resend() {
    setError(null);
    setBusy("resend");
    const result = await onResend();
    setBusy(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setLastSentAt(Date.now());
    setNow(Date.now());
    setCode("");
    lastTried.current = null;
    setInfo(AUTH_MESSAGES.codeResent);
  }

  return (
    <AuthCard title="Check your email" subtitle={`Enter the code we sent to ${email}.`}>
      <AuthMessage kind="info">{info}</AuthMessage>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void verify(code);
        }}
        className="space-y-3"
      >
        <AuthField
          id="email-code"
          label={`${EMAIL_CODE_LENGTH}-digit code`}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          autoFocus
          required
          value={code}
          onChange={change}
          invalid={Boolean(error)}
          inputClassName="text-center text-lg tracking-[0.4em] placeholder:tracking-normal"
        />
        {error && <AuthMessage kind="error">{error}</AuthMessage>}
        <AuthPrimaryButton busy={busy === "verify"} disabled={busy !== null} busyLabel="Checking…">
          {purpose === "signup" ? "Confirm my email" : "Continue"}
        </AuthPrimaryButton>
      </form>
      <div className="flex items-center justify-between text-sm">
        <button
          type="button"
          onClick={onChangeEmail}
          disabled={busy !== null}
          className="font-semibold text-primary underline-offset-4 hover:underline disabled:opacity-50"
        >
          Change email
        </button>
        <button
          type="button"
          onClick={() => void resend()}
          disabled={busy !== null || wait > 0}
          aria-live="polite"
          className="font-semibold text-primary underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:font-normal disabled:text-on-surface-variant disabled:no-underline"
        >
          {busy === "resend" ? "Sending…" : wait > 0 ? `Send again in ${wait} s` : "Send again"}
        </button>
      </div>
    </AuthCard>
  );
}
