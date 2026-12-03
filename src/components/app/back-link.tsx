import { Link, useRouter, type LinkProps } from "@tanstack/react-router";
import { Icon } from "./icon";

/**
 * A visible "← label" link for screens one level down (iPhone has no back button).
 * When the app has history it steps back instead of pushing `to`, so the Android back
 * button afterwards follows the same path; opened directly, it goes to `to`.
 */
export function BackLink({ to, label }: { to: LinkProps["to"]; label: string }) {
  const router = useRouter();
  return (
    <Link
      to={to}
      onClick={(e) => {
        if (!router.history.canGoBack()) return;
        e.preventDefault();
        router.history.back();
      }}
      className="inline-flex items-center gap-1 text-sm text-on-surface-variant hover:text-primary"
    >
      <Icon name="arrow_back" className="text-base" />
      {label}
    </Link>
  );
}
