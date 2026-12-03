/**
 * Migration script for subscription request flow.
 * Run: npx tsx scripts/apply-subscription-migration.ts
 */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";

function loadEnvLocal() {
  const p = join(process.cwd(), ".env.local");
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const [, k, raw] = m;
    if (process.env[k]) continue;
    process.env[k] = raw.replace(/^["']|["']$/g, "");
  }
}

async function main() {
  loadEnvLocal();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL missing");

  const sql = postgres(url, { max: 1 });

  const statements = [
    // Add 'pending' to subscription_status enum (Postgres requires recreating the enum)
    `ALTER TYPE subscription_status ADD VALUE IF NOT EXISTS 'pending'`,
    
    // Create subscription_requests table
    `CREATE TABLE IF NOT EXISTS "subscription_requests" (
      "id" uuid DEFAULT gen_random_uuid() PRIMARY KEY,
      "tenant_id" uuid NOT NULL REFERENCES "tenants" ("id") ON DELETE CASCADE,
      "plan" subscription_plan NOT NULL,
      "billing_period" billing_period DEFAULT 'monthly' NOT NULL,
      "amount" numeric(12, 2) DEFAULT '0' NOT NULL,
      "receipt_url" text,
      "status" varchar(20) DEFAULT 'pending' NOT NULL,
      "rejection_reason" text,
      "admin_note" text,
      "resolved_at" timestamp(3) with time zone,
      "resolved_by" text,
      "created_at" timestamp(3) with time zone DEFAULT NOW() NOT NULL,
      "updated_at" timestamp(3) with time zone DEFAULT NOW() NOT NULL
    )`,
    
    // Align legacy varchar columns with the enum types used by the schema.
    `ALTER TABLE "subscription_requests" ALTER COLUMN "plan" TYPE subscription_plan USING "plan"::subscription_plan`,
    `ALTER TABLE "subscription_requests" ALTER COLUMN "billing_period" DROP DEFAULT`,
    `ALTER TABLE "subscription_requests" ALTER COLUMN "billing_period" TYPE billing_period USING "billing_period"::billing_period`,
    `ALTER TABLE "subscription_requests" ALTER COLUMN "billing_period" SET DEFAULT 'monthly'`,

    // Create indexes
    `CREATE INDEX IF NOT EXISTS "subscription_requests_tenant_idx" ON "subscription_requests" ("tenant_id")`,
    `CREATE INDEX IF NOT EXISTS "subscription_requests_status_idx" ON "subscription_requests" ("status")`,

    // Update tenant subscription_plan to match request on creation.
    // NOTE: cast is required when the request column is a plain varchar
    // (older installs) because tenants.subscription_plan is an enum.
    `CREATE OR REPLACE FUNCTION "trg_subscription_requests_on_insert"()
     RETURNS TRIGGER AS $$
     BEGIN
       UPDATE "tenants" SET "subscription_plan" = NEW."plan"::subscription_plan, "updated_at" = NOW()
       WHERE "id" = NEW."tenant_id";
       RETURN NEW;
     END;
     $$ LANGUAGE plpgsql`,
     
    `DROP TRIGGER IF EXISTS "on_subscription_request_insert" ON "subscription_requests"`,
    `CREATE TRIGGER "on_subscription_request_insert"
     AFTER INSERT ON "subscription_requests"
     FOR EACH ROW EXECUTE FUNCTION "trg_subscription_requests_on_insert"()`
  ];

  try {
    for (const s of statements) {
      try {
        await sql.unsafe(s);
        console.log("OK:", s.slice(0, 70) + "...");
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        if (message.includes("already exists") || message.includes("IF NOT EXISTS")) {
          console.log("SKIP:", s.slice(0, 60) + "...");
        } else {
          console.error("ERROR:", s.slice(0, 60), message);
        }
      }
    }
    console.log("Migration completed!");
  } finally {
    await sql.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});