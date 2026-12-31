'use client';

import { useCallback, useEffect, useState } from 'react';
import { BellOff, BellRing, Info, Loader2, ShieldCheck } from 'lucide-react';
import { useLocale } from '@/lib/i18n/locale-context';
import {
  detectPushCapability,
  ensurePushServiceWorker,
  getActivePushSubscription,
  serializePushSubscription,
  urlBase64ToUint8Array,
  type BrowserPushCapability,
  type PushPublicKeyResponse,
  type PushStatusResponse,
  type PushSubscribePayload,
} from '@/lib/notifications/push-client';

interface PushOptInCardProps {
  getPublicKey: () => Promise<PushPublicKeyResponse>;
  getStatus: () => Promise<PushStatusResponse>;
  subscribe: (payload: PushSubscribePayload) => Promise<unknown>;
  unsubscribe: (endpoint: string) => Promise<unknown>;
}

export function PushOptInCard({
  getPublicKey,
  getStatus,
  subscribe,
  unsubscribe,
}: PushOptInCardProps) {
  const { locale } = useLocale();
  const isAr = locale === 'ar';

  const [capability, setCapability] = useState<BrowserPushCapability>('unsupported');
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [configured, setConfigured] = useState(false);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [activeDevicesCount, setActiveDevicesCount] = useState(0);
  const [subscribedOnThisDevice, setSubscribedOnThisDevice] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const refresh = useCallback(async () => {
    const cap = detectPushCapability();
    setCapability(cap);
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermission(Notification.permission);
    }

    try {
      const [keyRes, statusRes, existingSub] = await Promise.all([
        getPublicKey().catch(() => ({ configured: false, publicKey: null })),
        getStatus().catch(() => ({ configured: false, activeDevicesCount: 0 })),
        cap === 'supported' ? getActivePushSubscription() : Promise.resolve(null),
      ]);
      setConfigured(Boolean(keyRes.configured && keyRes.publicKey));
      setPublicKey(keyRes.publicKey);
      setActiveDevicesCount(statusRes.activeDevicesCount ?? 0);
      setSubscribedOnThisDevice(Boolean(existingSub));
    } finally {
      setLoading(false);
    }
  }, [getPublicKey, getStatus]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleEnable = async () => {
    if (!publicKey) return;
    setBusy(true);
    setFeedback(null);
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== 'granted') {
        setFeedback({
          kind: 'err',
          text: isAr
            ? 'تم رفض إذن الإشعارات في المتصفح. يمكنك تفعيله لاحقاً من إعدادات الموقع.'
            : 'Browser notification permission was denied. You can re-enable it in site settings.',
        });
        return;
      }

      const reg = await ensurePushServiceWorker();
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }
      const serialized = serializePushSubscription(sub);
      if (!serialized) {
        throw new Error('INVALID_SUBSCRIPTION');
      }

      await subscribe(serialized);
      setFeedback({
        kind: 'ok',
        text: isAr
          ? 'تم تفعيل تنبيهات الجهاز بنجاح — ستصلك التنبيهات حتى عند إغلاق المتصفح.'
          : 'Device push alerts enabled — you will receive alerts even when the browser is closed.',
      });
      await refresh();
    } catch {
      setFeedback({
        kind: 'err',
        text: isAr
          ? 'تعذّر تفعيل إشعارات الجهاز حالياً. يرجى المحاولة مرة أخرى.'
          : 'Could not enable device push alerts right now. Please try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const sub = await getActivePushSubscription();
      if (sub) {
        const endpoint = sub.endpoint;
        await sub.unsubscribe().catch(() => undefined);
        await unsubscribe(endpoint).catch(() => undefined);
      }
      setSubscribedOnThisDevice(false);
      setFeedback({
        kind: 'ok',
        text: isAr ? 'تم إيقاف تنبيهات هذا الجهاز.' : 'Push alerts disabled for this device.',
      });
      await refresh();
    } catch {
      setFeedback({
        kind: 'err',
        text: isAr ? 'تعذّر إيقاف التنبيهات حالياً.' : 'Failed to disable push alerts.',
      });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-[var(--infx-border-subtle)] bg-[var(--infx-bg-elevated)] px-4 py-3 text-xs text-[var(--infx-text-muted)]">
        <Loader2 className="h-4 w-4 animate-spin text-[#F5C400]" />
        <span>{isAr ? 'جارٍ فحص حالة إشعارات الجهاز...' : 'Checking device alert status...'}</span>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#F5C400]/25 bg-[#0A0A0A]/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              subscribedOnThisDevice
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                : 'bg-[#F5C400]/10 text-[#F5C400] border border-[#F5C400]/25'
            }`}
          >
            {subscribedOnThisDevice ? (
              <ShieldCheck className="h-4 w-4" />
            ) : (
              <BellRing className="h-4 w-4" />
            )}
          </span>
          <div>
            <h3 className="text-xs font-extrabold text-[var(--infx-text-primary)]">
              {isAr ? 'الإشعارات الفورية على الجهاز (حتى عند إغلاق المتصفح)' : 'Device Push Alerts (Even When Closed)'}
            </h3>
            <p className="mt-0.5 text-[11px] text-[var(--infx-text-secondary)]">
              {!configured
                ? isAr
                  ? 'خدمة إشعارات الخلفية غير مفعّلة على الخادم حالياً. لا تزال الإشعارات داخل البوابة تعمل بشكل طبيعي.'
                  : 'Server background push is not configured yet. In-portal notifications continue to work normally.'
                : capability === 'ios_needs_install'
                  ? isAr
                    ? 'على أجهزة iPhone/iPad: أضف الأكاديمية إلى الشاشة الرئيسية أولاً (مشاركة ← إضافة للشاشة الرئيسية) ثم افتحها لتفعيل التنبيهات.'
                    : 'On iPhone/iPad: add the Academy to your Home Screen (Share -> Add to Home Screen) first, then open it to enable alerts.'
                  : capability === 'unsupported' || capability === 'insecure_context'
                    ? isAr
                      ? 'متصفحك الحالي لا يدعم إشعارات الخلفية عبر HTTPS.'
                      : 'Your current browser does not support HTTPS background Web Push.'
                    : permission === 'denied'
                      ? isAr
                        ? 'تم حظر إذن الإشعارات من المتصفح. يرجى السماح بها من إعدادات الموقع بجانب شريط العنوان.'
                        : 'Notifications are blocked in your browser settings. Please allow them from site permissions.'
                      : subscribedOnThisDevice
                        ? isAr
                          ? `مفعّل على هذا الجهاز • الأجهزة المرتبطة: ${activeDevicesCount}`
                          : `Enabled on this device • Linked devices: ${activeDevicesCount}`
                        : isAr
                          ? 'فعّل التنبيهات لاستلام قرارات الإدارة وطلبات الإجراء والجلسات المباشرة فوراً.'
                          : 'Enable alerts to receive admin announcements, action requests, and live sessions instantly.'}
            </p>
          </div>
        </div>

        {configured && capability === 'supported' && permission !== 'denied' ? (
          subscribedOnThisDevice ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDisable()}
              className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-bold text-zinc-200 hover:border-red-500/50 hover:text-red-300 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BellOff className="h-3.5 w-3.5" />}
              <span>{isAr ? 'إيقاف إشعارات هذا الجهاز' : 'Disable on this device'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleEnable()}
              className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-[#F5C400] px-4 text-xs font-black text-black hover:bg-[#ffcf1a] disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BellRing className="h-3.5 w-3.5" />}
              <span>{isAr ? 'تفعيل الإشعارات على هذا الجهاز' : 'Enable Push on This Device'}</span>
            </button>
          )
        ) : null}
      </div>

      {feedback ? (
        <div
          className={`flex items-center gap-2 rounded-xl px-3 py-2 text-[11px] font-semibold ${
            feedback.kind === 'ok'
              ? 'border border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
              : 'border border-red-500/35 bg-red-500/10 text-red-400'
          }`}
        >
          <Info className="h-3.5 w-3.5 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      ) : null}
    </div>
  );
}
