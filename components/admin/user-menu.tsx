"use client";

import { CaretUpDown, SignOut, UserCircle } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { useTransition } from "react";
import { toast } from "sonner";

import { authClient } from "@/lib/auth/client";
import { HoverGlide } from "@/components/ui/hover-glide";

export function UserMenu({
  name,
  email,
  compact = false,
}: {
  name: string;
  email: string;
  /** Avatar only, for the mobile top bar. */
  compact?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function signOut() {
    startTransition(async () => {
      const { error } = await authClient.signOut();
      if (error) {
        toast.error("Could not sign out. Try again.");
        return;
      }
      router.replace("/admin/sign-in");
      router.refresh();
    });
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={compact ? `Account menu for ${name}` : undefined}
        className={
          compact
            ? "flex rounded-full transition-opacity hover:opacity-85"
            : "flex w-full items-center gap-2.5 px-2 py-2 text-left transition-colors hover:bg-sunken data-[state=open]:bg-sunken"
        }
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-ink text-[11px] font-medium text-ink-inverse">
          {initials(name)}
        </span>
        {compact ? null : (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium text-ink">{name}</span>
              <span className="block truncate text-[11px] text-ink-muted">{email}</span>
            </span>
            <CaretUpDown size={14} className="shrink-0 text-ink-muted" aria-hidden />
          </>
        )}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side={compact ? "bottom" : "top"}
          align={compact ? "end" : "start"}
          sideOffset={6}
          className="z-50 w-[var(--radix-dropdown-menu-trigger-width)] min-w-56 border border-line bg-surface p-1 shadow-float animate-fade"
        >
          <HoverGlide items='[role^="menuitem"]'>
            {compact ? (
              <div className="px-2.5 py-2">
                <p className="truncate text-sm font-medium text-ink">{name}</p>
                <p className="truncate text-xs text-ink-muted">{email}</p>
              </div>
            ) : null}
            {compact ? <DropdownMenu.Separator className="my-1 h-px bg-line" /> : null}
            <DropdownMenu.Item asChild>
              <Link
                href="/admin/account"
                className="flex h-9 items-center gap-2.5 px-2.5 text-[13px] text-ink outline-none"
              >
                <UserCircle size={16} className="text-ink-muted" aria-hidden />
                Account settings
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Separator className="my-1 h-px bg-line" />
            <DropdownMenu.Item
              disabled={pending}
              onSelect={(event) => {
                event.preventDefault();
                signOut();
              }}
              className="flex h-9 cursor-default items-center gap-2.5 px-2.5 text-[13px] text-ink outline-none data-[disabled]:opacity-50"
            >
              <SignOut size={16} className="text-ink-muted" aria-hidden />
              {pending ? "Signing out…" : "Sign out"}
            </DropdownMenu.Item>
          </HoverGlide>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}
