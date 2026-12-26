import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminPage, PageTitle, SettingsRow } from "@/components/admin/page";
import { ButtonSkeleton, Field, PageSkeleton, RowsSkeleton } from "@/components/admin/skeletons";
import { and, eq } from "drizzle-orm";

import { listUserSessions, requireAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { twoFactor } from "@/lib/db/schema";
import { describeUserAgent } from "@/lib/user-agent";
import { PasswordForm } from "./password-form";
import { ProfileForm } from "./profile-form";
import { SessionList } from "./session-list";
import { TwoFactorSection } from "./two-factor-section";

export const metadata: Metadata = { title: "Account" };

const crumbs = [{ label: "Account" }];
const head = {
  title: "Account",
  description: "Your profile, password, two-step sign-in and the devices you're signed in on.",
};
const profileRow = { id: "profile", title: "Profile", description: "Your name, as the admin panel shows it." };
const passwordRow = {
  id: "password",
  title: "Password",
  description: "At least 10 characters. Changing it signs out your other devices.",
};
const twoFactorRow = {
  id: "two-step",
  title: "Two-step sign-in",
  description: "After your password, a code from your email or an authenticator app. Always on for admins.",
};
const devicesRow = { id: "devices", title: "Signed-in devices", description: "End any session you don't recognise." };

export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <PageSkeleton crumbs={crumbs} {...head}>
          <SettingsRow {...profileRow}>
            <div aria-hidden className="grid gap-4">
              <div className="flex items-end gap-3">
                <Field field={{ label: "Name" }} filled className="grid min-w-0 flex-1 content-start gap-1.5" />
                <ButtonSkeleton variant="secondary">Save</ButtonSkeleton>
              </div>
              <span className="skeleton block h-3 w-56" />
            </div>
          </SettingsRow>
          <SettingsRow {...passwordRow}>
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
          </SettingsRow>
          <SettingsRow {...twoFactorRow}>
            <RowsSkeleton rows={2} />
          </SettingsRow>
          <SettingsRow {...devicesRow}>
            <RowsSkeleton rows={2} />
          </SettingsRow>
        </PageSkeleton>
      }
    >
      <AccountSections />
    </Suspense>
  );
}

async function AccountSections() {
  const { user, session } = await requireAdmin();
  const [sessions, app] = await Promise.all([
    listUserSessions(user.id),
    db
      .select({ id: twoFactor.id })
      .from(twoFactor)
      .where(and(eq(twoFactor.userId, user.id), eq(twoFactor.verified, true)))
      .limit(1),
  ]);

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
      <SettingsRow {...profileRow}>
        <ProfileForm name={user.name} email={user.email} />
      </SettingsRow>
      <SettingsRow {...passwordRow}>
        <PasswordForm />
      </SettingsRow>
      <SettingsRow {...twoFactorRow}>
        <TwoFactorSection email={user.email} hasApp={app.length > 0} />
      </SettingsRow>
      <SettingsRow {...devicesRow} count={devices.length}>
        <SessionList sessions={devices} />
      </SettingsRow>
    </AdminPage>
  );
}

/** Loopback addresses read better as "localhost" (e.g. 0000:…:0000 or ::1). */
function displayIp(ip: string | null | undefined) {
  if (!ip) return null;
  if (ip === "127.0.0.1" || /^[0:]+1?$/.test(ip)) return "localhost";
  return ip;
}
