import { CheckCircle, WarningCircle } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function Alert({
  tone = "danger",
  children,
  className,
}: {
  tone?: "danger" | "success";
  children: ReactNode;
  className?: string;
}) {
  const Icon = tone === "danger" ? WarningCircle : CheckCircle;
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        // A tinted strip with a bar on its left edge, not a box (forms already sit in a frame).
        "flex items-start gap-2.5 border-l-2 px-3 py-2.5 text-[13px] leading-relaxed animate-fade",
        tone === "danger" ? "border-danger bg-danger-soft text-danger" : "border-success bg-success-soft text-success",
        className,
      )}
    >
      <Icon size={16} className="mt-0.5 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}
