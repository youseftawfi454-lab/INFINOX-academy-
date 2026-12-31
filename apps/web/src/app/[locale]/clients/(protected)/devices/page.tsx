'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  Laptop,
  LogOut,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  CERT_BADGE_SPRING,
  CertificateBadgeStaggerGroup,
} from '@/components/certificates/CertificateBadgeReveal';
import { AnimatedCheckmark } from '@/components/ui/AnimatedCheckmark';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import {
  ConfirmActionModal,
  KpiCard,
  PortalCardSkeleton,
} from '@/portals/shared/PortalLayoutPrimitives';
import { clientsApi } from '@/portals/clients/api';
import { useClientAuth } from '@/portals/clients/auth-context';
import type {
  ActiveVideoSessionItem,
  ClientFxboStatusResponse,
} from '@/portals/clients/types';
import type { SupportedLocale } from '@/lib/i18n/locale-context';

export default function ClientVideoDevicesPage() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const { user } = useClientAuth();
  const shouldReduceMotion = Boolean(useReducedMotion());

  const [sessions, setSessions] = useState<ActiveVideoSessionItem[]>([]);
  const [fxbo, setFxbo] = useState<ClientFxboStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [targetSession, setTargetSession] = useState<ActiveVideoSessionItem | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      clientsApi.listActiveVideoSessions().catch(() => []),
      clientsApi.getFxboStatus().catch(() => null),
    ])
      .then(([list, status]) => {
        if (!active) return;
        setSessions(Array.isArray(list) ? list : []);
        setFxbo(status);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleConfirmRevoke = async () => {
    if (!targetSession) return;
    setRevoking(true);
    setError(null);
    setNotice(null);
    try {
      await clientsApi.revokeVideoSession(targetSession.id);
      setSessions((prev) => prev.filter((s) => s.id !== targetSession.id));
      setNotice(
        isAr
          ? 'تم تسجيل خروج الجهاز وإبطال جلسة البث المشفّر بنجاح.'
          : 'Device signed out and encrypted playback session revoked.',
      );
      setTargetSession(null);
    } catch (err) {
      setError(err);
    } finally {
      setRevoking(false);
    }
  };

  const maxDevices =
    fxbo?.tier?.entitlement?.maxConcurrentVideoDevices ??
    (user?.accountTierCode === 'VIP_CLIENT'
      ? 3
      : user?.accountTierCode === 'LIVE_CLIENT'
        ? 2
        : 1);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-portal-ink">
          <Laptop className="h-6 w-6 text-gold-cta" />
          <span>{isAr ? 'أجهزة تشغيل الفيديو النشطة' : 'Active Video Playback Devices'}</span>
        </h1>
        <p className="text-xs text-portal-secondary">
          {isAr
            ? 'إدارة الجلسات المتزامنة لبث الفيديو المشفّر (HLS/DASH) ضمن الحد المسموح لفئة حسابك.'
            : 'Manage concurrent encrypted video playback sessions (HLS/DASH) within your account tier device limit.'}
        </p>
      </div>

      <ProblemAlert error={error} />

      <AnimatePresence>
        {notice ? (
          <motion.div
            key={notice}
            initial={shouldReduceMotion ? false : { opacity: 0, y: -6, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.22 }}
            className="flex items-center gap-2 rounded-card border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs text-emerald-400"
          >
            <AnimatedCheckmark completed pulse className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {loading ? (
        <PortalCardSkeleton rows={3} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <KpiCard
              label={isAr ? 'الأجهزة النشطة الآن' : 'Active Devices'}
              value={sessions.length}
              icon={Laptop}
              accent="copper"
              ltrValue
            />
            <KpiCard
              label={isAr ? 'الحد الأقصى المسموح لفئتك' : 'Max Concurrent Limit'}
              value={maxDevices}
              hint={user?.accountTierCode}
              icon={ShieldCheck}
              accent="gold"
              ltrValue
            />
          </div>

          <div className="rounded-card border border-portal-border bg-portal-card p-6 space-y-4">
            <h2 className="text-base font-bold text-portal-ink">
              {isAr ? 'قائمة الجلسات المفتوحة' : 'Open Playback Sessions'}
            </h2>

            {sessions.length === 0 ? (
              <p className="py-8 text-center text-xs text-portal-muted">
                {isAr
                  ? 'لا توجد جلسات تشغيل فيديو نشطة حاليًا.'
                  : 'No active video playback sessions at the moment.'}
              </p>
            ) : (
              <CertificateBadgeStaggerGroup
                className="space-y-3"
                staggerStep={0.05}
                delayChildren={0.03}
              >
                {sessions.map((session) => {
                  const isMobile = /android|ios|flutter/i.test(session.platform);
                  return (
                    <motion.div
                      key={session.id}
                      variants={{
                        hidden: { opacity: 0, y: 10, scale: 0.99 },
                        visible: {
                          opacity: 1,
                          y: 0,
                          scale: 1,
                          transition: shouldReduceMotion ? { duration: 0 } : CERT_BADGE_SPRING,
                        },
                      }}
                      className="flex flex-col gap-3 rounded-lg border border-portal-border bg-portal-elevated p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-start gap-3">
                        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-copper-core/40 bg-portal-accentSurface text-gold-cta">
                          {isMobile ? (
                            <Smartphone className="h-5 w-5" />
                          ) : (
                            <Laptop className="h-5 w-5" />
                          )}
                        </span>
                        <div className="space-y-1">
                          <p className="text-sm font-bold text-portal-ink">
                            {session.videoAsset?.title ?? (isAr ? 'جلسة بث مشفّر' : 'Encrypted Stream Session')}
                          </p>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-portal-muted">
                            <span dir="ltr" className="font-mono font-semibold text-portal-secondary">
                              {session.platform}
                            </span>
                            <span>
                              {isAr ? 'آخر نشاط:' : 'Last activity:'}{' '}
                              <span dir="ltr" className="font-mono">
                                {new Date(session.lastHeartbeatAt).toLocaleString('en-GB')}
                              </span>
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setTargetSession(session)}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-cta border border-copper-glow/60 bg-portal-accentSurface px-3.5 text-xs font-bold text-portal-accentInk hover:bg-copper-core hover:text-white"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>{isAr ? 'تسجيل خروج الجهاز' : 'Sign Out Device'}</span>
                      </button>
                    </motion.div>
                  );
                })}
              </CertificateBadgeStaggerGroup>
            )}
          </div>
        </>
      )}

      <ConfirmActionModal
        open={Boolean(targetSession)}
        title={isAr ? 'تأكيد تسجيل خروج الجهاز' : 'Confirm Device Sign Out'}
        description={
          isAr
            ? 'سيتم إبطال صلاحية البث المشفّر لهذا الجهاز فورًا ولن يتمكن من متابعة تشغيل الدرس إلا بعد بدء جلسة جديدة.'
            : 'This will immediately revoke encrypted playback access on the selected device.'
        }
        confirmLabel={isAr ? 'تسجيل خروج الجهاز' : 'Sign Out Device'}
        busy={revoking}
        danger
        onCancel={() => setTargetSession(null)}
        onConfirm={() => {
          void handleConfirmRevoke();
        }}
      />
    </div>
  );
}
