import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPage, AdminSection, PageTitle, Panel, PanelGrid } from "@/components/admin/page";
import { ButtonSkeleton, Field, PageSkeleton, RowsSkeleton } from "@/components/admin/skeletons";
import { listUserSessions, requireAdmin } from "@/lib/auth/session";
import { describeUserAgent } from "@/lib/user-agent";
import { PasswordForm } from "./password-form";
import { ProfileForm } from "./profile-form";
import { SessionList } from "./session-list";

export const metadata: Metadata = { title: "Account" };

const crumbs = [{ label: "Account" }];
const head = { title: "Account", description: "Your profile, password and the devices you're signed in on." };
const profilePanel = {
  title: "Profile",
  description: "Your name appears in the admin panel. The email is your sign-in and can't be changed here.",
};
const passwordPanel = {
  title: "Password",
  description: "At least 10 characters. Changing it signs out your other devices.",
};
const devicesSection = { title: "Signed-in devices", description: "End any session you don't recognise." };

export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <PageSkeleton crumbs={crumbs} {...head}>
          <PanelGrid>
            <Panel {...profilePanel}>
              <div aria-hidden className="grid gap-6 sm:grid-cols-2">
                <Field field={{ label: "Name" }} filled className="grid content-start gap-1.5" />
                <Field
                  field={{ label: "Email", hint: "Admin access follows the email allowlist." }}
                  filled
                  className="grid content-start gap-1.5"
                />
                <div className="sm:col-span-2">
                  <ButtonSkeleton variant="secondary">Save name</ButtonSkeleton>
                </div>
              </div>
            </Panel>
            <Panel {...passwordPanel}>
              <div aria-hidden className="grid gap-6 sm:grid-cols-2">
                <Field field={{ label: "Current password" }} filled={false} className="sm:col-span-2" />
                <Field
                  field={{ label: "New password", hint: "At least 10 characters." }}
                  filled={false}
                  className="grid content-start gap-1.5"
                />
                <Field field={{ label: "Repeat new password" }} filled={false} className="grid content-start gap-1.5" />
                <div className="sm:col-span-2">
                  <ButtonSkeleton variant="secondary">Change password</ButtonSkeleton>
                </div>
              </div>
            </Panel>
          </PanelGrid>
          <AdminSection {...devicesSection}>
            <RowsSkeleton rows={2} />
          </AdminSection>
        </PageSkeleton>
      }
    >
      <AccountSections />
    </Suspense>
  );
}

async function AccountSections() {
  const { user, session } = await requireAdmin();
  const sessions = await listUserSessions(user.id);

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
    <AdminPage crumbs={crumbs}>
      <PageTitle {...head} />
      <PanelGrid>
        <Panel {...profilePanel}>
          <ProfileForm name={user.name} email={user.email} />
        </Panel>
        <Panel {...passwordPanel}>
          <PasswordForm />
        </Panel>
      </PanelGrid>
      <AdminSection {...devicesSection} count={devices.length}>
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
