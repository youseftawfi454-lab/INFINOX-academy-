'use client';

import { Children, Fragment, isValidElement, useEffect, useId, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Clock,
  Crown,
  Inbox,
  Lock,
  LogIn,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
export { StatusBadge } from '@/portals/shared/PortalLayoutPrimitives';
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useReducedMotion,
  type HTMLMotionProps,
} from 'framer-motion';
import {
  DASHBOARD_CARD_REST_SHADOW,
  DASHBOARD_CARD_SPRING,
  getDashboardCardHoverAnimation,
  getDashboardCardTapAnimation,
  getDashboardPanelEntranceMotionProps,
  type DashboardCardAccent,
} from '@/components/dashboard/card-motion';
import {
  getModalBackdropMotionProps,
  getModalPanelMotionProps,
} from '@/components/dashboard/modal-motion';
import {
  getTableContainerMotionProps,
  getTableRowTransitionProps,
  getTableSortLayoutTransition,
  getTableUpdatingBarMotionProps,
} from '@/components/dashboard/table-motion';
import type { AccountTierCode } from '@/lib/api/types';
import { ProblemDetailsError } from '@/lib/api/http-client';
import { getFriendlyErrorCopy } from '@/lib/i18n/friendly-error';
import { useLocale } from '@/lib/i18n/locale-context';

export function ProblemAlert({
  error,
  fallbackMessage,
  onRetry,
  loginHref,
}: {
  error: unknown;
  fallbackMessage?: string;
  onRetry?: () => void;
  loginHref?: string;
}) {
  const { locale, messages } = useLocale();
  if (!error) return null;

  const isProblem = error instanceof ProblemDetailsError;
  const friendly = getFriendlyErrorCopy({ error, locale, fallbackMessage });
  const resolvedLoginHref = loginHref ?? `/${locale}/clients/login`;

  return (
    <div
      role="alert"
      className="rounded-card border border-copper-glow/50 bg-portal-accentSurface p-4 text-sm text-portal-ink"
    >
      <div className="flex items-start gap-3">
        {friendly.isRateLimited ? (
          <Clock className="mt-0.5 h-5 w-5 shrink-0 text-gold-cta" aria-hidden="true" />
        ) : friendly.showLoginCta ? (
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-gold-cta" aria-hidden="true" />
        ) : (
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-copper-amber" aria-hidden="true" />
        )}
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="font-semibold text-portal-ink">{friendly.title}</p>
          <p className="text-portal-secondary leading-relaxed">{friendly.detail}</p>

          {friendly.fieldErrors.length > 0 ? (
            <ul className="list-disc space-y-1 ps-5 pt-0.5 text-xs text-copper-amber">
              {friendly.fieldErrors.map((fe, idx) => (
                <li key={`${fe.field}-${idx}`}>{fe.message}</li>
              ))}
            </ul>
          ) : null}

          {isProblem && error.retryAfterSeconds ? (
            <p className="text-xs text-gold-cta">
              {messages.errors.retryAfterLabel}{' '}
              <span dir="ltr" className="font-mono font-semibold">
                {error.retryAfterSeconds}s
              </span>
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {friendly.showLoginCta ? (
              <Link
                href={resolvedLoginHref}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold transition-colors hover:bg-gold-hover"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{messages.nav.login}</span>
              </Link>
            ) : null}

            {onRetry ? (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex h-9 items-center justify-center rounded-cta border border-gold-cta/60 px-4 text-xs font-semibold text-copper-core transition-colors hover:bg-gold-cta hover:text-ink-onGold"
              >
                {messages.common.retry}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-card border border-portal-border bg-portal-card px-6 py-14 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-copper-core/50 bg-portal-accentSurface text-copper-amber">
        <Inbox className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="text-lg font-semibold text-portal-ink">{title}</h3>
      <p className="mt-2 max-w-md text-sm text-portal-secondary">{description}</p>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex h-10 items-center justify-center rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold transition-colors hover:bg-gold-hover"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="animate-pulse rounded-card border border-portal-border bg-portal-card p-5"
        >
          <div className="h-36 w-full rounded-lg bg-portal-elevated" />
          <div className="mt-4 h-4 w-24 rounded bg-portal-elevated" />
          <div className="mt-3 h-5 w-4/5 rounded bg-portal-elevated" />
          <div className="mt-2 h-4 w-full rounded bg-portal-elevated" />
          <div className="mt-1.5 h-4 w-3/4 rounded bg-portal-elevated" />
          <div className="mt-5 flex items-center justify-between">
            <div className="h-4 w-20 rounded bg-portal-elevated" />
            <div className="h-9 w-24 rounded-cta bg-portal-elevated" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="h-16 animate-pulse rounded-card border border-portal-border bg-portal-card"
        />
      ))}
    </div>
  );
}

export function TierBadge({
  tier,
  locked = false,
}: {
  tier: AccountTierCode;
  locked?: boolean;
}) {
  const { messages } = useLocale();
  const labelMap: Record<AccountTierCode, string> = {
    ACADEMY_FREE: messages.tiers.ACADEMY_FREE,
    DEMO_TRADER: messages.tiers.DEMO_TRADER,
    LIVE_CLIENT: messages.tiers.LIVE_CLIENT,
    VIP_CLIENT: messages.tiers.VIP_CLIENT,
  };

  const Icon = locked
    ? Lock
    : tier === 'VIP_CLIENT'
      ? Crown
      : tier === 'LIVE_CLIENT'
        ? ShieldCheck
        : tier === 'DEMO_TRADER'
          ? UserCheck
          : Sparkles;

  const tone = locked
    ? 'border-copper-glow/60 bg-portal-accentSurface text-copper-amber'
    : tier === 'VIP_CLIENT'
      ? 'border-gold-cta/70 bg-gold-cta/15 text-copper-core'
      : tier === 'LIVE_CLIENT'
        ? 'border-copper-core/70 bg-portal-accentSurface text-portal-ink'
        : 'border-portal-border bg-portal-elevated text-portal-secondary';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${tone}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{labelMap[tier]}</span>
    </span>
  );
}

