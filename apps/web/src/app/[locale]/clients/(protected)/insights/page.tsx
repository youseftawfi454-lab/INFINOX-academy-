'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  CalendarClock,
  Globe2,
  LineChart,
  RefreshCw,
} from 'lucide-react';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import {
  getTableContainerMotionProps,
  getTableEmptyStateMotionProps,
  getTableRowLayoutTransition,
  getTableRowMotionProps,
} from '@/components/dashboard/table-motion';
import {
  FilterBar,
  PortalCardSkeleton,
  StatusBadge,
} from '@/portals/shared/PortalLayoutPrimitives';
import { clientsApi } from '@/portals/clients/api';
import type { MarketInsightsSnapshot } from '@/portals/clients/types';
import type { SupportedLocale } from '@/lib/i18n/locale-context';

export default function ClientMarketInsightsPage() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const shouldReduceMotion = Boolean(useReducedMotion());
  const tableContainerMotion = getTableContainerMotionProps(shouldReduceMotion);
  const tableEmptyMotion = getTableEmptyStateMotionProps(shouldReduceMotion);
  const rowLayoutTransition = getTableRowLayoutTransition(shouldReduceMotion);

  const [snapshot, setSnapshot] = useState<MarketInsightsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  useEffect(() => {
    let active = true;
    clientsApi
      .getMarketInsights(locale)
      .then((res) => {
        if (active) setSnapshot(res);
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
  }, [locale]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError(null);
    try {
      const res = await clientsApi.getMarketInsights(locale);
      setSnapshot(res);
    } catch (err) {
      setError(err);
    } finally {
      setRefreshing(false);
    }
  };

  const filteredWatchlist = useMemo(() => {
    if (!snapshot) return [];
    const q = search.trim().toLowerCase();
    return snapshot.watchlistHighlights.filter((item) => {
      const matchesCat = categoryFilter === 'ALL' || item.category === categoryFilter;
      const matchesSearch =
        !q ||
        item.symbol.toLowerCase().includes(q) ||
        item.educationalFocusAr.toLowerCase().includes(q) ||
        item.educationalFocusEn.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [snapshot, search, categoryFilter]);

  const filteredEvents = useMemo(() => {
    if (!snapshot) return [];
    const q = search.trim().toLowerCase();
    return snapshot.economicCalendar.filter(
      (ev) =>
        !q ||
        ev.currency.toLowerCase().includes(q) ||
        ev.titleAr.toLowerCase().includes(q) ||
        ev.titleEn.toLowerCase().includes(q),
    );
  }, [snapshot, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-bold text-portal-ink">
            <LineChart className="h-6 w-6 text-gold-cta" />
            <span>{isAr ? 'رؤى وأخبار السوق التعليمية' : 'Educational Market Insights'}</span>
          </h1>
          <p className="text-xs text-portal-secondary">
            {isAr
              ? 'ملخص جلسات التداول العالمية، المفكرة الاقتصادية، ونقاط المتابعة التعليمية للأصول الرئيسية.'
              : 'Global trading session hours, key economic calendar events, and educational watchlist notes.'}
          </p>
        </div>

        <button
          type="button"
          disabled={refreshing}
          onClick={() => {
            void handleRefresh();
          }}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-cta border border-copper-core/60 bg-portal-accentSurface px-4 text-xs font-bold text-gold-cta hover:border-gold-cta disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{isAr ? 'تحديث الرؤى' : 'Refresh Insights'}</span>
        </button>
      </div>

      {/* Educational Disclaimer */}
      <div className="flex items-start gap-2.5 rounded-card border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-gold-cta" />
        <p className="leading-relaxed">
          {snapshot
            ? isAr
              ? snapshot.disclaimerAr
              : snapshot.disclaimerEn
            : isAr
              ? 'مادة تعليمية وإرشادية فقط — لا تمثل نصيحة استثمارية أو توصية بيع أو شراء.'
              : 'Educational market context only — does not constitute investment advice or trade recommendations.'}
        </p>
      </div>

      <ProblemAlert error={error} />

      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder={isAr ? 'ابحث برمز الأصل أو العملة أو الحدث...' : 'Search by symbol, currency, or event...'}
      >
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
        >
          <option value="ALL">{isAr ? 'جميع الفئات' : 'All Categories'}</option>
          <option value="FX">FX</option>
          <option value="METALS">{isAr ? 'معادن' : 'Metals'}</option>
          <option value="INDICES">{isAr ? 'مؤشرات' : 'Indices'}</option>
          <option value="COMMODITIES">{isAr ? 'سلع' : 'Commodities'}</option>
        </select>
      </FilterBar>

      {loading ? (
        <PortalCardSkeleton rows={4} />
      ) : !snapshot ? null : (
        <>
          {/* Trading Sessions */}
          <div className="space-y-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-portal-ink">
              <Globe2 className="h-4 w-4 text-copper-amber" />
              <span>{isAr ? 'حالة جلسات التداول العالمية (UTC)' : 'Global Trading Sessions (UTC)'}</span>
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {snapshot.sessions.map((s) => (
                <div key={s.sessionCode} className="rounded-card border border-portal-border bg-portal-card p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-portal-ink">
                      {isAr ? s.labelAr : s.labelEn}
                    </span>
                    <StatusBadge
                      status={s.status === 'OPEN' ? 'ACTIVE' : 'CLOSED'}
                      label={s.status === 'OPEN' ? (isAr ? 'مفتوحة' : 'OPEN') : isAr ? 'مغلقة' : 'CLOSED'}
                    />
                  </div>
                  <p dir="ltr" className="font-mono text-xs text-portal-muted">
                    {s.openUtc} – {s.closeUtc} UTC
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Economic Calendar */}
          <div className="rounded-card border border-portal-border bg-portal-card p-6 space-y-4">
            <h2 className="flex items-center gap-2 text-base font-bold text-portal-ink">
              <CalendarClock className="h-4 w-4 text-copper-amber" />
              <span>{isAr ? 'أهم أحداث المفكرة الاقتصادية' : 'Economic Calendar Highlights'}</span>
            </h2>

            <AnimatePresence mode="wait">
              {filteredEvents.length === 0 ? (
                <motion.p
                  key="events-empty"
                  initial={tableEmptyMotion.initial}
                  animate={tableEmptyMotion.animate}
                  exit={tableEmptyMotion.exit}
                  transition={tableEmptyMotion.transition}
                  className="text-xs text-portal-muted"
                >
                  {isAr ? 'لا توجد أحداث مطابقة لبحثك.' : 'No events match your search.'}
                </motion.p>
              ) : (
                <motion.div
                  key="events-table"
                  initial={tableContainerMotion.initial}
                  animate={tableContainerMotion.animate}
                  exit={tableContainerMotion.exit}
                  transition={tableContainerMotion.transition}
                  className="overflow-x-auto"
                >
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-portal-border text-portal-muted">
                        <th className="py-2.5 px-3 text-start">{isAr ? 'الحدث' : 'Event'}</th>
                        <th className="py-2.5 px-3 text-start">{isAr ? 'العملة' : 'Currency'}</th>
                        <th className="py-2.5 px-3 text-start">{isAr ? 'التأثير' : 'Impact'}</th>
                        <th className="py-2.5 px-3 text-start">{isAr ? 'الوقت' : 'Time'}</th>
                        <th className="py-2.5 px-3 text-start">{isAr ? 'المتوقع' : 'Forecast'}</th>
                        <th className="py-2.5 px-3 text-start">{isAr ? 'السابق' : 'Previous'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <AnimatePresence>
                        {filteredEvents.map((ev, idx) => {
                          const rowMotion = getTableRowMotionProps(idx, shouldReduceMotion);
                          return (
                            <motion.tr
                              key={ev.id}
                              layout="position"
                              initial={rowMotion.initial}
                              animate={rowMotion.animate}
                              exit={rowMotion.exit}
                              transition={{ ...rowMotion.transition, layout: rowLayoutTransition }}
                              className="border-b border-portal-border/60 last:border-0 transition-colors hover:bg-portal-hover"
                            >
                              <td className="py-2.5 px-3 font-medium text-portal-ink">
                                {isAr ? ev.titleAr : ev.titleEn}
                              </td>
                              <td dir="ltr" className="py-2.5 px-3 font-mono font-bold text-gold-cta">
                                {ev.currency}
                              </td>
                              <td className="py-2.5 px-3">
                                <StatusBadge
                                  status={ev.impact === 'HIGH' ? 'HIGH' : ev.impact === 'MEDIUM' ? 'PENDING' : 'ACTIVE'}
                                  label={ev.impact}
                                />
                              </td>
                              <td dir="ltr" className="py-2.5 px-3 font-mono text-portal-secondary">
                                {ev.scheduledTimeUtc}
                              </td>
                              <td dir="ltr" className="py-2.5 px-3 font-mono text-portal-ink">
                                {ev.forecast}
                              </td>
                              <td dir="ltr" className="py-2.5 px-3 font-mono text-portal-muted">
                                {ev.previous}
                              </td>
                            </motion.tr>
                          );
                        })}
                      </AnimatePresence>
                    </tbody>
                  </table>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Watchlist Educational Focus */}
          <div className="space-y-3">
            <h2 className="text-base font-bold text-portal-ink">
              {isAr ? 'الأدوات الرئيسية تحت المتابعة التعليمية' : 'Educational Watchlist'}
            </h2>
            {filteredWatchlist.length === 0 ? (
              <p className="text-xs text-portal-muted">
                {isAr ? 'لا توجد أصول مطابقة للفلاتر الحالية.' : 'No instruments match your current filters.'}
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredWatchlist.map((w) => (
                  <div key={w.symbol} className="rounded-card border border-portal-border bg-portal-card p-5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span dir="ltr" className="font-mono text-sm font-bold text-gold-cta">
                        {w.symbol}
                      </span>
                      <span dir="ltr" className="rounded border border-portal-border bg-portal-elevated px-2 py-0.5 font-mono text-[10px] font-semibold text-portal-secondary">
                        {w.category}
                      </span>
                    </div>
                    <p className="text-xs text-portal-secondary leading-relaxed">
                      {isAr ? w.educationalFocusAr : w.educationalFocusEn}
                    </p>
                    <p className="text-[11px] text-portal-muted">
                      {isAr ? 'حجم النقطة النموذجي:' : 'Typical pip size:'}{' '}
                      <span dir="ltr" className="font-mono font-bold text-portal-ink">
                        {w.typicalPipSize}
                      </span>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
