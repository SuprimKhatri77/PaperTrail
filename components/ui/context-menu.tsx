"use client";

import { ContextMenu as Menu } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";

import { HoverGlide } from "@/components/ui/hover-glide";
import { cn } from "@/lib/utils";

/*
 * A right-click menu (a long press on touch), looking like the site's other menus: sharp corners, a line around it, a
 * float shadow. Wrap the thing it belongs to in `ContextMenu` with a `ContextMenuTrigger asChild`, then list
 * `ContextMenuItem`s in `ContextMenuContent`. Whatever it offers must also be reachable another way (a button, a key,
 * the "More" menu): a right-click is a shortcut, never the only way.
 */

export const ContextMenu = Menu.Root;
export const ContextMenuTrigger = Menu.Trigger;

export function ContextMenuContent({ className, children, ...props }: ComponentProps<typeof Menu.Content>) {
  return (
    <Menu.Portal>
      <Menu.Content
        collisionPadding={8}
        className={cn("z-50 min-w-48 border border-line bg-surface p-1 shadow-float animate-fade", className)}
        {...props}
      >
        <HoverGlide items='[role^="menuitem"]'>{children}</HoverGlide>
      </Menu.Content>
    </Menu.Portal>
  );
}

export function ContextMenuItem({
  icon,
  shortcut,
  danger = false,
  className,
  children,
  ...props
}: ComponentProps<typeof Menu.Item> & {
  /** A 14px icon before the words. */
  icon?: ReactNode;
  /** The key that does the same, shown at the end, e.g. "P". */
  shortcut?: string;
  /** Deleting: the words and icon are red all the time, so the item reads as destructive before it is pointed at. */
  danger?: boolean;
}) {
  return (
    <Menu.Item
      className={cn(
        "flex cursor-default items-center gap-2.5 px-2.5 py-2 text-[13px] text-ink outline-none data-[disabled]:opacity-40",
        danger && "text-danger",
        className,
      )}
      {...props}
    >
      {icon ? (
        <span aria-hidden className={danger ? "text-danger" : "text-ink-muted"}>
          {icon}
        </span>
      ) : null}
      <span className="flex-1">{children}</span>
      {shortcut ? <span className="font-mono text-[11px] text-ink-muted">{shortcut}</span> : null}
    </Menu.Item>
  );
}

export function ContextMenuSeparator({ className, ...props }: ComponentProps<typeof Menu.Separator>) {
  return <Menu.Separator className={cn("my-1 h-px bg-line", className)} {...props} />;
}
