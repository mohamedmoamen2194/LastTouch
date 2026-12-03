import { setRequestLocale, getMessages } from "next-intl/server";
import type { Viewport } from "next";
import { IBM_Plex_Sans_Arabic, Inter, Space_Grotesk } from "next/font/google";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { AppProviders } from "@/components/providers";
import "../globals.css";
import { cn } from "@/lib/utils";
import { NotificationPermissionPrompt } from "@/components/pwa/notification-permission";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const grotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-grotesk",
  display: "swap",
});
// Arabic companion font: Inter/Space Grotesk are latin-only, so Arabic text
// would fall back to inconsistent system fonts. Applied via :lang(ar) rules.
const arabic = IBM_Plex_Sans_Arabic({
  weight: ["400", "500", "600", "700"],
  subsets: ["arabic", "latin"],
  variable: "--font-arabic",
  display: "swap",
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export const metadata = {
  applicationName: "LastTouch",
  title: {
    default: "LastTouch",
    template: "%s · LastTouch",
  },
  description: "LastTouch — bookings, appointments, and business management in one app.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "LastTouch",
    statusBarStyle: "default",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#091426",
  colorScheme: "light",
};

const dirs: Record<string, string> = { en: "ltr", ar: "rtl" };
const langs: Record<string, string> = { en: "en", ar: "ar" };

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!(routing.locales as readonly string[]).includes(locale)) notFound();

  setRequestLocale(locale);
  const dir = dirs[locale] ?? "ltr";
  const messages = await getMessages();

  return (
    <html lang={langs[locale]} dir={dir} className={cn(inter.variable, grotesk.variable, arabic.variable)}>
      <body>
        <AppProviders locale={locale} messages={messages}>{children}</AppProviders>
        <NotificationPermissionPrompt />
      </body>
    </html>
  );
}