import { and, avg, count, eq, isNotNull, isNull, notInArray } from "drizzle-orm";
import { db } from "@/db";
import { appointments, employees, reviews, visits } from "@/db/schema";
import { NotFoundError, ValidationAppError } from "@/lib/errors";
import { assertManageAccess } from "@/lib/marketplace/booking-manage";
import { readGuestBookingToken } from "@/lib/marketplace/guest-access";

export type ReviewInput = {
  slug: string;
  visitId?: string | null;
  appointmentId?: string | null;
  /** Store rating, 1..5. */
  rating: number;
  /** Worker rating, 1..5. Optional (only when the visit has a worker). */
  workerRating?: number | null;
  comment?: string | null;
  employeeId?: string | null;
  guestToken?: string;
};

export type RatingSummary = { avg: number; count: number };

function isValidRating(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 5;
}

/** Store rating only counts reviews that are not tied to a specific worker. */
export async function getStoreRating(tenantId: string): Promise<RatingSummary> {
  const [row] = await db
    .select({ avg: avg(reviews.rating), count: count(reviews.id) })
    .from(reviews)
    .where(
      and(
        eq(reviews.tenantId, tenantId),
        isNull(reviews.employeeId),
        notInArray(reviews.status, ["hidden", "reported"]),
      ),
    );
  return { avg: Number(row?.avg ?? 0), count: Number(row?.count ?? 0) };
}

/** Per-worker rating summary, keyed by employee id. */
export async function getTenantWorkerRatings(tenantId: string): Promise<Map<string, RatingSummary>> {
  const rows = await db
    .select({
      employeeId: reviews.employeeId,
      avg: avg(reviews.rating),
      count: count(reviews.id),
    })
    .from(reviews)
    .where(
      and(
        eq(reviews.tenantId, tenantId),
        isNotNull(reviews.employeeId),
        notInArray(reviews.status, ["hidden", "reported"]),
      ),
    )
    .groupBy(reviews.employeeId);

  const out = new Map<string, RatingSummary>();
  for (const row of rows) {
    if (row.employeeId) {
      out.set(row.employeeId, { avg: Number(row.avg ?? 0), count: Number(row.count ?? 0) });
    }
  }
  return out;
}

/**
 * Creates the ratings for a completed appointment. Two rows are stored when a
 * worker is rated: one store review (employeeId null) and one worker review
 * (employeeId set). One review per target per appointment is enforced here.
 */
export async function createPublicReview(
  tenantId: string,
  input: ReviewInput,
  auth?: { userId?: string | null; guestToken?: string },
) {
  const storeRating = Number(input.rating);
  if (!isValidRating(storeRating)) {
    throw new ValidationAppError("Rating must be between 1 and 5");
  }
  const workerRating = input.workerRating == null ? null : Number(input.workerRating);
  if (workerRating != null && !isValidRating(workerRating)) {
    throw new ValidationAppError("Worker rating must be between 1 and 5");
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
    .select({
      id: appointments.id,
      customerId: appointments.customerId,
      status: appointments.status,
      tenantId: appointments.tenantId,
      employeeId: appointments.employeeId,
    })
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

  // The worker being rated: an explicit employee on this tenant, else the
  // appointment's primary worker.
  let workerId = appt.employeeId ?? null;
  if (input.employeeId) {
    const [emp] = await db
      .select({ id: employees.id })
      .from(employees)
      .where(and(eq(employees.id, input.employeeId), eq(employees.tenantId, tenantId)))
      .limit(1);
    if (emp) workerId = emp.id;
  }

  let storeCreated = false;
  let workerCreated = false;

  // Store review (one per appointment, target = the store).
  const [existingStore] = await db
    .select({ id: reviews.id })
    .from(reviews)
    .where(
      and(
        eq(reviews.tenantId, tenantId),
        eq(reviews.appointmentId, appointmentId),
        isNull(reviews.employeeId),
      ),
    )
    .limit(1);
  if (!existingStore) {
    const [created] = await db
      .insert(reviews)
      .values({
        tenantId,
        appointmentId,
        visitId,
        customerId,
        employeeId: null,
        rating: storeRating,
        comment: input.comment?.trim() || null,
        status: "published",
      })
      .onConflictDoNothing()
      .returning();
    storeCreated = Boolean(created);

    // The visit may already be linked to a legacy review under a different
    // target. Only the visit link is unique, so retry without it (appointment
    // and target are still deduped) so the store rating is not lost.
    if (!created) {
      const [raced] = await db
        .select({ id: reviews.id })
        .from(reviews)
        .where(
          and(
            eq(reviews.tenantId, tenantId),
            eq(reviews.appointmentId, appointmentId),
            isNull(reviews.employeeId),
          ),
        )
        .limit(1);
      if (!raced) {
        const [fallback] = await db
          .insert(reviews)
          .values({
            tenantId,
            appointmentId,
            visitId: null,
            customerId,
            employeeId: null,
            rating: storeRating,
            comment: input.comment?.trim() || null,
            status: "published",
          })
          .onConflictDoNothing()
          .returning();
        storeCreated = Boolean(fallback);
      }
    }
  }

  // Worker review (one per appointment per worker). Comment lives on the
  // store review only, so it is not duplicated.
  if (workerId && workerRating != null) {
    const [existingWorker] = await db
      .select({ id: reviews.id })
      .from(reviews)
      .where(
        and(
          eq(reviews.tenantId, tenantId),
          eq(reviews.appointmentId, appointmentId),
          eq(reviews.employeeId, workerId),
        ),
      )
      .limit(1);
    if (!existingWorker) {
      const [created] = await db
        .insert(reviews)
        .values({
          tenantId,
          appointmentId,
          visitId: null,
          customerId,
          employeeId: workerId,
          rating: workerRating,
          comment: null,
          status: "published",
        })
        .onConflictDoNothing()
        .returning();
      workerCreated = Boolean(created);
    }
  }

  return { created: storeCreated || workerCreated, storeCreated, workerCreated };
}
