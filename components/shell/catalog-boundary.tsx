"use client";

import { ArrowClockwise } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { Component, type ReactNode, startTransition } from "react";

import { reportError } from "@/lib/report-error";

/**
 * Keeps a failing catalog tree in the sidebar from taking the whole page down: the rail is part of the site's
 * layout, so without this a throw there skips every page's error boundary and lands on the global error page.
 * The tree is replaced by a small row with a retry.
 */
export function CatalogBoundary({ children }: { children: ReactNode }) {
  const router = useRouter();
  return <Boundary onRetry={() => startTransition(() => router.refresh())}>{children}</Boundary>;
}

class Boundary extends Component<{ children: ReactNode; onRetry: () => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
    reportError(error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex items-center justify-between gap-2 px-2 py-1.5 text-[13px] text-ink-soft">
        <span>Couldn&apos;t load the library.</span>
        <button
          type="button"
          onClick={() => {
            this.setState({ failed: false });
            this.props.onRetry();
          }}
          className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted underline decoration-dotted underline-offset-4 hover:text-ink"
        >
          <ArrowClockwise size={12} aria-hidden />
          Retry
        </button>
      </div>
    );
  }
}
