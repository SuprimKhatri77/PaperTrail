import type { ReactNode } from "react";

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
    <div className="w-full max-w-[400px] animate-rise">
      <div className="rounded-xl border border-line bg-surface p-6 shadow-sm sm:p-8">
        <h1 className="text-[22px] font-medium tracking-[-0.015em]">{title}</h1>
        {description ? (
          <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{description}</p>
        ) : null}
        <div className="mt-6">{children}</div>
      </div>
      {footer ? <div className="mt-5 text-center text-sm text-ink-soft">{footer}</div> : null}
    </div>
  );
}
