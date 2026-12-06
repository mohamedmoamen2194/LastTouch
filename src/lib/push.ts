import { sendNotification, setVapidDetails } from "web-push";
import { db } from "@/db";
import { employees, memberships, pushSubscriptions } from "@/db/schema";
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { Locale } from "@/i18n/routing";

export type PushPayload = {
  title: string;
  body?: string;
  url?: string;
  tag?: string;
  icon?: string;
};

export async function loadMessages(locale: Locale): Promise<Record<string, any>> {
  switch (locale) {
    case "ar":
      return (await import("../messages/ar.json")).default;
    case "en":
    default:
      return (await import("../messages/en.json")).default;
  }
}

export function getNotificationMessages(locale: Locale, messages: Record<string, any>) {
  const n = messages.notifications ?? {};
  return {
    bookingTitle: n.bookingTitle ?? "Booking confirmed",
    bookingTitleReceived: n.bookingTitleReceived ?? "Booking received",
    bookingBody: n.bookingBody ?? "{business} · {services} · {time}",
    checkInTitle: n.checkInTitle ?? "Worker checked in",
    checkInBody: n.checkInBody ?? "{business} · {date} {time}",
    checkOutTitle: n.checkOutTitle ?? "Worker checked out",
    checkOutBody: n.checkOutBody ?? "{business} · {date} {time}",
    reminderTitle: n.reminderTitle ?? "Your appointment is soon",
    reminderBody: n.reminderBody ?? "{business} · {time} in {mins} min",
    morningReminderTitle: n.morningReminderTitle ?? "Good morning! Your appointment today",
    morningReminderBody: n.morningReminderBody ?? "{business} at {time}. See you soon!",
    noShowTitle: n.noShowTitle ?? "No-show recorded",
    noShowBody: n.noShowBody ?? "The appointment with {business} has been marked as no-show.",
  };
}

export function getVapidPublicKey(): string | null {
  const key = process.env.VAPID_PUBLIC_KEY ?? process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
  return key.trim() || null;
}

export function isPushConfigured(): boolean {
  return Boolean(getVapidPublicKey() && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT);
}

function webPushConfig() {
  const publicKey = getVapidPublicKey();
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT ?? "mailto:support@lasttouch.app";

  if (!publicKey || !privateKey) return null;

  setVapidDetails(subject, publicKey, privateKey);
  return { publicKey, privateKey };
}

/**
 * Sends a push notification to multiple users (deduped).
 */
export async function sendPushToUsers(userIds: string[], payload: PushPayload): Promise<number> {
  let delivered = 0;
  for (const userId of [...new Set(userIds)]) {
    delivered += await sendPushToUser(userId, payload);
  }
  return delivered;
}

/**
 * Sends a push notification to every active subscription of a user.
 * Expired browser subscriptions are removed automatically.
 */
export async function sendPushToUser(userId: string, payload: PushPayload): Promise<number> {
  let config: ReturnType<typeof webPushConfig>;
  try {
    config = webPushConfig();
  } catch (error) {
    console.error("[push] Invalid VAPID configuration", error);
    return 0;
  }
  if (!config) return 0;

  const subscriptions = await db
    .select()
    .from(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userId, userId), isNull(pushSubscriptions.disabledAt)));

  let delivered = 0;

  for (const subscription of subscriptions) {
    try {
      await sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: {
            p256dh: subscription.p256dh,
            auth: subscription.auth,
          },
        },
        JSON.stringify({
          title: payload.title,
          body: payload.body ?? "",
          url: payload.url ?? "/",
          tag: payload.tag ?? "lasttouch",
          icon: payload.icon ?? "/icons/icon-192.png",
        })
      );
      delivered += 1;
      await db
        .update(pushSubscriptions)
        .set({ failureCount: 0, lastUsedAt: new Date(), updatedAt: new Date() })
        .where(eq(pushSubscriptions.id, subscription.id));
    } catch (error) {
      const statusCode =
        typeof error === "object" && error !== null && "statusCode" in error
          ? Number((error as { statusCode?: number }).statusCode)
          : 0;

      if (statusCode === 404 || statusCode === 410) {
        await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, subscription.id));
        continue;
      }

      console.error(`[push] Failed to deliver to user ${userId} (status ${statusCode || "unknown"})`, error);

      await db
        .update(pushSubscriptions)
        .set({
          failureCount: subscription.failureCount + 1,
          disabledAt: subscription.failureCount + 1 >= 5 ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(eq(pushSubscriptions.id, subscription.id));
    }
  }

  return delivered;
}

export async function getTenantOwnerUserIds(tenantId: string): Promise<string[]> {
  const rows = await db
    .select({ userId: memberships.userId })
    .from(memberships)
    .where(and(eq(memberships.tenantId, tenantId), eq(memberships.role, "owner"), eq(memberships.active, true)));

  const ids = rows.map((row) => row.userId).filter(Boolean);
  return [...new Set(ids as string[])];
}

export async function getEmployeeUserIds(employeeIds: string[]): Promise<string[]> {
  if (employeeIds.length === 0) return [];

  const rows = await db.select({ userId: employees.userId }).from(employees).where(inArray(employees.id, employeeIds));

  const ids = rows.map((row) => row.userId).filter(Boolean);
  return [...new Set(ids as string[])];
}
