import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

// The app has no page of its own at "/": signed-in users go to Today, everyone else to
// sign-in. The session is read locally; /home checks it with the server.
export const Route = createFileRoute("/")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getSession();
    if (error) console.error("[index] reading the session failed", error);
    throw redirect({ to: data.session ? "/home" : "/auth", replace: true });
  },
});
