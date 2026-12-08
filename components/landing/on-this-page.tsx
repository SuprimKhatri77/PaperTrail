"use client";

import { useEffect, useState } from "react";

import { HoverGlide } from "@/components/ui/hover-glide";
import { cn } from "@/lib/utils";

/** "On this page" with the section in view marked, as in langfuse.com's right rail. */
export function OnThisPage({ sections }: { sections: { id: string; label: string }[] }) {
  const [active, setActive] = useState(sections[0]?.id ?? "");

  useEffect(() => {
    // The active section is the last one whose top has passed the upper third of the screen.
    function update() {
      const line = window.innerHeight / 3;
      let current = sections[0]?.id ?? "";
      for (const { id } of sections) {
        const element = document.getElementById(id);
        if (element && element.getBoundingClientRect().top <= line) current = id;
      }
      setActive(current);
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [sections]);

  return (
    <nav aria-label="On this page">
      <p className="mb-3 text-[13px] font-medium text-ink">On this page</p>
      <HoverGlide items="a[href]">
        <ul className="border-l border-lp-line">
          {sections.map(({ id, label }) => (
            <li key={id}>
              <a
                href={`#${id}`}
                aria-current={active === id ? "location" : undefined}
                className={cn(
                  "-ml-px block border-l py-1.5 pl-3 text-[13px] transition-[color,border-color] duration-200",
                  active === id ? "border-ink text-ink" : "border-transparent text-ink-muted hover:text-ink",
                )}
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      </HoverGlide>
    </nav>
  );
}
