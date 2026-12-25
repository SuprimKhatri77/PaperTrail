"use client";

import { useEffect, useRef, useState } from "react";

/*
 * A muted clip of the writer, recorded from the real app (scripts/record-writer-clips.ts). It loads only once it
 * comes near the screen, plays while it is on screen and `active`, and pauses otherwise. With reduced motion it is
 * only its poster, the clip's last frame.
 */
export function Clip({
  name,
  label,
  active = true,
  loop = true,
  eager = false,
}: {
  /** The clip's file name in public/product/writer, without its extension. */
  name: string;
  /** What the clip shows, for screen readers. */
  label: string;
  active?: boolean;
  loop?: boolean;
  /** Load at once (the page's first clip). */
  eager?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(eager);
  const [visible, setVisible] = useState(false);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setStill(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const node = video.current;
    if (!node) return;
    const load = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), {
      rootMargin: "600px 0px",
    });
    const seen = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.25 });
    load.observe(node);
    seen.observe(node);
    return () => {
      load.disconnect();
      seen.disconnect();
    };
  }, [still]);

  useEffect(() => {
    const node = video.current;
    if (!node || !near) return;
    if (active && visible) {
      // Start a scene's clip from the top when it comes back.
      if (!loop && node.ended) node.currentTime = 0;
      node.play().catch(() => {
        // Autoplay refused (data saver): the poster stays.
      });
    } else node.pause();
  }, [active, visible, near, loop]);

  useEffect(() => {
    const node = video.current;
    if (node && active) node.currentTime = 0;
  }, [active]);

  const poster = `/product/writer/${name}.webp`;
  if (still) {
    // eslint-disable-next-line @next/next/no-img-element -- a fixed-size poster; next/image adds nothing here
    return <img src={poster} alt={label} className="size-full object-cover object-top" />;
  }
  return (
    <video
      ref={video}
      aria-label={label}
      poster={poster}
      muted
      playsInline
      loop={loop}
      preload="none"
      // Set only once near the screen: setting src starts the download.
      src={near ? `/product/writer/${name}.mp4` : undefined}
      className="size-full object-cover object-top"
    />
  );
}
