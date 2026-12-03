import { NextResponse } from "next/server";
import { withApi } from "@/lib/api";
import { ok, HttpStatus } from "@/lib/response";
import { getVapidPublicKey } from "@/lib/push";

/**
 * GET /api/push/vapid-public-key — public key used by the browser to
 * create push subscriptions. The private key never leaves the server.
 */
export async function GET() {
  return withApi(async () => {
    const publicKey = getVapidPublicKey();
    if (!publicKey) {
      return NextResponse.json(
        { success: false, message: "Push notifications are not configured" },
        { status: HttpStatus.InternalServerError }
      );
    }
    return NextResponse.json(ok({ publicKey }), {
      status: HttpStatus.Ok,
      headers: { "Cache-Control": "no-store" },
    });
  });
}
