"use client";

/**
 * Browser-side web push helpers. Granting the Notification permission is not
 * enough on its own — the browser must also create a PushSubscription and the
 * server must persist it. These helpers wire that full flow together.
 */

const SERVICE_WORKER_URL = "/sw.js";
const SERVICE_WORKER_SCOPE = "/";

export function isPushSupported(): boolean {
  if (typeof window === "undefined") return false;
  return "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
}

export function getNotificationPermission(): NotificationPermission | "unsupported" {
  if (!isPushSupported()) return "unsupported";
  return Notification.permission;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

async function getRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration(SERVICE_WORKER_SCOPE);
  const registration =
    existing ?? (await navigator.serviceWorker.register(SERVICE_WORKER_URL, { scope: SERVICE_WORKER_SCOPE }));
  await navigator.serviceWorker.ready;
  return registration;
}

async function fetchVapidPublicKey(): Promise<string> {
  const response = await fetch("/api/push/vapid-public-key", { cache: "no-store" });
  const json = (await response.json().catch(() => null)) as
    | { success?: boolean; message?: string; data?: { publicKey?: string } }
    | null;
  const publicKey = json?.data?.publicKey;

  if (!response.ok || !json?.success || typeof publicKey !== "string" || !publicKey) {
    throw new Error(json?.message ?? "Push notifications are not configured");
  }

  return publicKey;
}

async function saveSubscription(subscription: PushSubscription, locale?: string): Promise<void> {
  const json = subscription.toJSON();
  const response = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      endpoint: json.endpoint,
      expirationTime: json.expirationTime ?? null,
      keys: json.keys,
      locale,
    }),
  });
  const body = (await response.json().catch(() => null)) as { success?: boolean; message?: string } | null;

  if (!response.ok || !body?.success) {
    throw new Error(body?.message ?? "Could not save push subscription");
  }
}

/**
 * Returns the current push subscription for this browser, if any.
 */
export async function getPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration(SERVICE_WORKER_SCOPE);
  if (!registration) return null;
  return registration.pushManager.getSubscription();
}

/**
 * Requests permission (if needed), creates the browser push subscription and
 * persists it on the server. Safe to call when already subscribed — it will
 * simply re-sync the existing subscription.
 */
export async function ensurePushSubscription(locale?: string): Promise<PushSubscription> {
  if (!isPushSupported()) {
    throw new Error("Push notifications are not supported in this browser");
  }

  if (Notification.permission === "denied") {
    throw new Error("Notifications are blocked in the browser settings");
  }

  if (Notification.permission !== "granted") {
    const result = await Notification.requestPermission();
    if (result !== "granted") {
      throw new Error("Notification permission was not granted");
    }
  }

  const registration = await getRegistration();
  let subscription = await registration.pushManager.getSubscription();

  if (!subscription) {
    const publicKey = await fetchVapidPublicKey();
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
    });
  }

  await saveSubscription(subscription, locale);
  return subscription;
}

/**
 * Removes the browser subscription and deletes it from the server.
 */
export async function disablePush(): Promise<void> {
  if (!isPushSupported()) return;

  const registration = await navigator.serviceWorker.getRegistration(SERVICE_WORKER_SCOPE);
  const subscription = registration ? await registration.pushManager.getSubscription() : null;
  if (!subscription) return;

  const { endpoint } = subscription;

  try {
    await fetch("/api/push/unsubscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint }),
    });
  } finally {
    await subscription.unsubscribe();
  }
}
