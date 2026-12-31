const MAX_ENDPOINT_LENGTH = 2048;

const ALLOWED_PUSH_HOST_SUFFIXES = [
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com',
  'push.apple.com',
  'notify.windows.com',
  'wns.windows.com',
  'push.yandex.ru',
  'push.opera.com',
  'push.samsung.com',
];

const IPV4_REGEX = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const BASE64URL_REGEX = /^[A-Za-z0-9_-]+={0,2}$/;

/**
 * Strict SSRF guard for Web Push subscription endpoints.
 * Permits ONLY HTTPS on default port 443 to well-known browser push providers.
 */
export function isAllowedPushEndpoint(raw: string): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_ENDPOINT_LENGTH) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port && parsed.port !== '443') return false;

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!host) return false;

  // Reject localhost, .local, .internal, IPv4, and IPv6 literals
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.startsWith('[') ||
    host.includes(':') ||
    IPV4_REGEX.test(host)
  ) {
    return false;
  }

  return ALLOWED_PUSH_HOST_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`),
  );
}

export function isValidPushKey(raw: string, minLen: number, maxLen: number): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed.length < minLen || trimmed.length > maxLen) return false;
  return BASE64URL_REGEX.test(trimmed);
}

export function isSafeInternalActionPath(path: string | null | undefined): boolean {
  return Boolean(path && /^\/(?!\/)[a-zA-Z0-9/_-]{1,250}$/.test(path));
}

export const PUSH_SECURITY_CONSTANTS = {
  MAX_ENDPOINT_LENGTH,
  MAX_DEVICES_PER_USER: 10,
  P256DH_MIN_LEN: 40,
  P256DH_MAX_LEN: 256,
  AUTH_MIN_LEN: 12,
  AUTH_MAX_LEN: 128,
} as const;
