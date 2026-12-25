import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/*
 * An original laptop, drawn with CSS: a dark lid with a thin bezel and a camera dot around a 16:10 screen, on a
 * slim base with a thumb notch. The screen's contents are the children (a clip of the writer, or its poster).
 */
export function Laptop({ id, className, children }: { id?: string; className?: string; children: ReactNode }) {
  return (
    <div id={id} className={cn("relative mx-auto w-full", className)}>
      <div className="relative mx-auto w-[88%] rounded-t-[14px] bg-[#1d1d1b] p-[1.6%] pb-[2.4%] shadow-[0_30px_60px_-30px_rgb(0_0_0/0.45)] ring-1 ring-black/40 dark:bg-[#0b0b0a] dark:ring-white/10">
        <span
          aria-hidden
          className="absolute top-[0.7%] left-1/2 size-[0.5%] min-h-1 min-w-1 -translate-x-1/2 rounded-full bg-[#3a3a37]"
        />
        <div className="relative aspect-[16/10] overflow-hidden bg-paper">{children}</div>
      </div>
      <div aria-hidden className="relative h-0 w-full pb-[1.5%]">
        <div className="absolute inset-0 rounded-b-[10px] bg-linear-to-b from-[#d9d9d4] to-[#a9a9a3] shadow-[0_8px_18px_-8px_rgb(0_0_0/0.45)] dark:from-[#3b3b38] dark:to-[#232321]" />
        <div className="absolute top-0 left-1/2 h-[45%] w-[14%] -translate-x-1/2 rounded-b-[6px] bg-[#bdbdb6] dark:bg-[#2c2c2a]" />
      </div>
    </div>
  );
}
