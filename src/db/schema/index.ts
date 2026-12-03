import {
  pgTable,
  pgEnum,
  uuid,
  text,
  timestamp,
  boolean,
  integer,
  numeric,
  jsonb,
  varchar,
  primaryKey,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/**
 * Shared helpers
 */
export const id = uuid("id")
  .primaryKey()
  .default(sql`gen_random_uuid()`);
export const createdAt = timestamp("created_at", { withTimezone: true })
  .defaultNow()
  .notNull();
export const updatedAt = timestamp("updated_at", { withTimezone: true })
  .defaultNow()
  .notNull();
export const deletedAt = timestamp("deleted_at", { withTimezone: true });

/**
 * Core enums (stored as varchar to remain config-driven and migration-friendly)
 */
export const BUSINESS_TYPES = [
  "barber_shop",
  "hair_salon",
  "nail_studio",
  "beauty_center",
  "spa",
  "makeup_studio",
  "wellness_center",
] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];

export const THEMES = [
  "modern_men",
  "luxury_women",
  "scandinavian",
  "minimal",
  "elegant_white",
  "premium_black",
  "coffee",
  "emerald",
] as const;
export type ThemeName = (typeof THEMES)[number];

export const SUBSCRIPTION_PLANS = ["free", "pro", "ai", "enterprise"] as const;
export type SubscriptionPlan = (typeof SUBSCRIPTION_PLANS)[number];

export const SUBSCRIPTION_STATUSES = ["active", "trial", "expired", "cancelled", "grace", "pending"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const BILLING_PERIODS = ["monthly", "semiannual", "annual"] as const;
export type BillingPeriod = (typeof BILLING_PERIODS)[number];

/** 1 month / 6 months / 12 months. */
export const BILLING_PERIOD_MONTHS: Record<BillingPeriod, number> = {
  monthly: 1,
  semiannual: 6,
  annual: 12,
};

/**
 * Constrained choices (Postgres enums) so manual DB edits are pick-lists
 * instead of free text.
 */
export const subscriptionPlanEnum = pgEnum("subscription_plan", SUBSCRIPTION_PLANS);
export const subscriptionStatusEnum = pgEnum("subscription_status", SUBSCRIPTION_STATUSES);
export const billingPeriodEnum = pgEnum("billing_period", BILLING_PERIODS);

export const ROLES = ["owner", "manager", "cashier", "employee", "customer"] as const;
export type Role = (typeof ROLES)[number];

/** Access roles that can own a staff panel (never customer). */
export const STAFF_ROLES = ["manager", "cashier", "employee"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const APPOINTMENT_STATUSES = [
  "pending",
  "confirmed",
  "completed",
  "cancelled",
  "no_show",
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const APPOINTMENT_SOURCES = [
  "dashboard",
  "website",
  "whatsapp",
  "ai",
  "marketplace",
  "walk_in",
] as const;
export type AppointmentSource = (typeof APPOINTMENT_SOURCES)[number];

export const CLIENT_ARRIVAL_STATUSES = ["at_home", "on_my_way", "five_min", "arrived"] as const;
export type ClientArrivalStatus = (typeof CLIENT_ARRIVAL_STATUSES)[number];

export const NOTIFICATION_CHANNELS = ["email", "in_app", "whatsapp", "sms", "push"] as const;
export const NOTIFICATION_STATUSES = ["pending", "sent", "delivered", "opened", "failed"] as const;

export const REVIEW_STATUSES = ["pending", "published", "hidden", "reported"] as const;

export const VISIT_STATUSES = ["checked_in", "checked_out"] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

export const PAYMENT_METHODS = ["cash", "card", "wallet", "online", "split"] as const;
export const PAYMENT_STATUSES = ["pending", "paid", "partial", "refunded", "failed"] as const;

/**
 * Future-proof grouping entity. Initially every tenant belongs to one organization.
 */
export const organizations = pgTable("organizations", {
  id,
  name: text("name").notNull(),
  slug: varchar("slug", { length: 100 }).notNull().unique(),
  logoUrl: text("logo_url"),
  ownerUserId: text("owner_user_id"),
  createdAt,
  updatedAt,
});

/**
 * Represents one business (tenant).
 */
export const tenants = pgTable(
  "tenants",
  {
    id,
    organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "set null" }),
    slug: varchar("slug", { length: 120 }).notNull(),
    businessName: text("business_name").notNull(),
    businessType: varchar("business_type", { length: 40 }).$type<BusinessType>().notNull(),
    subscriptionPlan: subscriptionPlanEnum("subscription_plan").default("free").notNull(),
    theme: varchar("theme", { length: 40 }).$type<ThemeName>().default("modern_men").notNull(),
    employeeLabel: text("employee_label").default("Professional"),
    logoUrl: text("logo_url"),
    coverUrl: text("cover_url"),
    shopImages: jsonb("shop_images").$type<string[]>().default(sql`'[]'::jsonb`).notNull(),
    phone: varchar("phone", { length: 30 }),
    email: text("email"),
    whatsapp: varchar("whatsapp", { length: 30 }),
    website: text("website"),
    description: text("description"),
    tagline: text("tagline"),
    timezone: varchar("timezone", { length: 60 }).default("Africa/Cairo").notNull(),
    locale: varchar("locale", { length: 10 }).default("en").notNull(),
    currency: varchar("currency", { length: 10 }).default("EGP").notNull(),
    marketplaceEnabled: boolean("marketplace_enabled").default(true).notNull(),
    marketplaceVisibility: varchar("marketplace_visibility", { length: 20 }).default("private").notNull(),
    active: boolean("active").default(true).notNull(),
    createdAt,
    updatedAt,
    deletedAt,
  },
  (t) => [
    uniqueIndex("tenants_slug_unique").on(t.slug),
    index("tenants_org_idx").on(t.organizationId),
    index("tenants_type_idx").on(t.businessType),
  ]
);

/**
 * Physical branches.
 */
export const locations = pgTable(
  "locations",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    name: text("name").notNull(),
    address: text("address"),
    latitude: numeric("latitude", { precision: 10, scale: 7 }),
    longitude: numeric("longitude", { precision: 10, scale: 7 }),
    city: text("city"),
    governorate: text("governorate"),
    postalCode: varchar("postal_code", { length: 20 }),
    phone: varchar("phone", { length: 30 }),
    active: boolean("active").default(true).notNull(),
    createdAt,
    updatedAt,
  },
  (t) => [index("locations_tenant_idx").on(t.tenantId), index("locations_tenant_active_idx").on(t.tenantId, t.active)]
);

