import { db } from "@/db";
import { eq } from "drizzle-orm";
import { tenants } from "@/db/schema";
import { getPlatformEmail } from "@/lib/platform/session";

export type NotificationPayload = {
  title: string;
  body: string;
  tenantId?: string;
  link?: string;
};

export async function sendSubscriptionRequestNotification(
  tenantId: string,
  businessName: string,
  plan: string
): Promise<void> {
  const tenant = await db.query.tenants.findFirst({
    where: eq(tenants.id, tenantId),
    columns: { businessName: true },
  });

  try {
    const adminEmail = getPlatformEmail();
    if (adminEmail) {
      console.log(`[NOTIFICATION] Subscription request: ${tenant?.businessName ?? businessName} requested ${plan}`);
    }
  } catch (e) {
    console.error("[notifications] Failed to send notification", e);
  }
}