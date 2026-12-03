"use client";

import { useEffect } from "react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferredInstallPrompt: InstallPromptEvent | null = null;

export const INSTALL_PROMPT_EVENT = "lasttouch:install-prompt";
export const INSTALLED_EVENT = "lasttouch:installed";

export function getDeferredInstallPrompt(): InstallPromptEvent | null {
  return deferredInstallPrompt;
}

/**
 * Registers the LastTouch service worker and keeps the browser install
 * prompt available for the in-app install button.
 */
export function PwaRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;

    const register = async () => {
      try {
        await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      } catch {
        // A failed registration must never break the app.
      }
    };

    if (process.env.NODE_ENV === "production") {
      void register();
    }

    const onBeforeInstallPrompt = (event: Event) => {
      try {
        event.preventDefault();
        deferredInstallPrompt = event as InstallPromptEvent;
        window.dispatchEvent(new CustomEvent(INSTALL_PROMPT_EVENT));
      } catch {
        // Ignore errors
      }
    };

    const onInstalled = () => {
      try {
        deferredInstallPrompt = null;
        window.dispatchEvent(new CustomEvent(INSTALLED_EVENT));
      } catch {
        // Ignore errors
      }
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  return null;
}
