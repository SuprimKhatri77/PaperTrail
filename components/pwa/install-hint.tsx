"use client";

import { Export, PlusSquare, X } from "@phosphor-icons/react";
import { useEffect, useState, useSyncExternalStore } from "react";

import { Corners } from "@/components/landing/frame";
import { LogoMark } from "@/components/logo";
import { buttonClasses } from "@/components/ui/button";
import { INSTALL_HINT_DISMISSED_KEY, installPlatform, type InstallPlatform } from "@/lib/pwa/install";
import { cn } from "@/lib/utils";

/** Chromium's install prompt event (not in the DOM typings). */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

// Caught as soon as this module loads, not when the hint mounts: Chrome may
// send it before React has hydrated, and only once per page load.
let installPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    // Our hint instead of Chrome's mini bar, and only on phones.
    event.preventDefault();
    installPrompt = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    notify();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function installed() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function dismissed() {
  try {
    return localStorage.getItem(INSTALL_HINT_DISMISSED_KEY) !== null;
  } catch {
    return false;
  }
}

/** How long a visitor reads before the hint slides in. */
const DELAY_MS = 2500;

/**
 * A small "install the app" note at the bottom of a phone's screen. Android
 * (Chromium) gets a button for the browser's install prompt; iPhone and iPad
 * get the Share → Add to Home Screen steps, since iOS has no prompt. Never on
 * desktops, once installed, or after it was dismissed (remembered).
 */
export function InstallHint() {
  const prompt = useSyncExternalStore(
    subscribe,
    () => installPrompt,
    () => null,
  );
  const [platform, setPlatform] = useState<InstallPlatform | null>(null);
  const [open, setOpen] = useState(false);
  // Dismissed and slid out.
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (installed() || dismissed()) return;
    const found = installPlatform(navigator.userAgent, navigator.maxTouchPoints);
    if (!found) return;
    const timer = setTimeout(() => setPlatform(found), DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  // Android waits for the browser to say the site can be installed.
  const ready = platform === "ios" || (platform === "android" && prompt !== null);
  useEffect(() => {
    if (!ready) return;
    const frame = requestAnimationFrame(() => setOpen(true));
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  if (!ready || gone) return null;

  function close() {
    try {
      localStorage.setItem(INSTALL_HINT_DISMISSED_KEY, String(Date.now()));
    } catch {
      // Storage blocked: it hides for this page view only.
    }
    setOpen(false);
    // Without motion there is no transition to wait for.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setGone(true);
  }

  async function install() {
    if (!prompt) return;
    await prompt.prompt();
    // Installed or declined in the browser's own dialog, the hint has done its
    // job either way (and a prompt works only once).
    await prompt.userChoice;
    close();
    installPrompt = null;
    notify();
  }

  return (
    <aside
      aria-label="Install the app"
      // The WhatsApp button moves up while this is on screen (components/site/whatsapp-button.tsx).
      data-install-hint={open ? "" : undefined}
      onTransitionEnd={(event) => {
        if (!open && event.target === event.currentTarget) setGone(true);
      }}
      className={cn(
        "fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 border border-lp-line-strong bg-lp-panel p-3 pr-10 text-ink shadow-lg sm:hidden",
        "transition-[translate,opacity] duration-300 ease-out motion-reduce:transition-none",
        open ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0",
      )}
    >
      <Corners />
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center bg-ink text-lp-panel">
          <LogoMark className="h-5" />
        </span>
        <div className="min-w-0">
          <p className="text-[13px] font-medium">Herne hora, one tap away</p>
          <p className="mt-0.5 text-xs text-ink-muted">
            On your home screen it opens like an app, and the papers you opened stay readable when the data runs out.
          </p>
          {platform === "android" ? (
            <button type="button" onClick={install} className={buttonClasses({ size: "sm", className: "mt-2.5" })}>
              Install the app
            </button>
          ) : (
            <p className="mt-2 text-xs text-ink">
              Tap{" "}
              <span className="font-medium whitespace-nowrap">
                <Export size={15} aria-hidden className="mb-0.5 inline" /> Share
              </span>
              , then{" "}
              <span className="font-medium whitespace-nowrap">
                <PlusSquare size={15} aria-hidden className="mb-0.5 inline" /> Add to Home Screen
              </span>
              .
            </p>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={close}
        aria-label="Dismiss"
        className="absolute top-1.5 right-1.5 grid size-8 place-items-center text-ink-muted transition-colors hover:text-ink"
      >
        <X size={16} aria-hidden />
      </button>
    </aside>
  );
}
