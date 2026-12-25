"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";

/*
 * Cloudflare Turnstile's widget (lib/turnstile.ts checks its tokens). Most
 * people see a tick and nothing to solve. A token is good for one upload, so
 * the form bumps `round` after each, which asks for a new one.
 */

/** The widget's public key; without it (and the server's secret) there's no captcha. */
export const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined;

type TurnstileApi = {
  render(element: HTMLElement, options: Record<string, unknown>): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | null = null;

/** Loads Cloudflare's script once, for explicit rendering. */
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("no turnstile")));
    script.onerror = () => {
      loading = null;
      reject(new Error("no turnstile"));
    };
    document.head.append(script);
  });
  return loading;
}

export function Turnstile({
  siteKey,
  action,
  round,
  onToken,
}: {
  siteKey: string;
  /** Shown in Cloudflare's dashboard, to tell the site's checks apart. */
  action: string;
  /** Change it after a token is used, for a new one. */
  round: number;
  onToken: (token: string | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const [failed, setFailed] = useState(false);
  const tokenChanged = useEffectEvent(onToken);

  useEffect(() => {
    let cancelled = false;
    loadTurnstile().then(
      (api) => {
        if (cancelled || !box.current) return;
        widget.current = api.render(box.current, {
          sitekey: siteKey,
          action,
          size: "flexible",
          theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
          "refresh-expired": "auto",
          callback: (token: string) => {
            setFailed(false);
            tokenChanged(token);
          },
          "expired-callback": () => tokenChanged(null),
          "error-callback": () => tokenChanged(null),
        });
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [siteKey, action]);

  useEffect(() => {
    if (!round || !widget.current) return;
    tokenChanged(null);
    window.turnstile?.reset(widget.current);
  }, [round]);

  return (
    <div className="grid gap-2">
      <div ref={box} className="min-h-[65px] max-w-[400px]" />
      {failed ? (
        <p role="alert" className="text-xs text-danger">
          The check didn&rsquo;t load. If a blocker is on for this site, turn it off, then reload the page.
        </p>
      ) : null}
    </div>
  );
}
