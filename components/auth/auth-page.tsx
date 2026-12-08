import type { Route } from "next";
import type { ReactNode } from "react";

import { RailLinks, RailSection } from "@/components/site/rail";
import { SitePage } from "@/components/site/page";

const pages = [
  { key: "sign-in", href: "/admin/sign-in", label: "Sign in" },
  { key: "sign-up", href: "/admin/sign-up", label: "Create an account" },
  { key: "forgot-password", href: "/admin/forgot-password", label: "Forgot password" },
] as const;

/**
 * An admin sign-in page inside the public shell: the site navigation, both
 * rails and the footer stay, and the form sits on the hatch in the middle.
 * The right rail links the other account pages.
 */
export function AuthPage({
  crumb,
  current,
  children,
}: {
  crumb: string;
  current?: (typeof pages)[number]["key"];
  children: ReactNode;
}) {
  return (
    <SitePage
      crumbs={[{ label: "Admin" }, { label: crumb }]}
      rail={
        <>
          <RailSection title="Admin access">
            <RailLinks
              links={pages.map((page) => ({
                href: page.href as Route,
                label: page.label,
                current: page.key === current,
              }))}
            />
          </RailSection>
          <RailSection title="Who can sign in">
            <p className="text-[13px] leading-relaxed text-ink-muted">
              Only emails on the admin list. Everyone else can browse, view and download without an account.
            </p>
          </RailSection>
        </>
      }
    >
      <div className="lp-hatch flex flex-1 justify-center px-4 py-10 sm:py-16">{children}</div>
    </SitePage>
  );
}
