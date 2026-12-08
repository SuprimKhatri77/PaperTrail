"use client";

import { Desktop } from "@phosphor-icons/react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { revokeOtherSessions, revokeSession } from "./actions";

type Device = {
  id: string;
  device: string;
  ipAddress: string | null;
  lastActive: string;
  current: boolean;
};

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function lastActiveLabel(iso: string) {
  const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relative.format(hours, "hour");
  return relative.format(Math.round(hours / 24), "day");
}

async function unwrap(result: Awaited<ReturnType<typeof revokeSession>>) {
  if (!result.ok) throw new Error(result.error);
}

export function SessionList({ sessions }: { sessions: Device[] }) {
  const revokeOne = useMutation({
    mutationFn: async (id: string) => unwrap(await revokeSession(id)),
    onSuccess: () => toast.success("Device signed out"),
    onError: (error) => toast.error(error.message),
  });
  const revokeOthers = useMutation({
    mutationFn: async () => unwrap(await revokeOtherSessions()),
    onSuccess: () => toast.success("Signed out of all other devices"),
    onError: (error) => toast.error(error.message),
  });

  const others = sessions.filter((session) => !session.current).length;

  return (
    <div className="grid gap-4">
      <ul className="divide-y divide-line rounded-lg border border-line">
        {sessions.map((session) => (
          <li key={session.id} className="flex items-center gap-3 px-4 py-3">
            <Desktop size={18} className="shrink-0 text-ink-muted" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm font-medium text-ink">
                {session.device}
                {session.current ? (
                  <span className="rounded-xs bg-highlight-soft px-1.5 py-0.5 text-[11px] font-medium text-ink">
                    This device
                  </span>
                ) : null}
              </p>
              <p className="mt-0.5 truncate font-mono text-xs text-ink-muted" suppressHydrationWarning>
                {[session.ipAddress, `active ${lastActiveLabel(session.lastActive)}`]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            {session.current ? null : (
              <Button
                size="sm"
                variant="ghost"
                pending={revokeOne.isPending && revokeOne.variables === session.id}
                onClick={() => revokeOne.mutate(session.id)}
              >
                Sign out
              </Button>
            )}
          </li>
        ))}
      </ul>
      {others > 0 ? (
        <div>
          <Button variant="secondary" pending={revokeOthers.isPending} onClick={() => revokeOthers.mutate()}>
            Sign out of {others === 1 ? "the other device" : `all ${others} other devices`}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
