"use client";

import { useEffect, useState } from "react";
import { Check, Download, Smartphone } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  getDeferredInstallPrompt,
  INSTALLED_EVENT,
  INSTALL_PROMPT_EVENT,
} from "@/components/pwa/pwa-registrar";

function isStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos() {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

type Phase = "idle" | "installing" | "thanks" | "hidden";

export function InstallAppButton() {
  const t = useTranslations("pwa");
  const [canInstall, setCanInstall] = useState(false);
  const [iosHint, setIosHint] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");

  useEffect(() => {
    try {
      if (isStandalone()) {
        setPhase("hidden");
        return;
      }
      setIosHint(isIos());
      if (getDeferredInstallPrompt()) setCanInstall(true);

      const onPrompt = () => setCanInstall(true);
      const onInstalled = () => setPhase("thanks");

      window.addEventListener(INSTALL_PROMPT_EVENT, onPrompt);
      window.addEventListener(INSTALLED_EVENT, onInstalled);

      const media = window.matchMedia("(display-mode: standalone)");
      const onChange = () => {
        if (isStandalone()) setPhase("hidden");
      };
      media.addEventListener("change", onChange);

      return () => {
        window.removeEventListener(INSTALL_PROMPT_EVENT, onPrompt);
        window.removeEventListener(INSTALLED_EVENT, onInstalled);
        media.removeEventListener("change", onChange);
      };
    } catch {
      setPhase("hidden");
    }
  }, []);

  // Show the "thanks" confirmation briefly, then remove the banner entirely so
  // the content below slides up into its place.
  useEffect(() => {
    if (phase !== "thanks") return;
    const timer = setTimeout(() => setPhase("hidden"), 2600);
    return () => clearTimeout(timer);
  }, [phase]);

  const install = async () => {
    const event = getDeferredInstallPrompt();
    if (!event) return;
    setPhase("installing");
    try {
      await event.prompt();
      const choice = await event.userChoice;
      setPhase(choice.outcome === "accepted" ? "thanks" : "idle");
    } catch {
      setPhase("idle");
    }
  };

  if (phase === "hidden") return null;

  if (phase === "thanks") {
    return (
      <div
        role="status"
        className="install-flip flex w-full items-center justify-center gap-2 rounded-full bg-[#e1f3e2] px-5 py-3 text-sm font-semibold text-[#1d6e2f]"
      >
        <Check className="h-4 w-4" strokeWidth={3} />
        {t("installThanks")}
      </div>
    );
  }

  if (!canInstall && !iosHint) return null;

  if (!canInstall) {
    return (
      <p className="flex w-full items-center gap-2 rounded-full bg-[#f7f9fb] px-5 py-3 text-xs leading-relaxed text-[#45474c]">
        <Smartphone className="h-4 w-4 shrink-0" />
        {t("installIosHint")}
      </p>
    );
  }

  return (
    <button
      type="button"
      onClick={install}
      disabled={phase === "installing"}
      className="mp-solid inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white transition-opacity disabled:opacity-70"
    >
      <Download className="h-4 w-4" />
      {t("installButton")}
    </button>
  );
}
