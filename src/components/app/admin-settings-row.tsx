import { Link } from "@tanstack/react-router";
import { useIsAdmin } from "@/hooks/use-is-admin";
import { Icon } from "./icon";

/** The Settings row into the admin area; rendered only once the server confirms the role. */
export function AdminSettingsRow({ userId }: { userId: string }) {
  const isAdmin = useIsAdmin(userId);
  if (isAdmin.data !== true) return null;
  return (
    <Link
      to="/admin"
      className="flex items-center gap-3 rounded-xl border border-divider-soft bg-card p-4 transition-colors hover:border-wood-warm"
    >
      <Icon name="admin_panel_settings" className="text-wood-warm" />
      <div className="min-w-0 flex-1 text-sm font-semibold text-primary">Admin</div>
      <Icon name="chevron_right" className="text-on-surface-variant" />
    </Link>
  );
}
