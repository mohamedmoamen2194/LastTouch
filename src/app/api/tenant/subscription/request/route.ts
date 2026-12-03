import { NextResponse } from "next/server";
import { z } from "zod";
import { withApi, readJson } from "@/lib/api";
import { ok, HttpStatus } from "@/lib/response";
import { ForbiddenError } from "@/lib/errors";
import { getDashboardAccess } from "@/lib/tenant/dashboard";
import { db } from "@/db";
import {
  subscriptionRequests,
  subscriptions,
  tenants,
  BILLING_PERIODS,
  SUBSCRIPTION_PLANS,
  type SubscriptionPlan,
  type BillingPeriod,
} from "@/db/schema";
import { canManageBilling } from "@/lib/permissions";
import { eq } from "drizzle-orm";
import { sendSubscriptionRequestNotification } from "@/lib/platform/notifications";

const ALLOWED_EXTENSIONS = [".pdf", ".png", ".jpg", ".jpeg", ".gif"] as const;

const isValidReceiptUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    const ext = ALLOWED_EXTENSIONS.find((e) => parsed.pathname.toLowerCase().endsWith(e));
    if (!ext) return false;
    const host = parsed.hostname.toLowerCase();
    if (host.includes("blob.vercel-storage.com") || host.includes("storage.googleapis.com") || host.includes("s3.amazonaws.com") || host.includes("media.lasttouch.ai")) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
};

const postSchema = z.object({
  slug: z.string().min(1),
  plan: z.enum(SUBSCRIPTION_PLANS as unknown as [SubscriptionPlan, ...SubscriptionPlan[]]),
  billingPeriod: z.enum(BILLING_PERIODS as unknown as [BillingPeriod, ...BillingPeriod[]]),
  amount: z.number().positive().max(100000000),
  receiptUrl: z.string().url().optional(),
}).refine(
  (data) => !data.receiptUrl || isValidReceiptUrl(data.receiptUrl),
  { message: "Invalid receipt URL - must be a valid image or PDF from an allowed storage provider" }
);

const patchSchema = z.object({
  requestId: z.string().uuid(),
  action: z.enum(["approve", "reject"]),
  note: z.string().max(500).optional(),
});

export async function POST(req: Request) {
  return withApi(async () => {
    const body = await readJson<unknown>(req);
    const input = postSchema.safeParse(body);
    if (!input.success) {
      return NextResponse.json(
        { success: false, message: "Invalid request" },
        { status: HttpStatus.BadRequest }
      );
    }

    const ctx = await getDashboardAccess(input.data.slug);
    if (!canManageBilling(ctx.role)) throw new ForbiddenError();

    if (input.data.plan === "free") {
      return NextResponse.json(
        { success: false, message: "Free plan cannot be requested with receipt" },
        { status: HttpStatus.BadRequest }
      );
    }

    const [existingActive] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.tenantId, ctx.tenantId))
      .limit(1);

    if (existingActive?.status === "active" && existingActive.plan !== "free") {
      return NextResponse.json(
        { success: false, message: "Already have an active subscription" },
        { status: HttpStatus.BadRequest }
      );
    }

    const [newReq] = await db
      .insert(subscriptionRequests)
      .values({
        tenantId: ctx.tenantId,
        plan: input.data.plan,
        billingPeriod: input.data.billingPeriod,
        amount: String(input.data.amount),
        receiptUrl: input.data.receiptUrl ?? null,
      })
      .returning({ id: subscriptionRequests.id });

    await db
      .update(tenants)
      .set({ subscriptionPlan: input.data.plan })
      .where(eq(tenants.id, ctx.tenantId));

    await db
      .insert(subscriptions)
      .values({
        tenantId: ctx.tenantId,
        plan: input.data.plan,
        status: "pending",
        billingPeriod: input.data.billingPeriod,
      })
      .onConflictDoNothing();

    await sendSubscriptionRequestNotification(ctx.tenantId, ctx.businessName, input.data.plan);

    return NextResponse.json(
      ok({ requestId: newReq.id, status: "pending" }),
      { status: HttpStatus.Created }
    );
  });
}

export async function PATCH(req: Request) {
  return withApi(async () => {
    const body = await readJson<unknown>(req);
    const input = patchSchema.safeParse(body);
    if (!input.success) {
      return NextResponse.json(
        { success: false, message: "Invalid request" },
        { status: HttpStatus.BadRequest }
      );
    }

    const [reqRow] = await db
      .select()
      .from(subscriptionRequests)
      .where(eq(subscriptionRequests.id, input.data.requestId))
      .limit(1);

    if (!reqRow) {
      return NextResponse.json(
        { success: false, message: "Request not found" },
        { status: HttpStatus.NotFound }
      );
    }

    if (reqRow.status !== "pending") {
      return NextResponse.json(
        { success: false, message: "Request is no longer pending" },
        { status: HttpStatus.BadRequest }
      );
    }

    const status = input.data.action === "approve" ? "approved" : "rejected";

    await db
      .update(subscriptionRequests)
      .set({
        status,
        adminNote: input.data.note ?? null,
        resolvedAt: new Date(),
        resolvedBy: "admin",
      })
      .where(eq(subscriptionRequests.id, input.data.requestId));

    if (status === "approved") {
      const now = new Date();
      const periodMonths = {
        monthly: 1,
        semiannual: 6,
        annual: 12,
      }[reqRow.billingPeriod as BillingPeriod] ?? 1;

      const endDate = new Date(now);
      endDate.setMonth(endDate.getMonth() + periodMonths);

      await db
        .update(subscriptions)
        .set({
          status: "active",
          plan: reqRow.plan,
          billingPeriod: reqRow.billingPeriod,
          renewalDate: endDate,
          expirationDate: endDate,
          startedAt: now,
        })
        .where(eq(subscriptions.tenantId, reqRow.tenantId));
    }

    return NextResponse.json(ok({ status }), { status: HttpStatus.Ok });
  });
}

export async function GET(req: Request) {
  return withApi(async () => {
    const url = new URL(req.url);
    const slug = url.searchParams.get("slug");
    const admin = url.searchParams.get("admin") === "true";

    if (!slug && !admin) {
      return NextResponse.json(
        { success: false, message: "Slug or admin flag required" },
        { status: HttpStatus.BadRequest }
      );
    }

    let rows;
    if (admin) {
      rows = await db.select().from(subscriptionRequests).limit(100);
    } else {
      const ctx = await getDashboardAccess(slug!);
      rows = await db
        .select()
        .from(subscriptionRequests)
        .where(eq(subscriptionRequests.tenantId, ctx.tenantId))
        .limit(50);
    }

    return NextResponse.json(ok({ requests: rows }), { status: HttpStatus.Ok });
  });
}