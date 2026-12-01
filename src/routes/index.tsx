import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { pathAfterSignIn } from "@/lib/auth/after-sign-in";

// The app has no page of its own at "/": signed-in users go where `pathAfterSignIn`
// says, everyone else to sign-in. The session is read locally; the app routes check
// it with the server.
export const Route = createFileRoute("/")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getSession();
    if (error) console.error("[index] reading the session failed", error);
    throw redirect({ to: data.session ? await pathAfterSignIn() : "/auth", replace: true });
  },
});
