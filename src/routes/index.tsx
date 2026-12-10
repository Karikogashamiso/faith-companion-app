import { createFileRoute, redirect } from "@tanstack/react-router";
import { pathAfterSignIn } from "@/lib/auth/after-sign-in";
import { storedSessionUser } from "@/lib/auth/session-user";

// The app has no page of its own at "/": signed-in users go where `pathAfterSignIn`
// says, everyone else to sign-in. The session is read locally, offline too; the app
// routes check it with the server.
export const Route = createFileRoute("/")({
  ssr: false,
  beforeLoad: async () => {
    const user = await storedSessionUser();
    throw redirect({ to: user ? await pathAfterSignIn() : "/auth", replace: true });
  },
});
