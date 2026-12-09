import type { MetadataRoute } from "next";

import { site } from "@/lib/site";

/** Name and icons for "Add to Home Screen" and installed tabs. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${site.name} · Past papers and notes`,
    short_name: site.name,
    description: site.description,
    start_url: "/",
    display: "standalone",
    background_color: "#0c0c0b",
    theme_color: "#0c0c0b",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
