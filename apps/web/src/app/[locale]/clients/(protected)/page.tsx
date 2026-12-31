'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  CalendarClock,
  GraduationCap,
  Laptop,
  Play,
  Radio,
  ShieldCheck,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  DASHBOARD_CARD_REST_SHADOW,
  DASHBOARD_CARD_SPRING,
  QUICKLINK_CARD_SPRING,
  getCatalogCardArrowVariants,
  getDashboardPanelEntranceMotionProps,
  getKpiIconMotionVariants,
  getKpiSheenVariants,
  getQuickLinkCardVariants,
} from '@/components/dashboard/card-motion';
import {
  DonutRingChart,
  KpiCard,
  PortalCardSkeleton,
  StatusBadge,
} from '@/portals/shared/PortalLayoutPrimitives';
import {
  CertificateBadgeReveal,
  CertificateBadgeStaggerGroup,
} from '@/components/certificates/CertificateBadgeReveal';
import { PortalInboxPanel } from '@/components/notifications/PortalInboxPanel';
import { AnimatedCheckmark } from '@/components/ui/AnimatedCheckmark';
import { ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import { clientsApi } from '@/portals/clients/api';
import { useClientAuth } from '@/portals/clients/auth-context';
import type {
  ActiveVideoSessionItem,
  ClientAnnouncementRecord,
  ClientCertificateRecord,
  ClientCourseListItem,
  ClientKycStatusResponse,
  ClientLoyaltyOverview,
  LiveSessionItem,
} from '@/portals/clients/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

function formatCountdown(targetIso: string, nowMs: number, isAr: boolean): string {
  const diff = new Date(targetIso).getTime() - nowMs;
  if (diff <= 0) return isAr ? 'مباشر الآن' : 'Live Now';
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (days > 0) {
    return isAr ? `${days}ي ${hours}س` : `${days}d ${hours}h`;
  }
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

const MotionLink = motion.create(Link);

export default function ClientOverviewPage() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const { dir } = useLocale();
  const { user } = useClientAuth();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const heroEntrance = getDashboardPanelEntranceMotionProps(0, shouldReduceMotion);
  const progressEntrance = getDashboardPanelEntranceMotionProps(0, shouldReduceMotion);
  const certsEntrance = getDashboardPanelEntranceMotionProps(1, shouldReduceMotion);
  const liveEntrance = getDashboardPanelEntranceMotionProps(1, shouldReduceMotion);
  const kycEntrance = getDashboardPanelEntranceMotionProps(2, shouldReduceMotion);
  const annEntrance = getDashboardPanelEntranceMotionProps(3, shouldReduceMotion);
  const libEntrance = getDashboardPanelEntranceMotionProps(4, shouldReduceMotion);
  const libCardVariants = getQuickLinkCardVariants('gold', shouldReduceMotion);
  const libSheenVariants = getKpiSheenVariants(shouldReduceMotion);
  const libIconVariants = getKpiIconMotionVariants(shouldReduceMotion);
  const libArrowVariants = getCatalogCardArrowVariants(dir === 'rtl', shouldReduceMotion);

  const [courses, setCourses] = useState<ClientCourseListItem[]>([]);
  const [certs, setCerts] = useState<ClientCertificateRecord[]>([]);
  const [sessions, setSessions] = useState<LiveSessionItem[]>([]);
  const [videoSessions, setVideoSessions] = useState<ActiveVideoSessionItem[]>([]);
  const [announcements, setAnnouncements] = useState<ClientAnnouncementRecord[]>([]);
  const [kyc, setKyc] = useState<ClientKycStatusResponse | null>(null);
  const [loyalty, setLoyalty] = useState<ClientLoyaltyOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;

  const fetchInbox = useCallback(
    (filter: 'ALL' | 'UNREAD' | 'ACTION_REQUEST' | 'NOTIFICATION') =>
      clientsApi.listNotifications({ filter, page: 1, limit: 10 }),
    [],
  );
  const markInboxRead = useCallback((id: string) => clientsApi.markNotificationRead(id), []);
  const markAllInboxRead = useCallback(() => clientsApi.markAllNotificationsRead(), []);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      clientsApi.listCourses({ page: 1, limit: 8 }),
      clientsApi.listMyCertificates().catch(() => [] as ClientCertificateRecord[]),
      clientsApi.listLiveSessions().catch(() => [] as LiveSessionItem[]),
      clientsApi.listActiveVideoSessions().catch(() => [] as ActiveVideoSessionItem[]),
      clientsApi.listAnnouncements().catch(() => [] as ClientAnnouncementRecord[]),
      clientsApi.getMyKyc().catch(() => null),
      clientsApi.getMyLoyalty({ page: 1, limit: 5 }).catch(() => null),
    ])
      .then(([coursesRes, certsRes, liveRes, vidRes, annRes, kycRes, loyaltyRes]) => {
        if (!active) return;
        setCourses(coursesRes.items ?? []);
        setCerts(Array.isArray(certsRes) ? certsRes : []);
        setSessions(Array.isArray(liveRes) ? liveRes : []);
        setVideoSessions(Array.isArray(vidRes) ? vidRes : []);
        setAnnouncements(Array.isArray(annRes) ? annRes : []);
        setKyc(kycRes);
        setLoyalty(loyaltyRes);
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const upcomingBooked = sessions
    .filter(
      (s) =>
        s.status !== 'ENDED' &&
        s.status !== 'CANCELLED' &&
        (s.myBookingStatus === 'CONFIRMED' || s.myBookingStatus === 'WAITLISTED'),
    )
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
    .slice(0, 3);

  const validCerts = certs.filter((c) => !c.revokedAt && c.status !== 'REVOKED');
  const enrolledCourses = courses.filter((c) => c.isEnrolled || typeof c.progressPercent === 'number');
  const overallProgress =
    enrolledCourses.length > 0
      ? Math.round(
          enrolledCourses.reduce((acc, c) => acc + (c.progressPercent ?? 0), 0) /
            enrolledCourses.length,
        )
      : validCerts.length > 0 && courses.length > 0
        ? Math.min(100, Math.round((validCerts.length / courses.length) * 100))
        : 0;

  const continueCourse =
    enrolledCourses.find((c) => (c.progressPercent ?? 0) < 100) ?? courses[0] ?? null;

  const base = `/${locale}/clients`;

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <motion.section
        initial={heroEntrance.initial}
        animate={heroEntrance.animate}
        transition={heroEntrance.transition}
        className="relative overflow-hidden rounded-card border border-portal-border bg-portal-card p-6 will-change-transform"
      >
        <div className="pointer-events-none absolute -end-20 -top-20 h-60 w-60 rounded-full bg-copper-core/20 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-portal-accentInk">
              <Sparkles className="h-3.5 w-3.5 text-gold-cta" />
              <span>{isAr ? 'مرحباً بعودتك إلى مسارك التعليمي' : 'Welcome back to your learning journey'}</span>
            </p>
            <h2 className="text-xl font-bold text-portal-ink sm:text-2xl">
              {user?.fullName ?? (isAr ? 'لوحة الطالب والعميل' : 'Client Dashboard')}
            </h2>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {user ? <TierBadge tier={user.accountTierCode} /> : null}
              {user?.academyId ? (
                <span
                  dir="ltr"
                  className="inline-flex items-center rounded border border-portal-border bg-portal-elevated px-2.5 py-1 font-mono text-[11px] font-semibold text-portal-secondary"
                >
                  ID: {user.academyId}
                </span>
              ) : null}
              {kyc ? (
                kyc.status === 'VERIFIED' ? (
                  <CertificateBadgeReveal
                    sheen
                    glow
                    delay={0.1}
                    className="inline-flex items-center gap-1.5"
                  >
                    <AnimatedCheckmark completed pulse delay={0.08} className="h-3.5 w-3.5 text-emerald-400" />
                    <StatusBadge
                      status={kyc.status}
                      label={
                        isAr
                          ? `حالة التوثيق KYC: ${kyc.status}`
                          : `KYC: ${kyc.status}`
                      }
                    />
                  </CertificateBadgeReveal>
                ) : (
                  <StatusBadge
                    status={kyc.status}
                    label={
                      isAr
                        ? `حالة التوثيق KYC: ${kyc.status}`
                        : `KYC: ${kyc.status}`
                    }
                  />
                )
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {continueCourse ? (
              <Link
                href={`${base}/courses/${continueCourse.slug}`}
                className="inline-flex h-11 items-center gap-2 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold hover:bg-gold-hover"
              >
                <Play className="h-4 w-4" />
                <span>{isAr ? 'متابعة آخر درس' : 'Continue Last Lesson'}</span>
              </Link>
            ) : (
              <Link
                href={`${base}/courses`}
                className="inline-flex h-11 items-center gap-2 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold hover:bg-gold-hover"
              >
                <span>{isAr ? 'استكشف الكورسات' : 'Explore Courses'}</span>
                <ArrowIcon className="h-4 w-4" />
              </Link>
            )}
            <Link
              href={`${base}/live-sessions`}
              className="inline-flex h-11 items-center gap-2 rounded-cta border border-portal-border bg-portal-elevated px-4 text-xs font-semibold text-portal-ink hover:border-copper-glow"
            >
              <Radio className="h-4 w-4 text-copper-amber" />
              <span>{isAr ? 'الجلسات المباشرة' : 'Live Sessions'}</span>
            </Link>
          </div>
        </div>
      </motion.section>

      <ProblemAlert error={error} />

      {loading ? (
        <PortalCardSkeleton rows={4} />
      ) : (
        <>
          {/* KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label={isAr ? 'نسبة التقدم الإجمالية' : 'Overall Progress'}
              value={`${overallProgress}%`}
              hint={
                isAr
                  ? `${courses.length} كورس متاح في الكتالوج`
                  : `${courses.length} published courses available`
              }
              icon={GraduationCap}
              accent="gold"
              ltrValue
              entranceIndex={0}
              countUp
            />
            <KpiCard
              label={isAr ? 'الشهادات المعتمدة' : 'Issued Certificates'}
              value={validCerts.length}
              hint={isAr ? 'قابلة للتحقق عبر رمز QR' : 'Verifiable via public QR link'}
              icon={Award}
              accent="copper"
              ltrValue
              entranceIndex={1}
              countUp
            />
            <KpiCard
              label={isAr ? 'جلساتك المباشرة القادمة' : 'Upcoming Booked Live'}
              value={upcomingBooked.length}
              hint={isAr ? 'حجوزات مؤكدة أو بقائمة الانتظار' : 'Confirmed or waitlisted seats'}
              icon={CalendarClock}
              accent="emerald"
              ltrValue
              entranceIndex={2}
              countUp
            />
            {loyalty?.settings?.isEnabled ? (
              <KpiCard
                label={isAr ? 'رصيد نقاط الولاء' : 'Loyalty Balance'}
                value={loyalty.pointsBalance}
                hint={
                  loyalty.settings.contestsEnabled
                    ? isAr
                      ? 'المسابقات التعليمية مفعّلة'
                      : 'Educational contests active'
                    : isAr
                      ? 'برنامج النقاط مفعّل'
                      : 'Loyalty program active'
                }
                icon={Trophy}
                accent="gold"
                ltrValue
                entranceIndex={3}
                countUp
              />
            ) : (
              <KpiCard
                label={isAr ? 'أجهزة المشاهدة النشطة' : 'Active Video Devices'}
                value={videoSessions.length}
                hint={isAr ? 'جلسات البث المشفّر الحالية' : 'Concurrent protected stream sessions'}
                icon={Laptop}
                accent="neutral"
                ltrValue
                entranceIndex={3}
                countUp
              />
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Progress + Continue Learning */}
            <div className="space-y-6 lg:col-span-2">
              <motion.section
                initial={progressEntrance.initial}
                animate={shouldReduceMotion ? progressEntrance.animate : undefined}
                whileInView={shouldReduceMotion ? undefined : progressEntrance.animate}
                viewport={shouldReduceMotion ? undefined : progressEntrance.viewport}
                transition={progressEntrance.transition}
                className="rounded-card border border-portal-border bg-portal-card p-5 space-y-5 will-change-transform"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-portal-ink">
                    {isAr ? 'تقدّمك التعليمي' : 'Your Learning Progress'}
                  </h3>
                  <Link
                    href={`${base}/courses`}
                    className="text-xs font-semibold text-gold-cta hover:underline"
                  >
                    {isAr ? 'تصفح جميع الكورسات' : 'Browse All Courses'}
                  </Link>
                </div>

                <DonutRingChart
                  percent={overallProgress}
                  label={
                    isAr
                      ? 'متوسط إنجاز المسارات التعليمية'
                      : 'Average learning track completion'
                  }
                  sublabel={
                    isAr
                      ? `${validCerts.length} شهادة مكتملة من أصل ${courses.length} دورة معروضة`
                      : `${validCerts.length} certificates earned across ${courses.length} listed courses`
                  }
                />

                {continueCourse ? (
                  <Link
                    href={`${base}/courses/${continueCourse.slug}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-copper-core/40 bg-portal-elevated p-4 transition-colors hover:border-gold-cta"
                  >
                    <div className="space-y-1 min-w-0">
                      <span dir="ltr" className="font-mono text-[11px] font-bold text-copper-amber">
                        {isAr ? 'آخر كورس مقترح للمتابعة' : 'CONTINUE COURSE'} • {continueCourse.level.code}
                      </span>
                      <p className="truncate text-sm font-bold text-portal-ink">
                        {isAr ? continueCourse.titleAr : continueCourse.titleEn}
                      </p>
                      <p className="text-[11px] text-portal-muted">
                        {continueCourse.instructor.user.fullName}
                      </p>
                    </div>
                    <span className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold">
                      <Play className="h-3.5 w-3.5" />
                      <span>{isAr ? 'ابدأ / أكمل' : 'Resume'}</span>
                    </span>
                  </Link>
                ) : null}
              </motion.section>

              {/* Latest Certificates */}
              <motion.section
                initial={certsEntrance.initial}
                animate={shouldReduceMotion ? certsEntrance.animate : undefined}
                whileInView={shouldReduceMotion ? undefined : certsEntrance.animate}
                viewport={shouldReduceMotion ? undefined : certsEntrance.viewport}
                transition={certsEntrance.transition}
                className="rounded-card border border-portal-border bg-portal-card p-5 space-y-4 will-change-transform"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-portal-ink flex items-center gap-2">
                    <Award className="h-4 w-4 text-gold-cta" />
                    <span>{isAr ? 'أحدث الشهادات المعتمدة' : 'Latest Certificates'}</span>
                  </h3>
                  <Link
                    href={`${base}/certificates`}
                    className="text-xs font-semibold text-gold-cta hover:underline"
                  >
                    {isAr ? 'عرض الكل' : 'View All'}
                  </Link>
                </div>

                {validCerts.length === 0 ? (
                  <p className="py-5 text-center text-xs text-portal-muted">
                    {isAr
                      ? 'أكمل دروس الكورس واجتز الاختبار النهائي لإصدار شهادتك المعتمدة تلقائياً.'
                      : 'Complete course lessons and pass the final exam to earn your verified certificate.'}
                  </p>
                ) : (
                  <CertificateBadgeStaggerGroup
                    className="grid gap-3 sm:grid-cols-2"
                    staggerStep={0.075}
                    delayChildren={0.06}
                  >
                    {validCerts.slice(0, 2).map((cert, idx) => (
                      <motion.div
                        key={cert.id}
                        variants={{
                          hidden: { opacity: 0, y: 10, scale: 0.97 },
                          visible: {
                            opacity: 1,
                            y: 0,
                            scale: 1,
                            transition: DASHBOARD_CARD_SPRING,
                          },
                        }}
                        className="rounded-lg border border-portal-border bg-portal-elevated p-3.5 space-y-1.5 transition-colors hover:border-gold-cta/50"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <AnimatedCheckmark
                              completed
                              index={idx}
                              pulse={idx === 0}
                              className="h-3.5 w-3.5 text-emerald-400"
                            />
                            <span dir="ltr" className="truncate font-mono font-bold text-gold-cta">
                              {cert.serialCode}
                            </span>
                          </span>
                          <CertificateBadgeReveal inGroup index={idx} sheen glow>
                            <StatusBadge status="VALID" />
                          </CertificateBadgeReveal>
                        </div>
                        <p className="text-xs font-bold text-portal-ink line-clamp-1">
                          {isAr
                            ? cert.course?.titleAr ?? cert.courseTitleAr ?? ''
                            : cert.course?.titleEn ?? cert.courseTitleEn ?? ''}
                        </p>
                      </motion.div>
                    ))}
                  </CertificateBadgeStaggerGroup>
                )}
              </motion.section>
            </div>

            {/* Right Column: Live Sessions, KYC & Announcements */}
            <div className="space-y-6">
              {/* Upcoming Booked Live Sessions */}
              <motion.section
                initial={liveEntrance.initial}
                animate={shouldReduceMotion ? liveEntrance.animate : undefined}
                whileInView={shouldReduceMotion ? undefined : liveEntrance.animate}
                viewport={shouldReduceMotion ? undefined : liveEntrance.viewport}
                transition={liveEntrance.transition}
                className="rounded-card border border-portal-border bg-portal-card p-5 space-y-4 will-change-transform"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-portal-ink flex items-center gap-2">
                    <Radio className="h-4 w-4 text-copper-amber" />
                    <span>{isAr ? 'الجلسات المحجوزة القادمة' : 'Upcoming Live Sessions'}</span>
                  </h3>
                  <Link
                    href={`${base}/live-sessions`}
                    className="text-xs font-semibold text-gold-cta hover:underline"
                  >
                    {isAr ? 'إدارة' : 'Manage'}
                  </Link>
                </div>

                {upcomingBooked.length === 0 ? (
                  <p className="py-4 text-center text-xs text-portal-muted">
                    {isAr ? 'لا توجد حجوزات قادمة حالياً.' : 'No upcoming booked sessions.'}
                  </p>
                ) : (
                  <CertificateBadgeStaggerGroup
                    className="space-y-2.5"
                    staggerStep={0.06}
                    delayChildren={0.05}
                  >
                    {upcomingBooked.map((s, idx) => (
                      <motion.div
                        key={s.id}
                        variants={{
                          hidden: { opacity: 0, y: 8 },
                          visible: {
                            opacity: 1,
                            y: 0,
                            transition: DASHBOARD_CARD_SPRING,
                          },
                        }}
                        className="rounded-lg border border-portal-border bg-portal-elevated p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5">
                            {s.myBookingStatus === 'CONFIRMED' ? (
                              <CertificateBadgeReveal
                                inGroup
                                index={idx}
                                sheen
                                className="inline-flex items-center gap-1"
                              >
                                <AnimatedCheckmark
                                  completed
                                  index={idx}
                                  className="h-3.5 w-3.5 text-emerald-400"
                                />
                                <StatusBadge status={s.myBookingStatus} />
                              </CertificateBadgeReveal>
                            ) : (
                              <StatusBadge status={s.myBookingStatus ?? 'WAITLISTED'} />
                            )}
                          </span>
                          <span dir="ltr" className="font-mono text-[11px] font-bold text-gold-cta">
                            {formatCountdown(s.startAt, nowMs, isAr)}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-portal-ink">
                          {isAr ? s.titleAr : s.titleEn}
                        </p>
                      </motion.div>
                    ))}
                  </CertificateBadgeStaggerGroup>
                )}
              </motion.section>

              {/* Concise KYC Status */}
              <motion.section
                initial={kycEntrance.initial}
                animate={shouldReduceMotion ? kycEntrance.animate : undefined}
                whileInView={shouldReduceMotion ? undefined : kycEntrance.animate}
                viewport={shouldReduceMotion ? undefined : kycEntrance.viewport}
                transition={kycEntrance.transition}
                className="rounded-card border border-portal-border bg-portal-card p-5 space-y-3 will-change-transform"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-portal-ink flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-gold-cta" />
                    <span>{isAr ? 'حالة التوثيق (KYC)' : 'KYC Verification'}</span>
                  </h3>
                  {kyc?.status === 'VERIFIED' ? (
                    <CertificateBadgeReveal sheen glow className="inline-flex items-center gap-1">
                      <AnimatedCheckmark completed pulse className="h-3.5 w-3.5 text-emerald-400" />
                      <StatusBadge status={kyc.status} />
                    </CertificateBadgeReveal>
                  ) : (
                    <StatusBadge status={kyc?.status ?? 'UNSUBMITTED'} />
                  )}
                </div>
                <p className="text-xs leading-relaxed text-portal-secondary">
                  {kyc?.status === 'VERIFIED'
                    ? isAr
                      ? 'حسابك موثّق بنجاح عبر FXBackOffice ويتم تحديث صلاحياتك التعليمية تلقائياً.'
                      : 'Your identity is verified via FXBackOffice and your course tier syncs automatically.'
                    : isAr
                      ? 'يتم التحقق من الهوية حصراً عبر بوابة FXBackOffice الآمنة — لا نطلب أو نخزن مستنداتك هنا.'
                      : 'Identity verification is handled securely in FXBackOffice — no raw KYC documents are stored here.'}
                </p>
              </motion.section>

              {/* Announcements */}
              <motion.section
                initial={annEntrance.initial}
                animate={shouldReduceMotion ? annEntrance.animate : undefined}
                whileInView={shouldReduceMotion ? undefined : annEntrance.animate}
                viewport={shouldReduceMotion ? undefined : annEntrance.viewport}
                transition={annEntrance.transition}
                className="rounded-card border border-portal-border bg-portal-card p-5 space-y-3 will-change-transform"
              >
                <h3 className="text-sm font-bold text-portal-ink flex items-center gap-2">
                  <Bell className="h-4 w-4 text-copper-amber" />
                  <span>{isAr ? 'الإعلانات والتنبيهات' : 'Announcements'}</span>
                </h3>
                {announcements.length === 0 ? (
                  <p className="py-3 text-center text-xs text-portal-muted">
                    {isAr ? 'لا توجد إعلانات جديدة حالياً.' : 'No active announcements.'}
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {announcements.slice(0, 3).map((ann) => (
                      <li
                        key={ann.id}
                        className="rounded-lg border border-portal-border bg-portal-elevated p-3 space-y-1"
                      >
                        <p className="text-xs font-bold text-portal-ink">
                          {isAr ? ann.titleAr : ann.titleEn}
                        </p>
                        <p className="text-[11px] leading-relaxed text-portal-secondary line-clamp-2">
                          {isAr ? ann.bodyAr : ann.bodyEn}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </motion.section>

              {/* Quick Library CTA */}
              <motion.div
                initial={libEntrance.initial}
                animate={shouldReduceMotion ? libEntrance.animate : undefined}
                whileInView={shouldReduceMotion ? undefined : libEntrance.animate}
                viewport={shouldReduceMotion ? undefined : libEntrance.viewport}
                transition={libEntrance.transition}
                className="will-change-transform rounded-card"
              >
                <MotionLink
                  href={`${base}/library`}
                  initial={libCardVariants ? 'rest' : { boxShadow: DASHBOARD_CARD_REST_SHADOW }}
                  animate={libCardVariants ? 'rest' : undefined}
                  whileHover={libCardVariants ? 'hover' : undefined}
                  whileFocus={libCardVariants ? 'hover' : undefined}
                  whileTap={libCardVariants ? 'tap' : undefined}
                  variants={libCardVariants}
                  transition={QUICKLINK_CARD_SPRING}
                  className="group relative flex items-center justify-between gap-3 overflow-hidden rounded-card border border-portal-border bg-portal-card p-4 transition-colors duration-300 ease-out will-change-transform hover:border-gold-cta/80 focus:outline-none focus-visible:border-gold-cta/80"
                >
                  {!shouldReduceMotion ? (
                    <motion.span
                      aria-hidden="true"
                      variants={libSheenVariants}
                      className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] origin-center will-change-transform bg-[linear-gradient(90deg,transparent_0%,#F5C400_35%,#FFD952_50%,#F5C400_65%,transparent_100%)]"
                    />
                  ) : null}
                  <div className="flex items-center gap-3">
                    <motion.span
                      variants={libIconVariants ? { ...libIconVariants } : undefined}
                      transition={DASHBOARD_CARD_SPRING}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-gold-cta/30 bg-gold-cta/10 text-gold-cta transition-colors duration-300 ease-out group-hover:border-gold-cta/70 group-hover:bg-gold-cta/20"
                    >
                      <BookOpen className="h-4 w-4" />
                    </motion.span>
                    <span className="text-xs font-bold text-portal-ink transition-colors duration-300 ease-out group-hover:text-gold-cta">
                      {isAr ? 'استعراض الكتب والمراجع المحمية' : 'Browse Protected PDF Library'}
                    </span>
                  </div>
                  <motion.span
                    variants={libArrowVariants}
                    className="inline-flex shrink-0 text-gold-cta"
                  >
                    <ArrowIcon className="h-4 w-4" />
                  </motion.span>
                </MotionLink>
              </motion.div>
            </div>
          </div>

          <PortalInboxPanel
            compact
            viewAllHref={`${base}/notifications`}
            fetchNotifications={fetchInbox}
            markRead={markInboxRead}
            markAllRead={markAllInboxRead}
          />
        </>
      )}
    </div>
  );
}
