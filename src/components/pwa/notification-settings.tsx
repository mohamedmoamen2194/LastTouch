"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Check, Loader2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  disablePush,
  ensurePushSubscription,
  getNotificationPermission,
  getPushSubscription,
  isPushSupported,
} from "@/lib/push-client";

type ViewState = "loading" | "unsupported" | "denied" | "ready" | "error";

/**
 * Full push notification control for signed-in users. Unlike a permission
 * prompt, this also creates (and removes) the actual browser push subscription
 * so the server has somewhere to deliver notifications.
 */
export function NotificationSettings() {
  const t = useTranslations("pwa");
  const locale = useLocale();
  const [state, setState] = useState<ViewState>("loading");
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const init = async () => {
      if (!isPushSupported()) {
        if (active) setState("unsupported");
        return;
      }

      const permission = getNotificationPermission();
      if (permission === "denied") {
        if (active) setState("denied");
        return;
      }

      if (permission === "granted") {
        // Permission may have been granted before subscriptions were wired up,
        // so make sure the subscription exists and is stored server-side.
        try {
          await ensurePushSubscription(locale);
          if (active) {
            setEnabled(true);
            setState("ready");
          }
        } catch {
          const existing = await getPushSubscription().catch(() => null);
          if (active) {
            setEnabled(Boolean(existing));
            setState("ready");
          }
        }
        return;
      }

      if (active) {
        setEnabled(false);
        setState("ready");
      }
    };

    void init();
    return () => {
      active = false;
    };
  }, [locale]);

  const enable = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await ensurePushSubscription(locale);
      setEnabled(true);
      setState("ready");
    } catch (e) {
      if (getNotificationPermission() === "denied") {
        setEnabled(false);
        setState("denied");
      } else {
        setError(e instanceof Error ? e.message : t("notificationsError"));
        setState("error");
      }
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await disablePush();
      setEnabled(false);
      setState("ready");
    } catch (e) {
      setError(e instanceof Error ? e.message : t("notificationsError"));
    } finally {
      setBusy(false);
    }
  };

  if (state === "loading") {
    return (
      <p className="flex items-center gap-2 text-xs text-[#45474c]">
        <Loader2 className="h-4 w-4 animate-spin" />
        {t("notificationsEnabling")}
      </p>
    );
  }

  if (state === "unsupported" || state === "denied") {
    return (
      <p className="flex items-start gap-2 rounded-xl bg-[#f7f9fb] px-4 py-3 text-xs leading-relaxed text-[#45474c]">
        <BellOff className="mt-0.5 h-4 w-4 shrink-0" />
        {state === "denied" ? t("notificationsDenied") : t("notificationsUnsupported")}
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {enabled ? (
        <span className="inline-flex items-center gap-2 rounded-full bg-[#e1f3e2] px-4 py-2 text-sm font-semibold text-[#1d6e2f]">
          <Check className="h-4 w-4" strokeWidth={3} />
          {t("notificationsEnabled")}
        </span>
      ) : (
        <button
          type="button"
          onClick={enable}
          disabled={busy}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[#091426] px-5 py-2.5 text-sm font-semibold text-white transition-opacity disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bell className="h-4 w-4" />}
          {busy ? t("notificationsEnabling") : t("enableNotifications")}
        </button>
      )}

      {enabled && (
        <button
          type="button"
          onClick={disable}
          disabled={busy}
          className="inline-flex items-center justify-center gap-2 rounded-full border border-[#c5c6cd]/60 bg-white px-4 py-2 text-sm font-semibold text-[#45474c] disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellOff className="h-4 w-4" />}
          {t("disableNotifications")}
        </button>
      )}

      {error && <p className="w-full text-xs text-red-600">{error}</p>}
    </div>
  );
}