/**
 * Maps platform users to tenants with a role.
 */
export const memberships = pgTable(
  "memberships",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    userId: text("user_id").notNull(), // Clerk user id
    role: varchar("role", { length: 20 }).$type<Role>().default("employee").notNull(),
    /**
     * Explicit per-member permission grants. NULL = use the role defaults
     * (ROLE_PERMISSIONS). An array — even an empty one — is authoritative,
     * which lets an owner revoke a permission a role would normally get.
     */
    permissions: jsonb("permissions").$type<string[]>(),
    active: boolean("active").default(true).notNull(),
    invitedBy: text("invited_by"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).defaultNow(),
    createdAt,
    updatedAt,
  },
  (t) => [
    uniqueIndex("memberships_user_tenant_unique").on(t.userId, t.tenantId),
    index("memberships_tenant_idx").on(t.tenantId),
    index("memberships_user_idx").on(t.userId),
  ]
);

/**
 * Generic employee table. Never hardcode "barber".
 */
export const employees = pgTable(
  "employees",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    locationId: uuid("location_id").references(() => locations.id, { onDelete: "set null" }),
    userId: text("user_id"), // optional link to a Clerk account (employee login)
    firstName: text("first_name").notNull(),
    lastName: text("last_name"),
    displayName: text("display_name"),
    role: text("role"), // job role, e.g. "Barber", "Receptionist" — free text per tenant
    salary: numeric("salary", { precision: 12, scale: 2 }), // optional monthly pay
    bio: text("bio"),
    imageUrl: text("image_url"),
    phone: varchar("phone", { length: 30 }),
    email: text("email"),
    yearsExperience: integer("years_experience").default(0),
    hireDate: timestamp("hire_date", { withTimezone: true }),
    rating: numeric("rating", { precision: 3, scale: 2 }).default("0"),
    isGeneral: boolean("is_general").default(false).notNull(),
    /** When true, this worker can be booked for home-visit services. */
    homeVisit: boolean("home_visit").default(false).notNull(),
    /** Cashiers / receptionists / managers are staff but not bookable. */
    isBookable: boolean("is_bookable").default(true).notNull(),
    /** Panel access role requested by the owner (actual grant lives on memberships). */
    accessRole: varchar("access_role", { length: 20 }).$type<Role>(),
    active: boolean("active").default(true).notNull(),
    createdAt,
    updatedAt,
    deletedAt,
  },
  (t) => [
    index("employees_tenant_idx").on(t.tenantId),
    index("employees_tenant_active_idx").on(t.tenantId, t.active),
  ]
);

/**
 * Many-to-many: which services an employee may perform.
 */
export const employeeServices = pgTable(
  "employee_services",
  {
    employeeId: uuid("employee_id")
      .references(() => employees.id, { onDelete: "cascade" })
      .notNull(),
    serviceId: uuid("service_id")
      .references(() => services.id, { onDelete: "cascade" })
      .notNull(),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.employeeId, t.serviceId] })]
);

/**
 * Weekly availability per employee. One record per weekday.
 */
export const workingHours = pgTable(
  "working_hours",
  {
    id,
    employeeId: uuid("employee_id")
      .references(() => employees.id, { onDelete: "cascade" })
      .notNull(),
    weekday: integer("weekday").notNull(), // 0 = Sunday
    startTime: text("start_time").notNull(), // "09:00"
    endTime: text("end_time").notNull(), // "22:00"
  },
  (t) => [
    index("wh_employee_idx").on(t.employeeId),
    uniqueIndex("wh_employee_weekday_unique").on(t.employeeId, t.weekday),
  ]
);

/**
 * Daily breaks (lunch, prayer, etc).
 */
export const breaks = pgTable(
  "breaks",
  {
    id,
    employeeId: uuid("employee_id")
      .references(() => employees.id, { onDelete: "cascade" })
      .notNull(),
    weekday: integer("weekday").notNull(),
    startTime: text("start_time").notNull(),
    endTime: text("end_time").notNull(),
  },
  (t) => [index("breaks_employee_idx").on(t.employeeId)]
);

/**
 * Vacation / sick leave / holidays.
 */
export const timeOff = pgTable(
  "time_off",
  {
    id,
    employeeId: uuid("employee_id")
      .references(() => employees.id, { onDelete: "cascade" })
      .notNull(),
    startDate: timestamp("start_date", { withTimezone: true }).notNull(),
    endDate: timestamp("end_date", { withTimezone: true }).notNull(),
    type: varchar("type", { length: 20 }).default("vacation").notNull(),
    reason: text("reason"),
  },
  (t) => [index("time_off_employee_idx").on(t.employeeId)]
);

/**
 * Customers (owned by tenant).
 */
export const customers = pgTable(
  "customers",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name"),
    phone: varchar("phone", { length: 30 }),
    email: text("email"),
    birthday: timestamp("birthday", { withTimezone: true }),
    gender: varchar("gender", { length: 20 }),
    notes: text("notes"),
    marketingConsent: boolean("marketing_consent").default(false).notNull(),
    emailConsent: boolean("email_consent").default(false).notNull(),
    smsConsent: boolean("sms_consent").default(false).notNull(),
    whatsappConsent: boolean("whatsapp_consent").default(false).notNull(),
    loyaltyPoints: integer("loyalty_points").default(0).notNull(),
    lifetimePoints: integer("lifetime_points").default(0).notNull(),
    redeemedPoints: integer("redeemed_points").default(0).notNull(),
    preferredEmployeeId: uuid("preferred_employee_id").references(() => employees.id, { onDelete: "set null" }),
    totalSpent: numeric("total_spent", { precision: 12, scale: 2 }).default("0").notNull(),
    visitCount: integer("visit_count").default(0).notNull(),
    noShowCount: integer("no_show_count").default(0).notNull(),
    cancellationCount: integer("cancellation_count").default(0).notNull(),
    lastVisitAt: timestamp("last_visit_at", { withTimezone: true }),
    tags: jsonb("tags").$type<string[]>().default(sql`'[]'::jsonb`),
    aiSummary: text("ai_summary"),
    createdAt,
    updatedAt,
    deletedAt,
  },
  (t) => [
    index("customers_tenant_idx").on(t.tenantId),
    uniqueIndex("customers_tenant_phone_unique").on(t.tenantId, t.phone),
  ]
);

