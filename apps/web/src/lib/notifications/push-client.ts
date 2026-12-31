export interface PushPublicKeyResponse {
  configured: boolean;
  publicKey: string | null;
}

export interface PushStatusResponse {
  configured: boolean;
  activeDevicesCount: number;
}

export interface PushSubscribePayload {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export type BrowserPushCapability =
  | 'supported'
  | 'unsupported'
  | 'ios_needs_install'
  | 'insecure_context';

export function detectPushCapability(): BrowserPushCapability {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'unsupported';
  }
  if (!window.isSecureContext && window.location.hostname !== 'localhost') {
    return 'insecure_context';
  }

  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua) && !('MSStream' in window);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  if (isIos && !isStandalone) {
    return 'ios_needs_install';
  }

  if (
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window)
  ) {
    return 'unsupported';
  }

  return 'supported';
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function getActivePushSubscription(): Promise<PushSubscription | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const registration = await navigator.serviceWorker.getRegistration('/sw.js');
    if (!registration) {
      const anyReg = await navigator.serviceWorker.getRegistration('/');
      return anyReg?.pushManager ? await anyReg.pushManager.getSubscription() : null;
    }
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function ensurePushServiceWorker(): Promise<ServiceWorkerRegistration> {
  const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  await navigator.serviceWorker.ready;
  return registration;
}

export function serializePushSubscription(sub: PushSubscription): PushSubscribePayload | null {
  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    return null;
  }
  return {
    endpoint: json.endpoint,
    keys: {
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
    },
  };
}

/**
 * Best-effort push unsubscribe invoked during explicit user logout so
 * shared browsers never keep delivering private alerts to the next person.
 */
export async function bestEffortUnsubscribePush(
  onServerUnsubscribe?: (endpoint: string) => Promise<unknown>,
): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const sub = await getActivePushSubscription();
    if (!sub) return;
    const endpoint = sub.endpoint;
    const tasks: Promise<unknown>[] = [sub.unsubscribe().catch(() => undefined)];
    if (onServerUnsubscribe && endpoint) {
      tasks.push(onServerUnsubscribe(endpoint).catch(() => undefined));
    }
    await Promise.race([
      Promise.allSettled(tasks),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
  } catch {
    // Non-blocking during logout
  }
}
