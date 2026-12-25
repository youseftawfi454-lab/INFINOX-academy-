'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Clock,
  Crown,
  Inbox,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
export { StatusBadge } from '@/portals/shared/PortalLayoutPrimitives';
import type { AccountTierCode } from '@/lib/api/types';
import { ProblemDetailsError } from '@/lib/api/http-client';
import { useLocale } from '@/lib/i18n/locale-context';

export function ProblemAlert({
  error,
  fallbackMessage,
  onRetry,
}: {
  error: unknown;
  fallbackMessage?: string;
  onRetry?: () => void;
}) {
  const { messages } = useLocale();
  if (!error) return null;

  const isProblem = error instanceof ProblemDetailsError;
  const status = isProblem ? error.status : 0;
  const isRateLimited = status === 429;
  const title = isRateLimited
    ? messages.errors.rateLimitedTitle
    : isProblem
      ? error.title
      : messages.errors.genericTitle;
  const detail = isRateLimited
    ? messages.errors.rateLimitedDetail
    : isProblem
      ? error.detail
      : fallbackMessage || (error instanceof Error ? error.message : messages.errors.genericDetail);

  return (
    <div
      role="alert"
      className="rounded-card border border-copper-glow/50 bg-portal-accentSurface p-4 text-sm text-portal-ink"
    >
      <div className="flex items-start gap-3">
        {isRateLimited ? (
          <Clock className="mt-0.5 h-5 w-5 shrink-0 text-gold-cta" aria-hidden="true" />
        ) : (
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-copper-amber" aria-hidden="true" />
        )}
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="font-semibold text-portal-ink">{title}</p>
          <p className="text-portal-secondary leading-relaxed">{detail}</p>

          {isProblem && error.invalidParams.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 ps-5 text-xs text-copper-amber">
              {error.invalidParams.map((param, idx) => (
                <li key={`${param.name}-${idx}`}>{param.reason}</li>
              ))}
            </ul>
          )}

          {isProblem && error.retryAfterSeconds ? (
            <p className="text-xs text-gold-cta">
              {messages.errors.retryAfterLabel}{' '}
              <span dir="ltr" className="font-mono font-semibold">
                {error.retryAfterSeconds}s
              </span>
            </p>
          ) : null}

          {isProblem && (error.code || error.requestId) ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-portal-muted">
              {error.code ? (
                <span>
                  {messages.errors.codeLabel}:{' '}
                  <span dir="ltr" className="ltr-code font-mono">
                    {error.code}
                  </span>
                </span>
              ) : null}
              {error.requestId ? (
                <span>
                  {messages.errors.refLabel}:{' '}
                  <span dir="ltr" className="ltr-code font-mono">
                    {error.requestId.slice(0, 12)}
                  </span>
                </span>
              ) : null}
            </div>
          ) : null}

          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="mt-2 inline-flex h-9 items-center justify-center rounded-cta border border-gold-cta/60 px-4 text-xs font-semibold text-copper-core transition-colors hover:bg-gold-cta hover:text-ink-onGold"
            >
              {messages.common.retry}
            </button>
          ) : null}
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
  ...rest
}: {
  children: React.ReactNode;
  className?: string;
  [key: string]: unknown;
}) {
  return (
    <div
      className={`rounded-card border border-portal-border bg-portal-card transition-colors ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

export function PortalTable({
  headers,
  children,
  className = '',
}: {
  headers: string[];
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`overflow-x-auto rounded-lg border border-portal-border bg-portal-card ${className}`}>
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
        <tbody className="divide-y divide-portal-border">
          {children}
        </tbody>
      </table>
    </div>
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
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-card border border-portal-border bg-portal-card p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-portal-border pb-3">
          <h3 className="text-base font-bold text-portal-ink">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-portal-muted hover:text-portal-ink transition-colors p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="pt-1">
          {children}
        </div>
      </div>
    </div>
  );
}
