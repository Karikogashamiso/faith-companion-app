import { Link, type LinkProps, useLocation, useRouter } from "@tanstack/react-router";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { Icon } from "./icon";
import { ReminderScheduler } from "./reminder-scheduler";
import { cn } from "@/lib/utils";

type NavItem = {
  to: "/home" | "/bible" | "/saved" | "/wall";
  label: string;
  icon: string;
};

// Candlelit Word bottom rail — Today / Library / Journal / Community.
const NAV: NavItem[] = [
  { to: "/home", label: "Today", icon: "auto_stories" },
  { to: "/bible", label: "Library", icon: "menu_book" },
  { to: "/saved", label: "Journal", icon: "edit_note" },
  { to: "/wall", label: "Community", icon: "groups" },
];

export type BackTarget = Pick<LinkProps, "to" | "params">;

function isTabScreen(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "");
  return NAV.some((item) => item.to === path);
}

/**
 * The standard authenticated chrome: a glassy top app bar and a bottom
 * navigation rail in the Sanctuary / Candlelit Word style. Content is
 * constrained to a 720px "reading width" column on larger screens. The
 * fixed candle-vignette warms the top of every page.
 */
export function AppShell({
  children,
  title,
  contentClassName,
  maxWidth = "max-w-[720px]",
  backTo = { to: "/home" },
  onBack,
}: {
  children: ReactNode;
  title?: string;
  contentClassName?: string;
  maxWidth?: string;
  /** Where the back arrow goes when there is no history, as on a screen opened directly. */
  backTo?: BackTarget;
  /** Replaces the step back, on a screen whose previous screens are gone too. */
  onBack?: () => void;
}) {
  const { pathname } = useLocation();
  return (
    <div className="relative min-h-screen bg-background text-on-surface">
      {/* Fixed candle-vignette wash — warm gold breath above the fold. */}
      <div className="pointer-events-none fixed inset-0 z-0 candle-vignette" />

      <ReminderScheduler />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-on-primary"
      >
        Skip to content
      </a>

      {/* Top app bar: settings on the tabs, back elsewhere · serif wordmark · avatar */}
      <header className="fixed top-0 z-50 w-full bg-background/80 pl-[var(--safe-left)] pr-[var(--safe-right)] pt-[var(--safe-top)] shadow-sm backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-[1100px] items-center px-5 md:px-16">
          {isTabScreen(pathname) ? (
            <Link
              to="/settings"
              aria-label="Settings"
              className="text-primary transition-opacity hover:opacity-80"
            >
              <Icon name="settings" />
            </Link>
          ) : (
            <BackArrow target={backTo} onBack={onBack} />
          )}

          <BarTitle>{title ?? "Candlelit Word"}</BarTitle>

          <div className="flex items-center gap-2">
            <Link
              to="/search"
              aria-label="Search"
              className="hidden h-9 w-9 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:text-primary sm:flex"
            >
              <Icon name="search" />
            </Link>
            <Link
              to="/profile"
              aria-label="Profile"
              className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-primary-container text-on-primary-container"
            >
              <Icon name="person" filled />
            </Link>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className={cn(
          "relative z-10 mx-auto w-full px-5 pb-[calc(8rem+var(--safe-bottom))] pt-[calc(5rem+var(--safe-top))] md:px-16",
          maxWidth,
          contentClassName,
        )}
      >
        {children}
      </main>

      <BottomNav />
    </div>
  );
}

/** A title that does not fit on one line is set smaller, on two lines at most. */
function BarTitle({ children }: { children: string }) {
  const ref = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.removeAttribute("data-long");
      const oneLine = parseFloat(getComputedStyle(el).lineHeight);
      el.toggleAttribute("data-long", el.offsetHeight > oneLine * 1.5);
    };
    fit();
    const resize = new ResizeObserver(fit);
    resize.observe(el);
    return () => resize.disconnect();
  }, [children]);

  return (
    <h1
      ref={ref}
      className="line-clamp-2 min-w-0 flex-1 break-words px-2 text-center font-serif text-2xl font-bold text-primary data-[long]:text-xl data-[long]:leading-tight"
    >
      {children}
    </h1>
  );
}

/** Steps back through the app's history; opened directly, goes to `target`. */
function BackArrow({ target, onBack }: { target: BackTarget; onBack?: () => void }) {
  const router = useRouter();
  return (
    <Link
      {...target}
      aria-label="Back"
      onClick={(e) => {
        if (!onBack && !router.history.canGoBack()) return;
        e.preventDefault();
        if (onBack) onBack();
        else router.history.back();
      }}
      className="text-primary transition-opacity hover:opacity-80"
    >
      <Icon name="arrow_back" />
    </Link>
  );
}

function BottomNav() {
  const { pathname } = useLocation();
  return (
    <nav className="fixed bottom-0 left-0 z-50 flex w-full items-center gap-1 rounded-t-xl border-t border-outline-variant bg-surface-container pb-[calc(0.75rem+var(--safe-bottom))] pl-[calc(0.5rem+var(--safe-left))] pr-[calc(0.5rem+var(--safe-right))] pt-3 shadow-lg">
      {NAV.map((item) => {
        const active = pathname === item.to || pathname.startsWith(`${item.to}/`);
        return (
          <Link
            key={item.to}
            to={item.to}
            className={cn(
              "flex min-w-0 flex-1 flex-col items-center justify-center rounded-full px-1 py-1 transition-all active:scale-90",
              active
                ? "bg-primary-container text-on-primary-container"
                : "text-on-surface-variant hover:text-primary",
            )}
          >
            <Icon name={item.icon} filled={active} />
            {/* Four tabs share the width; on the narrowest phones a label ends in an ellipsis. */}
            <span className="label-caps mt-0.5 max-w-full truncate tracking-[0.04em]">
              {item.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Wood-accent section header used across the authenticated screens. */
export function SectionHeading({
  children,
  trailing,
}: {
  children: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between">
      <h3 className="font-serif text-2xl text-on-surface">{children}</h3>
      {trailing}
    </div>
  );
}
