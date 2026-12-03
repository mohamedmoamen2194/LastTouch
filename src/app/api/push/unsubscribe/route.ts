import { NextResponse } from "next/server";
import { z } from "zod";
import { withApi, readJson } from "@/lib/api";
import { ok, HttpStatus } from "@/lib/response";
import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { requireUserId } from "@/lib/auth/session";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { ValidationAppError } from "@/lib/errors";

const bodySchema = z.object({
  endpoint: z.string().url().max(2048),
});

/**
 * POST /api/push/unsubscribe — removes a push subscription owned by the
 * signed-in user.
 */
export async function POST(req: Request) {
  return withApi(async () => {
    rateLimit(`push:unsubscribe:${clientIp(req)}`, 20);
    const userId = await requireUserId();

    const body = await readJson<unknown>(req);
    const input = bodySchema.safeParse(body);
    if (!input.success) throw new ValidationAppError("Invalid push subscription");

    await db
      .delete(pushSubscriptions)
      .where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, input.data.endpoint)));

    return NextResponse.json(ok({ unsubscribed: true }, "Push subscription removed"), {
      status: HttpStatus.Ok,
    });
  });
}
