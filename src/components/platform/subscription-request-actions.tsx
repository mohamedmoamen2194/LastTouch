"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

export function SubscriptionRequestActions({ requestId }: { requestId: string }) {
  const t = useTranslations("platform");
  const [busy, setBusy] = useState(false);

  const handleAction = async (action: "approve" | "reject") => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/tenant/subscription/request`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          requestId, 
          action, 
          note: action === "reject" ? "Manual rejection" : undefined 
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.message ?? t("failed"));
      window.location.reload();
    } catch (e) {
      alert(e instanceof Error && e.message ? e.message : t("failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex gap-2">
      <button
        onClick={() => handleAction("approve")}
        disabled={busy}
        className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700 hover:bg-green-200 disabled:opacity-50"
      >
        {t("actions.approve")}
      </button>
      <button
        onClick={() => handleAction("reject")}
        disabled={busy}
        className="rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-200 disabled:opacity-50"
      >
        {t("actions.reject")}
      </button>
    </div>
  );
}