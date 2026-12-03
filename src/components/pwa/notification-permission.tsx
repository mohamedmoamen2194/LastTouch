"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

type PermissionState = "loading" | "unsupported" | "default" | "granted" | "denied" | "subscribed" | "error";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

async function getRegistration(): Promise<ServiceWorkerRegistration> {
  if (!("serviceWorker" in navigator)) throw new Error("unsupported");
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (existing) return existing;
  return navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

export function NotificationPermission() {
  const t = useTranslations("pwa");
  const locale = useLocale();
  const [state, setState] = useState<PermissionState>("loading");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setState("unsupported");
      return;
    }
    const permission = Notification.permission;
    if (permission === "denied") {
      setState("denied");
      return;
    }
    if (permission === "default") {
      setState("default");
      return;
    }
    try {
      const registration = await getRegistration();
      const subscription = await registration.pushManager.getSubscription();
      setState(subscription ? "subscribed" : "granted");
    } catch {
      setState("granted");
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const enable = async () => {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "default");
        return;
      }

      const registration = await getRegistration();
      const keyResponse = await fetch("/api/push/vapid-public-key", { cache: "no-store" });
      if (!keyResponse.ok) throw new Error("vapid_missing");
      const { publicKey } = (await keyResponse.json()) as { publicKey?: string };
      if (!publicKey) throw new Error("vapid_missing");

      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        }));

      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...subscription.toJSON(), locale }),
      });
      if (!response.ok) throw new Error("subscribe_failed");

      setState("subscribed");
    } catch {
      setState("error");
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    try {
      if ("serviceWorker" in navigator) {
        const registration = await navigator.serviceWorker.getRegistration("/");
        const subscription = await registration?.pushManager.getSubscription();
        if (subscription) {
          await fetch("/api/push/unsubscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ endpoint: subscription.endpoint }),
          });
          await subscription.unsubscribe();
        }
      }
      setState("default");
    } catch {
      setState("error");
    } finally {
      setBusy(false);
    }
  };

  if (state === "loading") return null;

  if (state === "unsupported") {
    return <p className="text-xs text-[#45474c]">{t("notificationsUnsupported")}</p>;
  }

  if (state === "denied") {
    return <p className="text-xs text-[#45474c]">{t("notificationsDenied")}</p>;
  }

  if (state === "subscribed") {
    return (
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#3f5439]">
          <Bell className="h-4 w-4" />
          {t("notificationsEnabled")}
        </span>
        <button
          type="button"
          onClick={disable}
          disabled={busy}
          className="inline-flex items-center justify-center gap-2 rounded-full border border-[#c5c6cd]/60 px-4 py-2 text-xs font-semibold text-[#45474c] disabled:opacity-60"
        >
          <BellOff className="h-3.5 w-3.5" />
          {t("disableNotifications")}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <button
        type="button"
        onClick={enable}
        disabled={busy}
        className="inline-flex items-center justify-center gap-2 rounded-full bg-[#091426] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
      >
        <Bell className="h-4 w-4" />
        {busy ? t("notificationsEnabling") : t("enableNotifications")}
      </button>
      {state === "error" && <p className="text-xs text-[#ba1a1a]">{t("notificationsError")}</p>}
    </div>
  );
}
