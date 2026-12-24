import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";

/* The site's fonts, shared by the root layout and the global error page (which renders its own document). */

const sans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const mono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

/** The CSS variables the theme reads (globals.css), for <html>'s className. */
export const fontVariables = `${sans.variable} ${mono.variable}`;