/**
 * Service categories (owner-defined).
 */
export const serviceCategories = pgTable(
  "service_categories",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    name: text("name").notNull(),
    icon: text("icon"),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt,
    updatedAt,
  },
  (t) => [index("sc_tenant_idx").on(t.tenantId)]
);

/**
 * Services - every service created by tenant, nothing hardcoded.
 */
export const services = pgTable(
  "services",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    categoryId: uuid("category_id").references(() => serviceCategories.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    description: text("description"),
    descriptionAr: text("description_ar"),
    imageUrl: text("image_url"),
    durationMinutes: integer("duration_minutes").notNull(),
    bufferBefore: integer("buffer_before").default(0).notNull(),
    bufferAfter: integer("buffer_after").default(0).notNull(),
    price: numeric("price", { precision: 12, scale: 2 }).default("0").notNull(),
    /** When true, this service is delivered at the client's home. */
    homeVisit: boolean("home_visit").default(false).notNull(),
    active: boolean("active").default(true).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt,
    updatedAt,
    deletedAt,
  },
  (t) => [
    index("services_tenant_idx").on(t.tenantId),
    index("services_tenant_cat_idx").on(t.tenantId, t.categoryId),
    index("services_tenant_active_idx").on(t.tenantId, t.active),
    index("services_tenant_homevisit_idx").on(t.tenantId, t.homeVisit),
  ]
);

/**
 * Packages combine multiple services.
 */
export const packages = pgTable(
  "packages",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    description: text("description"),
    descriptionAr: text("description_ar"),
    price: numeric("price", { precision: 12, scale: 2 }).default("0").notNull(),
    /** When true, this package is delivered at the client's home. */
    homeVisit: boolean("home_visit").default(false).notNull(),
    active: boolean("active").default(true).notNull(),
    createdAt,
    updatedAt,
    deletedAt,
  },
  (t) => [index("packages_tenant_idx").on(t.tenantId)]
);

export const packageServices = pgTable(
  "package_services",
  {
    packageId: uuid("package_id")
      .references(() => packages.id, { onDelete: "cascade" })
      .notNull(),
    serviceId: uuid("service_id")
      .references(() => services.id, { onDelete: "cascade" })
      .notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
  },
  (t) => [primaryKey({ columns: [t.packageId, t.serviceId] })]
);

/**
 * Add-ons (optional extras).
 */
export const addons = pgTable(
  "addons",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    name: text("name").notNull(),
    description: text("description"),
    price: numeric("price", { precision: 12, scale: 2 }).default("0").notNull(),
    durationMinutes: integer("duration_minutes").default(0).notNull(),
    active: boolean("active").default(true).notNull(),
  },
  (t) => [index("addons_tenant_idx").on(t.tenantId)]
);

/**
 * Appointments - the heart of the platform.
 */
export const appointments = pgTable(
  "appointments",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    locationId: uuid("location_id").references(() => locations.id, { onDelete: "set null" }),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
    /** Platform client account (Clerk user id) that made this booking, if signed in. */
    clientUserId: text("client_user_id"),
    employeeId: uuid("employee_id").references(() => employees.id, { onDelete: "set null" }),
    packageId: uuid("package_id").references(() => packages.id, { onDelete: "set null" }),
    appointmentDate: timestamp("appointment_date", { withTimezone: true }).notNull(),
    startTime: text("start_time").notNull(), // "10:00"
    endTime: text("end_time").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    status: varchar("status", { length: 20 }).$type<AppointmentStatus>().default("pending").notNull(),
    /** Human-friendly reference the customer can copy and search publicly. */
    trackingNumber: varchar("tracking_number", { length: 24 })
      .default(sql`'LT-' || upper(substr(md5(gen_random_uuid()::text), 1, 8))`)
      .notNull(),
    price: numeric("price", { precision: 12, scale: 2 }).default("0").notNull(),
    notes: text("notes"),
    source: varchar("source", { length: 20 }).$type<AppointmentSource>().default("website").notNull(),
    /** Staff account that created a phone / walk-in booking, if any. */
    createdByUserId: text("created_by_user_id"),
    /** Home-visit bookings carry the client's address instead of a branch location. */
    homeVisit: boolean("home_visit").default(false).notNull(),
    homeAddress: text("home_address"),
    homeCity: text("home_city"),
    homeLatitude: numeric("home_latitude", { precision: 10, scale: 7 }),
    homeLongitude: numeric("home_longitude", { precision: 10, scale: 7 }),
    /** Optional live ETA/status set by the client (informational for the store). */
    clientArrivalStatus: varchar("client_arrival_status", { length: 20 }).$type<ClientArrivalStatus>(),
    clientArrivalUpdatedAt: timestamp("client_arrival_updated_at", { withTimezone: true }),
    cancelledBy: text("cancelled_by"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelReason: text("cancel_reason"),
    rescheduledFrom: timestamp("rescheduled_from", { withTimezone: true }),
    rescheduledBy: text("rescheduled_by"),
    rescheduledAt: timestamp("rescheduled_at", { withTimezone: true }),
    createdAt,
    updatedAt,
    deletedAt,
  },
  (t) => [
    uniqueIndex("appointments_tracking_unique").on(t.trackingNumber),
    index("appointments_tenant_idx").on(t.tenantId),
    index("appointments_tenant_date_idx").on(t.tenantId, t.appointmentDate),
    index("appointments_tenant_status_idx").on(t.tenantId, t.status),
    index("appointments_tenant_employee_idx").on(t.tenantId, t.employeeId),
    index("appointments_tenant_customer_idx").on(t.tenantId, t.customerId),
    index("appointments_client_idx").on(t.clientUserId),
    index("appointments_client_date_status_idx").on(t.clientUserId, t.appointmentDate, t.status),
    index("appointments_tenant_homevisit_idx").on(t.tenantId, t.homeVisit),
  ]
);

