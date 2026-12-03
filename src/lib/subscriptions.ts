import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  BILLING_PERIOD_MONTHS,
  subscriptions,
  tenants,
  type BillingPeriod,
  type SubscriptionPlan,
  type SubscriptionStatus,
} from "@/db/schema";
import { ForbiddenError } from "@/lib/errors";

export const REMINDER_DAYS = 5;

/**
 * Max team members (employees) allowed per subscription plan.
 * - Basic (db "pro") and AI Growth (db "ai"): max 5 active employees.
 * - Enterprise (db "enterprise"): unlimited (null) — sized per client needs.
 * - Free: 5 (dashboard is locked anyway, but API stays guarded).
 */
export const MAX_EMPLOYEES_BY_PLAN: Record<SubscriptionPlan, number | null> = {
  free: 5,
  pro: 5,
  ai: 5,
  enterprise: null,
};

export function getMaxEmployeesForPlan(plan: SubscriptionPlan): number | null {
  return MAX_EMPLOYEES_BY_PLAN[plan] ?? 5;
}

export type PaidPlan = Exclude<SubscriptionPlan, "free">;

export type SubscriptionBanner = "none" | "ending_soon" | "expired" | "unsubscribed";

export type SubscriptionState = {
  plan: SubscriptionPlan;
  status: SubscriptionStatus | null;
  billingPeriod: BillingPeriod | null;
  /** Full dashboard access (stats + management). */
  hasAccess: boolean;
  banner: SubscriptionBanner;
  daysLeft: number | null;
  endDate: Date | null;
  isOwner: boolean;
};

/**
 * Single source of truth for subscription gating.
 * - plan "free" (or missing row) → locked, "choose a plan" experience.
 * - paid plan + valid dates → full access.
 * - ≤5 days left (active/trial/grace) → full access + ending-soon reminder.
 * - past expiration / cancelled → locked + warm "come back" experience.
 */
export async function getSubscriptionState(
  tenantId: string,
  opts?: { role?: string },
): Promise<SubscriptionState> {
  const [tenant] = await db
    .select({ plan: tenants.subscriptionPlan })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);
  const [sub] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.tenantId, tenantId))
    .limit(1);

  const plan = tenant?.plan ?? "free";
  const isOwner = opts?.role === "owner";
  const base: SubscriptionState = {
    plan,
    status: sub?.status ?? null,
    billingPeriod: sub?.billingPeriod ?? null,
    hasAccess: false,
    banner: "unsubscribed",
    daysLeft: null,
    endDate: null,
    isOwner,
  };

  if (plan === "free" || !sub) return base;

  if (sub.status === "pending") {
    return { ...base, hasAccess: false, banner: "unsubscribed", status: "pending" };
  }

  const end = sub.expirationDate ?? sub.renewalDate ?? sub.trialEnd ?? null;
  if (!end) return { ...base, hasAccess: true, banner: "none", endDate: null };

  const endDate = new Date(end);
  const daysLeft = Math.ceil((endDate.getTime() - Date.now()) / (24 * 60 * 60 * 1000));

  if (sub.status === "cancelled" || daysLeft < 0 || sub.status === "expired") {
    return { ...base, hasAccess: false, banner: "expired", daysLeft: Math.max(daysLeft, 0), endDate };
  }

  if (daysLeft <= REMINDER_DAYS) {
    return { ...base, hasAccess: true, banner: "ending_soon", daysLeft, endDate };
  }

  return { ...base, hasAccess: true, banner: "none", daysLeft, endDate };
}

/**
 * Throws when the tenant has no active subscription (free/expired/cancelled).
 * Call at the top of every admin (dashboard) API route AFTER membership is
 * resolved — pages already gate via LockedPage, but direct POSTs would
 * otherwise bypass the paywall.
 */
export async function assertSubscriptionAccess(tenantId: string): Promise<void> {
  const state = await getSubscriptionState(tenantId);
  if (!state.hasAccess) {
    throw new ForbiddenError("An active subscription is required for this action");
  }
}

export function periodEnd(from: Date, period: BillingPeriod): Date {
  const d = new Date(from);
  d.setMonth(d.getMonth() + BILLING_PERIOD_MONTHS[period]);
  return d;
}

/**
 * Throws when the store's public booking site must stay closed (no active
 * subscription). Used by the booking page + book APIs so direct POSTs can't
 * bypass the disabled page.
 */
export async function assertBookingOpen(tenantId: string): Promise<void> {
  const state = await getSubscriptionState(tenantId);
  if (!state.hasAccess) {
    throw new ForbiddenError("Online booking is currently disabled for this business");
  }
}
