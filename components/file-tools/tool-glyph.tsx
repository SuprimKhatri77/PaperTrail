import type { ReactNode } from "react";

import type { FileToolSlug } from "@/lib/file-tools/catalog";
import { cn } from "@/lib/utils";

/*
 * Each tool as a small drawing of what it does: a photo shrinking, a crop frame closing in, pages stacking into a
 * PDF. Plain boxes and hairlines in the landing's look, no images. The `glyph-on:` classes (a variant in
 * globals.css) are the "after" state: while a `group` parent is hovered or focused, or inside `data-glyph-on`
 * (a drop zone with a file over it). With reduced motion it rests on the "before". Decoration only: aria-hidden.
 */

const move = "transition-[transform,opacity,width,height,top,left,border-color] duration-500 ease-out";

/** A photo: a frame with a sun and two hills. */
function Photo({ className }: { className?: string }) {
  return (
    <span className={cn("absolute overflow-hidden border border-ink/55 bg-lp-panel", className)}>
      <span className="absolute top-[14%] right-[16%] aspect-square w-[16%] rounded-full bg-lp-mark" />
      <span className="absolute -bottom-[34%] -left-[8%] h-[70%] w-[70%] rotate-45 border border-ink/35 bg-paper" />
      <span className="absolute -right-[18%] -bottom-[44%] h-[70%] w-[62%] rotate-45 border border-ink/35 bg-paper" />
    </span>
  );
}

/** A page with a folded corner and a few lines of text. */
function Sheet({ className, children }: { className?: string; children?: ReactNode }) {
  return (
    <span
      className={cn(
        "absolute border border-ink/55 bg-paper [clip-path:polygon(0_0,72%_0,100%_20%,100%_100%,0_100%)]",
        className,
      )}
    >
      <span className="absolute top-0 right-0 h-[20%] w-[28%] border-b border-l border-ink/40 bg-lp-panel" />
      <span className="absolute inset-x-[16%] top-[34%] grid gap-[3px]">
        <span className="h-px bg-ink/30" />
        <span className="h-px bg-ink/30" />
        <span className="h-px w-2/3 bg-ink/30" />
      </span>
      {children}
    </span>
  );
}

/** Two labels in one spot: `before`, then `after` takes over in the "after" state. */
function Swap({ before, after, className }: { before: string; after: string; className?: string }) {
  return (
    <span className={cn("glyph-label absolute font-mono text-[10px] leading-none whitespace-nowrap", className)}>
      <span className={cn("block text-ink-muted glyph-on:-translate-y-1 glyph-on:opacity-0", move)}>{before}</span>
      <span
        className={cn(
          "absolute inset-0 block translate-y-1 text-ink opacity-0 glyph-on:translate-y-0 glyph-on:opacity-100",
          move,
        )}
      >
        {after}
      </span>
    </span>
  );
}

const label = "bottom-[6%] left-1/2 -translate-x-1/2";

const art: Record<FileToolSlug, ReactNode> = {
  "compress-image": (
    <>
      <Photo className={cn("top-[8%] left-[24%] h-[62%] w-[52%] origin-center glyph-on:scale-[0.6]", move)} />
      <Swap before="4.2 MB" after="196 KB" className={label} />
    </>
  ),
  "resize-image": (
    <>
      <span className="absolute top-[8%] left-[20%] h-[64%] w-[60%] border border-dashed border-ink/35" />
      <Photo className={cn("top-[8%] left-[20%] h-[36%] w-[34%] glyph-on:h-[64%] glyph-on:w-[60%]", move)} />
      <Swap before="800 × 600" after="1600 × 1200" className={label} />
    </>
  ),
  "crop-image": (
    <>
      <Photo className="top-[8%] left-[18%] h-[72%] w-[64%]" />
      <span className="absolute top-[8%] left-[18%] h-[72%] w-[64%] overflow-hidden">
        <span
          className={cn(
            "absolute top-[8%] left-[8%] h-[84%] w-[84%] border border-ink shadow-[0_0_0_200px_rgb(0_0_0/0.3)]",
            "glyph-on:top-[18%] glyph-on:left-[28%] glyph-on:h-[64%] glyph-on:w-[40%]",
            move,
          )}
        />
      </span>
    </>
  ),
  "convert-image": (
    <>
      <Photo className="top-[14%] left-[14%] h-[52%] w-[40%]" />
      <span className="glyph-label absolute top-[34%] left-[60%] font-mono text-[11px] text-ink-muted">→</span>
      <Swap before="JPG" after="PNG" className="top-[36%] left-[72%]" />
      <span className={cn("absolute bottom-[12%] left-[14%] h-px w-[40%] bg-ink/40 glyph-on:w-[72%]", move)} />
    </>
  ),
  "merge-images": (
    <>
      <Photo className={cn("top-[16%] left-[10%] h-[56%] w-[36%] glyph-on:translate-x-[20%]", move)} />
      <Photo className={cn("top-[16%] right-[10%] h-[56%] w-[36%] glyph-on:-translate-x-[20%]", move)} />
    </>
  ),
  "image-to-pdf": (
    <>
      <Sheet className={cn("top-[8%] left-[35%] h-[78%] w-[30%] opacity-0 glyph-on:opacity-100", move)}>
        <span className="glyph-label absolute bottom-[10%] left-[16%] font-mono text-[8px] text-ink">PDF</span>
      </Sheet>
      <Photo
        className={cn(
          "top-[24%] left-[8%] h-[32%] w-[26%] -rotate-6 glyph-on:translate-x-[105%] glyph-on:rotate-0 glyph-on:opacity-0",
          move,
        )}
      />
      <Photo
        className={cn("top-[14%] left-[37%] h-[32%] w-[26%] glyph-on:translate-y-[20%] glyph-on:opacity-0", move)}
      />
      <Photo
        className={cn(
          "top-[24%] right-[8%] h-[32%] w-[26%] rotate-6 glyph-on:-translate-x-[105%] glyph-on:rotate-0 glyph-on:opacity-0",
          move,
        )}
      />
    </>
  ),
  "merge-pdf": (
    <>
      <Sheet
        className={cn(
          "top-[8%] left-[14%] h-[76%] w-[30%] glyph-on:translate-x-[52%] glyph-on:-translate-y-[3%]",
          move,
        )}
      />
      <Sheet
        className={cn(
          "top-[12%] right-[14%] h-[76%] w-[30%] glyph-on:-translate-x-[52%] glyph-on:translate-y-[2%]",
          move,
        )}
      />
    </>
  ),
  "compress-pdf": (
    <>
      <Sheet
        className={cn(
          "top-[6%] left-[35%] h-[70%] w-[30%] origin-top glyph-on:scale-x-[0.8] glyph-on:scale-y-[0.62]",
          move,
        )}
      />
      <Swap before="12 MB" after="1.4 MB" className={label} />
    </>
  ),
};

/** `small`: a thumbnail, without the size labels (too small to read there). */
export function ToolGlyph({
  slug,
  small = false,
  className,
}: {
  slug: FileToolSlug;
  small?: boolean;
  className?: string;
}) {
  return (
    <span aria-hidden className={cn("relative block overflow-hidden", small && "[&_.glyph-label]:hidden", className)}>
      {art[slug]}
    </span>
  );
}
