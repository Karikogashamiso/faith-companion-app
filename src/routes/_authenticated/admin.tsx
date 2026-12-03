import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/app/app-shell";
import { Icon } from "@/components/app/icon";
import { EmptyState, ScreenTitle, Skeleton } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Admin · Candlelit Word" }] }),
  component: Admin,
});

function Admin() {
  const isAdmin = useQuery({
    queryKey: ["is-admin"],
    retry: false,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("is_admin");
      if (error) throw error;
      return Boolean(data);
    },
  });

  if (isAdmin.isLoading) {
    return (
      <AppShell title="Admin">
        <Skeleton className="h-40" />
      </AppShell>
    );
  }
  if (!isAdmin.data) {
    return (
      <AppShell title="Admin">
        <EmptyState
          icon="lock"
          title="Admins only"
          description="This page requires the admin role."
        />
      </AppShell>
    );
  }

  return (
    <AppShell title="Admin">
      <div className="space-y-stack-md">
        <ScreenTitle title="Admin" subtitle="Tools for the people who run Candlelit Word." />

        <div className="flex flex-wrap gap-2">
          <Link
            to="/admin/audio"
            className="inline-flex items-center gap-2 rounded-lg border border-divider-soft bg-card px-4 py-2 text-sm font-semibold text-primary transition-colors hover:border-primary"
          >
            <Icon name="library_music" className="text-lg" />
            Manage audio library
          </Link>
          <Link
            to="/admin/reports"
            className="inline-flex items-center gap-2 rounded-lg border border-divider-soft bg-card px-4 py-2 text-sm font-semibold text-primary transition-colors hover:border-primary"
          >
            <Icon name="flag" className="text-lg" />
            Review reports
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
