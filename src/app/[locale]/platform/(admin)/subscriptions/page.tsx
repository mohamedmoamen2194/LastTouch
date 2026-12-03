import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { desc, eq, count } from "drizzle-orm";
import { db } from "@/db";
import { subscriptions, tenants, subscriptionRequests } from "@/db/schema";
import { formatEGP, subscriptionMrr } from "@/lib/platform/plans";
import { periodText, planText, statusText } from "@/lib/platform/labels";
import { SubQuickActions } from "@/components/platform/subs-client";
import { SubscriptionRequestActions } from "@/components/platform/subscription-request-actions";

export const dynamic = "force-dynamic";

async function getRequestCount() {
  const [row] = await db
    .select({ count: count() })
    .from(subscriptionRequests)
    .where(eq(subscriptionRequests.status, "pending"));
  return Number(row.count);
}

export default async function SubscriptionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ status?: string; plan?: string; view?: string }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations("platform");
  const base = `/${locale}/platform`;

  const requestCount = await getRequestCount();
  const view = sp.view ?? "subscriptions";

  if (view === "requests") {
    const requests = await db
      .select({
        id: subscriptionRequests.id,
        tenantId: subscriptionRequests.tenantId,
        plan: subscriptionRequests.plan,
        billingPeriod: subscriptionRequests.billingPeriod,
        amount: subscriptionRequests.amount,
        status: subscriptionRequests.status,
        createdAt: subscriptionRequests.createdAt,
        businessName: tenants.businessName,
        slug: tenants.slug,
        receiptUrl: subscriptionRequests.receiptUrl,
      })
      .from(subscriptionRequests)
      .leftJoin(tenants, eq(tenants.id, subscriptionRequests.tenantId))
      .orderBy(desc(subscriptionRequests.createdAt))
      .limit(100);

    return (
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold">{t("requests.title")}</h1>
          <p className="mt-1 text-sm text-gray-500">{t("requests.subtitle")}</p>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-black/10 bg-white shadow-sm">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead>
              <tr className="border-b text-xs uppercase text-gray-400">
                <th className="px-3 py-2 sm:px-4 sm:py-3">{t("tbl.business")}</th>
                <th className="px-3 py-2 sm:px-4 sm:py-3">{t("tbl.plan")}</th>
                <th className="px-3 py-2 sm:px-4 sm:py-3">{t("tbl.amount")}</th>
                <th className="px-3 py-2 sm:px-4 sm:py-3">{t("tbl.receipt")}</th>
                <th className="px-3 py-2 sm:px-4 sm:py-3">{t("tbl.status")}</th>
                <th className="px-3 py-2 sm:px-4 sm:py-3">{t("tbl.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id} className="border-b border-black/5 align-top last:border-0 hover:bg-gray-50">
                  <td className="px-3 py-2 sm:px-4 sm:py-3">
                    <Link href={`${base}/tenants/${r.tenantId}`} className="font-bold text-blue-800 hover:underline">
                      {r.businessName ?? t("deleted")}
                    </Link>
                    <p className="text-xs text-gray-500">/{r.slug ?? "—"}</p>
                  </td>
                  <td className="px-3 py-2 sm:px-4 sm:py-3">
                    <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-bold">
                      {planText(t, r.plan as never)}
                    </span>
                  </td>
                  <td className="px-3 py-2 sm:px-4 sm:py-3 text-xs font-semibold">
                    {r.amount ? formatEGP(Number(r.amount)) : "—"}
                  </td>
                  <td className="px-3 py-2 sm:px-4 sm:py-3">
                    {r.receiptUrl ? (
                      <a 
                        href={r.receiptUrl} 
                        target="_blank" 
                        rel="noopener noreferrer" 
                        className="inline-flex items-center gap-1 text-blue-600 hover:underline text-xs"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                        </svg>
                        {t("view")}
                      </a>
                    ) : (
                      <span className="text-xs text-gray-400">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2 sm:px-4 sm:py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${r.status === "approved" ? "bg-emerald-100 text-emerald-700" : r.status === "rejected" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}`}>
                      {statusText(t, r.status as never)}
                    </span>
                  </td>
                  <td className="px-3 py-2 sm:px-4 sm:py-3">
                    {r.status === "pending" && (
                      <SubscriptionRequestActions requestId={r.id} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  const rows = await db
    .select({
      tenantId: subscriptions.tenantId,
      plan: subscriptions.plan,
      status: subscriptions.status,
      billingPeriod: subscriptions.billingPeriod,
      customMonthlyPrice: subscriptions.customMonthlyPrice,
      startedAt: subscriptions.startedAt,
      renewalDate: subscriptions.renewalDate,
      expirationDate: subscriptions.expirationDate,
      autoRenew: subscriptions.autoRenew,
      businessName: tenants.businessName,
      slug: tenants.slug,
    })
    .from(subscriptions)
    .leftJoin(tenants, eq(tenants.id, subscriptions.tenantId))
    .orderBy(desc(subscriptions.createdAt))
    .limit(300);

  const now = new Date();
  const filtered = rows.filter((r) => {
    if (sp.status && r.status !== sp.status) return false;
    if (sp.plan && r.plan !== sp.plan) return false;
    return true;
  });

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">{t("subs.title", { count: filtered.length })}</h1>
        <p className="mt-1 text-sm text-gray-500">{t("subs.subtitle")}</p>
      </div>

      <form method="GET" className="flex flex-wrap gap-2">
        <input type="hidden" name="view" value="subscriptions" />
        <select name="status" defaultValue={sp.status ?? ""} className="mp-select rounded-full border border-gray-300 bg-white px-4 py-2 text-sm">
          <option value="">{t("allStatuses")}</option>
          <option value="active">{t("status.active")}</option>
          <option value="trial">{t("status.trial")}</option>
          <option value="grace">{t("status.grace")}</option>
          <option value="expired">{t("status.expired")}</option>
          <option value="cancelled">{t("status.cancelled")}</option>
          <option value="pending">{t("status.pending")}</option>
        </select>
        <select name="plan" defaultValue={sp.plan ?? ""} className="mp-select rounded-full border border-gray-300 bg-white px-4 py-2 text-sm">
          <option value="">{t("planOptions.all")}</option>
          <option value="free">{t("planOptions.free")}</option>
          <option value="pro">{t("planOptions.pro")}</option>
          <option value="ai">{t("planOptions.ai")}</option>
          <option value="enterprise">{t("planOptions.enterprise")}</option>
        </select>
        <button className="rounded-full bg-gray-900 px-5 py-2 text-sm font-semibold text-white">{t("filter")}</button>
      </form>

      <div className="mb-4">
        <Link href={`${base}/subscriptions?view=requests`} className="rounded-full bg-blue-100 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-200">
          {t("requests.tab", { count: requestCount })}
        </Link>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-black/10 bg-white shadow-sm">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead>
            <tr className="border-b text-xs uppercase text-gray-400">
              <th className="px-3 py-2 sm:px-4 sm:py-3">{t("tbl.business")}</th>
              <th className="px-3 py-2 sm:px-4 sm:py-3">{t("tbl.plan")}</th>
              <th className="px-3 py-2 sm:px-4 sm:py-3">{t("tbl.status")}</th>
              <th className="px-3 py-2 sm:px-4 sm:py-3">{t("tbl.mrr")}</th>
              <th className="px-3 py-2 sm:px-4 sm:py-3">{t("tbl.started")}</th>
              <th className="px-3 py-2 sm:px-4 sm:py-3">{t("tbl.ends")}</th>
              <th className="px-3 py-2 sm:px-4 sm:py-3">{t("tbl.left")}</th>
              <th className="px-3 py-2 sm:px-4 sm:py-3">{t("tbl.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => {
              const end = r.expirationDate ?? r.renewalDate;
              const daysLeft = end ? Math.ceil((new Date(end).getTime() - now.getTime()) / 86_400_000) : null;
              const mrr = subscriptionMrr({
                plan: r.plan as never,
                status: r.status,
                billingPeriod: r.billingPeriod as never,
                customMonthlyPrice: r.customMonthlyPrice,
              });
              return (
                <tr key={r.tenantId} className="border-b border-black/5 align-top last:border-0 hover:bg-gray-50">
                  <td className="px-3 py-2 sm:px-4 sm:py-3">
                    <Link href={`${base}/tenants/${r.tenantId}`} className="font-bold text-blue-800 hover:underline">
                      {r.businessName ?? t("deleted")}
                    </Link>
                    <p className="text-xs text-gray-500">/{r.slug ?? "—"}</p>
                  </td>
                  <td className="px-3 py-2 sm:px-4 sm:py-3">
                    <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-bold">{planText(t, r.plan as never)}</span>
                    <p className="mt-1 text-[11px] text-gray-500">
                      {periodText(t, r.billingPeriod)}
                      {r.plan === "enterprise" ? ` ${t("subs.enterprisePerMonth", { price: formatEGP(Number(r.customMonthlyPrice ?? 0)) })}` : ""}
                      {r.autoRenew ? "" : ` · ${t("subs.noRenew")}`}
                    </p>
                  </td>
                  <td className="px-3 py-2 sm:px-4 sm:py-3 text-xs">{statusText(t, r.status)}</td>
                  <td className="px-3 py-2 sm:px-4 sm:py-3 text-xs font-bold tabular-nums">{formatEGP(mrr)}</td>
                  <td className="px-3 py-2 sm:px-4 sm:py-3 text-xs tabular-nums">{r.startedAt ? new Date(r.startedAt).toLocaleDateString() : "—"}</td>
                  <td className="px-3 py-2 sm:px-4 sm:py-3 text-xs tabular-nums">{end ? new Date(end).toLocaleDateString() : "—"}</td>
                  <td className="px-3 py-2 sm:px-4 sm:py-3">
                    {daysLeft === null ? (
                      <span className="text-xs text-gray-400">—</span>
                    ) : (
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${daysLeft < 0 ? "bg-red-100 text-red-700" : daysLeft <= 7 ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-700"}`}>
                        {t("subs.days", { days: daysLeft })}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 sm:px-4 sm:py-3">
                    <SubQuickActions tenantId={r.tenantId} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}