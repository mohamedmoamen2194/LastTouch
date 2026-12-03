import { db } from "@/db";
import {
  memberships,
  subscriptions,
  tenants,
  type BusinessType,
  type ThemeName,
} from "@/db/schema";
import { getBusinessTypeConfig } from "@/config/business-types";
import { slugify } from "@/lib/utils";
import { ConflictError, ValidationAppError } from "@/lib/errors";
import { eq } from "drizzle-orm";

export type CreateTenantInput = {
  userId: string;
  organizationId?: string;
  businessName: string;
  businessType: BusinessType;
  theme?: ThemeName;
  employeeLabel?: string;
  slug?: string;
  tagline?: string;
  phone?: string;
  currency?: string;
};

/**
 * Creates a tenant with minimal data (no mock services or team members).
 * The store owner must add these manually or through subscription approval.
 */
export async function createTenant(input: CreateTenantInput) {
  const name = input.businessName?.trim();
  if (!name) throw new ValidationAppError("Business name is required");

  const biz = getBusinessTypeConfig(input.businessType);
  const slug = input.slug?.trim()
    ? slugify(input.slug)
    : `${slugify(name)}-${Math.floor(Math.random() * 1000)}`;

  const [existing] = await db.select().from(tenants).where(eq(tenants.slug, slug)).limit(1);
  if (existing) throw new ConflictError("That store address is already taken");

  const [tenant] = await db
    .insert(tenants)
    .values({
      organizationId: input.organizationId ?? null,
      slug,
      businessName: name,
      businessType: input.businessType,
      subscriptionPlan: "free",
      theme: input.theme ?? biz.theme,
      employeeLabel: input.employeeLabel ?? biz.employeeLabel,
      tagline: biz.label,
      phone: input.phone ?? null,
      currency: input.currency ?? "EGP",
      marketplaceEnabled: true,
    })
    .returning();

  await db.insert(memberships).values({
    tenantId: tenant.id,
    userId: input.userId,
    role: "owner",
    active: true,
  });

  await db
    .insert(subscriptions)
    .values({
      tenantId: tenant.id,
      plan: "free",
      status: "active",
      renewalDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    })
    .onConflictDoNothing();

  return tenant;
}