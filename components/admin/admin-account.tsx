import { getSession } from "@/lib/auth/session";
import { UserMenu } from "./user-menu";

/** Signed-in admin in the sidebar. Reads the session, so render it inside Suspense. */
export async function AdminAccount({ compact = false }: { compact?: boolean }) {
  const session = await getSession();
  if (!session) return null;
  return <UserMenu name={session.user.name} email={session.user.email} compact={compact} />;
}

export function AdminAccountSkeleton() {
  return (
    <div className="flex items-center gap-2.5 px-2 py-2">
      <span className="skeleton size-8 rounded-full" />
      <span className="grid flex-1 gap-1.5">
        <span className="skeleton h-3 w-24" />
        <span className="skeleton h-2.5 w-32" />
      </span>
    </div>
  );
}
