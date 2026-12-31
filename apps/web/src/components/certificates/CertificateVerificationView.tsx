'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  Award,
  Loader2,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { CertificateBadgeReveal, CERT_BADGE_SPRING } from '@/components/certificates/CertificateBadgeReveal';
import { AnimatedCheckmark } from '@/components/ui/AnimatedCheckmark';
import type { CertificateVerifyResponse } from '@/lib/api/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { useTheme } from '@/lib/theme/theme-context';
import { ProblemAlert, QrCodeCanvas } from '@/components/ui/StateBlocks';

export function CertificateVerificationView({
  locale,
  initialCode,
}: {
  locale: SupportedLocale;
  initialCode?: string;
}) {
  const router = useRouter();
  const { messages } = useLocale();
  const { isDark } = useTheme();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const [codeInput, setCodeInput] = useState(initialCode ?? '');
  const [cert, setCert] = useState<CertificateVerifyResponse | null>(null);
  const [notFoundState, setNotFoundState] = useState(false);
  const [loading, setLoading] = useState(Boolean(initialCode));
  const [error, setError] = useState<unknown>(null);

  const verifyCode = useCallback(async (rawCode: string) => {
    const cleaned = rawCode.trim().toUpperCase();
    if (!cleaned) return;
    setError(null);
    setNotFoundState(false);
    setCert(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/public/verify/${encodeURIComponent(cleaned)}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const payload = (await res.json()) as {
        status: 'OK' | 'NOT_FOUND' | 'OFFLINE';
        certificate?: CertificateVerifyResponse;
      };
      if (payload.status === 'OK' && payload.certificate) {
        setCert(payload.certificate);
      } else if (payload.status === 'NOT_FOUND') {
        setNotFoundState(true);
      } else {
        setError(new Error(messages.errors.genericDetail));
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [messages.errors.genericDetail]);

  useEffect(() => {
    if (initialCode) {
      void verifyCode(initialCode);
    }
  }, [initialCode, verifyCode]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase();
    if (!cleaned) return;
    router.push(`/${locale}/verify/${encodeURIComponent(cleaned)}`);
    void verifyCode(cleaned);
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8 space-y-8 text-portal-ink">
      {/* Header & Search */}
      <section
        className={`rounded-card border border-portal-border p-6 sm:p-8 text-center space-y-5 ${
          isDark
            ? 'bg-[radial-gradient(circle_at_50%_0%,rgba(255,106,0,0.22),rgba(10,10,10,0.96)_60%)]'
            : 'bg-[radial-gradient(circle_at_50%_0%,rgba(255,106,0,0.12),rgba(255,255,255,0.98)_60%)]'
        }`}
      >
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-copper-core/60 bg-portal-accentSurface text-gold-cta">
          <ShieldCheck className="h-7 w-7" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-portal-ink sm:text-3xl">{messages.verify.title}</h1>
          <p className="mx-auto max-w-xl text-sm text-portal-secondary">{messages.verify.subtitle}</p>
        </div>

        <form onSubmit={handleSubmit} className="mx-auto flex max-w-xl flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute inset-y-0 start-3.5 my-auto h-4 w-4 text-portal-muted" />
            <input
              type="text"
              dir="ltr"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder="INFX-2026-XXXXXX"
              className="h-12 w-full rounded-cta border border-portal-border bg-portal-input ps-10 pe-4 font-mono text-sm uppercase tracking-wider text-portal-ink placeholder:text-portal-muted focus:border-gold-cta focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !codeInput.trim()}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-cta bg-gold-cta px-6 text-sm font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>{messages.verify.checkButton}</span>
          </button>
        </form>
      </section>

      {loading ? (
        <div className="h-64 animate-pulse rounded-card border border-portal-border bg-portal-card" />
      ) : null}

      <AnimatePresence mode="wait">
        {!loading && notFoundState ? (
          <motion.div
            key="cert-not-found"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.25 }}
            className="rounded-card border border-copper-glow/50 bg-portal-accentSurface p-8 text-center space-y-3"
          >
            <XCircle className="mx-auto h-12 w-12 text-copper-glow" />
            <h2 className="text-lg font-bold text-portal-ink">{messages.verify.invalidTitle}</h2>
            <p className="text-sm text-portal-secondary">{messages.verify.invalidDesc}</p>
          </motion.div>
        ) : null}

        {!loading && !notFoundState && error ? (
          <motion.div
            key="cert-error"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <ProblemAlert error={error} onRetry={() => void verifyCode(codeInput)} />
          </motion.div>
        ) : null}

        {!loading && cert ? (
          <motion.section
            key={`cert-${cert.serialCode}`}
            initial={shouldReduceMotion ? false : { opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10 }}
            transition={shouldReduceMotion ? { duration: 0 } : CERT_BADGE_SPRING}
            className={`rounded-card border p-6 sm:p-8 space-y-6 ${
              cert.status === 'VALID'
                ? isDark
                  ? 'border-gold-cta/50 bg-[linear-gradient(145deg,#1d1204_0%,#0b0b0b_55%,#0a0a0a_100%)]'
                  : 'border-gold-cta/60 bg-[linear-gradient(145deg,#fffbf2_0%,#ffffff_60%,#f8fafc_100%)]'
                : isDark
                  ? 'border-copper-glow/60 bg-[linear-gradient(145deg,#220c05_0%,#0c0908_100%)]'
                  : 'border-copper-glow/60 bg-[linear-gradient(145deg,#fff5f0_0%,#ffffff_100%)]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-portal-border pb-5">
              <div className="flex items-center gap-3">
                {cert.status === 'VALID' ? (
                  <AnimatedCheckmark
                    completed
                    pulse
                    delay={0.06}
                    className="h-10 w-10 text-emerald-400 shrink-0"
                    strokeWidth={2}
                  />
                ) : (
                  <AlertTriangle className="h-10 w-10 text-copper-glow shrink-0" />
                )}
                <motion.div
                  initial={shouldReduceMotion ? false : { opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={shouldReduceMotion ? { duration: 0 } : { ...CERT_BADGE_SPRING, delay: 0.1 }}
                >
                  <h2 className="text-xl font-bold text-portal-ink">
                    {cert.status === 'VALID' ? messages.verify.validTitle : messages.verify.revokedTitle}
                  </h2>
                  <p dir="ltr" className="font-mono text-xs text-copper-core">
                    {cert.serialCode}
                  </p>
                </motion.div>
              </div>

              <CertificateBadgeReveal
                delay={0.14}
                sheen={cert.status === 'VALID'}
                glow={cert.status === 'VALID'}
                className={`rounded border px-3 py-1 text-xs font-bold ${
                  cert.status === 'VALID'
                    ? 'border-emerald-500/50 bg-emerald-950/30 text-emerald-400'
                    : 'border-copper-glow/60 bg-portal-accentSurface text-copper-amber'
                }`}
              >
                <span>
                  {cert.status === 'VALID' ? messages.verify.statusValid : messages.verify.statusRevoked}
                </span>
              </CertificateBadgeReveal>
            </div>

            <div className="grid gap-6 sm:grid-cols-3">
            <motion.div
              initial={shouldReduceMotion ? 'visible' : 'hidden'}
              animate="visible"
              variants={{
                hidden: { opacity: 1 },
                visible: {
                  opacity: 1,
                  transition: { staggerChildren: 0.06, delayChildren: 0.12 },
                },
              }}
              className="space-y-4 sm:col-span-2"
            >
              <motion.div
                variants={{
                  hidden: { opacity: 0, y: 8 },
                  visible: { opacity: 1, y: 0, transition: { duration: 0.26, ease: [0.16, 1, 0.3, 1] } },
                }}
              >
                <p className="text-xs text-portal-muted">{messages.verify.holderLabel}</p>
                <p className="mt-1 text-lg font-bold text-portal-ink">{cert.holderName}</p>
                <p className="text-[11px] text-portal-muted">
                  {cert.displayMode === 'FIRST_NAME_INITIAL'
                    ? messages.verify.privacyShortNameNote
                    : messages.verify.privacyFullNameNote}
                </p>
              </motion.div>

              <motion.div
                variants={{
                  hidden: { opacity: 0, y: 8 },
                  visible: { opacity: 1, y: 0, transition: { duration: 0.26, ease: [0.16, 1, 0.3, 1] } },
                }}
              >
                <p className="text-xs text-portal-muted">{messages.verify.courseLabel}</p>
                <p className="mt-1 inline-flex items-center gap-2 text-base font-semibold text-copper-core">
                  <Award className="h-4 w-4 shrink-0" />
                  <span>{locale === 'ar' ? cert.courseTitleAr : cert.courseTitleEn}</span>
                </p>
              </motion.div>

              {cert.instructorName ? (
                <motion.div
                  variants={{
                    hidden: { opacity: 0, y: 8 },
                    visible: { opacity: 1, y: 0, transition: { duration: 0.26, ease: [0.16, 1, 0.3, 1] } },
                  }}
                >
                  <p className="text-xs text-portal-muted">
                    {locale === 'ar' ? 'المحاضر / الدكتور' : 'Instructor'}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-portal-ink">
                    {cert.instructorName}
                  </p>
                </motion.div>
              ) : null}

              <motion.div
                variants={{
                  hidden: { opacity: 0, y: 8 },
                  visible: { opacity: 1, y: 0, transition: { duration: 0.26, ease: [0.16, 1, 0.3, 1] } },
                }}
                className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              >
                <div>
                  <p className="text-xs text-portal-muted">{messages.verify.issuedAtLabel}</p>
                  <p dir="ltr" className="mt-1 font-mono text-sm text-portal-ink">
                    {new Date(cert.issuedAt).toISOString().slice(0, 10)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-portal-muted">{messages.verify.serialLabel}</p>
                  <p dir="ltr" className="mt-1 font-mono text-sm text-portal-ink">
                    {cert.serialCode}
                  </p>
                </div>
              </motion.div>

              {cert.status === 'REVOKED' && cert.revokeReason ? (
                <motion.div
                  variants={{
                    hidden: { opacity: 0, y: 8 },
                    visible: { opacity: 1, y: 0, transition: { duration: 0.26, ease: [0.16, 1, 0.3, 1] } },
                  }}
                  className="rounded-lg border border-copper-glow/50 bg-portal-accentSurface p-3 text-xs text-copper-amber"
                >
                  <strong>{messages.verify.revokeReasonLabel}:</strong> {cert.revokeReason}
                </motion.div>
              ) : null}
            </motion.div>

            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.9, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : { ...CERT_BADGE_SPRING, delay: 0.24 }
              }
              className="flex flex-col items-center justify-center gap-2"
            >
              {cert.qrCodeDataUrl ? (
                <div className="inline-flex rounded-xl border border-gold-cta/40 bg-white p-2.5">
                  {/* Server-generated QR Code Data URL */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cert.qrCodeDataUrl}
                    alt={cert.serialCode}
                    width={168}
                    height={168}
                  />
                </div>
              ) : (
                <QrCodeCanvas value={cert.qrVerifyUrl || cert.serialCode} size={168} alt={cert.serialCode} />
              )}
              <p className="text-center text-[11px] text-portal-muted">{messages.verify.qrCaption}</p>
            </motion.div>
          </div>
        </motion.section>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