/**
 * Snapshot of services within an appointment (multi-service bookings).
 */
export const appointmentServices = pgTable(
  "appointment_services",
  {
    id,
    appointmentId: uuid("appointment_id")
      .references(() => appointments.id, { onDelete: "cascade" })
      .notNull(),
    serviceId: uuid("service_id").references(() => services.id, { onDelete: "set null" }),
    serviceNameSnapshot: text("service_name_snapshot").notNull(),
    durationSnapshot: integer("duration_snapshot").notNull(),
    priceSnapshot: numeric("price_snapshot", { precision: 12, scale: 2 }).default("0").notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
  },
  (t) => [index("appt_services_appt_idx").on(t.appointmentId)]
);

/**
 * Worker assignments per service within a multi-worker booking (packages).
 * One row per (appointment, service, worker); `serviceId` is null when a
 * single general worker covers the whole appointment.
 */
export const appointmentEmployees = pgTable(
  "appointment_employees",
  {
    id,
    appointmentId: uuid("appointment_id")
      .references(() => appointments.id, { onDelete: "cascade" })
      .notNull(),
    employeeId: uuid("employee_id")
      .references(() => employees.id, { onDelete: "set null" })
      .notNull(),
    serviceId: uuid("service_id").references(() => services.id, { onDelete: "set null" }),
    sortOrder: integer("sort_order").default(0).notNull(),
  },
  (t) => [index("appt_employees_appt_idx").on(t.appointmentId)]
);

export const appointmentAddons = pgTable(
  "appointment_addons",
  {
    id,
    appointmentId: uuid("appointment_id")
      .references(() => appointments.id, { onDelete: "cascade" })
      .notNull(),
    addonId: uuid("addon_id").references(() => addons.id, { onDelete: "set null" }),
    addonNameSnapshot: text("addon_name_snapshot").notNull(),
    priceSnapshot: numeric("price_snapshot", { precision: 12, scale: 2 }).default("0").notNull(),
  },
  (t) => [index("appt_addons_appt_idx").on(t.appointmentId)]
);

/**
 * Payments (future-ready).
 */
export const payments = pgTable(
  "payments",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    appointmentId: uuid("appointment_id").references(() => appointments.id, { onDelete: "set null" }),
    method: varchar("method", { length: 20 }).$type<(typeof PAYMENT_METHODS)[number]>().default("cash").notNull(),
    status: varchar("status", { length: 20 }).$type<(typeof PAYMENT_STATUSES)[number]>().default("pending").notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).default("0").notNull(),
    paidAmount: numeric("paid_amount", { precision: 12, scale: 2 }).default("0").notNull(),
    remainingAmount: numeric("remaining_amount", { precision: 12, scale: 2 }).default("0").notNull(),
    discount: numeric("discount", { precision: 12, scale: 2 }).default("0").notNull(),
    tax: numeric("tax", { precision: 12, scale: 2 }).default("0").notNull(),
    tip: numeric("tip", { precision: 12, scale: 2 }).default("0").notNull(),
    provider: text("provider"),
    providerReference: text("provider_reference"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => [index("payments_tenant_idx").on(t.tenantId), index("payments_appt_idx").on(t.appointmentId)]
);

/**
 * Coupons.
 */
export const coupons = pgTable(
  "coupons",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    code: varchar("code", { length: 60 }).notNull(),
    type: varchar("type", { length: 20 }).default("percentage").notNull(), // fixed | percentage
    value: numeric("value", { precision: 10, scale: 2 }).default("0").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    maxUses: integer("max_uses").default(0).notNull(),
    perCustomerLimit: integer("per_customer_limit").default(0).notNull(),
    minSpend: numeric("min_spend", { precision: 12, scale: 2 }).default("0").notNull(),
    active: boolean("active").default(true).notNull(),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("coupons_tenant_idx").on(t.tenantId),
    uniqueIndex("coupons_tenant_code_unique").on(t.tenantId, t.code),
  ]
);

/**
 * Reviews - only from completed appointments.
 */
export const reviews = pgTable(
  "reviews",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    appointmentId: uuid("appointment_id").references(() => appointments.id, { onDelete: "set null" }),
    /** Visit that produced this review (prevents duplicate checkout ratings). */
    visitId: uuid("visit_id"),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
    employeeId: uuid("employee_id").references(() => employees.id, { onDelete: "set null" }),
    serviceId: uuid("service_id").references(() => services.id, { onDelete: "set null" }),
    rating: integer("rating").notNull(), // 1..5
    comment: text("comment"),
    status: varchar("status", { length: 20 }).$type<(typeof REVIEW_STATUSES)[number]>().default("pending").notNull(),
    ownerReply: text("owner_reply"),
    pinned: boolean("pinned").default(false).notNull(),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("reviews_tenant_idx").on(t.tenantId),
    index("reviews_tenant_status_idx").on(t.tenantId, t.status),
    index("reviews_customer_idx").on(t.customerId),
    uniqueIndex("reviews_visit_unique").on(t.visitId),
  ]
);

/**
 * Internal notification center.
 */
export const notifications = pgTable(
  "notifications",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    recipientUserId: text("recipient_user_id"),
    channel: varchar("channel", { length: 20 }).$type<(typeof NOTIFICATION_CHANNELS)[number]>().default("in_app").notNull(),
    status: varchar("status", { length: 20 }).$type<(typeof NOTIFICATION_STATUSES)[number]>().default("pending").notNull(),
    category: text("category"),
    priority: varchar("priority", { length: 10 }).default("normal").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    deepLink: text("deep_link"),
    readAt: timestamp("read_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    openedAt: timestamp("opened_at", { withTimezone: true }),
    failedAt: timestamp("failed_at", { withTimezone: true }),
    retryCount: integer("retry_count").default(0).notNull(),
    providerResponse: text("provider_response"),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("notifications_tenant_created_idx").on(t.tenantId, t.createdAt),
    index("notifications_recipient_idx").on(t.recipientUserId),
  ]
);

