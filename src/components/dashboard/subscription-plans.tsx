"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Check } from "lucide-react";
import type { ThemeTokens } from "@/config/business-types";
import type { BillingPeriod, SubscriptionPlan } from "@/db/schema";

type PlanKey = "basic" | "pro" | "custom";
type DbPlan = Exclude<SubscriptionPlan, "free">;

const PLAN_DB: Record<PlanKey, DbPlan> = { basic: "pro", pro: "ai", custom: "enterprise" };

const CARDS: Record<
  PlanKey,
  { features: readonly string[]; basePrice: number | null; popular?: boolean }
> = {
  basic: {
    features: ["management", "booking", "appointments", "customers", "analytics", "team5"],
    basePrice: 800,
  },
  pro: {
    features: ["included", "ads", "performance", "aiAssistant", "campaigns", "team5"],
    basePrice: 1200,
    popular: true,
  },
  custom: {
    features: ["everything", "tailored", "support", "flexible", "teamCustom"],
    basePrice: null,
  },
};

const PERIODS: { key: "period1m" | "period6m" | "period1y"; value: BillingPeriod; off: number }[] = [
  { key: "period1m", value: "monthly", off: 0 },
  { key: "period6m", value: "semiannual", off: 0.2 },
  { key: "period1y", value: "annual", off: 0.4 },
];

function monthlyPrice(base: number | null, off: number): number | null {
  if (base === null) return null;
  return Math.round(base * (1 - off));
}

export function SubscriptionPlans({
  slug,
  theme,
  currentPlan,
  isOwner,
  subscriptionStatus,
}: {
  slug: string;
  theme: ThemeTokens;
  currentPlan: SubscriptionPlan;
  isOwner: boolean;
  subscriptionStatus?: string;
}) {
  const t = useTranslations("subscription");
  const tp = useTranslations("pricing");
  const locale = useLocale();
  const router = useRouter();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>(PERIODS[0]);
  const [busy, setBusy] = useState<PlanKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [receiptUrl, setReceiptUrl] = useState<string>("");
  const [uploading, setUploading] = useState(false);

  const choose = async (key: PlanKey) => {
    if (!isOwner || busy || uploading) return;
    setBusy(key);
    setError(null);
    try {
      const res = await fetch("/api/tenant/subscription/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          slug, 
          plan: PLAN_DB[key], 
          billingPeriod: period.value,
          amount: monthlyPrice(CARDS[key].basePrice, period.off),
          receiptUrl: receiptUrl || null,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.message ?? t("error"));
      setDone(true);
      setReceiptUrl("");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("error"));
    } finally {
      setBusy(null);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, planKey: PlanKey) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const url = `/api/admin/media?slug=${slug}&kind=image`;
    const formData = new FormData();
    formData.append("file", file);
    try {
      const res = await fetch(url, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (data.url) setReceiptUrl(data.url);
    } catch (err) {
      console.error("Upload failed", err);
    } finally {
      setUploading(false);
    }
  };

  if (subscriptionStatus === "expired") {
    return (
      <section id="subscription" className="scroll-mt-24">
        <div className="mb-4 md:mb-6">
          <h2 className="text-xl font-bold md:text-2xl" style={{ color: theme.primary }}>
            {t("expiredTitle")}
          </h2>
          <p className="mt-1 text-sm" style={{ color: theme.onSurfaceVariant }}>
            {t("expiredBody")}
          </p>
        </div>
        <SubscriptionPlansList
          slug={slug}
          theme={theme}
          currentPlan={currentPlan}
          isOwner={isOwner}
          t={t}
          tp={tp}
          locale={locale}
          period={period}
          setPeriod={setPeriod}
          choose={choose}
          busy={busy}
          setBusy={setBusy}
          receiptUrl={receiptUrl}
          setReceiptUrl={setReceiptUrl}
          handleFileUpload={handleFileUpload}
          uploading={uploading}
        />
      </section>
    );
  }

  return (
    <section id="subscription" className="scroll-mt-24">
      <div className="mb-4 md:mb-6">
        <h2 className="text-xl font-bold md:text-2xl" style={{ color: theme.primary }}>
          {t("title")}
        </h2>
        <p className="mt-1 text-sm" style={{ color: theme.onSurfaceVariant }}>
          {t("subtitle")}
        </p>
      </div>

      {error && (
        <div className="mb-4 rounded-lg px-4 py-3 text-sm" style={{ backgroundColor: "#ba1a1a", color: "#fff" }}>
          {error}
        </div>
      )}
      {done && (
        <div className="mb-4 rounded-lg px-4 py-3 text-sm" style={{ backgroundColor: "#e1f3e2", color: "#1d6e2f" }}>
          {t("requestSubmitted")}
        </div>
      )}

      <div className="mb-4 rounded-lg border p-4" style={{ borderColor: theme.outlineVariant }}>
        <button
          type="button"
          onClick={() => choose("basic")}
          disabled={!isOwner || busy !== null}
          className="w-full rounded-full px-5 py-3 text-left text-sm font-semibold"
          style={{ backgroundColor: theme.primary, color: theme.onPrimary }}
        >
          {t("startForFree")}
        </button>
        <p className="mt-1 text-xs" style={{ color: theme.onSurfaceVariant }}>
          {t("basicPlanDescription")}
        </p>
      </div>

      {!isOwner && (
        <p
          className="mb-4 rounded-lg px-4 py-3 text-center text-xs sm:text-sm"
          style={{ backgroundColor: theme.surfaceContainerHigh, color: theme.onSurfaceVariant }}
        >
          {t("askOwner")}
        </p>
      )}

<SubscriptionPlansList
          slug={slug}
          theme={theme}
          currentPlan={currentPlan}
          isOwner={isOwner}
          t={t}
          tp={tp}
          locale={locale}
          period={period}
          setPeriod={setPeriod}
          choose={choose}
          busy={busy}
          setBusy={setBusy}
          receiptUrl={receiptUrl}
          setReceiptUrl={setReceiptUrl}
          handleFileUpload={handleFileUpload}
          uploading={uploading}
        />
    </section>
  );
}

