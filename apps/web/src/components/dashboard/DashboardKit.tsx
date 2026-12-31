'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowUp,
  ArrowUpDown,
  Loader2,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import {
  DASHBOARD_CARD_REST_SHADOW,
  DASHBOARD_CARD_SPRING,
  getDashboardBarMotionProps,
  getDashboardCardHoverAnimation,
  getDashboardCardTapAnimation,
  getDashboardPanelEntranceMotionProps,
  getDashboardRingMotionProps,
  getKpiCardEntranceMotionProps,
  getKpiIconMotionVariants,
} from '@/components/dashboard/card-motion';
import {
  getModalBackdropMotionProps,
  getModalPanelMotionProps,
} from '@/components/dashboard/modal-motion';
import { AnimatedKpiValue } from '@/components/dashboard/AnimatedKpiValue';
import {
  getTableContainerMotionProps,
  getTableEmptyStateMotionProps,
  getTableMobileCardTransitionProps,
  getTableRowTransitionProps,
  getTableSortChevronRotation,
  getTableSortLayoutTransition,
  getTableUpdatingBarMotionProps,
  sortTableRows,
  type TableSortDirection,
  type TableSortValue,
  type TableTransitionMode,
} from '@/components/dashboard/table-motion';

export function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  accent = 'copper',
  ltrValue = false,
  entranceIndex,
  countUp = false,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: 'copper' | 'gold' | 'emerald' | 'neutral';
  ltrValue?: boolean;
  entranceIndex?: number;
  countUp?: boolean;
}) {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const hoverAnimation = getDashboardCardHoverAnimation('kpi', accent, shouldReduceMotion);
  const tapAnimation = getDashboardCardTapAnimation(shouldReduceMotion);
  const iconVariants = getKpiIconMotionVariants(shouldReduceMotion);
  const entranceMotion =
    entranceIndex !== undefined
      ? getKpiCardEntranceMotionProps(entranceIndex, shouldReduceMotion)
      : null;

  const cardVariants =
    !shouldReduceMotion && hoverAnimation && tapAnimation
      ? {
          rest: { scale: 1, y: 0, boxShadow: DASHBOARD_CARD_REST_SHADOW },
          hover: hoverAnimation,
          tap: tapAnimation,
        }
      : undefined;

  const accentRing =
    accent === 'gold'
      ? 'border-gold-cta/40 bg-gold-cta/10 text-gold-cta'
      : accent === 'emerald'
        ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-400'
        : accent === 'neutral'
          ? 'border-line-dark bg-surface-elevated text-ink-secondary'
          : 'border-copper-core/50 bg-copper-deep/30 text-copper-amber';

  const hoverBorder =
    accent === 'gold'
      ? 'hover:border-gold-cta/65'
      : accent === 'emerald'
        ? 'hover:border-emerald-500/60'
        : accent === 'neutral'
          ? 'hover:border-white/25'
          : 'hover:border-copper-core/70';

  const cardSurface = (
    <motion.div
      initial={cardVariants ? 'rest' : { boxShadow: DASHBOARD_CARD_REST_SHADOW }}
      animate={cardVariants ? 'rest' : undefined}
      whileHover={cardVariants ? 'hover' : undefined}
      whileTap={cardVariants ? 'tap' : undefined}
      variants={cardVariants}
      transition={DASHBOARD_CARD_SPRING}
      className={`group will-change-transform rounded-card border border-line-dark bg-[#121212] p-5 transition-colors duration-200 ${hoverBorder}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-ink-secondary">{label}</p>
          <p
            dir={ltrValue ? 'ltr' : undefined}
            className="text-2xl font-bold tracking-tight text-white tabular-nums sm:text-3xl"
          >
            {countUp ? (
              <AnimatedKpiValue
                value={value}
                enabled={countUp}
                entranceIndex={entranceIndex}
              />
            ) : (
              value
            )}
          </p>
        </div>
        <motion.span
          variants={iconVariants ? { ...iconVariants } : undefined}
          transition={DASHBOARD_CARD_SPRING}
          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${accentRing}`}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </motion.span>
      </div>
      {hint ? <p className="mt-3 text-[11px] text-ink-muted">{hint}</p> : null}
    </motion.div>
  );

  if (!entranceMotion) return cardSurface;

  return (
    <motion.div
      initial={entranceMotion.initial}
      animate={shouldReduceMotion ? entranceMotion.animate : undefined}
      whileInView={shouldReduceMotion ? undefined : entranceMotion.animate}
      viewport={shouldReduceMotion ? undefined : entranceMotion.viewport}
      transition={entranceMotion.transition}
      className="will-change-transform"
      data-kpi-card-entrance={entranceIndex}
    >
      {cardSurface}
    </motion.div>
  );
}

