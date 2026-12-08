import { Corners } from "@/components/landing/frame";
import { AdminPage } from "@/components/admin/page";
import { ArrowLink } from "@/components/ui/arrow-link";

/** A university, program, subject or upload that doesn't exist (any more). */
export default function AdminNotFound() {
  return (
    <AdminPage crumbs={[{ label: "Not found" }]}>
      <div className="lp-hatch flex flex-1 items-start justify-center px-4 py-16 sm:py-24">
        <div className="relative w-full max-w-md border border-line bg-surface px-6 py-7 text-center sm:px-8">
          <Corners />
          <p className="font-mono text-[11px] text-ink-muted">404</p>
          <h1 className="mt-2 text-lg font-medium tracking-[-0.01em] text-ink">Nothing here</h1>
          <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
            It may have been deleted, or the link is wrong. Search the lists to find what you were after.
          </p>
          <div className="mt-6 flex justify-center gap-6">
            <ArrowLink href="/admin" direction="left">
              Overview
            </ArrowLink>
            <ArrowLink href="/admin/resources">Papers and notes</ArrowLink>
          </div>
        </div>
      </div>
    </AdminPage>
  );
}
