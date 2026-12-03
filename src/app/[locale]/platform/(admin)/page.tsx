import Link from "next/link";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clientProfiles, referrals, tenants } from "@/db/schema";
import { getPlatformOverview } from "@/lib/platform/stats";
import { formatEGP } from "@/lib/platform/plans";
import { planText, statusText, periodText } from "@/lib/platform/labels";
import { ReferralPayoutPopup } from "@/components/platform/referrals-client";

/** Auth-gated: must render per request, never prerender. */
export const dynamic = "force-dynamic";

function Card({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-black/10 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
      {sub && <p className="mt-1 text-xs text-gray-500">{sub}</p>}
    </div>
  );
}

export default async function PlatformOverviewPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("platform");
  const o = await getPlatformOverview();
  const base = `/${locale}/platform`;
  const maxBar = Math.max(1, ...o.revenueByMonth.map((r) => r.total));

  const payoutRows = await db
    .select({
      id: referrals.id,
      amount: referrals.amount,
      createdAt: referrals.createdAt,
      businessName: tenants.businessName,
      userName: clientProfiles.fullName,
      userPhone: clientProfiles.phone,
      userEmail: clientProfiles.email,
    })
    .from(referrals)
    .leftJoin(tenants, eq(tenants.id, referrals.tenantId))
    .leftJoin(clientProfiles, eq(clientProfiles.userId, referrals.referrerUserId))
    .where(eq(referrals.status, "requested"))
    .orderBy(desc(referrals.createdAt))
    .limit(20);
  const payoutTotal = payoutRows.reduce((a, r) => a + r.amount, 0);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t("overview.title")}</h1>
        <p className="mt-1 text-sm text-gray-500">{t("overview.subtitle")}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card label={t("overview.mrr")} value={formatEGP(o.mrr)} sub={t("overview.arr", { value: formatEGP(o.arr) })} />
        <Card label={t("overview.collected")} value={formatEGP(o.collected)} sub={t("overview.collectedSub")} />
        <Card label={t("overview.pending")} value={formatEGP(o.pending)} sub={t("overview.pendingSub")} />
        <Card
          label={t("overview.activeSubs")}
          value={String(o.activeSubs)}
          sub={t("overview.activeSubsSub", { tenants: o.totalTenants, active: o.activeTenants })}
        />
        <Card label={t("overview.newSubs")} value={String(o.newSubs30d)} sub={t("overview.newSubsSub")} />
        <Card label={t("overview.expiring7d")} value={String(o.expiring7d)} sub={t("overview.expiring7dSub")} />
        <Card
          label={t("overview.trial")}
          value={String(o.trialSubs)}
          sub={t("overview.trialSub", { expired: o.expiredSubs, cancelled: o.cancelledSubs })}
        />
        <Card
          label={t("overview.plans")}
          value={o.planBreakdown.map((p) => `${planText(t, p.plan as never)}:${p.count}`).join(" · ") || "—"}
          sub={t("overview.plansSub")}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-black/10 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold">{t("overview.revenueTitle")}</h2>
            <Link href={`${base}/revenue`} className="text-xs font-semibold text-blue-700 hover:underline">
              {t("overview.revenueLink")}
            </Link>
          </div>
          <div className="flex h-40 items-end gap-1.5">
            {o.revenueByMonth.map((r) => (
              <div key={r.month} className="flex flex-1 flex-col items-center gap-1" title={`${r.month}: ${formatEGP(r.total)}`}>
                <div
                  className="w-full rounded-t bg-[#0b1526]"
                  style={{ height: `${Math.max(4, (r.total / maxBar) * 140)}px`, opacity: r.total > 0 ? 1 : 0.15 }}
                />
                <span className="text-[9px] text-gray-400">{r.month.slice(5)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-black/10 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold">{t("overview.expiringTitle")}</h2>
            <Link href={`${base}/subscriptions`} className="text-xs font-semibold text-blue-700 hover:underline">
              {t("overview.expiringLink")}
            </Link>
          </div>
          {o.expiringSoon.length === 0 ? (
            <p className="text-sm text-gray-500">{t("overview.expiringEmpty")}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {o.expiringSoon.map((e) => (
                <li key={e.tenantId} className="flex items-center gap-3 rounded-xl bg-gray-50 px-3 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{e.businessName}</p>
                    <p className="text-xs text-gray-500">
                      {t("overview.endsMeta", {
                        plan: planText(t, e.plan as never),
                        status: statusText(t, e.status),
                        date: e.expirationDate?.toLocaleDateString() ?? "—",
                      })}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                      e.daysLeft <= 3 ? "bg-red-100 text-red-700" : e.daysLeft <= 7 ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {t("overview.daysLeft", { days: e.daysLeft })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-black/10 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold">
            {t("overview.referralsTitle")}{" "}
            <span className="text-sm font-medium text-gray-400">
              {t("overview.referralsMeta", { count: payoutRows.length, amount: formatEGP(payoutTotal) })}
            </span>
          </h2>
        </div>
        {payoutRows.length === 0 ? (
          <p className="text-sm text-gray-500">{t("overview.referralsEmpty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="text-xs uppercase text-gray-400">
                  <th className="py-2 pe-3">{t("tbl.user")}</th>
                  <th className="py-2 pe-3">{t("tbl.phone")}</th>
                  <th className="py-2 pe-3">{t("tbl.store")}</th>
                  <th className="py-2 pe-3">{t("tbl.amount")}</th>
                  <th className="py-2">{t("tbl.date")}</th>
                </tr>
              </thead>
              <tbody>
                {payoutRows.map((r) => (
                  <tr key={r.id} className="border-t border-black/5">
                    <td className="py-2 pe-3">
                      <ReferralPayoutPopup
                        row={{
                          id: r.id,
                          businessName: r.businessName ?? "—",
                          amount: r.amount,
                          createdAt: new Date(r.createdAt).toISOString(),
                          user: {
                            name: r.userName ?? t("overview.noName"),
                            phone: r.userPhone,
                            email: r.userEmail,
                          },
                        }}
                      />
                    </td>
                    <td className="py-2 pe-3 tabular-nums" dir="ltr">{r.userPhone ?? "—"}</td>
                    <td className="py-2 pe-3">{r.businessName ?? "—"}</td>
                    <td className="py-2 pe-3 font-bold tabular-nums">{formatEGP(r.amount)}</td>
                    <td className="py-2 tabular-nums">{new Date(r.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-black/10 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold">{t("overview.newestTitle")}</h2>
          <Link href={`${base}/tenants`} className="text-xs font-semibold text-blue-700 hover:underline">
            {t("overview.newestLink")}
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="text-xs uppercase text-gray-400">
                <th className="py-2 pe-3">{t("tbl.business")}</th>
                <th className="py-2 pe-3">{t("tbl.plan")}</th>
                <th className="py-2 pe-3">{t("tbl.status")}</th>
                <th className="py-2 pe-3">{t("tbl.period")}</th>
                <th className="py-2 pe-3">{t("tbl.ends")}</th>
                <th className="py-2">{t("tbl.started")}</th>
              </tr>
            </thead>
            <tbody>
              {o.recentSubs.map((s) => (
                <tr key={s.id} className="border-t border-black/5">
                  <td className="py-2 pe-3 font-semibold">{s.businessName}</td>
                  <td className="py-2 pe-3">{planText(t, s.plan as never)}</td>
                  <td className="py-2 pe-3">{statusText(t, s.status)}</td>
                  <td className="py-2 pe-3">{s.billingPeriod ? periodText(t, s.billingPeriod) : "—"}</td>
                  <td className="py-2 pe-3 tabular-nums">
                    {(s.expirationDate ?? s.renewalDate)?.toLocaleDateString() ?? "—"}
                  </td>
                  <td className="py-2 tabular-nums">{s.createdAt?.toLocaleDateString() ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