export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const normalized = status.toUpperCase();
  let tone = 'border-line-dark bg-[#181818] text-ink-secondary';

  if (
    ['ACTIVE', 'PUBLISHED', 'ENCRYPTED', 'VALID', 'CONFIRMED', 'PROCESSED', 'PASSED', 'CLOSED', 'HEALTHY'].includes(
      normalized,
    )
  ) {
    tone = 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300';
  } else if (
    ['PENDING', 'WAITLISTED', 'PROCESSING', 'REVIEW', 'HALF_OPEN', 'DRAFT'].includes(normalized)
  ) {
    tone = 'border-gold-cta/50 bg-gold-cta/12 text-gold-cta';
  } else if (
    ['SUSPENDED', 'LOCKED', 'FAILED', 'DLQ', 'REVOKED', 'OPEN', 'CRITICAL', 'HIGH', 'ARCHIVED'].includes(
      normalized,
    )
  ) {
    tone = 'border-copper-glow/60 bg-copper-deep/35 text-copper-amber';
  }

  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${tone}`}
    >
      {label ?? status}
    </span>
  );
}

export function FilterBar({
  searchValue,
  onSearchChange,
  searchPlaceholder,
  children,
}: {
  searchValue: string;
  onSearchChange: (next: string) => void;
  searchPlaceholder: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-card border border-line-dark bg-[#121212] p-4 md:flex-row md:items-center">
      <div className="relative flex-1">
        <Search
          className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-ink-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          className="h-10 w-full rounded-cta border border-line-dark bg-black ps-9 pe-3 text-xs text-white placeholder:text-ink-muted focus:border-gold-cta focus:outline-none"
        />
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

export interface DataColumn<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
  hideOnMobileLabel?: boolean;
  sortable?: boolean;
  sortValue?: (row: T) => TableSortValue;
}

export function ResponsiveDataTable<T extends { id?: string }>({
  rows,
  columns,
  emptyTitle,
  emptyDescription,
  keyExtractor,
  isUpdating = false,
  sortKey: controlledSortKey,
  sortDirection: controlledSortDirection,
  onSortChange,
}: {
  rows: T[];
  columns: DataColumn<T>[];
  emptyTitle: string;
  emptyDescription: string;
  keyExtractor?: (row: T, idx: number) => string;
  isUpdating?: boolean;
  sortKey?: string | null;
  sortDirection?: TableSortDirection;
  onSortChange?: (key: string, direction: TableSortDirection) => void;
}) {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const tableLayoutId = useId();
  const [hasMounted, setHasMounted] = useState(false);
  const [internalSort, setInternalSort] = useState<{
    key: string | null;
    direction: TableSortDirection;
  }>({ key: null, direction: 'asc' });

  useEffect(() => {
    setHasMounted(true);
  }, []);

  const activeSortKey =
    controlledSortKey !== undefined ? controlledSortKey : internalSort.key;
  const activeSortDirection =
    controlledSortDirection !== undefined
      ? controlledSortDirection
      : internalSort.direction;

  const containerMotion = getTableContainerMotionProps(shouldReduceMotion);
  const emptyMotion = getTableEmptyStateMotionProps(shouldReduceMotion);
  const sortLayoutTransition = getTableSortLayoutTransition(shouldReduceMotion);
  const updatingBarMotion = getTableUpdatingBarMotionProps(shouldReduceMotion);

  const displayedRows = useMemo(() => {
    if (!activeSortKey || onSortChange) return rows;
    const col = columns.find((c) => c.key === activeSortKey);
    if (!col?.sortValue) return rows;
    return sortTableRows(rows, col.sortValue, activeSortDirection);
  }, [rows, columns, activeSortKey, activeSortDirection, onSortChange]);

  const transitionMode: TableTransitionMode = !hasMounted
    ? 'initial'
    : activeSortKey
      ? 'sort'
      : 'filter';

  const getKey = (row: T, idx: number) => keyExtractor?.(row, idx) ?? row.id ?? String(idx);

  const handleSortClick = (col: DataColumn<T>) => {
    if (!col.sortable && !col.sortValue) return;
    const nextDirection: TableSortDirection =
      activeSortKey === col.key && activeSortDirection === 'asc' ? 'desc' : 'asc';
    if (onSortChange) {
      onSortChange(col.key, nextDirection);
    } else {
      setInternalSort({ key: col.key, direction: nextDirection });
    }
  };

  return (
    <LayoutGroup id={tableLayoutId}>
      <AnimatePresence mode="wait">
        {displayedRows.length === 0 ? (
          <motion.div
            key="table-empty"
            initial={emptyMotion.initial}
            animate={emptyMotion.animate}
            exit={emptyMotion.exit}
            transition={emptyMotion.transition}
            className="rounded-card border border-line-dark bg-[#121212] px-6 py-12 text-center"
          >
            <p className="text-sm font-semibold text-white">{emptyTitle}</p>
            <p className="mt-1 text-xs text-ink-secondary">{emptyDescription}</p>
          </motion.div>
        ) : (
          <motion.div
            key="table-populated"
            initial={containerMotion.initial}
            animate={containerMotion.animate}
            exit={containerMotion.exit}
            transition={containerMotion.transition}
          >
            {/* Desktop Table */}
            <div className="relative hidden overflow-x-auto rounded-card border border-line-dark bg-[#121212] md:block">
              <AnimatePresence>
                {isUpdating ? (
                  <div
                    key="table-updating-track"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 z-10 h-0.5 overflow-hidden bg-gold-cta/10"
                  >
                    <motion.div
                      initial={updatingBarMotion.initial}
                      animate={updatingBarMotion.animate}
                      exit={updatingBarMotion.exit}
                      transition={updatingBarMotion.transition}
                      className="h-full w-1/2 bg-gradient-to-r from-transparent via-gold-cta to-copper-glow"
                    />
                  </div>
                ) : null}
              </AnimatePresence>
              <table className="w-full text-start text-xs">
                <thead className="border-b border-line-dark bg-[#0d0d0d] text-ink-secondary">
                  <tr>
                    {columns.map((col) => {
                      const isSortable = Boolean(col.sortable || col.sortValue);
                      const isActive = activeSortKey === col.key;
                      const ariaSort = isSortable
                        ? isActive
                          ? activeSortDirection === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                        : undefined;
                      return (
                        <th
                          key={col.key}
                          aria-sort={ariaSort}
                          className="whitespace-nowrap px-4 py-3 text-start font-semibold"
                        >
                          {isSortable ? (
                            <button
                              type="button"
                              onClick={() => handleSortClick(col)}
                              className={`group inline-flex items-center gap-1.5 rounded transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-gold-cta ${
                                isActive
                                  ? 'text-gold-cta'
                                  : 'text-ink-secondary hover:text-white'
                              }`}
                            >
                              <span>{col.header}</span>
                              {isActive ? (
                                <motion.span
                                  aria-hidden="true"
                                  animate={{
                                    rotate: getTableSortChevronRotation(activeSortDirection),
                                  }}
                                  transition={sortLayoutTransition}
                                  className="inline-flex"
                                >
                                  <ArrowUp className="h-3.5 w-3.5 text-gold-cta" />
                                </motion.span>
                              ) : (
                                <ArrowUpDown
                                  aria-hidden="true"
                                  className="h-3 w-3 opacity-45 transition-opacity group-hover:opacity-90"
                                />
                              )}
                            </button>
                          ) : (
                            col.header
                          )}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody
                  className={`divide-y divide-line-dark transition-opacity duration-200 ${
                    isUpdating ? 'opacity-65' : 'opacity-100'
                  }`}
                >
                  <AnimatePresence initial={true}>
                    {displayedRows.map((row, idx) => {
                      const rowMotion = getTableRowTransitionProps(
                        idx,
                        transitionMode,
                        shouldReduceMotion,
                      );
                      return (
                        <motion.tr
                          key={getKey(row, idx)}
                          layout="position"
                          initial={rowMotion.initial}
                          animate={rowMotion.animate}
                          exit={rowMotion.exit}
                          transition={{
                            ...rowMotion.transition,
                            layout: sortLayoutTransition,
                          }}
                          className="will-change-transform transition-colors hover:bg-[#181818]"
                        >
                          {columns.map((col) => (
                            <td key={col.key} className="px-4 py-3.5 align-middle text-white/90">
                              {col.render(row)}
                            </td>
                          ))}
                        </motion.tr>
                      );
                    })}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div
              className={`relative grid gap-3 transition-opacity duration-200 md:hidden ${
                isUpdating ? 'opacity-65' : 'opacity-100'
              }`}
            >
              <AnimatePresence initial={true}>
                {displayedRows.map((row, idx) => {
                  const cardMotion = getTableMobileCardTransitionProps(
                    idx,
                    transitionMode,
                    shouldReduceMotion,
                  );
                  return (
                    <motion.div
                      key={getKey(row, idx)}
                      layout="position"
                      initial={cardMotion.initial}
                      animate={cardMotion.animate}
                      exit={cardMotion.exit}
                      transition={{
                        ...cardMotion.transition,
                        layout: sortLayoutTransition,
                      }}
                      className="will-change-transform space-y-2.5 rounded-card border border-line-dark bg-[#121212] p-4"
                    >
                      {columns.map((col) => (
                        <div key={col.key} className="flex items-start justify-between gap-3 text-xs">
                          {!col.hideOnMobileLabel ? (
                            <span className="shrink-0 font-medium text-ink-muted">{col.header}</span>
                          ) : null}
                          <div className={col.hideOnMobileLabel ? 'w-full' : 'text-end text-white/90'}>
                            {col.render(row)}
                          </div>
                        </div>
                      ))}
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </LayoutGroup>
  );
}

export function ConfirmActionModal({
  open,
  title,
  description,
  confirmLabel,
  requireReason = false,
  reasonLabel,
  busy = false,
  danger = true,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  requireReason?: boolean;
  reasonLabel?: string;
  busy?: boolean;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const { messages } = useLocale();
  const [reason, setReason] = useState('');

  const shouldReduceMotion = Boolean(useReducedMotion());
  const backdropMotion = getModalBackdropMotionProps(shouldReduceMotion);
  const panelMotion = getModalPanelMotionProps(shouldReduceMotion);
  const canConfirm = !requireReason || reason.trim().length >= 5;

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="dashboard-confirm-modal-backdrop"
          initial={backdropMotion.initial}
          animate={backdropMotion.animate}
          exit={backdropMotion.exit}
          transition={backdropMotion.transition}
          data-modal-backdrop
          className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={panelMotion.initial}
            animate={panelMotion.animate}
            exit={panelMotion.exit}
            transition={panelMotion.transition}
            data-modal-panel
            className="w-full max-w-md will-change-transform rounded-card border border-line-dark bg-[#121212] p-6 shadow-2xl space-y-4"
          >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle
              className={`h-5 w-5 shrink-0 ${danger ? 'text-copper-glow' : 'text-gold-cta'}`}
            />
            <h3 className="text-base font-bold text-white">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label={messages.common.close}
            className="text-ink-muted hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-ink-secondary">{description}</p>

        {requireReason ? (
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-ink-secondary">
              {reasonLabel ?? messages.dashboard.auditReasonLabel}
            </label>
            <textarea
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={messages.dashboard.auditReasonPlaceholder}
              className="w-full resize-none rounded-lg border border-line-dark bg-black px-3 py-2 text-xs text-white focus:border-gold-cta focus:outline-none"
            />
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="inline-flex h-10 items-center rounded-cta border border-line-dark px-4 text-xs font-semibold text-white hover:border-white/40"
          >
            {messages.common.cancel}
          </button>
          <button
            type="button"
            disabled={busy || !canConfirm}
            onClick={() => {
              onConfirm(reason.trim());
              setReason('');
            }}
            className={`inline-flex h-10 items-center gap-1.5 rounded-cta px-5 text-xs font-bold disabled:opacity-50 ${
              danger
                ? 'bg-copper-core text-white hover:bg-copper-glow'
                : 'bg-gold-cta text-ink-onGold hover:bg-gold-hover'
            }`}
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span>{confirmLabel}</span>
          </button>
        </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export function MfaRecommendationBanner({ locale }: { locale: SupportedLocale }) {
  const { messages } = useLocale();
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-copper-core/60 bg-[#170e07] px-4 py-3 text-xs">
      <div className="flex items-center gap-2.5 text-white/90">
        <ShieldAlert className="h-4 w-4 shrink-0 text-gold-cta" />
        <span>{messages.dashboard.mfaRecommendBanner}</span>
      </div>
      <div className="flex items-center gap-2">
        <Link
          href={`/${locale}/mfa`}
          className="inline-flex h-8 items-center rounded-cta bg-gold-cta px-3 text-[11px] font-bold text-ink-onGold hover:bg-gold-hover"
        >
          {messages.auth.mfaSetupNow}
        </Link>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label={messages.common.close}
          className="inline-flex h-8 w-8 items-center justify-center rounded border border-line-dark text-ink-muted hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function ChartContainer({
  title,
  subtitle,
  entranceIndex,
  children,
}: {
  title: string;
  subtitle?: string;
  entranceIndex?: number;
  children: React.ReactNode;
}) {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const hoverAnimation = getDashboardCardHoverAnimation('chart', 'gold', shouldReduceMotion);
  const entranceMotion =
    entranceIndex !== undefined
      ? getDashboardPanelEntranceMotionProps(entranceIndex, shouldReduceMotion)
      : null;

  const section = (
    <motion.section
      initial={{ boxShadow: DASHBOARD_CARD_REST_SHADOW }}
      whileHover={hoverAnimation}
      transition={DASHBOARD_CARD_SPRING}
      className="h-full will-change-transform rounded-card border border-line-dark bg-[#121212] p-5 space-y-4 transition-colors duration-200 hover:border-gold-cta/45"
    >
      <div>
        <h3 className="text-sm font-bold text-white">{title}</h3>
        {subtitle ? <p className="mt-0.5 text-[11px] text-ink-muted">{subtitle}</p> : null}
      </div>
      {children}
    </motion.section>
  );

  if (!entranceMotion) return section;

  return (
    <motion.div
      initial={entranceMotion.initial}
      animate={shouldReduceMotion ? entranceMotion.animate : undefined}
      whileInView={shouldReduceMotion ? undefined : entranceMotion.animate}
      viewport={shouldReduceMotion ? undefined : entranceMotion.viewport}
      transition={entranceMotion.transition}
      className="h-full will-change-transform"
      data-dashboard-panel-entrance={entranceIndex}
    >
      {section}
    </motion.div>
  );
}

export function HorizontalBarChart({
  data,
}: {
  data: Array<{ label: string; value: number; colorClass?: string }>;
}) {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  return (
    <div className="space-y-3">
      {data.map((item, idx) => {
        const pct = Math.round((item.value / maxVal) * 100);
        const barMotion = getDashboardBarMotionProps(idx, shouldReduceMotion);
        return (
          <div key={item.label} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="truncate text-ink-secondary">{item.label}</span>
              <span dir="ltr" className="font-mono font-bold text-white tabular-nums">
                {item.value}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-black">
              <motion.div
                initial={barMotion.initial}
                whileInView={shouldReduceMotion ? undefined : barMotion.animate}
                animate={shouldReduceMotion ? barMotion.animate : undefined}
                viewport={{ once: true, amount: 0.2 }}
                transition={barMotion.transition}
                className={`h-full rounded-full ltr:origin-left rtl:origin-right will-change-transform ${
                  item.colorClass ?? 'bg-gradient-to-r from-copper-core via-copper-glow to-gold-cta'
                }`}
                style={{ width: `${Math.max(item.value > 0 ? 4 : 0, pct)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function DonutRingChart({
  percent,
  label,
  sublabel,
}: {
  percent: number;
  label: string;
  sublabel?: string;
}) {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);
  const ringMotion = getDashboardRingMotionProps(circumference, dashOffset, shouldReduceMotion);

  return (
    <div className="flex items-center gap-5">
      <div className="relative h-28 w-28 shrink-0">
        <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="55" cy="55" r={radius} stroke="#262626" strokeWidth="10" fill="none" />
          <motion.circle
            cx="55"
            cy="55"
            r={radius}
            stroke="url(#infinoxRingGrad)"
            strokeWidth="10"
            strokeLinecap="round"
            fill="none"
            strokeDasharray={circumference}
            initial={ringMotion.initial}
            whileInView={shouldReduceMotion ? undefined : ringMotion.animate}
            animate={shouldReduceMotion ? ringMotion.animate : undefined}
            viewport={{ once: true, amount: 0.2 }}
            transition={ringMotion.transition}
          />
          <defs>
            <linearGradient id="infinoxRingGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#C44800" />
              <stop offset="55%" stopColor="#FF6A00" />
              <stop offset="100%" stopColor="#F5C400" />
            </linearGradient>
          </defs>
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span dir="ltr" className="font-mono text-lg font-bold text-white">
            {clamped}%
          </span>
        </div>
      </div>
      <div className="space-y-1">
        <p className="text-sm font-bold text-white">{label}</p>
        {sublabel ? <p className="text-xs text-ink-secondary">{sublabel}</p> : null}
      </div>
    </div>
  );
}
