import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { appointments, reviews, visits } from "@/db/schema";
import { NotFoundError, ValidationAppError } from "@/lib/errors";
import { assertManageAccess } from "@/lib/marketplace/booking-manage";
import { readGuestBookingToken } from "@/lib/marketplace/guest-access";

export type ReviewInput = {
  slug: string;
  visitId?: string | null;
  appointmentId?: string | null;
  rating: number;
  comment?: string | null;
  employeeId?: string | null;
  guestToken?: string;
};

export async function createPublicReview(tenantId: string, input: ReviewInput, auth?: { userId?: string | null; guestToken?: string }) {
  const rating = Number(input.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new ValidationAppError("Rating must be between 1 and 5");
  }

  let appointmentId = input.appointmentId ?? null;
  let customerId: string | null = null;
  const visitId = input.visitId ?? null;

  if (visitId) {
    const [visit] = await db
      .select()
      .from(visits)
      .where(and(eq(visits.id, visitId), eq(visits.tenantId, tenantId)))
      .limit(1);
    if (!visit) throw new NotFoundError("Visit not found");
    if (visit.status !== "checked_out") throw new ValidationAppError("Visit is not complete yet");
    appointmentId = visit.appointmentId ?? appointmentId;
    customerId = visit.customerId ?? null;
  }

  if (!appointmentId) throw new ValidationAppError("A completed visit is required");

  const [appt] = await db
    .select({ id: appointments.id, customerId: appointments.customerId, status: appointments.status, tenantId: appointments.tenantId })
    .from(appointments)
    .where(and(eq(appointments.id, appointmentId), eq(appointments.tenantId, tenantId)))
    .limit(1);
  if (!appt) throw new NotFoundError("Appointment not found");
  if (appt.status !== "completed") throw new ValidationAppError("Appointment is not complete yet");
  // if auth/guest context provided, ensure caller owns this booking
  const token = readGuestBookingToken(auth?.guestToken ?? input.guestToken);
  if (auth?.userId || token) {
    await assertManageAccess({ appointmentId, userId: auth?.userId, tokenPayload: token, tenantId });
  }
  customerId = customerId ?? appt.customerId ?? null;

  // One review per appointment. The visit unique index only covers checkout
  // ratings, so also guard history-card ratings (which have no visitId).
  const [existing] = await db
    .select({ id: reviews.id })
    .from(reviews)
    .where(and(eq(reviews.tenantId, tenantId), eq(reviews.appointmentId, appointmentId)))
    .limit(1);
  if (existing) return { created: false, review: null };

  const [created] = await db
    .insert(reviews)
    .values({
      tenantId,
      appointmentId,
      visitId,
      customerId,
      employeeId: input.employeeId ?? null,
      rating,
      comment: input.comment?.trim() || null,
      status: "pending",
    })
    .onConflictDoNothing()
    .returning();

  return { created: Boolean(created), review: created ?? null };
}