export function QrCodeCanvas({
  value,
  size = 180,
  alt,
}: {
  value: string;
  size?: number;
  alt: string;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size,
      margin: 2,
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="animate-pulse rounded-lg border border-portal-border bg-portal-elevated"
      />
    );
  }

  return (
    <div className="inline-flex rounded-xl border border-gold-cta/40 bg-white p-2.5">
      {/* Data URL generated locally in browser via qrcode library — zero external requests */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={dataUrl} alt={alt} width={size} height={size} className="block rounded" />
    </div>
  );
}

export function ActionButton({
  children,
  variant = 'gold',
  className = '',
  disabled = false,
  type = 'button',
  onClick,
  ...rest
}: {
  children: React.ReactNode;
  variant?: 'gold' | 'secondary' | 'danger';
  className?: string;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  [key: string]: unknown;
}) {
  const variantStyles =
    variant === 'gold'
      ? 'bg-gold-cta text-ink-onGold hover:bg-gold-hover font-bold shadow-sm'
      : variant === 'danger'
        ? 'bg-copper-core text-white hover:bg-copper-glow font-semibold'
        : 'border border-portal-border text-portal-ink hover:border-copper-core bg-portal-card font-semibold';

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center rounded-cta px-4 py-2 text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${variantStyles} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function PortalCard({
  children,
  className = '',
  interactive = false,
  accent = 'gold',
  entranceIndex,
  ...rest
}: {
  children: React.ReactNode;
  className?: string;
  interactive?: boolean;
  accent?: DashboardCardAccent;
  entranceIndex?: number;
  [key: string]: unknown;
}) {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const entranceMotion =
    entranceIndex !== undefined
      ? getDashboardPanelEntranceMotionProps(entranceIndex, shouldReduceMotion)
      : null;

  let content: React.ReactNode;
  if (interactive) {
    const hoverAnimation = getDashboardCardHoverAnimation(
      'kpi',
      accent,
      shouldReduceMotion,
    );
    const tapAnimation = getDashboardCardTapAnimation(shouldReduceMotion);

    content = (
      <motion.div
        initial={{ boxShadow: DASHBOARD_CARD_REST_SHADOW }}
        whileHover={hoverAnimation}
        whileTap={tapAnimation}
        transition={DASHBOARD_CARD_SPRING}
        className={`h-full will-change-transform rounded-card border border-portal-border bg-portal-card transition-colors duration-200 hover:border-gold-cta/60 ${className}`}
        {...(rest as Record<string, unknown>)}
      >
        {children}
      </motion.div>
    );
  } else {
    content = (
      <div
        className={`rounded-card border border-portal-border bg-portal-card transition-colors ${className}`}
        {...rest}
      >
        {children}
      </div>
    );
  }

  if (!entranceMotion) return content;

  return (
    <motion.div
      initial={entranceMotion.initial}
      animate={shouldReduceMotion ? entranceMotion.animate : undefined}
      whileInView={shouldReduceMotion ? undefined : entranceMotion.animate}
      viewport={shouldReduceMotion ? undefined : entranceMotion.viewport}
      transition={entranceMotion.transition}
      className="h-full will-change-transform"
      data-portal-card-entrance={entranceIndex}
    >
      {content}
    </motion.div>
  );
}

export function PortalTable({
  headers,
  children,
  className = '',
  isUpdating = false,
}: {
  headers: string[];
  children: React.ReactNode;
  className?: string;
  isUpdating?: boolean;
}) {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const tableLayoutId = useId();
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  const containerMotion = getTableContainerMotionProps(shouldReduceMotion);
  const sortLayoutTransition = getTableSortLayoutTransition(shouldReduceMotion);
  const updatingBarMotion = getTableUpdatingBarMotionProps(shouldReduceMotion);
  const transitionMode = hasMounted ? 'filter' : 'initial';

  const flattenedChildren: React.ReactNode[] = [];
  const collectChildren = (node: React.ReactNode) => {
    Children.toArray(node).forEach((child) => {
      if (isValidElement(child) && child.type === Fragment) {
        const fragProps = child.props as { children?: React.ReactNode };
        collectChildren(fragProps.children);
      } else {
        flattenedChildren.push(child);
      }
    });
  };
  collectChildren(children);

  let rowIndex = 0;
  const animatedRows = flattenedChildren.map((child, idx) => {
    if (isValidElement(child) && child.type === 'tr') {
      const trProps = child.props as Record<string, unknown>;
      const existingClassName =
        typeof trProps.className === 'string' ? trProps.className : '';
      const rowMotion = getTableRowTransitionProps(
        rowIndex,
        transitionMode,
        shouldReduceMotion,
      );
      rowIndex += 1;
      return (
        <motion.tr
          key={child.key ?? idx}
          layout="position"
          initial={rowMotion.initial}
          animate={rowMotion.animate}
          exit={rowMotion.exit}
          transition={{ ...rowMotion.transition, layout: sortLayoutTransition }}
          {...(trProps as Omit<
            HTMLMotionProps<'tr'>,
            'initial' | 'animate' | 'exit' | 'transition' | 'layout' | 'className'
          >)}
          className={`will-change-transform ${existingClassName}`}
        />
      );
    }
    return child;
  });

  return (
    <LayoutGroup id={tableLayoutId}>
      <motion.div
        initial={containerMotion.initial}
        animate={containerMotion.animate}
        transition={containerMotion.transition}
        className={`relative overflow-x-auto rounded-lg border border-portal-border bg-portal-card ${className}`}
      >
        <AnimatePresence>
          {isUpdating ? (
            <div
              key="portal-table-updating-track"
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
              {headers.map((h, idx) => (
                <th key={idx} className="whitespace-nowrap px-4 py-3 text-start font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody
            className={`divide-y divide-portal-border transition-opacity duration-200 ${
              isUpdating ? 'opacity-65' : 'opacity-100'
            }`}
          >
            <AnimatePresence initial={true}>{animatedRows}</AnimatePresence>
          </tbody>
        </table>
      </motion.div>
    </LayoutGroup>
  );
}

export function PortalInput({
  className = '',
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink placeholder:text-portal-muted focus:border-gold-cta focus:outline-none transition-colors ${className}`}
      {...rest}
    />
  );
}

export function PortalModal({
  isOpen,
  onClose,
  title,
  children,
  maxWidthClass = 'max-w-lg',
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}) {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const backdropMotion = getModalBackdropMotionProps(shouldReduceMotion);
  const panelMotion = getModalPanelMotionProps(shouldReduceMotion);

  return (
    <AnimatePresence>
      {isOpen ? (
        <motion.div
          key="portal-modal-backdrop"
          initial={backdropMotion.initial}
          animate={backdropMotion.animate}
          exit={backdropMotion.exit}
          transition={backdropMotion.transition}
          data-modal-backdrop
          className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={panelMotion.initial}
            animate={panelMotion.animate}
            exit={panelMotion.exit}
            transition={panelMotion.transition}
            data-modal-panel
            className={`w-full ${maxWidthClass} will-change-transform rounded-card border border-portal-border bg-portal-card p-4 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto`}
          >
            <div className="flex items-center justify-between border-b border-portal-border pb-3">
              <h3 className="text-base font-bold text-portal-ink">{title}</h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق"
                className="text-portal-muted hover:text-portal-ink transition-colors p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="pt-1">
              {children}
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
