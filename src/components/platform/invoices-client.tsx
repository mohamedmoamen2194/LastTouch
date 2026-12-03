"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { methodText, statusText } from "@/lib/platform/labels";

export function ManualInvoiceClient({
  tenants,
}: {
  tenants: Array<{ id: string; businessName: string }>;
}) {
  const router = useRouter();
  const t = useTranslations("platform");
  const [tenantId, setTenantId] = useState(tenants[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [status, setStatus] = useState("paid");
  const [method, setMethod] = useState("cash");
  const [busy, setBusy] = useState(false);

  const create = async () => {
    if (!tenantId) return alert(t("invoices.pickTenant"));
    if (!amount || Number(amount) <= 0) return alert(t("invoices.enterAmount"));
    setBusy(true);
    try {
      const res = await fetch("/api/platform/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId, amount: Number(amount), status, paymentMethod: method, plan: "manual" }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.message ?? t("failed"));
      setAmount("");
      router.refresh();
    } catch (e) {
      alert(e instanceof Error && e.message ? e.message : t("failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="text-xs">
        {t("tbl.tenant")}
        <select value={tenantId} onChange={(e) => setTenantId(e.target.value)} className="mp-select mt-1 min-w-[200px] rounded-lg border px-2 py-1.5 text-sm">
          {tenants.map((tn) => (
            <option key={tn.id} value={tn.id}>{tn.businessName}</option>
          ))}
        </select>
      </label>
      <label className="text-xs">
        {t("creator.amount")}
        <input value={amount} onChange={(e) => setAmount(e.target.value)} type="number" min={0} className="mt-1 w-32 rounded-lg border px-2 py-1.5 text-sm" />
      </label>
      <label className="text-xs">
        {t("creator.status")}
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="mp-select mt-1 rounded-lg border px-2 py-1.5 text-sm">
          <option value="paid">{statusText(t, "paid")}</option>
          <option value="pending">{statusText(t, "pending")}</option>
          <option value="partial">{statusText(t, "partial")}</option>
          <option value="failed">{statusText(t, "failed")}</option>
        </select>
      </label>
      <label className="text-xs">
        {t("creator.method")}
        <select value={method} onChange={(e) => setMethod(e.target.value)} className="mp-select mt-1 rounded-lg border px-2 py-1.5 text-sm">
          <option value="cash">{methodText(t, "cash")}</option>
          <option value="card">{methodText(t, "card")}</option>
          <option value="wallet">{methodText(t, "wallet")}</option>
          <option value="online">{methodText(t, "online")}</option>
          <option value="instapay">{methodText(t, "instapay")}</option>
          <option value="manual">{methodText(t, "manual")}</option>
        </select>
      </label>
      <button disabled={busy} onClick={create} className="rounded-full bg-gray-900 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">
        {t("invoices.createInvoice")}
      </button>
    </div>
  );
}
