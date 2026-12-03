"use client";

import { useRouter } from "next/navigation";
import { useClerk } from "@clerk/nextjs";
import { useTranslations } from "next-intl";

/** Clears the platform password session (and signs out of Clerk when present). */
async function clearPlatformSession() {
  try {
    await fetch("/api/platform/login", { method: "DELETE" });
  } catch {
    // Even if the request fails, still leave the admin panel.
  }
}

function LogoutButton({ onClick }: { onClick: () => void }) {
  const t = useTranslations("platform");
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full border border-white/20 px-3 py-1.5 text-xs font-semibold text-white/80 transition-colors hover:bg-white/10 hover:text-white"
    >
      {t("logout")}
    </button>
  );
}

/** Password-gate-only deployments: no Clerk session to revoke. */
function PlainLogout({ locale }: { locale: string }) {
  const router = useRouter();
  return (
    <LogoutButton
      onClick={async () => {
        await clearPlatformSession();
        router.push(`/${locale}`);
        router.refresh();
      }}
    />
  );
}

/** Clerk-backed admins: revoke the Clerk session too, then land on the site. */
function ClerkLogout({ locale }: { locale: string }) {
  const router = useRouter();
  const { signOut } = useClerk();
  return (
    <LogoutButton
      onClick={async () => {
        await clearPlatformSession();
        try {
          await signOut({ redirectUrl: `/${locale}` });
        } catch {
          router.push(`/${locale}`);
          router.refresh();
        }
      }}
    />
  );
}

export function PlatformLogoutButton({
  locale,
  clerkEnabled,
}: {
  locale: string;
  clerkEnabled: boolean;
}) {
  return clerkEnabled ? <ClerkLogout locale={locale} /> : <PlainLogout locale={locale} />;
}
