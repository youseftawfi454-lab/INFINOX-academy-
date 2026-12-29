'use client';

import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { BookOpen, Calendar, Layers } from 'lucide-react';
import {
  getTabIndicatorTransition,
  getTabPanelTransitionProps,
} from '@/components/layout/view-transition-motion';
import type {
  FeaturedBookItem,
  FeaturedCourseItem,
  UpcomingLiveSessionItem,
} from '@/lib/api/types';
import { useLocale } from '@/lib/i18n/locale-context';

type LibraryTab = 'courses' | 'books' | 'live';

export function ContentAndPlatformsSection({
  courses,
  books,
  liveSessions,
}: {
  courses: FeaturedCourseItem[];
  books: FeaturedBookItem[];
  liveSessions: UpcomingLiveSessionItem[];
}) {
  const { locale, messages, dir } = useLocale();
  const [activeTab, setActiveTab] = useState<LibraryTab>('courses');
  const shouldReduceMotion = Boolean(useReducedMotion());
  const tabPanelMotion = getTabPanelTransitionProps(shouldReduceMotion);
  const tabIndicatorTransition = getTabIndicatorTransition(shouldReduceMotion);

  const tabs: Array<{ id: LibraryTab; label: string }> = [
    { id: 'courses', label: messages.content.coursesTab },
    { id: 'books', label: messages.content.booksTab },
    { id: 'live', label: messages.content.liveTab },
  ];

  return (
    <>
      {courses.length > 0 || books.length > 0 || liveSessions.length > 0 ? (
      <section id="featured-content" className="bg-canvas-soft py-20 sm:py-28">
        <div className="mx-auto max-w-academy px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <p className="text-xs font-semibold tracking-wide text-copper-amber">
                {messages.content.kicker}
              </p>
              <h2 className="mt-3 text-3xl font-bold text-white sm:text-4xl">
                {messages.content.title}
              </h2>
            </div>

            {/* Functional segmented filter tabs */}
            <div
              role="tablist"
              aria-label={messages.content.kicker}
              className="inline-flex flex-wrap gap-1 rounded-cta border border-line-dark bg-canvas-black p-1"
            >
              {tabs.map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:text-sm ${
                      selected
                        ? 'text-ink-onGold'
                        : 'text-ink-secondary hover:text-white'
                    }`}
                  >
                    {selected ? (
                      <motion.span
                        layoutId="content-tab-active-pill"
                        transition={tabIndicatorTransition}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-md bg-gold-cta"
                      />
                    ) : null}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTab}
              initial={tabPanelMotion.initial}
              animate={tabPanelMotion.animate}
              exit={tabPanelMotion.exit}
              transition={tabPanelMotion.transition}
              className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3"
            >
              {activeTab === 'courses' &&
              courses.map((course) => (
                <article
                  key={course.id}
                  className="flex flex-col justify-between rounded-card border border-line-dark bg-surface-card p-7 transition-colors hover:border-copper-glow/55"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-ink-muted">
                      <span dir="ltr" className="ltr-code font-mono font-semibold text-copper-amber">
                        {course.levelCode}
                      </span>
                      <span>
                        {locale === 'ar'
                          ? course.requiredTierLabelAr
                          : course.requiredTierLabelEn}
                      </span>
                    </div>
                    <h3 className="mt-4 text-xl font-bold text-white">
                      {locale === 'ar' ? course.titleAr : course.titleEn}
                    </h3>
                    <p className="mt-3 text-sm leading-7 text-ink-secondary">
                      {locale === 'ar' ? course.summaryAr : course.summaryEn}
                    </p>
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-line-dark pt-5 text-sm">
                    <span className="inline-flex items-center gap-1.5 text-ink-muted">
                      <Layers className="h-4 w-4 text-copper-amber" aria-hidden="true" />
                      <span dir="ltr" className="tabular-nums">
                        {course.lessonsCount}
                      </span>
                      <span>{messages.content.lessonsLabel}</span>
                    </span>
                    <a
                      href="/login"
                      className="inline-flex items-center gap-1.5 font-semibold text-gold-cta hover:opacity-80"
                    >
                      <span>{messages.content.previewCta}</span>
                      <span aria-hidden="true">{dir === 'rtl' ? '←' : '→'}</span>
                    </a>
                  </div>
                </article>
              ))}

            {activeTab === 'books' &&
              books.map((book) => (
                <article
                  key={book.id}
                  className="flex flex-col justify-between rounded-card border border-line-dark bg-surface-card p-7 transition-colors hover:border-copper-glow/55"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-copper-amber">
                      <BookOpen className="h-4 w-4" aria-hidden="true" />
                      <span>{locale === 'ar' ? book.categoryAr : book.categoryEn}</span>
                    </div>
                    <h3 className="mt-4 text-xl font-bold text-white">
                      {locale === 'ar' ? book.titleAr : book.titleEn}
                    </h3>
                    <p dir="ltr" className="ltr-code mt-2 text-sm text-ink-secondary">
                      {book.authorName}
                    </p>
                  </div>
                  <div className="mt-6 flex items-center justify-between border-t border-line-dark pt-5 text-sm">
                    <span className="text-ink-muted">
                      <span dir="ltr" className="tabular-nums">
                        {book.pageCount}
                      </span>{' '}
                      {messages.content.pagesLabel}
                    </span>
                    <a
                      href="/login"
                      className="inline-flex items-center gap-1.5 font-semibold text-gold-cta hover:opacity-80"
                    >
                      <span>{messages.content.previewCta}</span>
                      <span aria-hidden="true">{dir === 'rtl' ? '←' : '→'}</span>
                    </a>
                  </div>
                </article>
              ))}

            {activeTab === 'live' &&
              liveSessions.map((session) => {
                const seatsOpen = Math.max(0, session.capacity - session.bookedCount);
                const formattedDate = new Intl.DateTimeFormat(
                  locale === 'ar' ? 'ar-AE' : 'en-GB',
                  { dateStyle: 'medium', timeStyle: 'short' },
                ).format(new Date(session.startAtIso));

                return (
                  <article
                    key={session.id}
                    className="flex flex-col justify-between rounded-card border border-line-dark bg-surface-card p-7 transition-colors hover:border-copper-glow/55"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-xs text-copper-amber">
                        <Calendar className="h-4 w-4" aria-hidden="true" />
                        <span>{formattedDate}</span>
                      </div>
                      <h3 className="mt-4 text-xl font-bold text-white">
                        {locale === 'ar' ? session.titleAr : session.titleEn}
                      </h3>
                      <p dir="ltr" className="ltr-code mt-2 text-sm text-ink-secondary">
                        {session.instructorName}
                      </p>
                    </div>
                    <div className="mt-6 flex items-center justify-between border-t border-line-dark pt-5 text-sm">
                      <span className="text-ink-muted">
                        <span dir="ltr" className="tabular-nums">
                          {seatsOpen}
                        </span>{' '}
                        {messages.content.seatsLeftLabel}
                      </span>
                      <a
                        href="/login"
                        className="inline-flex items-center gap-1.5 font-semibold text-gold-cta hover:opacity-80"
                      >
                        <span>{messages.content.bookSeatCta}</span>
                        <span aria-hidden="true">{dir === 'rtl' ? '←' : '→'}</span>
                      </a>
                    </div>
                  </article>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </div>
      </section>
      ) : null}

      {/* Platforms stacked copper gradient cards (1/3 MT4, 2/3 MT5, 3/3 Tools & VPS) */}
      <section
        id="platforms"
        className="relative overflow-x-clip py-20 sm:py-28"
        style={{
          background:
            'linear-gradient(180deg, #0a0a0a 0%, #3a1405 38%, #6d2607 78%, #100805 100%)',
        }}
      >
        <div className="mx-auto max-w-academy px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-gold-cta">
              {messages.content.platformsKicker}
            </p>
            <h2 className="mt-3 text-3xl font-bold text-white sm:text-4xl lg:text-5xl">
              {messages.content.platformsTitle}
            </h2>
            <p className="mt-4 text-base leading-8 text-white/80">
              {messages.content.platformsSubtitle}
            </p>
          </div>

          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {messages.content.platforms.map((platform, idx) => (
              <motion.article
                key={platform.index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.42, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col justify-between rounded-card border border-white/15 bg-black/55 p-8 transition-colors hover:border-gold-cta/60"
              >
                <div>
                  <span dir="ltr" className="ltr-code font-mono text-sm font-semibold text-gold-cta">
                    {platform.index}
                  </span>
                  <h3 className="mt-4 text-2xl font-bold text-white sm:text-3xl">
                    {platform.title}
                  </h3>
                  <p className="mt-4 text-sm leading-7 text-white/80">{platform.description}</p>
                </div>

                <div className="mt-8">
                  <a
                    href="#final-cta"
                    className="inline-flex items-center gap-2 text-sm font-semibold text-gold-cta hover:opacity-80"
                  >
                    <span>{platform.cta}</span>
                    <span aria-hidden="true">{dir === 'rtl' ? '←' : '→'}</span>
                  </a>
                </div>
              </motion.article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