/**
 * Web push subscriptions for installed PWA clients.
 */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id,
    userId: text("user_id").notNull(),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    locale: varchar("locale", { length: 10 }),
    failureCount: integer("failure_count").default(0).notNull(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    disabledAt: timestamp("disabled_at", { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => [
    uniqueIndex("push_subscriptions_endpoint_unique").on(t.endpoint),
    index("push_subscriptions_user_idx").on(t.userId),
  ]
);

/**
 * Customer timeline events.
 */
export const timelineEvents = pgTable(
  "timeline_events",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "cascade" }),
    type: text("type").notNull(), // created | booked | completed | reviewed | coupon_redeemed | campaign_sent ...
    title: text("title").notNull(),
    data: jsonb("data").$type<Record<string, unknown>>(),
    createdAt,
  },
  (t) => [
    index("timeline_tenant_customer_idx").on(t.tenantId, t.customerId),
    index("timeline_tenant_created_idx").on(t.tenantId, t.createdAt),
  ]
);

/**
 * Audit log - every sensitive operation recorded.
 */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id,
    tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "set null" }),
    actorUserId: text("actor_user_id"),
    action: text("action").notNull(),
    entity: text("entity"),
    entityId: uuid("entity_id"),
    previousValue: jsonb("previous_value").$type<Record<string, unknown>>(),
    newValue: jsonb("new_value").$type<Record<string, unknown>>(),
    ipAddress: text("ip_address"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt,
  },
  (t) => [
    index("audit_tenant_created_idx").on(t.tenantId, t.createdAt),
    index("audit_actor_idx").on(t.actorUserId),
  ]
);

/**
 * Shop visits (QR / phone check-in). A device scans the store QR (or the
 * client enters their phone): first touch opens a visit, the next one closes
 * it. `deviceKey` is a random per-browser id so the page knows whether THIS
 * device currently has an open visit.
 */
export const visits = pgTable(
  "visits",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
    customerName: text("customer_name"),
    phone: varchar("phone", { length: 30 }),
    deviceKey: varchar("device_key", { length: 64 }),
    /** Appointment this visit belongs to (null = plain store walk-in). */
    appointmentId: uuid("appointment_id").references(() => appointments.id, { onDelete: "set null" }),
    status: varchar("status", { length: 20 }).$type<VisitStatus>().default("checked_in").notNull(),
    checkInAt: timestamp("check_in_at", { withTimezone: true }).defaultNow().notNull(),
    checkOutAt: timestamp("check_out_at", { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("visits_tenant_idx").on(t.tenantId),
    index("visits_tenant_status_idx").on(t.tenantId, t.status),
    index("visits_tenant_device_idx").on(t.tenantId, t.deviceKey),
    index("visits_appointment_idx").on(t.appointmentId),
    index("visits_appointment_status_idx").on(t.appointmentId, t.status),
    // One open check-in per appointment — backs the idempotent scan insert.
    uniqueIndex("visits_open_appointment_unique")
      .on(t.appointmentId)
      .where(sql`${t.status} = 'checked_in'`),
  ]
);

export const PENDING_ACTION_STATUSES = ["pending", "confirmed", "cancelled", "expired"] as const;
export type PendingActionStatus = (typeof PENDING_ACTION_STATUSES)[number];

/**
 * Two-step write confirmations for the agent brain (dashboard chat now,
 * WhatsApp later). A write tool never executes directly: it stores a pending
 * row, the human confirms (button or YES reply), then executePendingAction
 * runs it once. Rows expire after 10 minutes and are single-use.
 */
export const agentPendingActions = pgTable(
  "agent_pending_actions",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    userId: text("user_id"),
    senderPhone: varchar("sender_phone", { length: 30 }),
    tool: text("tool").notNull(),
    args: jsonb("args").$type<Record<string, unknown>>().notNull(),
    summary: text("summary").notNull(),
    status: varchar("status", { length: 20 }).$type<PendingActionStatus>().default("pending").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("pending_actions_tenant_idx").on(t.tenantId),
    index("pending_actions_tenant_status_idx").on(t.tenantId, t.status),
  ]
);

/**
 * Subscriptions.
 */
export const subscriptions = pgTable(
  "subscriptions",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    plan: subscriptionPlanEnum("plan").default("free").notNull(),
    status: subscriptionStatusEnum("status").default("active").notNull(),
    billingPeriod: billingPeriodEnum("billing_period").default("monthly").notNull(),
    /** Enterprise/custom monthly list price in EGP (Basic=800, AI=1200 are fixed in code). */
    customMonthlyPrice: numeric("custom_monthly_price", { precision: 12, scale: 2 }).default("0").notNull(),
    notes: text("notes"),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    renewalDate: timestamp("renewal_date", { withTimezone: true }),
    expirationDate: timestamp("expiration_date", { withTimezone: true }),
    trialEnd: timestamp("trial_end", { withTimezone: true }),
    autoRenew: boolean("auto_renew").default(true).notNull(),
    paymentProvider: text("payment_provider"),
    providerReference: text("provider_reference"),
    createdAt,
    updatedAt,
  },
(t) => [uniqueIndex("subscriptions_tenant_unique").on(t.tenantId)]
  );

export const SUBSCRIPTION_REQUEST_STATUSES = ["pending", "approved", "rejected"] as const;
export type SubscriptionRequestStatus = (typeof SUBSCRIPTION_REQUEST_STATUSES)[number];

/**
 * Subscription requests (receipt upload flow).
 */
export const subscriptionRequests = pgTable(
  "subscription_requests",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    plan: subscriptionPlanEnum("plan").notNull(),
    billingPeriod: billingPeriodEnum("billing_period").default("monthly").notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).default("0").notNull(),
    receiptUrl: text("receipt_url"),
    status: varchar("status", { length: 20 }).$type<SubscriptionRequestStatus>().default("pending").notNull(),
    rejectionReason: text("rejection_reason"),
    adminNote: text("admin_note"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedBy: text("resolved_by"),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("subscription_requests_tenant_idx").on(t.tenantId),
    index("subscription_requests_status_idx").on(t.status),
  ]
);

