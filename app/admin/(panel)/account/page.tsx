import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";

import { AdminPage, AdminPageSkeleton, AdminSection, FormSkeleton, PageTitle, Panel, PanelGrid } from "@/components/admin/page";
import { auth } from "@/lib/auth/server";
import { requireAdmin } from "@/lib/auth/session";
import { describeUserAgent } from "@/lib/user-agent";
import { PasswordForm } from "./password-form";
import { ProfileForm } from "./profile-form";
import { SessionList } from "./session-list";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <AdminPageSkeleton>
          <FormSkeleton fields={4} />
        </AdminPageSkeleton>
      }
    >
      <AccountSections />
    </Suspense>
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
    <AdminPage crumbs={[{ label: "Account" }]}>
      <PageTitle title="Account" description="Your profile, password and the devices you're signed in on." />
      <PanelGrid>
        <Panel title="Profile" description="Your name appears in the admin panel. The email is your sign-in and can't be changed here.">
          <ProfileForm name={user.name} email={user.email} />
        </Panel>
        <Panel title="Password" description="At least 10 characters. Changing it signs out your other devices.">
          <PasswordForm />
        </Panel>
      </PanelGrid>
      <AdminSection title="Signed-in devices" count={devices.length} description="End any session you don't recognise.">
        <SessionList sessions={devices} />
      </AdminSection>
    </AdminPage>
  );
}

/** Loopback addresses read better as "localhost" (e.g. 0000:…:0000 or ::1). */
function displayIp(ip: string | null | undefined) {
  if (!ip) return null;
  if (ip === "127.0.0.1" || /^[0:]+1?$/.test(ip)) return "localhost";
  return ip;
}
