import type { ReactNode } from "react";

import { Corners } from "@/components/landing/frame";

/** The framed form panel of an admin sign-in page (see auth-page.tsx), with crop marks like the landing. */
export function AuthCard({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="w-full max-w-[420px] animate-[rise_380ms_var(--ease-out)]">
      <div className="relative border border-line bg-surface px-6 py-7 sm:px-8 sm:py-8">
        <Corners />
        <p className="font-mono text-[11px] text-ink-muted">admin</p>
        <h1 className="mt-2 text-[1.375rem] leading-tight font-medium tracking-[-0.02em] text-ink">{title}</h1>
        {description ? <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">{description}</p> : null}
        <div className="mt-7">{children}</div>
      </div>
      {footer ? <div className="mt-5 text-center text-[13px] text-ink-soft">{footer}</div> : null}
    </div>
  );
}
