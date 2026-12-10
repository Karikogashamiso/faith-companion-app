import { useEffect } from "react";
import { createFileRoute, Outlet, redirect, useRouter } from "@tanstack/react-router";
import { signedInUser } from "@/lib/auth/session-user";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const user = await signedInUser();
    if (!user) throw redirect({ to: "/auth" });
    return { user };
  },
  component: Authenticated,
});

function Authenticated() {
  const router = useRouter();

  // A session let in offline is checked with the server once the network is back.
  useEffect(() => {
    const recheck = () => void router.invalidate();
    window.addEventListener("online", recheck);
    return () => window.removeEventListener("online", recheck);
  }, [router]);

  return <Outlet />;
}
