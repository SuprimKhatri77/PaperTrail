"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import { Clip } from "@/components/product/clip";
import { Laptop } from "@/components/product/laptop";
import { cn } from "@/lib/utils";

export type Scene = { clip: string; label: string; title: string; text: string };

/** The hero's laptop: an empty stand-in on wide screens, where the scenes' laptop starts its flight. */
export const heroLaptopId = "hero-laptop";
const navHeight = 56;

/*
 * The writer, one thing at a time. On wide screens one laptop starts in the hero, flies down beside the captions as
 * the page scrolls (and back up), then stays in view while its screen changes to the caption in the middle of the
 * window. On a phone, and with reduced motion, nothing flies: each caption has its own laptop under it.
 */
export function WriterScenes({ hero, scenes, intro }: { hero: Scene; scenes: Scene[]; intro?: ReactNode }) {
  const [active, setActive] = useState(0);
  const [inHero, setInHero] = useState(true);
  const steps = useRef<(HTMLElement | null)[]>([]);
  const column = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const mover = useRef<HTMLDivElement>(null);

  // The flight: from the hero's empty laptop (#hero-laptop) to its place beside the captions, following the scroll
  // both ways. Only transforms change, once a frame. Off with reduced motion and below lg (the hero has its own).
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference) and (min-width: 1024px)");
    let frameId = 0;
    const place = () => {
      frameId = 0;
      const node = mover.current;
      const target = document.getElementById(heroLaptopId);
      if (!node || !frame.current || !column.current || !target) return;
      if (!motion.matches) {
        node.style.transform = "";
        setInHero(false);
        return;
      }
      // Done once the column sticks under the navigation.
      const end = window.scrollY + column.current.getBoundingClientRect().top - navHeight;
      const progress = end > 0 ? Math.min(Math.max(window.scrollY / end, 0), 1) : 1;
      // It shrinks and slides right first (ease-out), clearing the heading, then settles down (ease-in-out).
      const early = 1 - (1 - progress) ** 3;
      const settle = progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
      const from = target.getBoundingClientRect();
      const to = frame.current.getBoundingClientRect();
      const scale = from.width / to.width + (1 - from.width / to.width) * early;
      const x = (from.left - to.left) * (1 - early);
      const y = (from.top - to.top) * (1 - settle);
      node.style.transform = progress >= 1 ? "" : `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
      setInHero(progress < 0.55);
    };
    const schedule = () => {
      if (!frameId) frameId = requestAnimationFrame(place);
    };
    place();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    motion.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      motion.removeEventListener("change", schedule);
    };
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.step));
        }
      },
      // The caption crossing the window's middle band is the one shown.
      { rootMargin: "-45% 0px -45% 0px" },
    );
    for (const step of steps.current) if (step) observer.observe(step);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="grid gap-x-12 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)]">
      <div>
        {/* The heading sits in this column, so the laptop's flight to the other one crosses nothing. */}
        {intro}
        <ol>
          {scenes.map((scene, index) => (
            <li
              key={scene.clip}
              ref={(node) => {
                steps.current[index] = node;
              }}
              data-step={index}
              className="flex flex-col justify-center py-10 lg:min-h-[78vh] lg:py-0"
            >
              <div
                className={cn(
                  "border-l-2 pl-5 transition-[border-color,opacity] duration-500 ease-out",
                  index === active ? "border-ink lg:opacity-100" : "border-lp-line lg:opacity-40",
                )}
              >
                <span className="font-mono text-[11px] text-ink-muted">{String(index + 1).padStart(2, "0")}</span>
                <h3 className="mt-2 text-[1.5rem] leading-[1.2] font-medium tracking-[-0.02em] text-balance text-ink sm:text-[1.75rem]">
                  {scene.title}
                </h3>
                <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ink-soft">{scene.text}</p>
              </div>
              <Laptop className="mt-8 lg:hidden">
                <Clip name={scene.clip} label={scene.label} />
              </Laptop>
            </li>
          ))}
        </ol>
      </div>
      <div ref={column} className="hidden lg:block">
        <div className="sticky top-14 z-10 flex h-[calc(100dvh-3.5rem)] items-center">
          <div ref={frame} className="w-full">
            <div ref={mover} className="origin-top-left will-change-transform">
              <Laptop className="w-full">
                {[hero, ...scenes].map((scene, index) => {
                  const shown = index === 0 ? inHero : !inHero && index - 1 === active;
                  return (
                    <div
                      key={scene.clip}
                      aria-hidden={!shown}
                      className={cn(
                        "absolute inset-0 transition-opacity duration-500 ease-out",
                        shown ? "opacity-100" : "opacity-0",
                      )}
                    >
                      <Clip name={scene.clip} label={scene.label} active={shown} eager={index === 0} />
                    </div>
                  );
                })}
              </Laptop>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
