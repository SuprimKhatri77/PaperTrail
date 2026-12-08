import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

type Tone = "neutral" | "accent" | "success" | "danger";

const tones: Record<Tone, string> = {
  neutral: "border-line bg-sunken text-ink-soft",
  accent: "border-transparent bg-accent-soft text-accent",
  success: "border-transparent bg-success-soft text-success",
  danger: "border-transparent bg-danger-soft text-danger",
};

/** Small label for facts and states: "Semester-wise", "PDF", "8 semesters". */
export function Badge({ tone = "neutral", mono = false, className, ...props }: ComponentProps<"span"> & { tone?: Tone; mono?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded border px-1.5 text-[11px] font-medium whitespace-nowrap",
        mono && "font-mono font-normal",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}
