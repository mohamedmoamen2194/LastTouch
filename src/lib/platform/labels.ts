/**
 * Helpers to translate constrained DB enums (plan/status/method/period/role).
 * `t` must be scoped to the `platform` namespace
 * (`useTranslations("platform")` / `getTranslations("platform")`).
 */
type T = (key: string, values?: Record<string, string | number>) => string;

const PLANS = ["free", "pro", "ai", "enterprise"] as const;
const STATUSES = [
  "paid",
  "pending",
  "partial",
  "failed",
  "active",
  "trial",
  "grace",
  "expired",
  "cancelled",
  "confirmed",
  "completed",
  "no_show",
  "on",
  "off",
  "noSub",
  "approved",
  "rejected",
] as const;
const METHODS = ["cash", "card", "wallet", "online", "instapay", "manual"] as const;
const PERIODS = ["monthly", "semiannual", "annual"] as const;
const ROLES = ["owner", "manager", "cashier", "employee", "customer"] as const;

function pick(list: readonly string[], value: string | null | undefined): string | null {
  if (!value) return null;
  return list.includes(value) ? value : null;
}

export function planText(t: T, plan: string | null | undefined): string {
  const key = pick(PLANS, plan);
  return key ? t(`plan.${key}`) : plan ?? "—";
}

export function statusText(t: T, status: string | null | undefined): string {
  const key = pick(STATUSES, status);
  return key ? t(`status.${key}`) : status ?? "—";
}

export function methodText(t: T, method: string | null | undefined): string {
  const key = pick(METHODS, method);
  return key ? t(`method.${key}`) : method ?? "—";
}

export function periodText(t: T, period: string | null | undefined): string {
  const key = pick(PERIODS, period);
  return key ? t(`period.${key}`) : period ?? "—";
}

export function roleText(t: T, role: string | null | undefined): string {
  const key = pick(ROLES, role);
  return key ? t(`role.${key}`) : role ?? "—";
}
