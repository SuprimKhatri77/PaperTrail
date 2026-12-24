"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

/*
 * The defense slides preview sits far down the landing, and the slide
 * renderer brings the slide model (with zod and the university list) along.
 * So it loads when it gets near the screen; until then a box of the same
 * shape holds its place.
 */
const loadDeck = () => import("./slides-preview-deck");
const Deck = dynamic(() => loadDeck().then((module) => module.SlidesPreviewDeck), {
  ssr: false,
  loading: () => <Placeholder />,
});

function Placeholder() {
  return (
    <div aria-hidden className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_13rem] lg:gap-6">
      <div className="grid gap-3">
        <div className="aspect-video w-full border border-line bg-sunken" />
        <div className="h-6" />
      </div>
      <div />
    </div>
  );
}

export function SlidesPreview() {
  const [near, setNear] = useState(false);
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return near ? (
    <Deck />
  ) : (
    <div ref={host}>
      <Placeholder />
    </div>
  );
}
