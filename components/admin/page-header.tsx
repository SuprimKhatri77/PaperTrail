import type { ReactNode } from "react";

export function AdminPage({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-8 sm:py-10">{children}</div>;
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-medium tracking-[-0.02em]">{title}</h1>
        {description ? <p className="mt-1.5 text-[15px] text-ink-soft">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 gap-2">{actions}</div> : null}
    </div>
  );
}

export function PageHeaderSkeleton() {
  return (
    <div className="mb-8 grid gap-2.5">
      <span className="skeleton h-7 w-40" />
      <span className="skeleton h-4 w-72 max-w-full" />
    </div>
  );
}
