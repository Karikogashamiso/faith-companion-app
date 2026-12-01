import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { pathAfterSignIn } from "@/lib/auth/after-sign-in";
import { completeOAuthCallback, type AuthResult } from "@/lib/auth/flows";
import { setAuthNotice } from "@/lib/auth/notice";

export const Route = createFileRoute("/auth_/callback")({
  ssr: false,
  head: () => ({ meta: [{ title: "Signing in · Candlelit Word" }] }),
  component: AuthCallbackPage,
});

// A code can be exchanged once; this keeps a remount from trying twice.
let inFlight: { href: string; result: Promise<AuthResult> } | null = null;

function AuthCallbackPage() {
  const navigate = useNavigate();

  useEffect(() => {
    const href = window.location.href;
    if (inFlight?.href !== href) inFlight = { href, result: completeOAuthCallback(href) };
    let active = true;
    void inFlight.result.then(async (result) => {
      if (!active) return;
      // `replace` drops the code or error from the address bar and the history.
      if (result.ok) {
        const to = await pathAfterSignIn();
        if (active) navigate({ to, replace: true });
      } else {
        setAuthNotice({ kind: "error", text: result.message });
        navigate({ to: "/auth", replace: true });
      }
    });
    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-scripture-cream px-margin-mobile">
      <p className="text-sm text-on-surface-variant" role="status">
        Signing you in…
      </p>
    </div>
  );
}