/**
 * Invoices.
 */
export const invoices = pgTable(
  "invoices",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    invoiceNumber: text("invoice_number").notNull(),
    plan: varchar("plan", { length: 20 }).notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).default("0").notNull(),
    tax: numeric("tax", { precision: 12, scale: 2 }).default("0").notNull(),
    discount: numeric("discount", { precision: 12, scale: 2 }).default("0").notNull(),
    status: varchar("status", { length: 20 }).default("pending").notNull(),
    paymentMethod: text("payment_method"),
    issueDate: timestamp("issue_date", { withTimezone: true }).defaultNow().notNull(),
    dueDate: timestamp("due_date", { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => [index("invoices_tenant_idx").on(t.tenantId)]
);

/**
 * AI interaction logs.
 */
export const aiLogs = pgTable(
  "ai_logs",
  {
    id,
    tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "set null" }),
    userId: text("user_id"),
    assistantType: text("assistant_type"), // receptionist | crm | analytics | marketing | consultant
    provider: text("provider"),
    model: text("model"),
    prompt: text("prompt"),
    response: text("response"),
    tokensUsed: integer("tokens_used").default(0),
    latencyMs: integer("latency_ms").default(0),
    toolCalls: jsonb("tool_calls").$type<unknown[]>(),
    error: text("error"),
    createdAt,
  },
  (t) => [
    index("ai_logs_tenant_created_idx").on(t.tenantId, t.createdAt),
    index("ai_logs_user_idx").on(t.userId),
  ]
);

/**
 * Feature flags / announcements (platform-level).
 */
export const featureFlags = pgTable("feature_flags", {
  id,
  key: text("key").notNull().unique(),
  enabled: boolean("enabled").default(false).notNull(),
  scope: varchar("scope", { length: 20 }).default("global").notNull(), // global | plan | tenant
  plan: varchar("plan", { length: 20 }),
  tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "cascade" }),
  description: text("description"),
  updatedAt,
});

export const announcements = pgTable("announcements", {
  id,
  title: text("title").notNull(),
  body: text("body"),
  category: text("category"),
  publishedAt: timestamp("published_at", { withTimezone: true }).defaultNow(),
  createdAt,
});

/**
 * Platform client accounts (marketplace customers). One row per Clerk user;
 * holds cross-store identity so bookings, history and favorites follow the
 * client no matter which store they visit.
 */
export const clientProfiles = pgTable(
  "client_profiles",
  {
    id,
    userId: text("user_id").notNull(),
    fullName: text("full_name"),
    phone: varchar("phone", { length: 30 }),
    email: text("email"),
    /** male | female | null (not specified) */
    gender: varchar("gender", { length: 10 }),
    age: integer("age"),
    /** Permanent referral code (e.g. mohamedmoamen_123). Set once, never changes. */
    referralCode: varchar("referral_code", { length: 60 }),
    birthdate: timestamp("birthdate", { withTimezone: true }),
    avatarUrl: text("avatar_url"),
    createdAt,
    updatedAt,
  },
  (t) => [
    uniqueIndex("client_profiles_user_unique").on(t.userId),
    // A phone number or email may belong to exactly one account. NULLs are
    // exempt (Postgres unique skips NULL), so optional emails stay flexible.
    uniqueIndex("client_profiles_phone_unique").on(t.phone),
    uniqueIndex("client_profiles_email_unique").on(t.email),
    uniqueIndex("client_profiles_referral_unique").on(t.referralCode),
  ]
);

/**
 * Saved payment references per client account. Only non-sensitive display
 * data is stored (brand, last4, expiry) — full card numbers NEVER touch the
 * server (the form extracts them client-side before upload).
 */
export const clientPaymentMethods = pgTable(
  "client_payment_methods",
  {
    id,
    userId: text("user_id").notNull(),
    brand: varchar("brand", { length: 20 }).default("card").notNull(),
    last4: varchar("last4", { length: 4 }).notNull(),
    expMonth: integer("exp_month"),
    expYear: integer("exp_year"),
    holderName: text("holder_name"),
    isDefault: boolean("is_default").default(false).notNull(),
    createdAt,
  },
  (t) => [index("client_payments_user_idx").on(t.userId)]
);

/**
 * Points ledger per client account. Spend points accrue when an appointment
 * completes; referral conversions add bonus rows. Total = SUM(amount).
 * Unique refs make every grant idempotent (no double-grant on races).
 */
export const clientPointsLedger = pgTable(
  "client_points_ledger",
  {
    id,
    userId: text("user_id").notNull(),
    amount: integer("amount").notNull(),
    reason: varchar("reason", { length: 30 }).notNull(),
    refAppointmentId: uuid("ref_appointment_id"),
    refReferralId: uuid("ref_referral_id"),
    createdAt,
  },
  (t) => [
    index("points_ledger_user_idx").on(t.userId),
    uniqueIndex("points_ledger_appt_unique").on(t.userId, t.refAppointmentId),
    uniqueIndex("points_ledger_referral_unique").on(t.userId, t.refReferralId),
  ]
);

/**
 * Referrals: a client invites a store. One row per referred store;
 * amount is fixed 100 (EGP). Status: pending (store signed up, prize locked)
 * → earned (store activated a paid plan: Basic / AI / Enterprise) →
 * converted (points) | requested (cash-out) | paid.
 */
export const referrals = pgTable(
  "referrals",
  {
    id,
    code: varchar("code", { length: 60 }).notNull(),
    referrerUserId: text("referrer_user_id").notNull(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    amount: integer("amount").default(100).notNull(),
    status: varchar("status", { length: 20 }).default("earned").notNull(),
    createdAt,
    updatedAt,
  },
  (t) => [
    uniqueIndex("referrals_tenant_unique").on(t.tenantId),
    index("referrals_referrer_idx").on(t.referrerUserId),
    index("referrals_status_idx").on(t.status),
  ]
);

/**
 * Saved stores per client account.
 */
export const clientFavorites = pgTable(
  "client_favorites",
  {
    userId: text("user_id").notNull(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    createdAt,
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.tenantId] }),
    index("client_favorites_user_idx").on(t.userId),
  ]
);

