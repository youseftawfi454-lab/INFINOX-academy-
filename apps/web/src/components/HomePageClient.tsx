'use client';

import { MotionConfig } from 'framer-motion';
import { HeroSection } from '@/components/hero/HeroSection';
import { FloatingHeader } from '@/components/layout/FloatingHeader';
import { FloatingSupportAndFooter } from '@/components/layout/FloatingSupportAndFooter';
import { AboutSection } from '@/components/sections/AboutSection';
import { CourseShowcaseCarousel } from '@/components/courses/CourseShowcaseCarousel';
import type { HomepagePayload } from '@/lib/api/types';
import type { SupportedLocale } from '@/lib/i18n/locale-context';

export function HomePageClient({
  data,
  initialLocale,
}: {
  data: HomepagePayload;
  initialLocale?: SupportedLocale;
}) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-portal-bg text-portal-ink">
        <FloatingHeader />
        <main>
          <HeroSection initialLocale={initialLocale} />
          <AboutSection stats={data.stats} />
          <CourseShowcaseCarousel courses={data.courses} />
        </main>
        <FloatingSupportAndFooter licenses={data.licenses} />
      </div>
    </MotionConfig>
  );
}
