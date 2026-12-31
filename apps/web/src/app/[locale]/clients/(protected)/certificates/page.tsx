'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  ShieldCheck,
  Star,
} from 'lucide-react';
import {
  CERT_BADGE_SPRING,
  CertificateBadgeReveal,
  CertificateBadgeStaggerGroup,
} from '@/components/certificates/CertificateBadgeReveal';
import { getTabIndicatorTransition } from '@/components/layout/view-transition-motion';
import { CourseReviewWidget } from '@/components/reviews/CourseReviewWidget';
import { AnimatedCheckmark } from '@/components/ui/AnimatedCheckmark';
import { EmptyState, ProblemAlert } from '@/components/ui/StateBlocks';
import type { SupportedLocale } from '@/lib/i18n/locale-context';
import { isSafeHttpUrl } from '@/lib/security/safe-text';
import { clientsApi } from '@/portals/clients/api';
import { useClientAuth } from '@/portals/clients/auth-context';
import type { ClientAchievementsResponse } from '@/portals/clients/types';
import { KpiCard, PortalCardSkeleton, StatusBadge } from '@/portals/shared/PortalLayoutPrimitives';

type AchievementTab = 'certificates' | 'completed' | 'in_progress';

export default function ClientCertificatesPage() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const shouldReduceMotion = Boolean(useReducedMotion());
  const tabIndicatorTransition = getTabIndicatorTransition(shouldReduceMotion);
  const { user, refreshSession } = useClientAuth();

  const [data, setData] = useState<ClientAchievementsResponse | null>(null);
  const [tab, setTab] = useState<AchievementTab>('certificates');
  const [privacyModeOverride, setPrivacyModeOverride] = useState<'FULL_NAME' | 'FIRST_NAME_INITIAL' | null>(null);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [openReviewCourseId, setOpenReviewCourseId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const privacyMode: 'FULL_NAME' | 'FIRST_NAME_INITIAL' =
    privacyModeOverride ?? user?.certificateDisplayMode ?? 'FULL_NAME';

  const loadAchievements = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await clientsApi.getMyAchievements();
      setData(res);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAchievements();
  }, [loadAchievements]);

  const handlePrivacyToggle = async (mode: 'FULL_NAME' | 'FIRST_NAME_INITIAL') => {
    setSavingPrivacy(true);
    setError(null);
    try {
      await clientsApi.updateCertificateDisplayMode(mode);
      setPrivacyModeOverride(mode);
      await refreshSession();
    } catch (err) {
      setError(err);
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleDownloadPdf = async (certId: string) => {
    setDownloadingId(certId);
    setError(null);
    try {
      const res = await clientsApi.getCertificateDownload(certId);
      if (!isSafeHttpUrl(res.signedUrl)) {
        throw new Error(isAr ? 'رابط تحميل الشهادة غير صالح.' : 'Invalid signed download URL.');
      }
      const anchor = document.createElement('a');
      anchor.href = res.signedUrl;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (err) {
      setError(err);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleCopyVerifyLink = async (serialCode: string) => {
    const url = `${window.location.origin}/${locale}/verify/${encodeURIComponent(serialCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(serialCode);
      window.setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const stats = data?.stats;
  const certs = data?.certificates ?? [];
  const byInstructor = data?.byInstructor ?? [];
  const completedCourses = data?.completedCourses ?? [];
  const inProgressCourses = data?.inProgressCourses ?? [];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-bold text-portal-ink flex items-center gap-2">
          <Award className="h-5 w-5 text-gold-cta" />
          <span>{isAr ? 'إنجازاتي وشهاداتي' : 'My Achievements & Certificates'}</span>
        </h2>
        <p className="text-xs text-portal-secondary">
          {isAr
            ? 'تابع كورساتك المكتملة وقيد التقدم، واعرف عدد الشهادات التي حصلت عليها من كل محاضر، وشارك رابط التحقق العام.'
            : 'Track completed and in-progress courses, see certificates awarded by each instructor, and share your public verification URL.'}
        </p>
      </div>

      {/* Top KPI Strip */}
      {stats ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <KpiCard
            label={isAr ? 'الكورسات المكتملة' : 'Completed Courses'}
            value={stats.completedCoursesCount}
            icon={CheckCircle2}
            accent="emerald"
            ltrValue
          />
          <KpiCard
            label={isAr ? 'قيد التقدم' : 'In Progress'}
            value={stats.inProgressCoursesCount}
            icon={Clock}
            accent="copper"
            ltrValue
          />
          <KpiCard
            label={isAr ? 'الشهادات الحاصل عليها' : 'Certificates Earned'}
            value={stats.certificatesCount}
            icon={Award}
            accent="gold"
            ltrValue
          />
          <KpiCard
            label={isAr ? 'الدروس المشاهدة' : 'Lessons Watched'}
            value={stats.watchedLessonsCount}
            icon={BookOpen}
            accent="neutral"
            ltrValue
          />
          <KpiCard
            label={isAr ? 'متوسط الاختبارات' : 'Avg Quiz Score'}
            value={
              stats.averageQuizScorePercent !== null
                ? `${Math.round(stats.averageQuizScorePercent)}%`
                : '—'
            }
            icon={Star}
            accent="gold"
            ltrValue
          />
        </div>
      ) : null}

      {/* Certificates by Instructor Strip */}
      {byInstructor.length > 0 ? (
        <section className="rounded-card border border-portal-border bg-portal-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-portal-ink">
            {isAr ? 'الشهادات حسب المحاضر' : 'Certificates by Instructor'}
          </h3>
          <CertificateBadgeStaggerGroup
            className="flex flex-wrap gap-2.5"
            staggerStep={0.065}
            delayChildren={0.05}
          >
            {byInstructor.map((row, idx) => (
              <CertificateBadgeReveal
                key={row.instructorId}
                index={idx}
                inGroup
                sheen
                glow
                className="rounded-cta border border-gold-cta/40 bg-gold-cta/10 px-3.5 py-2 text-xs"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Award className="h-3.5 w-3.5 text-gold-cta shrink-0" />
                  <span className="font-bold text-portal-ink">{row.instructorName}</span>
                  <span className="text-portal-muted">•</span>
                  <span className="font-bold text-gold-cta">
                    {isAr
                      ? `${row.certificatesCount} شهادة`
                      : `${row.certificatesCount} certificates`}
                  </span>
                </span>
              </CertificateBadgeReveal>
            ))}
          </CertificateBadgeStaggerGroup>
        </section>
      ) : null}

      {/* Privacy Toggle Card */}
      <section className="rounded-card border border-portal-border bg-portal-card p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-portal-ink flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-gold-cta" />
            <span>{isAr ? 'خصوصية الاسم في صفحة التحقق العامة' : 'Public Verification Name Privacy'}</span>
          </h3>
          <p className="text-xs text-portal-secondary">
            {isAr
              ? 'اختر كيفية ظهور اسمك عند فتح رابط /verify/[code] للعامة.'
              : 'Choose how your name displays on the public /verify/[code] verification page.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={savingPrivacy}
            onClick={() => void handlePrivacyToggle('FULL_NAME')}
            className={`h-9 rounded-cta border px-3.5 text-xs font-bold transition-colors ${
              privacyMode === 'FULL_NAME'
                ? 'border-gold-cta bg-gold-cta text-ink-onGold'
                : 'border-portal-border bg-portal-elevated text-portal-secondary hover:border-copper-core'
            }`}
          >
            {isAr ? 'الاسم الكامل (الافتراضي)' : 'FULL_NAME'}
          </button>
          <button
            type="button"
            disabled={savingPrivacy}
            onClick={() => void handlePrivacyToggle('FIRST_NAME_INITIAL')}
            className={`h-9 rounded-cta border px-3.5 text-xs font-bold transition-colors ${
              privacyMode === 'FIRST_NAME_INITIAL'
                ? 'border-gold-cta bg-gold-cta text-ink-onGold'
                : 'border-portal-border bg-portal-elevated text-portal-secondary hover:border-copper-core'
            }`}
          >
            {isAr ? 'الاسم الأول + حرف العائلة' : 'FIRST_NAME_INITIAL'}
          </button>
        </div>
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-portal-border pb-3">
        {[
          {
            key: 'certificates' as const,
            label: isAr
              ? `الشهادات الحاصل عليها (${certs.length})`
              : `Earned Certificates (${certs.length})`,
          },
          {
            key: 'completed' as const,
            label: isAr
              ? `الكورسات المكتملة 100% (${completedCourses.length})`
              : `Completed Courses (${completedCourses.length})`,
          },
          {
            key: 'in_progress' as const,
            label: isAr
              ? `الكورسات قيد التقدم (${inProgressCourses.length})`
              : `In Progress (${inProgressCourses.length})`,
          },
        ].map((item) => {
          const isActive = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`relative inline-flex h-9 items-center rounded-cta border px-3.5 text-xs font-bold transition-colors ${
                isActive
                  ? 'border-gold-cta text-ink-onGold'
                  : 'border-portal-border bg-portal-card text-portal-secondary hover:text-portal-ink'
              }`}
            >
              {isActive ? (
                <motion.span
                  layoutId="achievements-tab-pill"
                  transition={tabIndicatorTransition}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-[inherit] bg-gold-cta"
                />
              ) : null}
              <span className="relative z-10">{item.label}</span>
            </button>
          );
        })}
      </div>

      <ProblemAlert error={error} />

      {loading ? (
        <PortalCardSkeleton rows={3} />
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          {tab === 'certificates' ? (
            <motion.div
              key="achievements-certificates"
              initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.22 }}
            >
              {certs.length === 0 ? (
                <EmptyState
                  title={isAr ? 'لا توجد شهادات مصدرة بعد' : 'No certificates issued yet'}
                  description={
                    isAr
                      ? 'أكمل دروس أي كورس واجتز اختباره النهائي بنجاح لتصدر شهادتك المعتمدة تلقائيًا هنا.'
                      : 'Complete a course and pass its final exam to receive your verified certificate here.'
                  }
                />
              ) : (
                <CertificateBadgeStaggerGroup
                  className="grid gap-5 md:grid-cols-2"
                  staggerStep={0.06}
                  delayChildren={0.04}
                >
                  {certs.map((cert, idx) => {
                    const revoked = Boolean(cert.revokedAt) || cert.status === 'REVOKED';
                    const title = isAr
                      ? cert.course?.titleAr ?? cert.courseTitleAr ?? ''
                      : cert.course?.titleEn ?? cert.courseTitleEn ?? '';
                    const instructorName =
                      cert.instructorName ?? cert.course?.instructor?.user?.fullName ?? null;

                    return (
                      <motion.article
                        key={cert.id}
                        variants={{
                          hidden: { opacity: 0, y: 14, scale: 0.98 },
                          visible: {
                            opacity: 1,
                            y: 0,
                            scale: 1,
                            transition: shouldReduceMotion ? { duration: 0 } : CERT_BADGE_SPRING,
                          },
                        }}
                        className="flex flex-col justify-between rounded-card border border-portal-border bg-portal-card p-5 space-y-4 transition-colors hover:border-gold-cta/50"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span dir="ltr" className="font-mono text-xs font-bold text-gold-cta">
                              {cert.serialCode}
                            </span>
                            <CertificateBadgeReveal
                              index={idx}
                              inGroup
                              sheen={!revoked}
                              glow={!revoked}
                            >
                              <StatusBadge status={revoked ? 'REVOKED' : 'VALID'} />
                            </CertificateBadgeReveal>
                          </div>
                          <h3 className="text-base font-bold text-portal-ink">{title}</h3>
                          {instructorName ? (
                            <p className="text-xs text-portal-secondary">
                              {isAr ? 'المحاضر: ' : 'Instructor: '}
                              <span className="font-semibold text-portal-ink">{instructorName}</span>
                            </p>
                          ) : null}
                          <p dir="ltr" className="font-mono text-[11px] text-portal-muted">
                            {new Date(cert.issuedAt).toLocaleDateString(isAr ? 'ar-AE' : 'en-US')}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 border-t border-portal-border pt-4">
                          <button
                            type="button"
                            disabled={revoked || downloadingId === cert.id}
                            onClick={() => void handleDownloadPdf(cert.id)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>{isAr ? 'تحميل / معاينة PDF' : 'Download PDF'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleCopyVerifyLink(cert.serialCode)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-portal-border bg-portal-elevated px-3.5 text-xs font-semibold text-portal-ink hover:border-gold-cta"
                          >
                            <AnimatePresence mode="wait" initial={false}>
                              {copiedCode === cert.serialCode ? (
                                <motion.span
                                  key="copied"
                                  initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.8 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  exit={{ opacity: 0, scale: 0.8 }}
                                  transition={{ duration: 0.14 }}
                                  className="inline-flex items-center gap-1.5 text-emerald-400"
                                >
                                  <AnimatedCheckmark completed pulse className="h-3.5 w-3.5" />
                                  <span>{isAr ? 'تم النسخ' : 'Copied'}</span>
                                </motion.span>
                              ) : (
                                <motion.span
                                  key="copy"
                                  initial={shouldReduceMotion ? false : { opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  exit={{ opacity: 0 }}
                                  transition={{ duration: 0.12 }}
                                  className="inline-flex items-center gap-1.5"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>{isAr ? 'نسخ رابط التحقق' : 'Copy Verify Link'}</span>
                                </motion.span>
                              )}
                            </AnimatePresence>
                          </button>

                          <Link
                            href={`/${locale}/verify/${encodeURIComponent(cert.serialCode)}`}
                            className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-copper-core/50 px-3 text-xs font-semibold text-portal-accentInk hover:border-gold-cta"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>{isAr ? 'التحقق' : 'Verify'}</span>
                          </Link>
                        </div>
                      </motion.article>
                    );
                  })}
                </CertificateBadgeStaggerGroup>
              )}
            </motion.div>
          ) : tab === 'completed' ? (
            <motion.div
              key="achievements-completed"
              initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.22 }}
            >
              {completedCourses.length === 0 ? (
                <EmptyState
                  title={isAr ? 'لم تُكمل أي كورس بعد' : 'No completed courses yet'}
                  description={
                    isAr
                      ? 'واصل متابعة دروسك للوصول إلى نسبة 100% والحصول على شهادة معتمدة.'
                      : 'Keep finishing your lessons to reach 100% and unlock your certificate.'
                  }
                />
              ) : (
                <CertificateBadgeStaggerGroup
                  className="space-y-4"
                  staggerStep={0.055}
                  delayChildren={0.04}
                >
                  {completedCourses.map((course, idx) => {
                    const reviewOpen = openReviewCourseId === course.courseId;
                    return (
                      <motion.article
                        key={course.courseId}
                        variants={{
                          hidden: { opacity: 0, y: 12, scale: 0.99 },
                          visible: {
                            opacity: 1,
                            y: 0,
                            scale: 1,
                            transition: shouldReduceMotion ? { duration: 0 } : CERT_BADGE_SPRING,
                          },
                        }}
                        className="rounded-card border border-portal-border bg-portal-card p-5 space-y-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <AnimatedCheckmark
                                completed
                                index={idx}
                                pulse={idx === 0}
                                className="h-4 w-4 text-emerald-400"
                              />
                              <Link
                                href={`/${locale}/clients/courses/${encodeURIComponent(course.slug)}`}
                                className="text-base font-bold text-portal-ink hover:text-gold-cta hover:underline"
                              >
                                {isAr ? course.titleAr : course.titleEn}
                              </Link>
                              {course.certificateSerialCode ? (
                                <CertificateBadgeReveal
                                  index={idx}
                                  inGroup
                                  sheen
                                  glow
                                  className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400"
                                >
                                  <Award className="h-3 w-3 shrink-0" />
                                  <span>{isAr ? 'شهادة معتمدة' : 'Certified'}</span>
                                </CertificateBadgeReveal>
                              ) : null}
                            </div>
                            <p className="text-xs text-portal-secondary">
                              {course.instructorName
                                ? `${isAr ? 'المحاضر: ' : 'Instructor: '}${course.instructorName} • `
                                : ''}
                              {course.completedAt
                                ? `${isAr ? 'تاريخ الإكمال: ' : 'Completed: '}${course.completedAt.slice(0, 10)}`
                                : ''}
                              {course.quizAveragePercent !== null
                                ? ` • ${isAr ? 'متوسط الاختبار: ' : 'Quiz avg: '}${Math.round(course.quizAveragePercent)}%`
                                : ''}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {course.certificateSerialCode ? (
                              <Link
                                href={`/${locale}/verify/${encodeURIComponent(course.certificateSerialCode)}`}
                                className="inline-flex h-8 items-center gap-1 rounded-cta border border-gold-cta/50 px-3 text-xs font-semibold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>{isAr ? 'عرض الشهادة' : 'Verify Cert'}</span>
                              </Link>
                            ) : null}
                            <button
                              type="button"
                              onClick={() =>
                                setOpenReviewCourseId(reviewOpen ? null : course.courseId)
                              }
                              className="inline-flex h-8 items-center gap-1 rounded-cta border border-portal-border bg-portal-elevated px-3 text-xs font-semibold text-portal-ink hover:border-gold-cta"
                            >
                              <Star className={`h-3.5 w-3.5 ${course.myReview ? 'fill-gold-cta text-gold-cta' : ''}`} />
                              <span>
                                {course.myReview
                                  ? isAr
                                    ? `تقييمك (${course.myReview.rating}/5)`
                                    : `Your Rating (${course.myReview.rating}/5)`
                                  : isAr
                                    ? 'قيّم الكورس'
                                    : 'Rate Course'}
                              </span>
                            </button>
                          </div>
                        </div>

                        {reviewOpen ? (
                          <CourseReviewWidget
                            courseId={course.courseId}
                            locale={locale}
                            compact
                            onSaved={() => {
                              void loadAchievements();
                            }}
                          />
                        ) : null}
                      </motion.article>
                    );
                  })}
                </CertificateBadgeStaggerGroup>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="achievements-in-progress"
              initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.22 }}
            >
              {inProgressCourses.length === 0 ? (
                <EmptyState
                  title={isAr ? 'لا توجد كورسات قيد التقدم حاليًا' : 'No courses in progress'}
                  description={
                    isAr
                      ? 'تصفّح الكورسات المتاحة وابدأ رحلتك التعليمية الآن.'
                      : 'Explore the course catalog to start learning.'
                  }
                />
              ) : (
                <CertificateBadgeStaggerGroup
                  className="grid gap-4 md:grid-cols-2"
                  staggerStep={0.055}
                  delayChildren={0.04}
                >
                  {inProgressCourses.map((course, idx) => {
                    const pct = Math.max(0, Math.min(100, Math.round(course.progressPercent)));
                    return (
                      <motion.article
                        key={course.courseId}
                        variants={{
                          hidden: { opacity: 0, y: 12, scale: 0.99 },
                          visible: {
                            opacity: 1,
                            y: 0,
                            scale: 1,
                            transition: shouldReduceMotion ? { duration: 0 } : CERT_BADGE_SPRING,
                          },
                        }}
                        className="flex flex-col justify-between rounded-card border border-portal-border bg-portal-card p-5 space-y-4"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-bold text-portal-ink">
                              {isAr ? course.titleAr : course.titleEn}
                            </h3>
                            <span dir="ltr" className="font-mono text-xs font-bold text-gold-cta">
                              {pct}%
                            </span>
                          </div>
                          {course.instructorName ? (
                            <p className="text-xs text-portal-secondary">
                              {isAr ? 'المحاضر: ' : 'Instructor: '}
                              <span className="font-semibold text-portal-ink">{course.instructorName}</span>
                            </p>
                          ) : null}
                          <div className="h-2 w-full overflow-hidden rounded-full bg-portal-border">
                            <motion.div
                              initial={shouldReduceMotion ? false : { width: 0 }}
                              animate={{ width: `${pct}%` }}
                              transition={
                                shouldReduceMotion
                                  ? { duration: 0 }
                                  : { duration: 0.55, delay: Math.min(idx * 0.06, 0.25), ease: [0.16, 1, 0.3, 1] }
                              }
                              className="h-full rounded-full bg-gold-cta"
                            />
                          </div>
                          <p className="text-[11px] text-portal-muted">
                            {isAr
                              ? `${course.completedLessonsCount} من ${course.totalLessonsCount} درس مكتمل`
                              : `${course.completedLessonsCount} of ${course.totalLessonsCount} lessons completed`}
                          </p>
                        </div>

                        <Link
                          href={`/${locale}/clients/courses/${encodeURIComponent(course.slug)}`}
                          className="inline-flex h-9 items-center justify-center rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold hover:bg-gold-hover"
                        >
                          {isAr ? 'متابعة التعلم' : 'Continue Learning'}
                        </Link>
                      </motion.article>
                    );
                  })}
                </CertificateBadgeStaggerGroup>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}
