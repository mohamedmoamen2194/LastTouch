"use client";

import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { ensurePushSubscription, isPushSupported } from "@/lib/push-client";

export function NotificationPermissionPrompt({ className }: { className?: string }) {
  const t = useTranslations("pwa");
  const locale = useLocale();
  const [showPrompt, setShowPrompt] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    try {
      if (!isPushSupported()) {
        setChecking(false);
        return;
      }

      const checkPermission = () => {
        const permission = Notification.permission;
        if (permission === "granted") {
          // Permission alone does not create a push subscription. Re-sync it
          // silently so existing subscribers actually receive notifications.
          void ensurePushSubscription(locale).catch(() => {});
        } else if (permission === "default") {
          setShowPrompt(true);
        }
        setChecking(false);
      };

      if (document.visibilityState === "visible") {
        checkPermission();
      } else {
        const handleVisibilityChange = () => {
          if (document.visibilityState === "visible") {
            checkPermission();
          }
        };
        document.addEventListener("visibilitychange", handleVisibilityChange);
        return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
    } catch (e) {
      setError(e instanceof Error ? e : new Error("Unknown error"));
    }
  }, [locale]);

  if (error) return null;
  if (checking || !showPrompt) return null;

  return (
    <div className={`fixed bottom-20 right-4 z-[9999] ${className ?? ""}`}>
      <div className="flex items-start gap-3 rounded-xl bg-white p-4 shadow-lg border max-w-[320px]">
        <Bell className="h-5 w-5 text-blue-600 mt-0.5 flex-shrink-0" />
        <div>
          <p className="text-sm font-semibold text-gray-900">{t("notifyTitle")}</p>
          <p className="mt-0.5 text-xs text-gray-600">{t("notifyBody")}</p>
          <div className="mt-2 flex gap-1.5">
            <button
              onClick={async () => {
                try {
                  await ensurePushSubscription(locale);
                  setShowPrompt(false);
                } catch {
                  setShowPrompt(false);
                }
              }}
              className="rounded-full bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
            >
              {t("notifyAllow")}
            </button>
            <button
              onClick={() => setShowPrompt(false)}
              className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-200"
            >
              {t("notifyLater")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
