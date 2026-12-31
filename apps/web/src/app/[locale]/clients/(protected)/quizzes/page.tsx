'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  ClipboardCheck,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  CERT_BADGE_SPRING,
  CertificateBadgeReveal,
  CertificateBadgeStaggerGroup,
} from '@/components/certificates/CertificateBadgeReveal';
import {
  PortalCardSkeleton,
} from '@/portals/shared/PortalLayoutPrimitives';
import { EmptyState, ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import { clientsApi } from '@/portals/clients/api';
import type { AccountTierCode } from '@/portals/clients/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

interface QuizCatalogEntry {
  id: string;
  titleAr: string;
  titleEn: string;
  durationMinutes: number;
  passScorePercent: number;
  courseTitleAr: string;
  courseTitleEn: string;
  courseSlug: string;
  requiredTier: AccountTierCode;
}

export default function ClientQuizzesPage() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const { dir } = useLocale();
  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;
  const shouldReduceMotion = Boolean(useReducedMotion());

  const [quizzes, setQuizzes] = useState<QuizCatalogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    clientsApi
      .listCourses({ limit: 30 })
      .then(async (res) => {
        const items = res.items ?? [];
        const details = await Promise.all(
          items.map((c) => clientsApi.getCourseDetail(c.slug).catch(() => null)),
        );
        const aggregated: QuizCatalogEntry[] = [];
        details.forEach((d) => {
          if (!d || !d.quizzes) return;
          d.quizzes.forEach((q) => {
            aggregated.push({
              id: q.id,
              titleAr: q.titleAr,
              titleEn: q.titleEn,
              durationMinutes: q.durationMinutes,
              passScorePercent: q.passScorePercent,
              courseTitleAr: d.titleAr,
              courseTitleEn: d.titleEn,
              courseSlug: d.slug,
              requiredTier: d.requiredTier,
            });
          });
        });
        if (active) setQuizzes(aggregated);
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

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-bold text-portal-ink flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5 text-gold-cta" />
          <span>{isAr ? 'الاختبارات والتقييمات المعتمدة' : 'Certified Quizzes & Exams'}</span>
        </h2>
        <p className="text-xs text-portal-secondary">
          {isAr
            ? 'اختبارات موقّتة بتوقيت الخادم تشمل أسئلة الاختيار المتعدد والصح/الخطأ والأسئلة المقالية (ESSAY) لإصدار الشهادات.'
            : 'Server-clocked exams including choice, boolean, and essay questions linked to certificate issuance.'}
        </p>
      </div>

      <ProblemAlert error={error} />

      {loading ? (
        <PortalCardSkeleton rows={3} />
      ) : quizzes.length === 0 ? (
        <EmptyState
          title={isAr ? 'لا توجد اختبارات متاحة حالياً' : 'No quizzes available yet'}
          description={
            isAr
              ? 'ستظهر هنا اختبارات الكورسات المعتمدة فور نشرها من قبل المحاضرين.'
              : 'Published course exams will appear here once assigned by instructors.'
          }
        />
      ) : (
        <CertificateBadgeStaggerGroup
          className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3"
          staggerStep={0.055}
          delayChildren={0.04}
        >
          {quizzes.map((quiz, idx) => (
            <motion.article
              key={quiz.id}
              variants={{
                hidden: { opacity: 0, y: 12, scale: 0.98 },
                visible: {
                  opacity: 1,
                  y: 0,
                  scale: 1,
                  transition: shouldReduceMotion ? { duration: 0 } : CERT_BADGE_SPRING,
                },
              }}
              className="flex flex-col justify-between rounded-card border border-portal-border bg-portal-card p-5 space-y-4 transition-colors hover:border-copper-core/70"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-copper-core/40 bg-portal-accentSurface text-gold-cta">
                    <ClipboardCheck className="h-5 w-5" />
                  </span>
                  <TierBadge tier={quiz.requiredTier} />
                </div>

                <div>
                  <p className="text-[11px] font-semibold text-copper-amber">
                    {isAr ? quiz.courseTitleAr : quiz.courseTitleEn}
                  </p>
                  <h3 className="mt-1 text-sm font-bold text-portal-ink">
                    {isAr ? quiz.titleAr : quiz.titleEn}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-portal-secondary">
                  <span dir="ltr" className="inline-flex items-center gap-1 font-mono">
                    <Clock className="h-3.5 w-3.5 text-gold-cta" />
                    {quiz.durationMinutes} min
                  </span>
                  <CertificateBadgeReveal
                    index={idx}
                    delay={Math.min(idx * 0.055, 0.35) + 0.12}
                    sheen
                    className="rounded border border-copper-core/35 bg-portal-accentSurface px-2 py-0.5"
                  >
                    <span dir="ltr" className="inline-flex items-center gap-1 font-mono font-semibold text-copper-amber">
                      <Award className="h-3.5 w-3.5 text-gold-cta shrink-0" />
                      Pass {quiz.passScorePercent}%
                    </span>
                  </CertificateBadgeReveal>
                </div>
              </div>

              <Link
                href={`/${locale}/clients/quizzes/${quiz.id}`}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-cta bg-gold-cta text-xs font-bold text-ink-onGold hover:bg-gold-hover"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>{isAr ? 'بدء الاختبار' : 'Start Exam'}</span>
                <ArrowIcon className="h-3.5 w-3.5" />
              </Link>
            </motion.article>
          ))}
        </CertificateBadgeStaggerGroup>
      )}
    </div>
  );
}
