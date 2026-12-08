import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-md border border-line bg-surface-raised", className)} {...props} />;
}

/** Dashboard metric: small label, big number, optional hint. */
export function StatCard({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <Card className="px-4 py-3.5">
      <p className="text-xs font-medium text-ink-muted">{label}</p>
      <p className="tabular mt-1.5 text-2xl font-semibold tracking-[-0.02em]">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-ink-muted">{hint}</p> : null}
    </Card>
  );
}

export function StatCardSkeleton() {
  return (
    <Card className="px-4 py-3.5" aria-hidden>
      <span className="skeleton block h-3 w-16" />
      <span className="skeleton mt-2.5 block h-6 w-12" />
    </Card>
  );
}
