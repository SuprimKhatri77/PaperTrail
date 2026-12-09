import type { Route } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { Corners } from "@/components/landing/frame";
import { safeAdminPath } from "@/lib/auth/redirect";
import { getAdminSession } from "@/lib/auth/session";

/**
 * For the signed-out pages (sign in, sign up, forgot password): an admin who
 * is already signed in goes straight to the panel, or to ?next. Someone
 * signed in without admin access stays, so they can switch accounts (and
 * requireAdmin sends them here, so redirecting them would loop). Reads the
 * session, so render it inside Suspense with <AuthCardSkeleton />.
 */
export async function SignedOutOnly({
  searchParams,
  children,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
  children: ReactNode;
}) {
  if (await getAdminSession()) {
    const next = (await searchParams)?.next;
    redirect(safeAdminPath(typeof next === "string" ? next : null) as Route);
  }
  return children;
}

/** The auth card's outline while the session is checked. */
export function AuthCardSkeleton() {
  return (
    <div className="w-full max-w-[420px]" aria-busy>
      <div className="relative border border-line bg-surface px-6 py-7 sm:px-8 sm:py-8">
        <Corners />
        <span className="skeleton block h-2.5 w-10" />
        <span className="skeleton mt-3 block h-5 w-56" />
        <span className="skeleton mt-3 block h-3 w-72 max-w-full" />
        <div className="mt-9 grid gap-7">
          <span className="skeleton block h-9 w-full" />
          <span className="skeleton block h-9 w-full" />
          <span className="skeleton block h-9 w-full" />
        </div>
      </div>
    </div>
  );
}
