import { cn } from "@/lib/utils";
import { PROVIDER_NAMES, type OAuthProvider } from "@/lib/auth/messages";
import googleLogo from "@/assets/brand/google/g-logo@4x.png";
import appleLogo from "@/assets/brand/apple/siwa-left-aligned-black-medium.svg";

/**
 * Google and Apple buttons, built to each vendor's rules (see docs/AUTH.md):
 * - Google: light theme (white fill, #747775 1px inside stroke, #1F1F1F text,
 *   Google Sans Medium 14/20), the standard colour "G" from Google's asset pack,
 *   12px before the logo, 10px after it, 12px after the text.
 * - Apple: white style on the dark themes, white with a black outline on the
 *   light one; Apple's left-aligned black logo (medium, the size that matches
 *   the 20px "G") at the full button height, title in the system font at 43%
 *   of the button height.
 * Both have the same size and corner radius, and the titles never change.
 */

export type ProviderButtonsMode = "signin" | "signup";

const VERB: Record<ProviderButtonsMode, string> = { signin: "Sign in", signup: "Sign up" };

/** 44px: Apple's minimum touch target; both vendors allow scaling the height. */
const HEIGHT = 44;

// No hover tint or disabled fade: neither vendor allows other colours. The focus
// ring sits outside the button, and a status line says when one is busy.
const frame =
  "flex w-full items-center justify-center overflow-hidden rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait";

export function ProviderButtons({
  mode,
  busy,
  disabled,
  onSelect,
}: {
  mode: ProviderButtonsMode;
  busy: OAuthProvider | null;
  disabled?: boolean;
  onSelect: (provider: OAuthProvider) => void;
}) {
  return (
    <div className="space-y-2">
      <GoogleButton
        title={`${VERB[mode]} with ${PROVIDER_NAMES.google}`}
        busy={busy === "google"}
        disabled={disabled}
        onClick={() => onSelect("google")}
      />
      <AppleButton
        title={`${VERB[mode]} with ${PROVIDER_NAMES.apple}`}
        busy={busy === "apple"}
        disabled={disabled}
        onClick={() => onSelect("apple")}
      />
      {busy && (
        <p className="text-center text-xs text-on-surface-variant" role="status">
          Opening {PROVIDER_NAMES[busy]}…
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
      style={{ height: HEIGHT, fontFamily: '"Google Sans", Roboto, Arial, sans-serif' }}
      className={cn(
        frame,
        "bg-white px-3 text-[14px] leading-5 font-medium text-[#1F1F1F] shadow-[inset_0_0_0_1px_#747775]",
      )}
    >
      <img src={googleLogo} alt="" width={20} height={20} className="mr-2.5 shrink-0" />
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
        // The light theme puts the button on a light page: Apple's "white with outline".
        // Drawn above the content, since the logo file has an opaque background.
        "[.theme-candlelit_&]:after:pointer-events-none [.theme-candlelit_&]:after:absolute [.theme-candlelit_&]:after:inset-0 [.theme-candlelit_&]:after:rounded-lg [.theme-candlelit_&]:after:shadow-[inset_0_0_0_1px_#000] [.theme-candlelit_&]:after:content-['']",
      )}
    >
      <img src={appleLogo} alt="" style={{ height: HEIGHT }} className="shrink-0" />
      <span className="truncate">{title}</span>
    </button>
  );
}
