import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import Script from "next/script";

import { ServiceWorker } from "@/components/pwa/service-worker";
import { siteOpenGraph } from "@/components/site/page-meta";
import { site } from "@/lib/site";
import { themeScript } from "@/lib/theme";
import { Providers } from "./providers";
import "./globals.css";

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

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.name} · Past papers and notes`,
    template: `%s · ${site.name}`,
  },
  description: site.description,
  applicationName: site.name,
  openGraph: { ...siteOpenGraph, url: "/" },
  twitter: { card: "summary_large_image" },
};

/** Umami Cloud's site id; unset (locally, in tests and CI) there's no tracking at all. */
const umamiWebsiteId = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID;

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0f0f0f" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${sans.variable} ${mono.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-full flex-col">
        <Providers>{children}</Providers>
        <ServiceWorker />
        {umamiWebsiteId ? (
          // Cookieless page views. data-domains: only the live site counts, not Vercel's preview deploys.
          <Script
            src="https://cloud.umami.is/script.js"
            data-website-id={umamiWebsiteId}
            data-domains={new URL(site.url).hostname}
          />
        ) : null}
        {/* Vercel Web Analytics: cookieless page views, only where Vercel serves /_vercel/insights (its deploys). */}
        <Analytics />
      </body>
    </html>
  );
}
