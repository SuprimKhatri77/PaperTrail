import { Analytics } from "@vercel/analytics/next";
import type { Metadata } from "next";
import Script from "next/script";

import { ServiceWorker } from "@/components/pwa/service-worker";
import { siteOpenGraph } from "@/components/site/page-meta";
import { fontVariables } from "@/lib/fonts";
import { site } from "@/lib/site";
import { preferencesScript } from "@/lib/preferences";
import { Providers } from "./providers";
import "./globals.css";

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

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${fontVariables} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: preferencesScript }} />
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
