import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import { PlatformLoginForm } from "@/components/platform/login-form";

export const dynamic = "force-dynamic";

/** Public owner login. Signed-in admins (either method) skip straight in. */
export default async function PlatformLoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations("platform");

  let isAdmin = false;
  try {
    const { requirePlatformAdmin } = await import("@/lib/platform/admin");
    await requirePlatformAdmin();
    isAdmin = true;
  } catch {
    // not logged in — show the form below
  }
  // Redirect outside the try/catch: `redirect()` throws NEXT_REDIRECT, which
  // a catch block would otherwise swallow.
  if (isAdmin) redirect(`/${locale}/platform`);

  const next = sp.next?.startsWith("/") ? sp.next : `/${locale}/platform`;

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#f4f6f8] px-4 py-10">
      <div className="w-full max-w-sm rounded-3xl border border-black/10 bg-white p-6 shadow-sm">
        <div className="mb-1 flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0b1526] font-black text-white">
            L
          </span>
          <div className="leading-tight">
            <p className="text-sm font-bold text-[#101828]">{t("brand")}</p>
            <p className="text-[11px] text-gray-500">{t("login.restricted")}</p>
          </div>
        </div>
        <div className="mt-4">
          <PlatformLoginForm next={next} />
        </div>
      </div>
    </div>
  );
}
