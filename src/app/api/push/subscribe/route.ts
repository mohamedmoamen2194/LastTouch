import { NextResponse } from "next/server";
import { z } from "zod";
import { withApi, readJson } from "@/lib/api";
import { ok, HttpStatus } from "@/lib/response";
import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";

import { requireUserId } from "@/lib/auth/session";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { isPushConfigured } from "@/lib/push";
import { ValidationAppError } from "@/lib/errors";

const bodySchema = z.object({
  endpoint: z.string().url().max(2048),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({
    p256dh: z.string().min(1).max(512),
    auth: z.string().min(1).max(512),
  }),
  locale: z.string().min(2).max(10).optional(),
});

/**
 * POST /api/push/subscribe — stores a browser push subscription for the
 * signed-in user so the server can deliver notifications to their device.
 */
export async function POST(req: Request) {
  return withApi(async () => {
    rateLimit(`push:subscribe:${clientIp(req)}`, 20);
    const userId = await requireUserId();
    if (!isPushConfigured()) {
      return NextResponse.json(
        { success: false, message: "Push notifications are not configured" },
        { status: HttpStatus.InternalServerError }
      );
    }

    const body = await readJson<unknown>(req);
    const input = bodySchema.safeParse(body);
    if (!input.success) throw new ValidationAppError("Invalid push subscription");

    const now = new Date();
    const values = {
      userId,
      endpoint: input.data.endpoint,
      p256dh: input.data.keys.p256dh,
      auth: input.data.keys.auth,
      locale: input.data.locale ?? null,
      userAgent: req.headers.get("user-agent"),
      failureCount: 0,
      disabledAt: null,
      lastUsedAt: now,
      updatedAt: now,
    };

    await db
      .insert(pushSubscriptions)
      .values(values)
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: values,
      });

    return NextResponse.json(ok({ subscribed: true }, "Push subscription saved"), {
      status: HttpStatus.Ok,
    });
  });
}
