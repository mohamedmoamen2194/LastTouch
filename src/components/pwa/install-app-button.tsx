"use client";

import { useEffect, useState } from "react";
import { Download, Smartphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { getDeferredInstallPrompt, INSTALLED_EVENT, INSTALL_PROMPT_EVENT } from "@/components/pwa/pwa-registrar";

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

export function InstallAppButton() {
  const t = useTranslations("pwa");
  const [canInstall, setCanInstall] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [iosHint, setIosHint] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    try {
      setInstalled(isStandalone());
      setIosHint(isIos());

      const onPrompt = () => setCanInstall(true);
      const onInstalled = () => {
        setInstalled(true);
        setCanInstall(false);
      };

      window.addEventListener(INSTALL_PROMPT_EVENT, onPrompt);
      window.addEventListener(INSTALLED_EVENT, onInstalled);

      const media = window.matchMedia("(display-mode: standalone)");
      const onChange = () => setInstalled(isStandalone());
      media.addEventListener("change", onChange);

      return () => {
        window.removeEventListener(INSTALL_PROMPT_EVENT, onPrompt);
        window.removeEventListener(INSTALLED_EVENT, onInstalled);
        media.removeEventListener("change", onChange);
      };
    } catch (e) {
      setError(e instanceof Error ? e : new Error("Unknown error"));
    }
  }, []);

  if (error) return null;

  if (installed) {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-[#eef4ee] px-4 py-3 text-sm font-semibold text-[#3f5439]">
        <Smartphone className="h-4 w-4" />
        {t("installInstalled")}
      </div>
    );
  }

  if (!canInstall && !iosHint) return null;

  if (!canInstall) {
    return (
      <p className="rounded-xl bg-[#f7f9fb] px-4 py-3 text-xs leading-relaxed text-[#45474c]">
        {t("installIosHint")}
      </p>
    );
  }

  return (
    <button
      type="button"
      onClick={async () => {
        try {
          const event = getDeferredInstallPrompt();
          if (!event) return;
          await event.prompt();
          await event.userChoice;
        } catch {
          // Ignore install errors
        }
      }}
      className="inline-flex items-center justify-center gap-2 rounded-full bg-[#091426] px-5 py-2.5 text-sm font-semibold text-white"
    >
      <Download className="h-4 w-4" />
      {t("installButton")}
    </button>
  );
}
