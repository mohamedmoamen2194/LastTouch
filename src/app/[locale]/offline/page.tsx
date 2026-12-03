import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { WifiOff } from "lucide-react";

export const dynamic = "error";
export const revalidate = 0;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations("pwa");
  return {
    title: t("offlineTitle"),
  };
}

export default async function OfflinePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("pwa");

  return (
    <main className="mp-bg flex min-h-screen min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#091426] text-white">
        <WifiOff className="h-7 w-7" />
      </span>
      <h1 className="text-2xl font-bold text-[#091426]">{t("offlineTitle")}</h1>
      <p className="max-w-sm text-sm leading-relaxed text-[#45474c]">{t("offlineBody")}</p>
      <a
        href={`/${locale}`}
        className="rounded-full bg-[#091426] px-6 py-2.5 text-sm font-semibold text-white"
      >
        {t("offlineRetry")}
      </a>
    </main>
  );
}
