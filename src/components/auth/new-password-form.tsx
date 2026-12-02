import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { AuthCard, AuthField, AuthMessage, AuthPrimaryButton } from "./auth-card";
import { pathAfterSignIn } from "@/lib/auth/after-sign-in";
import { setRecoveredPassword } from "@/lib/auth/flows";
import { AUTH_MESSAGES } from "@/lib/auth/messages";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/password";

/** The last step of a reset: the session a reset code or link opened sets the new password. */
export function NewPasswordForm() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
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

  return (
    <AuthCard title="Set a new password" subtitle="Choose something memorable.">
      <form onSubmit={save} className="space-y-3">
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
