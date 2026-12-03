"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

/** Platform rescue: reopen a mistakenly completed booking (claws back points). */
export function ReopenAppointmentButton({ appointmentId }: { appointmentId: string }) {
  const router = useRouter();
  const t = useTranslations("platform");
  const [busy, setBusy] = useState(false);

  const run = async () => {
    if (!confirm(t("reopen.confirm"))) return;
    setBusy(true);
    try {
      const res = await fetch("/api/platform/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reopen", appointmentId }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.message ?? t("failed"));
      router.refresh();
    } catch (e) {
      alert(e instanceof Error && e.message ? e.message : t("failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      disabled={busy}
      onClick={run}
      className="rounded-full border border-amber-300 px-3 py-1 text-xs font-semibold text-amber-700 disabled:opacity-50"
    >
      {t("reopen.button")}
    </button>
  );
}
