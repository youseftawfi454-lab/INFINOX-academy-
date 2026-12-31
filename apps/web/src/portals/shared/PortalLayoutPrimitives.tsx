'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowUp,
  ArrowUpDown,
  Inbox,
  Loader2,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useLocale } from '@/lib/i18n/locale-context';
import {
  DASHBOARD_CARD_REST_SHADOW,
  DASHBOARD_CARD_SPRING,
  getDashboardBarMotionProps,
  getDashboardCardHoverAnimation,
  getDashboardCardTapAnimation,
  getDashboardPanelEntranceMotionProps,
  getDashboardRingMotionProps,
  getKpiCardEntranceDelay,
  getKpiCardEntranceMotionProps,
  getKpiIconMotionVariants,
  getKpiSheenVariants,
} from '@/components/dashboard/card-motion';
import { AnimatedKpiValue } from '@/components/dashboard/AnimatedKpiValue';
import {
  getModalBackdropMotionProps,
  getModalPanelMotionProps,
} from '@/components/dashboard/modal-motion';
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
      ? 'border-gold-cta/50 bg-gold-cta/15 text-gold-cta'
      : accent === 'emerald'
        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500 dark:text-emerald-400'
        : accent === 'neutral'
          ? 'border-portal-border bg-portal-elevated text-portal-secondary'
          : 'border-copper-core/50 bg-portal-accentSurface text-portal-accentInk';

  const hoverBorder =
    accent === 'gold'
      ? 'hover:border-gold-cta/70'
      : accent === 'emerald'
        ? 'hover:border-emerald-500/60'
        : accent === 'neutral'
          ? 'hover:border-portal-ink/30'
          : 'hover:border-copper-core/70';

  const sheenVariants = getKpiSheenVariants(shouldReduceMotion);
  const entranceDelay =
    entranceIndex !== undefined ? getKpiCardEntranceDelay(entranceIndex) : 0;

  const topAccentGradient =
    accent === 'gold'
      ? 'bg-[linear-gradient(90deg,transparent_0%,#F5C400_35%,#FFD952_50%,#F5C400_65%,transparent_100%)]'
      : accent === 'emerald'
        ? 'bg-[linear-gradient(90deg,transparent_0%,#10B981_35%,#34D399_50%,#10B981_65%,transparent_100%)]'
        : accent === 'neutral'
          ? 'bg-[linear-gradient(90deg,transparent_0%,rgba(255,255,255,0.45)_50%,transparent_100%)]'
          : 'bg-[linear-gradient(90deg,transparent_0%,#FF6A00_35%,#F5C400_50%,#FF9A2E_65%,transparent_100%)]';

  const cardSurface = (
    <motion.div
      initial={cardVariants ? 'rest' : { boxShadow: DASHBOARD_CARD_REST_SHADOW }}
      animate={cardVariants ? 'rest' : undefined}
      whileHover={cardVariants ? 'hover' : undefined}
      whileTap={cardVariants ? 'tap' : undefined}
      variants={cardVariants}
      transition={DASHBOARD_CARD_SPRING}
      className={`group relative overflow-hidden will-change-transform rounded-card border border-portal-border bg-portal-card p-5 transition-colors duration-200 ${hoverBorder}`}
    >
      {!shouldReduceMotion ? (
        <motion.div
          aria-hidden="true"
          variants={sheenVariants}
          className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] origin-center will-change-transform ${topAccentGradient}`}
        />
      ) : null}
      {!shouldReduceMotion && entranceMotion ? (
        <motion.div
          aria-hidden="true"
          initial={{ scaleX: 0, opacity: 0 }}
          whileInView={{ scaleX: [0, 1, 1], opacity: [0, 0.85, 0] }}
          viewport={entranceMotion.viewport}
          transition={{ duration: 0.75, delay: entranceDelay + 0.08, ease: [0.16, 1, 0.3, 1] }}
          className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] ltr:origin-left rtl:origin-right will-change-transform ${topAccentGradient}`}
        />
      ) : null}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-portal-secondary">{label}</p>
          <p
            dir={ltrValue ? 'ltr' : undefined}
            className="text-2xl font-bold tracking-tight text-portal-ink tabular-nums sm:text-3xl"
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
        {entranceMotion && !shouldReduceMotion ? (
          <motion.span
            initial={{ opacity: 0, scale: 0.72 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={entranceMotion.viewport}
            transition={{ ...DASHBOARD_CARD_SPRING, delay: entranceDelay + 0.06 }}
            className="inline-flex shrink-0"
          >
            <motion.span
              variants={iconVariants ? { ...iconVariants } : undefined}
              transition={DASHBOARD_CARD_SPRING}
              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${accentRing}`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
            </motion.span>
          </motion.span>
        ) : (
          <motion.span
            variants={iconVariants ? { ...iconVariants } : undefined}
            transition={DASHBOARD_CARD_SPRING}
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${accentRing}`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </motion.span>
        )}
      </div>
      {hint ? (
        entranceMotion && !shouldReduceMotion ? (
          <motion.p
            initial={{ opacity: 0, y: 4 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={entranceMotion.viewport}
            transition={{ duration: 0.32, delay: entranceDelay + 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="mt-3 text-[11px] text-portal-muted"
          >
            {hint}
          </motion.p>
        ) : (
          <p className="mt-3 text-[11px] text-portal-muted">{hint}</p>
        )
      ) : null}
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
  let tone = 'border-portal-border bg-portal-elevated text-portal-secondary';

  if (
    [
      'ACTIVE',
      'APPROVED',
      'PUBLISHED',
      'ENCRYPTED',
      'VALID',
      'CONFIRMED',
      'PROCESSED',
      'PASSED',
      'RESOLVED',
      'CLOSED',
      'HEALTHY',
      'VERIFIED',
      'ACCEPTED',
    ].includes(normalized)
  ) {
    tone = 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
  } else if (
    [
      'PENDING',
      'IN_PROGRESS',
      'WAITLISTED',
      'PROCESSING',
      'REVIEW',
      'RESUBMISSION_REQUIRED',
      'HALF_OPEN',
      'DRAFT',
    ].includes(normalized)
  ) {
    tone = 'border-gold-cta/60 bg-gold-cta/15 text-amber-800 dark:text-gold-cta';
  } else if (
    [
      'SUSPENDED',
      'LOCKED',
      'REJECTED',
      'FAILED',
      'DLQ',
      'REVOKED',
      'OPEN',
      'CRITICAL',
      'HIGH',
      'ARCHIVED',
    ].includes(normalized)
  ) {
    tone = 'border-copper-glow/60 bg-portal-accentSurface text-portal-accentInk';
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
    <div className="flex flex-col gap-3 rounded-card border border-portal-border bg-portal-card p-4 md:flex-row md:items-center">
      <div className="relative flex-1">
        <Search
          className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-portal-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          className="h-10 w-full rounded-cta border border-portal-border bg-portal-input ps-9 pe-3 text-xs text-portal-ink placeholder:text-portal-muted focus:border-gold-cta focus:outline-none"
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
            className="rounded-card border border-portal-border bg-portal-card px-6 py-12 text-center"
          >
            <Inbox className="mx-auto mb-2.5 h-6 w-6 text-portal-muted" aria-hidden="true" />
            <p className="text-sm font-semibold text-portal-ink">{emptyTitle}</p>
            <p className="mt-1 text-xs text-portal-secondary">{emptyDescription}</p>
          </motion.div>
        ) : (
          <motion.div
            key="table-populated"
            initial={containerMotion.initial}
            animate={containerMotion.animate}
            exit={containerMotion.exit}
            transition={containerMotion.transition}
          >
            <div className="relative hidden overflow-x-auto rounded-card border border-portal-border bg-portal-card md:block">
              <AnimatePresence>
                {isUpdating ? (
                  <div
                    key="portal-responsive-table-updating-track"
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
                <thead className="border-b border-portal-border bg-portal-elevated text-portal-secondary">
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
                                  : 'text-portal-secondary hover:text-portal-ink'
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
                  className={`divide-y divide-portal-border transition-opacity duration-200 ${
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
                          className="will-change-transform transition-colors hover:bg-portal-hover"
                        >
                          {columns.map((col) => (
                            <td key={col.key} className="px-4 py-3.5 align-middle text-portal-ink">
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
                      className="will-change-transform space-y-2.5 rounded-card border border-portal-border bg-portal-card p-4"
                    >
                      {columns.map((col) => (
                        <div key={col.key} className="flex items-start justify-between gap-3 text-xs">
                          {!col.hideOnMobileLabel ? (
                            <span className="shrink-0 font-medium text-portal-muted">{col.header}</span>
                          ) : null}
                          <div className={col.hideOnMobileLabel ? 'w-full' : 'text-end text-portal-ink'}>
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
          key="confirm-action-modal-backdrop"
          initial={backdropMotion.initial}
          animate={backdropMotion.animate}
          exit={backdropMotion.exit}
          transition={backdropMotion.transition}
          data-modal-backdrop
          className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={panelMotion.initial}
            animate={panelMotion.animate}
            exit={panelMotion.exit}
            transition={panelMotion.transition}
            data-modal-panel
            className="w-full max-w-md will-change-transform rounded-card border border-portal-border bg-portal-card p-6 shadow-2xl space-y-4"
          >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle
              className={`h-5 w-5 shrink-0 ${danger ? 'text-copper-glow' : 'text-gold-cta'}`}
            />
            <h3 className="text-base font-bold text-portal-ink">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label={messages.common.close}
            className="text-portal-muted hover:text-portal-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-portal-secondary">{description}</p>

        {requireReason ? (
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-portal-secondary">
              {reasonLabel ?? messages.dashboard.auditReasonLabel}
            </label>
            <textarea
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={messages.dashboard.auditReasonPlaceholder}
              className="w-full resize-none rounded-lg border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
            />
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="inline-flex h-10 items-center rounded-cta border border-portal-border px-4 text-xs font-semibold text-portal-ink hover:border-copper-core"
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

export function MfaRecommendationBanner({ setupHref }: { setupHref: string }) {
  const { messages } = useLocale();
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-copper-core/60 bg-portal-accentSurface px-4 py-3 text-xs">
      <div className="flex items-center gap-2.5 text-portal-ink">
        <ShieldAlert className="h-4 w-4 shrink-0 text-gold-cta" />
        <span>{messages.dashboard.mfaRecommendBanner}</span>
      </div>
      <div className="flex items-center gap-2">
        <Link
          href={setupHref}
          className="inline-flex h-8 items-center rounded-cta bg-gold-cta px-3 text-[11px] font-bold text-ink-onGold hover:bg-gold-hover"
        >
          {messages.auth.mfaSetupNow}
        </Link>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label={messages.common.close}
          className="inline-flex h-8 w-8 items-center justify-center rounded border border-portal-border text-portal-muted hover:text-portal-ink"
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
      className="h-full will-change-transform rounded-card border border-portal-border bg-portal-card p-5 space-y-4 transition-colors duration-200 hover:border-gold-cta/45"
    >
      <div>
        <h3 className="text-sm font-bold text-portal-ink">{title}</h3>
        {subtitle ? <p className="mt-0.5 text-[11px] text-portal-muted">{subtitle}</p> : null}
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
              <span className="truncate text-portal-secondary">{item.label}</span>
              <span dir="ltr" className="font-mono font-bold text-portal-ink tabular-nums">
                {item.value}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-portal-elevated">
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
          <circle
            cx="55"
            cy="55"
            r={radius}
            className="stroke-portal-elevated"
            strokeWidth="10"
            fill="none"
          />
          <motion.circle
            cx="55"
            cy="55"
            r={radius}
            stroke="url(#infinoxPortalRingGrad)"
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
            <linearGradient id="infinoxPortalRingGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#C44800" />
              <stop offset="55%" stopColor="#FF6A00" />
              <stop offset="100%" stopColor="#F5C400" />
            </linearGradient>
          </defs>
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span dir="ltr" className="font-mono text-lg font-bold text-portal-ink">
            {clamped}%
          </span>
        </div>
      </div>
      <div className="space-y-1">
        <p className="text-sm font-bold text-portal-ink">{label}</p>
        {sublabel ? <p className="text-xs text-portal-secondary">{sublabel}</p> : null}
      </div>
    </div>
  );
}

export function PortalCardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="h-24 animate-pulse rounded-card border border-portal-border bg-portal-card"
        />
      ))}
    </div>
  );
}
