import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";
import { Kbd } from "./kbd";
import { Spinner } from "./spinner";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg" | "icon";

const base =
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium select-none " +
  "transition-[background-color,border-color,color,transform,opacity] duration-150 ease-out " +
  "active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50";

const variants: Record<Variant, string> = {
  primary:
    "bg-ink text-ink-inverse hover:bg-ink/88 shadow-[inset_0_1px_0_rgb(255_255_255/0.1)]",
  secondary:
    "border border-line-strong bg-surface-raised text-ink shadow-sm hover:bg-sunken",
  ghost: "text-ink-soft hover:bg-sunken hover:text-ink",
  danger: "bg-danger text-white hover:bg-danger/90",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3",
  md: "h-9 px-3.5",
  lg: "h-11 px-5 text-[15px]",
  icon: "size-9",
};

export function buttonClasses({
  variant = "primary",
  size = "md",
  className,
}: { variant?: Variant; size?: Size; className?: string } = {}) {
  return cn(base, variants[variant], sizes[size], className);
}

type ButtonOwnProps = {
  variant?: Variant;
  size?: Size;
  /** Keyboard shortcut shown as a keycap at the end of the button. */
  shortcut?: string;
  children?: ReactNode;
};

export function Button({
  variant,
  size,
  shortcut,
  pending = false,
  className,
  children,
  type = "button",
  disabled,
  ...props
}: ButtonOwnProps & { pending?: boolean } & ComponentProps<"button">) {
  return (
    <button
      type={type}
      className={buttonClasses({ variant, size, className })}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      {...props}
    >
      {pending ? <Spinner /> : null}
      {children}
      {shortcut ? <ButtonKbd variant={variant}>{shortcut}</ButtonKbd> : null}
    </button>
  );
}

export function ButtonLink({
  variant,
  size,
  shortcut,
  className,
  children,
  ...props
}: ButtonOwnProps & ComponentProps<typeof Link>) {
  return (
    <Link className={buttonClasses({ variant, size, className })} {...props}>
      {children}
      {shortcut ? <ButtonKbd variant={variant}>{shortcut}</ButtonKbd> : null}
    </Link>
  );
}

function ButtonKbd({
  variant = "primary",
  children,
}: {
  variant?: Variant;
  children: ReactNode;
}) {
  return (
    <Kbd
      className={cn(
        "-mr-1.5",
        variant === "primary" &&
          "border-ink-inverse/20 bg-ink-inverse/10 text-ink-inverse/80",
      )}
    >
      {children}
    </Kbd>
  );
}
