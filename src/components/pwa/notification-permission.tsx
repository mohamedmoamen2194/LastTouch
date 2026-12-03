"use client";

import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";

function hasNotificationPermission(): boolean {
  if (typeof window === "undefined") return false;
  return Notification.permission === "granted";
}

async function requestNotificationPermission(): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  const result = await Notification.requestPermission();
  return result === "granted";
}

export function NotificationPermissionPrompt({ className }: { className?: string }) {
  const t = useTranslations("pwa");
  const [showPrompt, setShowPrompt] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    try {
      const checkPermission = () => {
        if (!hasNotificationPermission()) {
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
  }, []);

  if (error) return null;
  if (checking || !showPrompt || hasNotificationPermission()) return null;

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
                  const granted = await requestNotificationPermission();
                  if (granted) {
                    setShowPrompt(false);
                  }
                } catch {
                  // Ignore permission errors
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