'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowUpRight,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  CERT_BADGE_SPRING,
  CertificateBadgeReveal,
  CertificateBadgeStaggerGroup,
} from '@/components/certificates/CertificateBadgeReveal';
import { AnimatedCheckmark } from '@/components/ui/AnimatedCheckmark';
import { ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import {
  KpiCard,
  PortalCardSkeleton,
  StatusBadge,
} from '@/portals/shared/PortalLayoutPrimitives';
import { clientsApi } from '@/portals/clients/api';
import { useClientAuth } from '@/portals/clients/auth-context';
import type {
  AccountTierCode,
  ClientFxboStatusResponse,
  ClientKycStatusResponse,
  ClientTradingAccountSubtype,
} from '@/portals/clients/types';
import type { SupportedLocale } from '@/lib/i18n/locale-context';
import { isSafeHttpUrl } from '@/lib/security/safe-text';

interface TierComparisonItem {
  code: AccountTierCode;
  titleAr: string;
  titleEn: string;
  levelsAr: string;
  levelsEn: string;
  devices: number;
  liveSessionsAr: string;
  liveSessionsEn: string;
  exclusiveAr: string;
  exclusiveEn: string;
}

const TIER_COMPARISON: TierComparisonItem[] = [
  {
    code: 'ACADEMY_FREE',
    titleAr: 'الأكاديمية المجانية',
    titleEn: 'Academy Free',
    levelsAr: 'المستوى 01 فقط',
    levelsEn: 'Level 01 only',
    devices: 1,
    liveSessionsAr: 'الجلسات المفتوحة',
    liveSessionsEn: 'Open sessions',
    exclusiveAr: 'غير مشمول',
    exclusiveEn: 'Not included',
  },
  {
    code: 'DEMO_TRADER',
    titleAr: 'متداول تجريبي',
    titleEn: 'Demo Trader',
    levelsAr: 'المستوى 01 – 02',
    levelsEn: 'Levels 01 – 02',
    devices: 1,
    liveSessionsAr: 'جلسات أسبوعية مختارة',
    liveSessionsEn: 'Selected weekly sessions',
    exclusiveAr: 'غير مشمول',
    exclusiveEn: 'Not included',
  },
  {
    code: 'LIVE_CLIENT',
    titleAr: 'عميل حقيقي',
    titleEn: 'Live Client',
    levelsAr: 'المستوى 01 – 04',
    levelsEn: 'Levels 01 – 04',
    devices: 2,
    liveSessionsAr: 'جميع الجلسات المباشرة',
    liveSessionsEn: 'All live sessions',
    exclusiveAr: 'وصول محدود',
    exclusiveEn: 'Limited access',
  },
  {
    code: 'VIP_CLIENT',
    titleAr: 'عميل VIP',
    titleEn: 'VIP Client',
    levelsAr: 'كافة المستويات والمسارات',
    levelsEn: 'All levels & tracks',
    devices: 3,
    liveSessionsAr: 'أولوية الحجز والجلسات الخاصة',
    liveSessionsEn: 'Priority & private desks',
    exclusiveAr: 'مشمول بالكامل',
    exclusiveEn: 'Fully included',
  },
];

const SUBTYPE_OPTIONS: ClientTradingAccountSubtype[] = ['DEMO', 'STP', 'ECN', 'PAMM', 'SWAP_FREE'];

function formatKycStatusLabel(status: string | undefined, isAr: boolean): string {
  switch ((status ?? 'NOT_STARTED').toUpperCase()) {
    case 'VERIFIED':
      return isAr ? 'موثّق' : 'Verified';
    case 'PENDING':
      return isAr ? 'قيد المراجعة' : 'Pending Review';
    case 'REJECTED':
      return isAr ? 'مرفوض' : 'Rejected';
    case 'EXPIRED':
      return isAr ? 'منتهي الصلاحية' : 'Expired';
    case 'RESUBMISSION_REQUIRED':
      return isAr ? 'يتطلب تحديث البيانات' : 'Resubmission Required';
    case 'UNSUBMITTED':
    case 'NOT_STARTED':
    default:
      return isAr ? 'لم يبدأ' : 'Not Started';
  }
}

export default function ClientKycTradingPage() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const { user, refreshSession } = useClientAuth();
  const shouldReduceMotion = Boolean(useReducedMotion());

  const [kyc, setKyc] = useState<ClientKycStatusResponse | null>(null);
  const [fxbo, setFxbo] = useState<ClientFxboStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [openingAccount, setOpeningAccount] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [targetSubtype, setTargetSubtype] = useState<ClientTradingAccountSubtype>('STP');
  const [preferredPlatform, setPreferredPlatform] = useState<'MT4' | 'MT5' | 'WEB'>('MT5');
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fxboRedirectUrl, setFxboRedirectUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      clientsApi.getMyKyc().catch(() => null),
      clientsApi.getFxboStatus().catch(() => null),
    ])
      .then(([kycRes, fxboRes]) => {
        if (!active) return;
        setKyc(kycRes);
        setFxbo(fxboRes);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const reloadData = async () => {
    const [kycRes, fxboRes] = await Promise.all([
      clientsApi.getMyKyc().catch(() => null),
      clientsApi.getFxboStatus().catch(() => null),
    ]);
    setKyc(kycRes);
    setFxbo(fxboRes);
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await clientsApi.syncMyKyc();
      setKyc(updated);
      await Promise.all([reloadData(), refreshSession()]);
      setNotice(
        isAr
          ? 'تمت مزامنة حالة التحقق KYC وفئة الحساب مع FXBackOffice.'
          : 'KYC status and account tier synchronized with FXBackOffice.',
      );
    } catch (err) {
      setError(err);
    } finally {
      setSyncing(false);
    }
  };

  const handleOpenAccount = async (accountType: 'DEMO' | 'LIVE') => {
    setOpeningAccount(true);
    setError(null);
    setNotice(null);
    setFxboRedirectUrl(null);
    try {
      const res = await clientsApi.openFxboAccount({
        accountType,
        tradingAccountType: accountType === 'DEMO' ? 'DEMO' : targetSubtype,
        preferredPlatform: preferredPlatform === 'WEB' ? 'IX_APP' : preferredPlatform,
        locale,
      });
      if (res.redirectUrl && isSafeHttpUrl(res.redirectUrl)) {
        setFxboRedirectUrl(res.redirectUrl);
      }
      setNotice(
        isAr
          ? `تم إنشاء طلب فتح حساب ${accountType === 'DEMO' ? 'تجريبي' : 'حقيقي'} عبر FXBackOffice.`
          : `${accountType} account opening request submitted via FXBackOffice.`,
      );
      await reloadData();
    } catch (err) {
      setError(err);
    } finally {
      setOpeningAccount(false);
    }
  };

  const handleUpgradeSubtype = async () => {
    setUpgrading(true);
    setError(null);
    setNotice(null);
    setFxboRedirectUrl(null);
    try {
      const res = await clientsApi.requestFxboUpgrade({
        targetTradingAccountType: targetSubtype,
        preferredPlatform,
        locale,
      });
      if (res.redirectUrl && isSafeHttpUrl(res.redirectUrl)) {
        setFxboRedirectUrl(res.redirectUrl);
      }
      setNotice(
        isAr
          ? `تم إرسال طلب ترقية نوع الحساب إلى ${targetSubtype} بنجاح.`
          : `Account subtype upgrade request to ${targetSubtype} submitted.`,
      );
      await reloadData();
    } catch (err) {
      setError(err);
    } finally {
      setUpgrading(false);
    }
  };

  const currentTierCode: AccountTierCode = fxbo?.tier?.code ?? user?.accountTierCode ?? 'ACADEMY_FREE';
  const kycStatus = kyc?.status ?? fxbo?.kyc?.status ?? 'NOT_STARTED';
  const fxboDegraded = fxbo ? fxbo.fxboAvailable === false || fxbo.restApiAvailable === false : false;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-bold text-portal-ink">
            <ShieldCheck className="h-6 w-6 text-gold-cta" />
            <span>{isAr ? 'حالة التحقق KYC وحساب التداول' : 'KYC Status & Trading Account'}</span>
          </h1>
          <p className="text-xs text-portal-secondary">
            {isAr
              ? 'عرض ملخص حالة التحقق والفئة المرتبطة عبر FXBackOffice — لا يتم تخزين أو رفع أي مستندات هوية أو كلمات مرور تداول داخل الأكاديمية.'
              : 'Summary of KYC verification and linked account tier via FXBackOffice — no raw identity documents or trading passwords are stored in the academy.'}
          </p>
        </div>

        <button
          type="button"
          disabled={syncing}
          onClick={() => {
            void handleSyncNow();
          }}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-cta border border-copper-core/60 bg-portal-accentSurface px-4 text-xs font-bold text-gold-cta hover:border-gold-cta disabled:opacity-50"
        >
          {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          <span>{isAr ? 'مزامنة فورية' : 'Sync Now'}</span>
        </button>
      </div>

      {/* Strict Privacy Safeguard Banner */}
      <div className="flex items-start gap-2.5 rounded-card border border-copper-core/40 bg-portal-accentSurface p-4 text-xs text-portal-ink">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-gold-cta" />
        <p className="leading-relaxed">
          {isAr
            ? 'لأغراض الأمان والامتثال التنظيمي، تتم إجراءات رفع مستندات الهوية وإدارة الإيداع والسحب وكلمات مرور منصات التداول حصريًا داخل بوابة FXBackOffice الرسمية.'
            : 'For regulatory security, KYC document uploads, deposits/withdrawals, and trading platform passwords are managed exclusively inside the official FXBackOffice portal.'}
        </p>
      </div>

      {fxboDegraded ? (
        <div className="flex items-start gap-2.5 rounded-card border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            {isAr
              ? 'الربط المباشر مع FXBackOffice في وضع التراجع الآمن (Circuit Breaker). تُعرض آخر بيانات محفوظة وموثّقة لحين استعادة الاتصال.'
              : 'Live FXBackOffice sync is temporarily in Circuit Breaker safe mode. Displaying last verified cached tier and KYC status.'}
          </p>
        </div>
      ) : null}

      <ProblemAlert error={error} />

      <AnimatePresence>
        {notice ? (
          <motion.div
            key={notice}
            initial={shouldReduceMotion ? false : { opacity: 0, y: -6, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.22 }}
            className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs text-emerald-400"
          >
            <span className="flex items-center gap-2">
              <AnimatedCheckmark completed pulse className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </span>
            {fxboRedirectUrl ? (
              <a
                href={fxboRedirectUrl}
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-cta bg-gold-cta px-3 py-1.5 font-bold text-ink-onGold hover:bg-gold-hover"
              >
                <span>{isAr ? 'المتابعة إلى FXBackOffice' : 'Continue to FXBackOffice'}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>

      {loading ? (
        <PortalCardSkeleton rows={4} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label={isAr ? 'حالة التحقق KYC' : 'KYC Status'}
              value={formatKycStatusLabel(kycStatus, isAr)}
              hint={
                kyc?.fxboSyncedAt
                  ? `${isAr ? 'آخر تحديث:' : 'Last updated:'} ${new Date(kyc.fxboSyncedAt).toLocaleDateString(isAr ? 'ar-AE' : 'en-GB')}`
                  : isAr
                    ? 'لم تتم مزامنة بعد'
                    : 'Not synced yet'
              }
              icon={ShieldCheck}
              accent={kycStatus === 'VERIFIED' ? 'emerald' : 'copper'}
            />
            <KpiCard
              label={isAr ? 'فئة الحساب الحالية' : 'Account Tier'}
              value={currentTierCode}
              hint={fxbo?.tier ? (isAr ? fxbo.tier.nameAr : fxbo.tier.nameEn) : undefined}
              icon={Wallet}
              accent="gold"
              ltrValue
            />
            <KpiCard
              label={isAr ? 'نوع حساب التداول' : 'Trading Subtype'}
              value={fxbo?.link?.tradingAccountType ?? fxbo?.link?.accountType ?? 'DEMO'}
              hint={
                fxbo?.link?.accountStatus
                  ? `${isAr ? 'الحالة:' : 'Status:'} ${fxbo.link.accountStatus}`
                  : undefined
              }
              icon={Wallet}
              accent="neutral"
              ltrValue
            />
            <KpiCard
              label={isAr ? 'معرّف عميل FXBO' : 'FXBO Client ID'}
              value={fxbo?.link?.fxboClientId ?? '—'}
              hint={fxbo?.tierSource ? `Source: ${fxbo.tierSource}` : undefined}
              icon={ShieldCheck}
              accent="neutral"
              ltrValue
            />
          </div>

          {kyc?.sanitizedRejectReason ? (
            <div className="rounded-card border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-300 space-y-1">
              <p className="font-bold">
                {isAr ? 'ملاحظة حالة التحقق (مُنقّاة):' : 'Sanitized Verification Notice:'}
              </p>
              <p>{kyc.sanitizedRejectReason}</p>
            </div>
          ) : null}

          {/* Account Opening / Upgrade Actions via FXBO */}
          <div className="rounded-card border border-portal-border bg-portal-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-portal-ink">
                {isAr ? 'فتح أو ترقية حساب التداول عبر FXBackOffice' : 'Open or Upgrade Trading Account via FXBackOffice'}
              </h2>
              {kycStatus === 'VERIFIED' ? (
                <CertificateBadgeReveal sheen glow className="inline-flex items-center gap-1.5">
                  <AnimatedCheckmark completed pulse className="h-3.5 w-3.5 text-emerald-400" />
                  <StatusBadge status={kycStatus} label={formatKycStatusLabel(kycStatus, isAr)} />
                </CertificateBadgeReveal>
              ) : (
                <StatusBadge status={kycStatus} label={formatKycStatusLabel(kycStatus, isAr)} />
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-portal-secondary">
                  {isAr ? 'نوع الحساب المستهدف' : 'Target Account Subtype'}
                </label>
                <select
                  value={targetSubtype}
                  onChange={(e) => setTargetSubtype(e.target.value as ClientTradingAccountSubtype)}
                  dir="ltr"
                  className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                >
                  {SUBTYPE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-portal-secondary">
                  {isAr ? 'المنصة المفضلة' : 'Preferred Platform'}
                </label>
                <select
                  value={preferredPlatform}
                  onChange={(e) => setPreferredPlatform(e.target.value as 'MT4' | 'MT5' | 'WEB')}
                  dir="ltr"
                  className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                >
                  <option value="MT5">MT5</option>
                  <option value="MT4">MT4</option>
                  <option value="WEB">WEB / IX App</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                disabled={openingAccount}
                onClick={() => {
                  void handleOpenAccount('DEMO');
                }}
                className="inline-flex h-10 items-center gap-2 rounded-cta border border-portal-border px-4 text-xs font-semibold text-portal-ink hover:border-copper-core disabled:opacity-50"
              >
                {openingAccount ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>{isAr ? 'فتح حساب تجريبي (Demo)' : 'Open Demo Account'}</span>
              </button>
              <button
                type="button"
                disabled={openingAccount}
                onClick={() => {
                  void handleOpenAccount('LIVE');
                }}
                className="inline-flex h-10 items-center gap-2 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
              >
                {openingAccount ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
                <span>{isAr ? 'فتح حساب حقيقي عبر FXBO' : 'Open Live Account via FXBO'}</span>
              </button>
              <button
                type="button"
                disabled={upgrading}
                onClick={() => {
                  void handleUpgradeSubtype();
                }}
                className="inline-flex h-10 items-center gap-2 rounded-cta border border-gold-cta/60 px-4 text-xs font-bold text-gold-cta hover:bg-gold-cta/10 disabled:opacity-50"
              >
                {upgrading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>{isAr ? 'طلب ترقية نوع الحساب' : 'Request Subtype Upgrade'}</span>
              </button>
            </div>
          </div>

          {/* 4 Account Tiers Comparison */}
          <div className="space-y-3">
            <h2 className="text-base font-bold text-portal-ink">
              {isAr ? 'مقارنة فئات الحسابات التعليمية (4 فئات)' : 'Academy Account Tiers Comparison'}
            </h2>
            <CertificateBadgeStaggerGroup
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
              staggerStep={0.055}
              delayChildren={0.04}
            >
              {TIER_COMPARISON.map((tier, idx) => {
                const isCurrent = tier.code === currentTierCode;
                return (
                  <motion.div
                    key={tier.code}
                    variants={{
                      hidden: { opacity: 0, y: 12, scale: 0.98 },
                      visible: {
                        opacity: 1,
                        y: 0,
                        scale: 1,
                        transition: shouldReduceMotion ? { duration: 0 } : CERT_BADGE_SPRING,
                      },
                    }}
                    className={`rounded-card border p-5 space-y-3 ${
                      isCurrent
                        ? 'border-gold-cta bg-portal-accentSurface'
                        : 'border-portal-border bg-portal-card'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <TierBadge tier={tier.code} />
                      {isCurrent ? (
                        <CertificateBadgeReveal
                          index={idx}
                          inGroup
                          sheen
                          glow
                          className="rounded bg-gold-cta px-2 py-0.5 text-[10px] font-bold text-ink-onGold"
                        >
                          <span>{isAr ? 'فئتك الحالية' : 'Current'}</span>
                        </CertificateBadgeReveal>
                      ) : null}
                    </div>
                    <h3 className="text-sm font-bold text-portal-ink">
                      {isAr ? tier.titleAr : tier.titleEn}
                    </h3>
                    <ul className="space-y-1.5 text-xs text-portal-secondary">
                      <li>{isAr ? tier.levelsAr : tier.levelsEn}</li>
                      <li>
                        {isAr ? 'أجهزة الفيديو المتزامنة:' : 'Video devices:'}{' '}
                        <span dir="ltr" className="font-mono font-bold text-portal-ink">
                          {tier.devices}
                        </span>
                      </li>
                      <li>{isAr ? tier.liveSessionsAr : tier.liveSessionsEn}</li>
                      <li>
                        {isAr ? 'المحتوى الحصري:' : 'Exclusive content:'}{' '}
                        <span className="font-medium text-portal-ink">
                          {isAr ? tier.exclusiveAr : tier.exclusiveEn}
                        </span>
                      </li>
                    </ul>
                  </motion.div>
                );
              })}
            </CertificateBadgeStaggerGroup>
          </div>
        </>
      )}
    </div>
  );
}