/**
 * Owner-defined custom job titles. The built-in list lives in
 * src/config/business-types.ts; this table only holds additions.
 */
export const tenantStaffRoles = pgTable(
  "tenant_staff_roles",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    name: text("name").notNull(),
    isBookable: boolean("is_bookable").default(true).notNull(),
    accessRole: varchar("access_role", { length: 20 }).$type<Role>().default("employee").notNull(),
    createdAt,
  },
  (t) => [
    uniqueIndex("tenant_staff_roles_name_unique").on(t.tenantId, t.name),
    index("tenant_staff_roles_tenant_idx").on(t.tenantId),
  ]
);

/**
 * Single-use staff onboarding codes. The raw code is only returned once at
 * creation; only its SHA-256 hash is stored so a DB leak can't mint staff.
 * Codes expire after 7 days and are bound to one employee + access role.
 */
export const staffInvites = pgTable(
  "staff_invites",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    employeeId: uuid("employee_id")
      .references(() => employees.id, { onDelete: "cascade" })
      .notNull(),
    codeHash: text("code_hash").notNull(),
    accessRole: varchar("access_role", { length: 20 }).$type<Role>().notNull(),
    /** Effective permission grants snapshot applied when the invite is claimed. */
    permissions: jsonb("permissions").$type<string[]>(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    usedByUserId: text("used_by_user_id"),
    createdByUserId: text("created_by_user_id"),
    createdAt,
    updatedAt,
  },
  (t) => [
    uniqueIndex("staff_invites_code_unique").on(t.codeHash),
    index("staff_invites_employee_idx").on(t.employeeId),
    index("staff_invites_tenant_idx").on(t.tenantId),
  ]
);

/**
 * Worker attendance (arrive / leave) verified against the store geofence.
 * Every attempt is stored — verified=false keeps a rejected GPS attempt for
 * audit instead of silently discarding it.
 */
export const attendanceLogs = pgTable(
  "attendance_logs",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    employeeId: uuid("employee_id")
      .references(() => employees.id, { onDelete: "cascade" })
      .notNull(),
    userId: text("user_id"),
    type: varchar("type", { length: 10 }).$type<"arrive" | "leave">().notNull(),
    latitude: numeric("latitude", { precision: 10, scale: 7 }),
    longitude: numeric("longitude", { precision: 10, scale: 7 }),
    accuracyMeters: numeric("accuracy_meters", { precision: 10, scale: 2 }),
    distanceMeters: integer("distance_meters"),
    verified: boolean("verified").default(false).notNull(),
    createdAt,
  },
  (t) => [
    index("attendance_employee_created_idx").on(t.employeeId, t.createdAt),
    index("attendance_tenant_created_idx").on(t.tenantId, t.createdAt),
  ]
);

/**
 * Per-tenant attendance policy: early check-in window, grace period,
 * no-show penalty and tiered late-arrival penalties.
 */
export const attendanceSettings = pgTable("attendance_settings", {
  id,
  tenantId: uuid("tenant_id")
    .references(() => tenants.id, { onDelete: "cascade" })
    .notNull()
    .unique(),
  earlyCheckInMinutes: integer("early_check_in_minutes").default(30).notNull(),
  lateGraceMinutes: integer("late_grace_minutes").default(0).notNull(),
  noShowPenalty: numeric("no_show_penalty", { precision: 12, scale: 2 })
    .default("0")
    .notNull(),
  /**
   * Tiered late penalties. A tier applies when the effective lateness (in
   * minutes) is at least `minMinutes`; the highest matching tier wins.
   * e.g. [{ minMinutes: 30, amount: 50 }, { minMinutes: 60, amount: 100 }]
   */
  lateTiers: jsonb("late_tiers")
    .$type<{ minMinutes: number; amount: number }[]>()
    .default(sql`'[]'::jsonb`)
    .notNull(),
  updatedAt,
});

export const ATTENDANCE_REQUEST_TYPES = ["day_off", "late_arrival"] as const;
export type AttendanceRequestType = (typeof ATTENDANCE_REQUEST_TYPES)[number];

export const ATTENDANCE_REQUEST_STATUSES = ["pending", "accepted", "rejected"] as const;
export type AttendanceRequestStatus = (typeof ATTENDANCE_REQUEST_STATUSES)[number];

/**
 * Worker requests for a day off or a late arrival. An accepted day-off also
 * creates a `time_off` row so booking availability reflects it.
 */
export const attendanceRequests = pgTable(
  "attendance_requests",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    employeeId: uuid("employee_id")
      .references(() => employees.id, { onDelete: "cascade" })
      .notNull(),
    type: varchar("type", { length: 20 }).$type<AttendanceRequestType>().notNull(),
    date: timestamp("date", { withTimezone: true }).notNull(),
    lateTime: text("late_time"),
    reason: text("reason"),
    status: varchar("status", { length: 20 })
      .$type<AttendanceRequestStatus>()
      .default("pending")
      .notNull(),
    penaltyAmount: numeric("penalty_amount", { precision: 12, scale: 2 }),
    ownerNote: text("owner_note"),
    resolvedBy: text("resolved_by"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt,
  },
  (t) => [
    index("attendance_requests_employee_idx").on(t.employeeId, t.date),
    index("attendance_requests_tenant_status_idx").on(t.tenantId, t.status),
  ]
);

export const ATTENDANCE_DISPUTE_STATUSES = ["pending", "accepted", "rejected"] as const;
export type AttendanceDisputeStatus = (typeof ATTENDANCE_DISPUTE_STATUSES)[number];

/**
 * Worker-raised attendance disputes, one per day, with a note to the owner.
 */
