import { Link } from "@tanstack/react-router";
import { Icon } from "./icon";

/** A row into Settings for screens where people look for their account. */
export function SettingsLinkRow() {
  return (
    <Link
      to="/settings"
      className="flex items-center gap-3 rounded-xl border border-divider-soft bg-card p-4 transition-colors hover:border-wood-warm"
    >
      <Icon name="settings" className="text-wood-warm" />
      <div className="min-w-0 flex-1 text-sm font-semibold text-primary">Settings</div>
      <Icon name="chevron_right" className="text-on-surface-variant" />
    </Link>
  );
}
