import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";

import { AdminPage, PageHeader } from "@/components/admin/page-header";
import { auth } from "@/lib/auth/server";
import { requireAdmin } from "@/lib/auth/session";
import { describeUserAgent } from "@/lib/user-agent";
import { PasswordForm } from "./password-form";
import { ProfileForm } from "./profile-form";
import { SessionList } from "./session-list";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <AdminPage>
      <PageHeader title="Account" description="Your profile, password and signed-in devices." />
      <Suspense fallback={<AccountSkeleton />}>
        <AccountSections />
      </Suspense>
    </AdminPage>
  );
}

async function AccountSections() {
  const { user, session } = await requireAdmin();
  const sessions = await auth.api.listSessions({ headers: await headers() });

  // Only what the list needs; tokens stay on the server.
  const devices = sessions
    .map((item) => ({
      id: item.id,
      device: describeUserAgent(item.userAgent),
      ipAddress: displayIp(item.ipAddress),
      lastActive: new Date(item.updatedAt).toISOString(),
      current: item.id === session.id,
    }))
    .sort((a, b) => Number(b.current) - Number(a.current) || b.lastActive.localeCompare(a.lastActive));

  return (
    <div className="divide-y divide-line rounded-xl border border-line bg-surface-raised shadow-sm animate-fade">
      <Section title="Profile" description="Your name appears in the admin panel.">
        <ProfileForm name={user.name} email={user.email} />
      </Section>
      <Section title="Password" description="Changing it signs out your other devices.">
        <PasswordForm />
      </Section>
      <Section title="Signed-in devices" description="End sessions you do not recognise.">
        <SessionList sessions={devices} />
      </Section>
    </div>
  );
}

function AccountSkeleton() {
  return (
    <div className="divide-y divide-line rounded-xl border border-line bg-surface-raised" aria-hidden>
      {[3, 3, 2].map((rows, index) => (
        <div key={index} className="grid gap-4 px-5 py-6 sm:px-6 md:grid-cols-[220px_1fr] md:gap-10">
          <div className="grid content-start gap-2">
            <span className="skeleton h-4 w-24" />
            <span className="skeleton h-3.5 w-40" />
          </div>
          <div className="grid max-w-md gap-4">
            {Array.from({ length: rows }, (_, row) => (
              <span key={row} className="skeleton h-10" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-4 px-5 py-6 sm:px-6 md:grid-cols-[220px_1fr] md:gap-10">
      <div>
        <h2 className="text-[15px] font-medium">{title}</h2>
        <p className="mt-1 text-sm text-ink-soft">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** Loopback addresses read better as "localhost" (e.g. 0000:…:0000 or ::1). */
function displayIp(ip: string | null | undefined) {
  if (!ip) return null;
  if (ip === "127.0.0.1" || /^[0:]+1?$/.test(ip)) return "localhost";
  return ip;
}