export const attendanceDisputes = pgTable(
  "attendance_disputes",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    employeeId: uuid("employee_id")
      .references(() => employees.id, { onDelete: "cascade" })
      .notNull(),
    date: timestamp("date", { withTimezone: true }).notNull(),
    note: text("note").notNull(),
    status: varchar("status", { length: 20 })
      .$type<AttendanceDisputeStatus>()
      .default("pending")
      .notNull(),
    ownerNote: text("owner_note"),
    resolvedBy: text("resolved_by"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt,
  },
  (t) => [
    index("attendance_disputes_employee_idx").on(t.employeeId, t.date),
    index("attendance_disputes_tenant_status_idx").on(t.tenantId, t.status),
  ]
);

/**
 * Retail products sold in-store and through the store's public shop page.
 */
export const products = pgTable(
  "products",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    sku: varchar("sku", { length: 80 }),
    barcode: varchar("barcode", { length: 80 }),
    category: text("category"),
    description: text("description"),
    descriptionAr: text("description_ar"),
    imageUrl: text("image_url"),
    costPrice: numeric("cost_price", { precision: 12, scale: 2 }).default("0").notNull(),
    sellPrice: numeric("sell_price", { precision: 12, scale: 2 }).default("0").notNull(),
    quantity: integer("quantity").default(0).notNull(),
    lowStockThreshold: integer("low_stock_threshold").default(5).notNull(),
    expiryDate: timestamp("expiry_date", { withTimezone: true }),
    listedOnline: boolean("listed_online").default(false).notNull(),
    active: boolean("active").default(true).notNull(),
    createdAt,
    updatedAt,
    deletedAt,
  },
  (t) => [
    index("products_tenant_idx").on(t.tenantId),
    index("products_tenant_active_idx").on(t.tenantId, t.active),
    index("products_tenant_listed_idx").on(t.tenantId, t.listedOnline),
    uniqueIndex("products_tenant_sku_unique").on(t.tenantId, t.sku),
  ]
);

/**
 * Equipment / machines owned by the store, with maintenance + expiry dates.
 */
export const machines = pgTable(
  "machines",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    locationId: uuid("location_id").references(() => locations.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    serialNumber: varchar("serial_number", { length: 120 }),
    category: text("category"),
    description: text("description"),
    imageUrl: text("image_url"),
    purchaseDate: timestamp("purchase_date", { withTimezone: true }),
    warrantyExpiry: timestamp("warranty_expiry", { withTimezone: true }),
    expiryDate: timestamp("expiry_date", { withTimezone: true }),
    maintenanceIntervalDays: integer("maintenance_interval_days").default(0).notNull(),
    lastMaintenanceAt: timestamp("last_maintenance_at", { withTimezone: true }),
    nextMaintenanceAt: timestamp("next_maintenance_at", { withTimezone: true }),
    status: varchar("status", { length: 20 }).default("operational").notNull(), // operational | maintenance | retired
    notes: text("notes"),
    active: boolean("active").default(true).notNull(),
    createdAt,
    updatedAt,
    deletedAt,
  },
  (t) => [
    index("machines_tenant_idx").on(t.tenantId),
    index("machines_tenant_active_idx").on(t.tenantId, t.active),
    index("machines_next_maintenance_idx").on(t.tenantId, t.nextMaintenanceAt),
  ]
);

export const machineMaintenance = pgTable(
  "machine_maintenance",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    machineId: uuid("machine_id")
      .references(() => machines.id, { onDelete: "cascade" })
      .notNull(),
    type: varchar("type", { length: 20 }).default("scheduled").notNull(), // scheduled | completed
    scheduledFor: timestamp("scheduled_for", { withTimezone: true }).notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    notes: text("notes"),
    cost: numeric("cost", { precision: 12, scale: 2 }).default("0").notNull(),
    createdByUserId: text("created_by_user_id"),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("machine_maintenance_machine_idx").on(t.machineId, t.scheduledFor),
    index("machine_maintenance_tenant_idx").on(t.tenantId, t.scheduledFor),
  ]
);

/**
 * A product sale (private/in-store or public online order) and its line
 * items. Revenue is the sum of `productSales.total` for paid/completed rows.
 */
export const productSales = pgTable(
  "product_sales",
  {
    id,
    tenantId: uuid("tenant_id")
      .references(() => tenants.id, { onDelete: "cascade" })
      .notNull(),
    customerId: uuid("customer_id").references(() => customers.id, { onDelete: "set null" }),
    appointmentId: uuid("appointment_id").references(() => appointments.id, { onDelete: "set null" }),
    soldByUserId: text("sold_by_user_id"),
    channel: varchar("channel", { length: 20 }).default("in_store").notNull(), // in_store | online
    paymentMethod: varchar("payment_method", { length: 20 }).default("cash").notNull(),
    status: varchar("status", { length: 20 }).default("paid").notNull(), // pending | paid | completed | cancelled | refunded
    subtotal: numeric("subtotal", { precision: 12, scale: 2 }).default("0").notNull(),
    discount: numeric("discount", { precision: 12, scale: 2 }).default("0").notNull(),
    total: numeric("total", { precision: 12, scale: 2 }).default("0").notNull(),
    customerName: text("customer_name"),
    customerPhone: varchar("customer_phone", { length: 30 }),
    reference: varchar("reference", { length: 24 })
      .default(sql`'PS-' || upper(substr(md5(gen_random_uuid()::text), 1, 8))`)
      .notNull(),
    notes: text("notes"),
    createdAt,
    updatedAt,
  },
  (t) => [
    uniqueIndex("product_sales_reference_unique").on(t.reference),
    index("product_sales_tenant_created_idx").on(t.tenantId, t.createdAt),
    index("product_sales_tenant_status_idx").on(t.tenantId, t.status),
  ]
);

export const productSaleItems = pgTable(
  "product_sale_items",
  {
    id,
    saleId: uuid("sale_id")
      .references(() => productSales.id, { onDelete: "cascade" })
      .notNull(),
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    productNameSnapshot: text("product_name_snapshot").notNull(),
    unitPrice: numeric("unit_price", { precision: 12, scale: 2 }).default("0").notNull(),
    quantity: integer("quantity").notNull(),
    lineTotal: numeric("line_total", { precision: 12, scale: 2 }).default("0").notNull(),
    createdAt,
  },
  (t) => [index("product_sale_items_sale_idx").on(t.saleId)]
);