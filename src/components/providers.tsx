"use client";

import { ClerkProvider } from "@clerk/nextjs";
import { NextIntlClientProvider } from "next-intl";
import { PwaRegistrar } from "@/components/pwa/pwa-registrar";
import { NotificationPermissionPrompt } from "@/components/pwa/notification-permission";

const HAS_CLERK =
  typeof process !== "undefined" &&
  Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) &&
  Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith("pk_"));

type AppProvidersProps = {
  children: React.ReactNode;
  locale: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  messages: Record<string, any>;
};

/**
 * Root providers. next-intl is always mounted (messages are passed down from
 * the server layout). Clerk is only mounted when the publishable key is set
 * so the app renders fine before Clerk is configured. The locale is passed in
 * as a prop because this provider sits above the next-intl context.
 */
export function AppProviders({ children, locale, messages }: AppProvidersProps) {
  const intl = (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="Africa/Cairo">
      <PwaRegistrar />
      {children}
      <NotificationPermissionPrompt />
    </NextIntlClientProvider>
  );

  if (!HAS_CLERK) return intl;

  // Locale-aware auth URLs. Without these, `auth.protect()` in middleware
  // falls back to the non-localized `/sign-in` default (which doesn't exist
  // in this app) and Clerk bounces to its hosted Account Portal — the
  // "takes me to a clerk site and loops" symptom. Keeping everything on the
  // same localized paths guarantees: sign-up → /{locale}/onboard → /{locale}/{slug}/dashboard.
  const signInUrl = `/${locale}/auth/sign-in`;
  const signUpUrl = `/${locale}/auth/sign-up`;
  const onboardUrl = `/${locale}/onboard`;

  return (
    <ClerkProvider
      appearance={{ variables: { colorPrimary: "#091426" } }}
      signInUrl={signInUrl}
      signUpUrl={signUpUrl}
      signInFallbackRedirectUrl={onboardUrl}
      signUpFallbackRedirectUrl={onboardUrl}
      afterSignOutUrl={`/${locale}`}
    >
      {intl}
    </ClerkProvider>
  );
}