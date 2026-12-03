import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { withApi } from "@/lib/api";
import { ok, HttpStatus } from "@/lib/response";
import { ValidationAppError, ForbiddenError } from "@/lib/errors";
import { getDashboardAccess } from "@/lib/tenant/dashboard";
import { canManageBilling } from "@/lib/permissions";

const MAX_BYTES = 6 * 1024 * 1024; // 6 MB
const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
  "application/pdf",
]);

/**
 * POST /api/tenant/subscription/receipt?slug=...
 * Uploads a payment receipt for a subscription request.
 *
 * Deliberately does NOT require an active subscription: the plans UI is
 * shown exactly when the store is expired/unsubscribed, so the usual
 * `assertSubscriptionAccess` gate would block the very users who need to
 * submit a receipt. Billing permission is still enforced.
 */
export async function POST(req: Request) {
  return withApi(async () => {
    const url = new URL(req.url);
    const slug = url.searchParams.get("slug");
    if (!slug) throw new ValidationAppError("Missing tenant slug");

    const ctx = await getDashboardAccess(slug);
    if (!canManageBilling(ctx.role)) throw new ForbiddenError();

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new ValidationAppError("Missing file field");
    if (!ALLOWED_MIME_TYPES.has(file.type))
      throw new ValidationAppError("Only PNG, JPEG, WebP, GIF, AVIF or PDF files are allowed");
    if (file.size > MAX_BYTES) throw new ValidationAppError("Receipt must be 6 MB or smaller");
    if (file.size === 0) throw new ValidationAppError("Receipt is empty");

    const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
    const key = `${ctx.tenantId}/receipts/${Date.now()}.${ext}`;

    const blob = await put(key, file, {
      access: "public",
      contentType: file.type,
      cacheControlMaxAge: 60 * 60 * 24,
    });

    return NextResponse.json(ok({ url: blob.url }, "Receipt uploaded"), {
      status: HttpStatus.Created,
    });
  });
}
