"use client";

import { createContext, useContext, type ReactNode } from "react";

/*
 * The tools take the whole window while you edit, but their first steps (the
 * start questions, the list of saved presentations, the "write the report
 * first" note) are ordinary pages: there the site's top bar and footer show,
 * so the rest of the site is a click away. The workspace layout hands the two
 * in (they are server components); a start step wraps itself in <ToolFrame>.
 */
const Slots = createContext<{ nav: ReactNode; footer: ReactNode } | null>(null);
const Framed = createContext(false);

export function ToolFrameProvider({
  nav,
  footer,
  children,
}: {
  nav: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}) {
  return <Slots.Provider value={{ nav, footer }}>{children}</Slots.Provider>;
}

/** True inside <ToolFrame>: the tool's own bar drops its logo, since the site's bar above has one. */
export function useFramed() {
  return useContext(Framed);
}

/** The site's top bar, the step, then the footer, scrolling as one page. */
export function ToolFrame({ children }: { children: ReactNode }) {
  const slots = useContext(Slots);
  if (!slots) return children;
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-lp-bg">
      {slots.nav}
      {/* At least a screen tall below the site's bar, so a short step (the "write the report first" note) still
          centres and the footer stays below the fold. */}
      <div className="flex min-h-[calc(100dvh-3.5rem)] shrink-0 flex-col">
        <Framed.Provider value={true}>{children}</Framed.Provider>
      </div>
      {slots.footer}
    </div>
  );
}
