/**
 * Maps API error literals (thrown server-side / returned as `message`) to
 * `client.*` message keys so booking errors render translated.
 */
type T = (key: string) => string;

export const SERVER_ERROR_KEYS: Record<string, string> = {
  "Failed": "errFailed",
  "Booking not found": "errNotFound",
  "Not authorized": "errNotAuthorized",
  "This booking can no longer be cancelled": "errCancelBlocked",
  "This booking can no longer be updated": "errUpdateBlocked",
  "Cannot update": "errCannotUpdate",
  "Invalid request": "errInvalidRequest",
  "Unknown action": "errUnknownAction",
};

/** `t` must be scoped to the `client` namespace. Unknown text passes through. */
export function bookingErrorMessage(t: T, msg: string | undefined | null): string {
  if (!msg) return t("errFailed");
  const key = SERVER_ERROR_KEYS[msg];
  return key ? t(key) : msg;
}
