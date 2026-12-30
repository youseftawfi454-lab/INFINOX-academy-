const DEVICE_ID_STORAGE_KEY = 'infinox_academy_device_id';

function randomOpaqueHex(bytes = 16): string {
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (cryptoObj?.getRandomValues) {
    const arr = new Uint8Array(bytes);
    cryptoObj.getRandomValues(arr);
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  if (cryptoObj?.randomUUID) {
    return cryptoObj.randomUUID().replace(/-/g, '').slice(0, bytes * 2);
  }
  const timeHex = Date.now().toString(16).padStart(12, '0');
  const perfHex =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? Math.floor(performance.now() * 1000)
          .toString(16)
          .padStart(12, '0')
      : '000000000000';
  return `${timeHex}${perfHex}`.slice(0, bytes * 2);
}

/**
 * Generates a lightweight, non-sensitive opaque device identifier bound to this browser profile.
 * Never collects intrusive PII or hardware serials.
 */
export function getOrCreateDeviceFingerprint(): string {
  if (typeof window === 'undefined') {
    return 'web-ssr-placeholder';
  }

  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.length >= 16) {
      return existing;
    }
    const created = `web_${randomOpaqueHex(16)}`;
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return `web_ephemeral_${randomOpaqueHex(12)}`;
  }
}

export function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent;
  if (/Edg\//i.test(ua)) return 'Edge on Web';
  if (/Chrome\//i.test(ua)) return 'Chrome on Web';
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return 'Safari on Web';
  if (/Firefox\//i.test(ua)) return 'Firefox on Web';
  return 'Web Browser';
}
