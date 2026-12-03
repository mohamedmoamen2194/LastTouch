import { NextResponse } from "next/server";
import { db } from "@/db";
import { appointments, tenants, appointmentEmployees, employees } from "@/db/schema";
import { and, eq, inArray, gte, lt } from "drizzle-orm";
import { withApi } from "@/lib/api";
import { ok } from "@/lib/response";
import { ValidationAppError } from "@/lib/errors";
import { sendPushToUser, getTenantOwnerUserIds, getEmployeeUserIds } from "@/lib/push";
import type { Locale } from "@/i18n/routing";

function getLocaleFromHeaders(headers: Headers): Locale {
  const acceptLang = headers.get("accept-language") ?? "";
  return acceptLang.toLowerCase().startsWith("ar") ? "ar" : "en";
}

async function getAssignedEmployeeUserIdsForAppointment(apptId: string, defaultEmployeeId: string | null | undefined): Promise<string[]> {
  const [appt] = await db
    .select({ employeeId: appointments.employeeId })
    .from(appointments)
    .where(eq(appointments.id, apptId));

  const assignedRows = await db
    .select({ employeeId: appointmentEmployees.employeeId })
    .from(appointmentEmployees)
    .where(eq(appointmentEmployees.appointmentId, apptId));

  const empIds = [appt?.employeeId, ...assignedRows.map((r) => r.employeeId)].filter(
    (id): id is string => Boolean(id)
  );
  return getEmployeeUserIds([...new Set(empIds)]);
}

export async function POST(req: Request) {
  return withApi(async () => {
    const url = new URL(req.url);
    const type = url.searchParams.get("type");
    const slug = url.searchParams.get("slug");

    if (type === "morning" && slug) {
      const [tenant] = await db
        .select({ id: tenants.id, businessName: tenants.businessName, timezone: tenants.timezone, slug: tenants.slug })
        .from(tenants)
        .where(eq(tenants.slug, slug))
        .limit(1);

      if (!tenant) throw new ValidationAppError("Tenant not found");

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);

      const rows = await db
        .select()
        .from(appointments)
        .where(
          and(
            eq(appointments.tenantId, tenant.id),
            gte(appointments.appointmentDate, today),
            lt(appointments.appointmentDate, tomorrow),
            inArray(appointments.status, ["pending", "confirmed"])
          )
        );

      const locale = getLocaleFromHeaders(req.headers);

      for (const appt of rows) {
        const ownerUserIds = await getTenantOwnerUserIds(appt.tenantId);
        const assignedUserIds = await getAssignedEmployeeUserIdsForAppointment(appt.id, appt.employeeId);

        for (const userId of ownerUserIds) {
          void sendPushToUser(userId, {
            title: locale === "ar" ? "موعد الصباح!" : "Good morning!",
            body: `${tenant.businessName} • ${appt.startTime}`,
            url: `/${locale}/${tenant.slug}/dashboard`,
            tag: `morning-${appt.id}`,
          }).catch(() => {});
        }
        for (const userId of assignedUserIds) {
          void sendPushToUser(userId, {
            title: locale === "ar" ? "موعد الصباح!" : "Good morning!",
            body: `${tenant.businessName} • ${appt.startTime}`,
            url: `/${locale}/${tenant.slug}/appointments`,
            tag: `morning-${appt.id}-worker`,
          }).catch(() => {});
        }
      }

      return NextResponse.json(ok({ sent: rows.length, type: "morning" }, "Morning reminders sent"));
    }

    if (type === "30min" && slug) {
      const [tenant] = await db
        .select({ id: tenants.id, businessName: tenants.businessName, timezone: tenants.timezone, slug: tenants.slug })
        .from(tenants)
        .where(eq(tenants.slug, slug))
        .limit(1);

      if (!tenant) throw new ValidationAppError("Tenant not found");

      const now = new Date();
      const windowStart = new Date(now.getTime() + 30 * 60 * 1000 - 5 * 60 * 1000);
      const windowEnd = new Date(now.getTime() + 30 * 60 * 1000 + 5 * 60 * 1000);

      const rows = await db
        .select()
        .from(appointments)
        .where(
          and(
            eq(appointments.tenantId, tenant.id),
            gte(appointments.startTime, windowStart.toISOString().split("T")[1]),
            lt(appointments.startTime, windowEnd.toISOString().split("T")[1]),
            inArray(appointments.status, ["pending", "confirmed"])
          )
        );

      const locale = getLocaleFromHeaders(req.headers);

      for (const appt of rows) {
        const ownerUserIds = await getTenantOwnerUserIds(appt.tenantId);
        const assignedUserIds = await getAssignedEmployeeUserIdsForAppointment(appt.id, appt.employeeId);

        for (const userId of ownerUserIds) {
          void sendPushToUser(userId, {
            title: locale === "ar" ? "موعدك قريب" : "Your appointment is soon",
            body: `${tenant.businessName} • ${appt.startTime} بعد 30 دقيقة`,
            url: `/${locale}/${tenant.slug}/dashboard`,
            tag: `30min-${appt.id}`,
          }).catch(() => {});
        }
        for (const userId of assignedUserIds) {
          void sendPushToUser(userId, {
            title: locale === "ar" ? "موعدك قريب" : "Your appointment is soon",
            body: `${tenant.businessName} • ${appt.startTime} بعد 30 دقيقة`,
            url: `/${locale}/${tenant.slug}/appointments`,
            tag: `30min-${appt.id}-worker`,
          }).catch(() => {});
        }
      }

      return NextResponse.json(ok({ sent: rows.length, type: "30min" }, "30-min reminders sent"));
    }

    throw new ValidationAppError("Invalid reminder type");
  });
}