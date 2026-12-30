'use client';

import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';
import { useLocale } from '@/lib/i18n/locale-context';
import { isPasswordStrong } from '@/lib/security/safe-text';

interface ChangePasswordCardProps {
  onSubmit: (payload: {
    currentPassword: string;
    newPassword: string;
  }) => Promise<{ changed?: boolean; revokedOtherSessions?: number } | unknown>;
}

export function ChangePasswordCard({ onSubmit }: ChangePasswordCardProps) {
  const { messages } = useLocale();
  const t = (key: keyof typeof messages.changePassword) => messages.changePassword[key];
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!currentPassword) {
      setError(t('currentRequired'));
      return;
    }
    if (!isPasswordStrong(newPassword)) {
      setError(t('weakPassword'));
      return;
    }
    if (newPassword === currentPassword) {
      setError(t('sameAsCurrent'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t('mismatch'));
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccess(t('success'));
    } catch (err) {
      const msg =
        err instanceof Error && err.message.trim().length > 0 ? err.message : t('failed');
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-3xl border border-[var(--infx-border-subtle)] bg-[var(--infx-bg-surface)] p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F5C400]/25 bg-[#F5C400]/10 text-[#F5C400]">
          <KeyRound className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-lg font-extrabold text-[var(--infx-text-primary)]">{t('title')}</h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--infx-text-secondary)]">
            {t('subtitle')}
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2 rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs font-semibold text-red-400"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="mt-4 flex items-center gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-400"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 grid max-w-xl gap-4">
        <label className="grid gap-1.5 text-xs font-bold text-[var(--infx-text-secondary)]">
          <span>{t('currentLabel')}</span>
          <div className="relative">
            <input
              type={showCurrent ? 'text' : 'password'}
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              dir="ltr"
              required
              className="w-full rounded-xl border border-[var(--infx-border-strong)] bg-[var(--infx-bg-elevated)] px-3.5 py-2.5 pe-10 text-sm text-[var(--infx-text-primary)] outline-none transition focus:border-[#F5C400]/60"
            />
            <button
              type="button"
              onClick={() => setShowCurrent((v) => !v)}
              aria-label={showCurrent ? t('hide') : t('show')}
              className="absolute inset-y-0 end-0 flex items-center px-3 text-[var(--infx-text-muted)] hover:text-[var(--infx-text-primary)]"
            >
              {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </label>

        <label className="grid gap-1.5 text-xs font-bold text-[var(--infx-text-secondary)]">
          <span>{t('newLabel')}</span>
          <div className="relative">
            <input
              type={showNew ? 'text' : 'password'}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              dir="ltr"
              required
              className="w-full rounded-xl border border-[var(--infx-border-strong)] bg-[var(--infx-bg-elevated)] px-3.5 py-2.5 pe-10 text-sm text-[var(--infx-text-primary)] outline-none transition focus:border-[#F5C400]/60"
            />
            <button
              type="button"
              onClick={() => setShowNew((v) => !v)}
              aria-label={showNew ? t('hide') : t('show')}
              className="absolute inset-y-0 end-0 flex items-center px-3 text-[var(--infx-text-muted)] hover:text-[var(--infx-text-primary)]"
            >
              {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <span className="text-[11px] font-medium text-[var(--infx-text-muted)]">{t('hint')}</span>
        </label>

        <label className="grid gap-1.5 text-xs font-bold text-[var(--infx-text-secondary)]">
          <span>{t('confirmLabel')}</span>
          <div className="relative">
            <input
              type={showConfirm ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              dir="ltr"
              required
              className="w-full rounded-xl border border-[var(--infx-border-strong)] bg-[var(--infx-bg-elevated)] px-3.5 py-2.5 pe-10 text-sm text-[var(--infx-text-primary)] outline-none transition focus:border-[#F5C400]/60"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((v) => !v)}
              aria-label={showConfirm ? t('hide') : t('show')}
              className="absolute inset-y-0 end-0 flex items-center px-3 text-[var(--infx-text-muted)] hover:text-[var(--infx-text-primary)]"
            >
              {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </label>

        <div className="pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-[#F5C400] px-5 py-2.5 text-sm font-black text-black transition hover:bg-[#ffcf1a] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{submitting ? t('saving') : t('submit')}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
