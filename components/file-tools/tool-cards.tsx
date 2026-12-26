import { ArrowRight, SquaresFour } from "@phosphor-icons/react/ssr";
import type { Route } from "next";
import Link from "next/link";

import { Mono } from "@/components/landing/frame";
import { ToolGlyph } from "@/components/file-tools/tool-glyph";
import { HoverGlide } from "@/components/ui/hover-glide";
import { fileToolHref, fileTools, fileToolsHref, type FileToolSlug } from "@/lib/file-tools/catalog";
import { cn } from "@/lib/utils";

/*
 * The file tools as links. `ToolTiles`, for the showcase: framed tiles, each with its drawing (tool-glyph.tsx)
 * that plays on hover. The first tile widens to fill the row, so an odd count never leaves a hole.
 * `ToolList`, under a tool: compact rows of the other tools plus "All free tools", filling an even grid.
 */

export function ToolTiles({ only }: { only: FileToolSlug[] }) {
  const tools = fileTools.filter((tool) => only.includes(tool.slug));
  const count = tools.length;
  return (
    <ul className="grid grid-cols-1 border-t border-l border-lp-line bg-lp-panel sm:grid-cols-2 lg:grid-cols-3">
      {tools.map((tool, index) => {
        const wide = index === 0 && (count % 2 === 1 || count % 3 === 2);
        return (
          <li
            key={tool.slug}
            className={cn(
              "border-r border-b border-lp-line",
              wide && count % 2 === 1 && "sm:col-span-2",
              wide && (count % 3 === 2 ? "lg:col-span-2" : "lg:col-span-1"),
            )}
          >
            <Link
              href={fileToolHref(tool.slug) as Route}
              className="group flex h-full flex-col outline-none focus-visible:bg-paper"
            >
              <span className="lp-hatch relative block border-b border-lp-line">
                <ToolGlyph slug={tool.slug} className={cn("mx-auto h-32", wide ? "w-56" : "w-44")} />
              </span>
              <span className="flex flex-1 flex-col gap-1.5 p-5">
                <span className="flex items-center justify-between gap-3">
                  <span className="text-[15.5px] font-medium text-ink">{tool.name}</span>
                  <ArrowRight
                    size={14}
                    aria-hidden
                    className="shrink-0 text-ink-muted transition-transform duration-200 ease-out group-hover:translate-x-1 group-hover:text-ink"
                  />
                </span>
                <span className="max-w-md text-[13.5px] leading-relaxed text-ink-soft">{tool.summary}</span>
                <Mono className="mt-auto pt-3">{tool.io}</Mono>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function ToolList({ except }: { except?: FileToolSlug }) {
  const tools = fileTools.filter((tool) => tool.slug !== except);
  return (
    <HoverGlide items="a[href]">
      <ul className="grid grid-cols-1 border-t border-l border-lp-line bg-lp-panel sm:grid-cols-2 lg:grid-cols-4">
        {tools.map((tool) => (
          <li key={tool.slug} className="border-r border-b border-lp-line">
            <Link href={fileToolHref(tool.slug) as Route} className="group flex items-center gap-3 p-3 pr-4">
              <ToolGlyph slug={tool.slug} small className="h-12 w-16 shrink-0 border border-lp-line bg-paper" />
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-medium text-ink">{tool.name}</span>
                <Mono className="block truncate">{tool.io}</Mono>
              </span>
            </Link>
          </li>
        ))}
        {tools.length % 2 === 1 ? (
          <li className="border-r border-b border-lp-line">
            <Link href={fileToolsHref as Route} className="group flex items-center gap-3 p-3 pr-4">
              <span className="grid h-12 w-16 shrink-0 place-items-center border border-dashed border-lp-line text-ink-muted transition-colors group-hover:text-ink">
                <SquaresFour size={18} aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-[14px] font-medium text-ink">
                  All free tools
                  <ArrowRight
                    size={12}
                    aria-hidden
                    className="transition-transform duration-200 group-hover:translate-x-0.5"
                  />
                </span>
                <Mono className="block">on one page</Mono>
              </span>
            </Link>
          </li>
        ) : null}
      </ul>
    </HoverGlide>
  );
}
