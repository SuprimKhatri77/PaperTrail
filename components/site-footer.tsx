import { LogoMark } from "@/components/logo";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { site } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-3 text-sm text-ink-muted">
          <LogoMark className="h-4" />
          <span>
            {site.name} · Past papers and notes, sorted for students
          </span>
        </div>
        <ThemeSwitcher className="self-start sm:self-auto" />
      </div>
    </footer>
  );
}