function SubscriptionPlansList({
  slug,
  theme,
  currentPlan,
  isOwner,
  t,
  tp,
  locale,
  period,
  setPeriod,
  choose,
  busy,
  setBusy,
  receiptUrl,
  setReceiptUrl,
  handleFileUpload,
  uploading,
}: {
  slug: string;
  theme: ThemeTokens;
  currentPlan: SubscriptionPlan;
  isOwner: boolean;
  t: any;
  tp: any;
  locale: string;
  period: (typeof PERIODS)[number];
  setPeriod: (p: (typeof PERIODS)[number]) => void;
  choose: (key: PlanKey) => void;
  busy: PlanKey | null;
  setBusy: (k: PlanKey | null) => void;
  receiptUrl: string;
  setReceiptUrl: (u: string) => void;
  handleFileUpload: (e: React.ChangeEvent<HTMLInputElement>, planKey: PlanKey) => void;
  uploading: boolean;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-3">
      {(Object.keys(CARDS) as PlanKey[]).map((key) => {
        const card = CARDS[key];
        const dbPlan = PLAN_DB[key];
        const isCurrent = currentPlan === dbPlan;
        const price = monthlyPrice(card.basePrice, period.off);
        return (
          <div
            key={key}
            className="relative flex flex-col rounded-2xl border p-4 sm:p-5"
            style={{
              borderColor: card.popular ? theme.primary : theme.outlineVariant,
              backgroundColor: card.popular ? theme.primary : theme.surfaceContainerLowest,
              color: card.popular ? theme.onPrimary : undefined,
            }}
          >
            {isCurrent && (
              <span
                className="absolute end-4 top-4 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold"
                style={{
                  backgroundColor: card.popular ? theme.onPrimary : theme.primary,
                  color: card.popular ? theme.primary : theme.onPrimary,
                }}
              >
                {t("currentPlan")}
              </span>
            )}
            <h3
              className="text-sm font-semibold uppercase tracking-wide sm:text-base"
              style={{ color: card.popular ? theme.onPrimary : theme.primary }}
            >
              {tp(`plans.${key}.name`)}
            </h3>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-2">
              {price === null ? (
                <span
                  className="text-2xl font-bold sm:text-3xl"
                  style={{ color: card.popular ? theme.onPrimary : theme.primary }}
                >
                  {tp(`plans.${key}.priceLabel`)}
                </span>
              ) : (
                <>
                  <span
                    dir="ltr"
                    className="whitespace-nowrap text-2xl font-bold tabular-nums sm:text-3xl"
                    style={{ color: card.popular ? theme.onPrimary : theme.primary }}
                  >
                    {price.toLocaleString(locale === "ar" ? "ar-EG" : "en-US")}
                  </span>
                  <span
                    className="text-xs sm:text-sm"
                    style={{ color: card.popular ? theme.onPrimary : theme.onSurfaceVariant }}
                  >
                    {tp("billed")}
                  </span>
                </>
              )}
            </div>
            <p
              className="mt-2 text-xs leading-relaxed sm:text-sm"
              style={{ color: card.popular ? theme.onPrimary : theme.onSurfaceVariant }}
            >
              {tp(`plans.${key}.description`)}
            </p>
            <ul className="mt-3 flex flex-1 flex-col gap-1.5">
              {card.features.map((f) => (
                <li key={f} className="flex items-start gap-2 text-xs sm:text-sm">
                  <Check
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    strokeWidth={3}
                    style={{ color: card.popular ? theme.onPrimary : theme.primary }}
                  />
                  <span style={{ color: card.popular ? theme.onPrimary : theme.onSurfaceVariant }}>
                    {tp(`plans.${key}.features.${f}`)}
                  </span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => {
                setBusy(key);
                setReceiptUrl("");
              }}
              disabled={!isOwner || busy !== null || isCurrent}
              className="mt-4 w-full rounded-full px-5 py-2.5 text-sm font-semibold disabled:opacity-50"
              style={{
                backgroundColor: card.popular ? theme.onPrimary : theme.primary,
                color: card.popular ? theme.primary : theme.onPrimary,
              }}
            >
              {isCurrent ? t("currentPlan") : busy === key ? t("activating") : t("activate")}
            </button>

            {busy === key && !isCurrent && (
              <div className="mt-4 rounded-lg border p-3" style={{ borderColor: theme.outlineVariant }}>
                <p className="text-xs font-semibold" style={{ color: theme.onSurfaceVariant }}>
                  {t("uploadReceipt")}
                </p>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleFileUpload(e, key)}
                  disabled={uploading}
                  className="mt-2"
                />
                {receiptUrl && (
                  <p className="mt-2 text-xs break-all" style={{ color: theme.onSurfaceVariant }}>
                    {receiptUrl}
                  </p>
                )}
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setBusy(null)}
                    disabled={uploading}
                    className="px-3 py-1 text-xs rounded-full"
                    style={{ backgroundColor: theme.surfaceContainerLowest, color: theme.onSurfaceVariant }}
                  >
                    {t("cancel")}
                  </button>
                  <button
                    type="button"
                    onClick={() => choose(key)}
                    disabled={!receiptUrl || uploading}
                    className="px-3 py-1 text-xs rounded-full font-semibold"
                    style={{ backgroundColor: theme.primary, color: theme.onPrimary }}
                  >
                    {t("submitRequest")}
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}