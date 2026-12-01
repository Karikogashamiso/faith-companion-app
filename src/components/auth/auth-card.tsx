import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Icon } from "@/components/app/icon";
import { cn } from "@/lib/utils";

/** Page frame shared by the sign-in, confirm and callback screens. */
export function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-scripture-cream px-margin-mobile py-stack-md">
      <div className="w-full max-w-sm space-y-stack-md">
        <div className="text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-sm text-on-surface-variant hover:text-primary"
          >
            <Icon name="arrow_back" className="text-base" />
            Home
          </Link>
          <div className="mt-stack-md flex justify-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary text-on-primary">
              <Icon name="menu_book" className="text-3xl" />
            </div>
          </div>
          <h1 className="mt-stack-md font-serif text-2xl tracking-tight text-primary">{title}</h1>
          <p className="mt-1 text-sm text-on-surface-variant">{subtitle}</p>
        </div>
        {children}
      </div>
    </main>
  );
}

const inputClass =
  "h-12 w-full rounded-lg border border-divider-soft bg-card px-4 text-sm text-foreground placeholder:text-on-surface-variant/70 focus:border-primary focus:outline-none aria-[invalid=true]:border-destructive";

/** A labelled input. The label is visible to screen readers only, the placeholder repeats it. */
export function AuthField({
  id,
  label,
  value,
  onChange,
  hint,
  invalid,
  placeholder,
  ...input
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  invalid?: boolean;
  placeholder?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "id">) {
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? label}
        aria-invalid={invalid || undefined}
        aria-describedby={hintId}
        className={inputClass}
        {...input}
      />
      {hint && (
        <p id={hintId} className="px-1 text-xs text-on-surface-variant">
          {hint}
        </p>
      )}
    </div>
  );
}

export function AuthMessage({ kind, children }: { kind: "error" | "info"; children: ReactNode }) {
  return kind === "error" ? (
    <p className="text-sm text-destructive" role="alert">
      {children}
    </p>
  ) : (
    <p className="rounded-lg bg-crisis-blue p-3 text-sm text-primary" role="status">
      {children}
    </p>
  );
}

/** The screen's main action. While `busy` it is disabled and says what is happening. */
export function AuthPrimaryButton({
  busy,
  busyLabel,
  disabled,
  type = "submit",
  className,
  children,
  ...rest
}: {
  busy?: boolean;
  busyLabel: string;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cn(
        "h-12 w-full rounded-lg bg-primary text-sm font-semibold text-on-primary transition-colors hover:bg-navy-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...rest}
    >
      {busy ? busyLabel : children}
    </button>
  );
}
