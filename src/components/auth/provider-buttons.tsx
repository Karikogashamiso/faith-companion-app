import { cn } from "@/lib/utils";
import { Icon } from "@/components/app/icon";
import { PROVIDER_NAMES, type OAuthProvider } from "@/lib/auth/messages";
import googleLogo from "@/assets/brand/google/g-logo@4x.png";
import appleLogo from "@/assets/brand/apple/siwa-left-aligned-black-large.svg";

/**
 * Google and Apple buttons, built to each vendor's rules (see docs/AUTH.md):
 * - Apple: white style on the dark themes, white with a black outline on the
 *   light one; Apple's left-aligned black logo (large) at the full button
 *   height, title in the system font at 43% of the button height.
 * - Google: light theme (white fill, #747775 1px inside stroke, #1F1F1F text,
 *   Google Sans Medium), the standard colour "G" from Google's asset pack. Its
 *   content (14/20 text, 20px logo, 12 / 10 / 12px padding) is scaled as a
 *   whole by GOOGLE_SCALE, which Google allows, so that both titles and both
 *   logos carry the same weight next to Apple's fixed proportions.
 * Both have the same size and corner radius, and the titles never change.
 */

export type ProviderButtonsMode = "signin" | "signup";

const VERB: Record<ProviderButtonsMode, string> = { signin: "Sign in", signup: "Sign up" };

/** 44px: Apple's minimum touch target; both vendors allow scaling the height. */
const HEIGHT = 44;

/** Google's content scale: 19px title, 27px "G", next to Apple's 19px title and large logo. */
const GOOGLE_SCALE = 1.36;
const g = (px: number) => px * GOOGLE_SCALE;

// No hover tint or disabled fade: neither vendor allows other colours. The focus
// ring sits outside the button, and a status line says when one is busy.
const frame =
  "flex w-full items-center justify-center overflow-hidden rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait";

export function ProviderButtons({
  mode,
  providers,
  busy,
  signingIn,
  disabled,
  onSelect,
}: {
  mode: ProviderButtonsMode;
  /** Which buttons to show, in this order (see src/lib/auth/providers.ts). */
  providers: OAuthProvider[];
  busy: OAuthProvider | null;
  /** The provider's sheet has closed and the session is being created. */
  signingIn?: boolean;
  disabled?: boolean;
  onSelect: (provider: OAuthProvider) => void;
}) {
  return (
    <div className="space-y-2">
      {providers.map((provider) => {
        const Button = provider === "google" ? GoogleButton : AppleButton;
        return (
          <Button
            key={provider}
            title={`${VERB[mode]} with ${PROVIDER_NAMES[provider]}`}
            busy={busy === provider}
            disabled={disabled}
            onClick={() => onSelect(provider)}
          />
        );
      })}
      {busy && (
        <p
          className="flex items-center justify-center gap-2 text-sm text-on-surface-variant"
          role="status"
        >
          <Icon name="progress_activity" className="animate-spin text-base" />
          {signingIn ? "Signing you in…" : `Opening ${PROVIDER_NAMES[busy]}…`}
        </p>
      )}
    </div>
  );
}

type ButtonProps = { title: string; busy: boolean; disabled?: boolean; onClick: () => void };

function GoogleButton({ title, busy, disabled, onClick }: ButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      style={{
        height: HEIGHT,
        paddingInline: g(12),
        fontSize: g(14),
        lineHeight: `${g(20)}px`,
        fontFamily: '"Google Sans", Roboto, Arial, sans-serif',
      }}
      className={cn(frame, "bg-white font-medium text-[#1F1F1F] shadow-[inset_0_0_0_1px_#747775]")}
    >
      <img
        src={googleLogo}
        alt=""
        width={g(20)}
        height={g(20)}
        style={{ marginRight: g(10) }}
        className="shrink-0"
      />
      <span className="truncate">{title}</span>
    </button>
  );
}

function AppleButton({ title, busy, disabled, onClick }: ButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      style={{
        height: HEIGHT,
        fontSize: Math.round(HEIGHT * 0.43),
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif',
      }}
      className={cn(
        frame,
        "relative bg-white px-[8%] font-medium text-black",
        // The light themes put the button on a light page: Apple's "white with outline",
        // in the grey of Google's outline so the two buttons match.
        // Drawn above the content, since the logo file has an opaque background.
        "[:is(.theme-light,.theme-candlelit)_&]:after:pointer-events-none [:is(.theme-light,.theme-candlelit)_&]:after:absolute [:is(.theme-light,.theme-candlelit)_&]:after:inset-0 [:is(.theme-light,.theme-candlelit)_&]:after:rounded-lg [:is(.theme-light,.theme-candlelit)_&]:after:shadow-[inset_0_0_0_1px_#747775] [:is(.theme-light,.theme-candlelit)_&]:after:content-['']",
      )}
    >
      <img src={appleLogo} alt="" style={{ height: HEIGHT }} className="shrink-0" />
      <span className="truncate">{title}</span>
    </button>
  );
}
