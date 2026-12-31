'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  BookmarkPlus,
  Calculator,
  Loader2,
  Trash2,
} from 'lucide-react';
import { AnimatedCheckmark } from '@/components/ui/AnimatedCheckmark';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import {
  getTableContainerMotionProps,
  getTableEmptyStateMotionProps,
  getTableRowLayoutTransition,
  getTableRowMotionProps,
} from '@/components/dashboard/table-motion';
import {
  getTabIndicatorTransition,
  getTabPanelTransitionProps,
} from '@/components/layout/view-transition-motion';
import { PortalCardSkeleton } from '@/portals/shared/PortalLayoutPrimitives';
import { clientsApi } from '@/portals/clients/api';
import type {
  TradingCalculationLogItem,
  TradingToolCurrency,
  TradingToolTypeCode,
} from '@/portals/clients/types';
import type { SupportedLocale } from '@/lib/i18n/locale-context';

const CURRENCIES: TradingToolCurrency[] = ['USD', 'EUR', 'GBP', 'AED', 'SAR'];
const SYMBOL_PRESETS = ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'XAGUSD', 'EURGBP'];

export default function ClientTradingToolsPage() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const shouldReduceMotion = Boolean(useReducedMotion());
  const tableContainerMotion = getTableContainerMotionProps(shouldReduceMotion);
  const tableEmptyMotion = getTableEmptyStateMotionProps(shouldReduceMotion);
  const rowLayoutTransition = getTableRowLayoutTransition(shouldReduceMotion);
  const tabPanelMotion = getTabPanelTransitionProps(shouldReduceMotion);
  const tabIndicatorTransition = getTabIndicatorTransition(shouldReduceMotion);

  const [activeTab, setActiveTab] = useState<TradingToolTypeCode>('PIP_VALUE');
  const [symbol, setSymbol] = useState('EURUSD');
  const [lotSize, setLotSize] = useState('1.0');
  const [accountCurrency, setAccountCurrency] = useState<TradingToolCurrency>('USD');
  const [conversionRate, setConversionRate] = useState('');
  const [leverage, setLeverage] = useState('100');
  const [entryPrice, setEntryPrice] = useState('1.0850');
  const [spreadPips, setSpreadPips] = useState('1.4');
  const [commissionPerLot, setCommissionPerLot] = useState('0');
  const [note, setNote] = useState('');

  const [resultOutputs, setResultOutputs] = useState<Record<string, number | string> | null>(null);
  const [resultSaved, setResultSaved] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [saving, setSaving] = useState(false);

  const [savedLogs, setSavedLogs] = useState<TradingCalculationLogItem[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    clientsApi
      .listSavedCalculations({ page: 1, limit: 25 })
      .then((res) => {
        if (active) setSavedLogs(res.items ?? []);
      })
      .catch(() => {
        if (active) setSavedLogs([]);
      })
      .finally(() => {
        if (active) setLoadingLogs(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const reloadLogs = async () => {
    const res = await clientsApi.listSavedCalculations({ page: 1, limit: 25 }).catch(() => null);
    if (res) setSavedLogs(res.items ?? []);
  };

  const runCalculation = async (persistSave: boolean) => {
    setError(null);
    setNotice(null);

    const normalizedSymbol = symbol.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,14}$/.test(normalizedSymbol)) {
      setError(
        new Error(
          isAr
            ? 'رمز الأداة يجب أن يتكون من 4 إلى 14 حرفًا أو رقمًا إنجليزيًا كبيرًا (مثال: EURUSD أو XAUUSD).'
            : 'Symbol must be 4–14 uppercase alphanumeric characters (e.g. EURUSD, XAUUSD).',
        ),
      );
      return;
    }

    const parsedLot = Number(lotSize);
    if (!Number.isFinite(parsedLot) || parsedLot < 0.01 || parsedLot > 1000) {
      setError(
        new Error(
          isAr ? 'حجم العقد (Lot) يجب أن يكون بين 0.01 و 1000.' : 'Lot size must be between 0.01 and 1000.',
        ),
      );
      return;
    }

    const conv = conversionRate.trim() ? Number(conversionRate) : undefined;
    if (conv !== undefined && (!Number.isFinite(conv) || conv <= 0)) {
      setError(new Error(isAr ? 'سعر التحويل غير صالح.' : 'Invalid conversion rate.'));
      return;
    }

    if (persistSave) {
      setSaving(true);
    } else {
      setCalculating(true);
    }

    try {
      let res: { saved: boolean; outputs: Record<string, number | string> };
      if (activeTab === 'PIP_VALUE') {
        res = await clientsApi.calculatePipValue({
          symbol: normalizedSymbol,
          lotSize: parsedLot,
          accountCurrency,
          ...(conv !== undefined ? { conversionRate: conv } : {}),
          save: persistSave,
          ...(persistSave && note.trim() ? { note: note.trim() } : {}),
        });
      } else if (activeTab === 'MARGIN_CALCULATOR') {
        const parsedLev = Math.trunc(Number(leverage));
        const parsedPrice = Number(entryPrice);
        if (!Number.isFinite(parsedLev) || parsedLev < 1 || parsedLev > 2000) {
          throw new Error(isAr ? 'الرافعة المالية يجب أن تكون بين 1 و 2000.' : 'Leverage must be between 1 and 2000.');
        }
        if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
          throw new Error(isAr ? 'سعر الدخول يجب أن يكون رقمًا موجبًا.' : 'Entry price must be positive.');
        }
        res = await clientsApi.calculateMargin({
          symbol: normalizedSymbol,
          lotSize: parsedLot,
          leverage: parsedLev,
          entryPrice: parsedPrice,
          accountCurrency,
          ...(conv !== undefined ? { baseToAccountRate: conv } : {}),
          save: persistSave,
          ...(persistSave && note.trim() ? { note: note.trim() } : {}),
        });
      } else {
        const parsedSpread = Number(spreadPips);
        const parsedComm = Number(commissionPerLot || '0');
        if (!Number.isFinite(parsedSpread) || parsedSpread < 0 || parsedSpread > 500) {
          throw new Error(isAr ? 'السبريد يجب أن يكون بين 0 و 500 نقطة.' : 'Spread pips must be between 0 and 500.');
        }
        res = await clientsApi.calculateSpreadCost({
          symbol: normalizedSymbol,
          lotSize: parsedLot,
          spreadPips: parsedSpread,
          commissionPerLotUsd: Number.isFinite(parsedComm) && parsedComm >= 0 ? parsedComm : 0,
          accountCurrency,
          ...(conv !== undefined ? { conversionRate: conv } : {}),
          save: persistSave,
          ...(persistSave && note.trim() ? { note: note.trim() } : {}),
        });
      }

      setResultOutputs(res.outputs);
      setResultSaved(res.saved);

      if (persistSave && res.saved) {
        setNotice(
          isAr
            ? 'تم حفظ العملية في سجل حاسباتك التعليمية بنجاح.'
            : 'Calculation saved to your educational history.',
        );
        setNote('');
        await reloadLogs();
      }
    } catch (err) {
      setError(err);
    } finally {
      setCalculating(false);
      setSaving(false);
    }
  };

  const handleDeleteLog = async (id: string) => {
    setError(null);
    try {
      await clientsApi.deleteSavedCalculation(id);
      setSavedLogs((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err);
    }
  };

  const toolLabel = (code: TradingToolTypeCode) => {
    if (code === 'PIP_VALUE') return isAr ? 'قيمة النقطة' : 'Pip Value';
    if (code === 'MARGIN_CALCULATOR') return isAr ? 'الهامش المطلوب' : 'Margin';
    return isAr ? 'تكلفة السبريد' : 'Spread Cost';
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-portal-ink">
          <Calculator className="h-6 w-6 text-gold-cta" />
          <span>{isAr ? 'حاسبات التداول التعليمية' : 'Educational Trading Calculators'}</span>
        </h1>
        <p className="text-xs text-portal-secondary">
          {isAr
            ? 'احسب قيمة النقطة والهامش وتكلفة السبريد بدون حفظ تلقائي. يمكنك حفظ العملية في سجلك فقط عند النقر على زر «حفظ الحساب».'
            : 'Calculate pip value, required margin, and spread cost with zero auto-saving. Records are persisted only when you click Save Calculation.'}
        </p>
      </div>

      {/* Educational Disclaimer */}
      <div className="flex items-start gap-2.5 rounded-card border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-gold-cta" />
        <p className="leading-relaxed">
          {isAr
            ? 'تنويه تعليمي: جميع النتائج تقديرية لأغراض التدريب وفهم إدارة المخاطر فقط، ولا تمثل توصية تداول أو استشارة مالية أو أسعار تنفيذ فعلية.'
            : 'Educational Disclaimer: All calculations are illustrative for learning and risk management only. They do not constitute financial advice or live execution quotes.'}
        </p>
      </div>

      {/* Calculator Tabs */}
      <div className="flex flex-wrap gap-2">
        {(['PIP_VALUE', 'MARGIN_CALCULATOR', 'SPREAD_COST'] as TradingToolTypeCode[]).map((tab) => {
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setActiveTab(tab);
                setResultOutputs(null);
                setResultSaved(false);
                setError(null);
                setNotice(null);
              }}
              className={`relative rounded-cta border px-4 py-2 text-xs font-bold transition-colors ${
                isActive
                  ? 'border-gold-cta text-ink-onGold'
                  : 'border-portal-border bg-portal-card text-portal-ink hover:border-copper-core'
              }`}
            >
              {isActive ? (
                <motion.span
                  layoutId="trading-tool-tab-pill"
                  transition={tabIndicatorTransition}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-[inherit] bg-gold-cta"
                />
              ) : null}
              <span className="relative z-10">{toolLabel(tab)}</span>
            </button>
          );
        })}
      </div>

      <ProblemAlert error={error} />

      <AnimatePresence>
        {notice ? (
          <motion.div
            key={notice}
            initial={shouldReduceMotion ? false : { opacity: 0, y: -6, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.22 }}
            className="flex items-center gap-2 rounded-card border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs text-emerald-400"
          >
            <AnimatedCheckmark completed pulse className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Form Card */}
        <div className="rounded-card border border-portal-border bg-portal-card p-6 space-y-4 lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'الرمز (Symbol)' : 'Symbol'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                list="infinox-symbol-presets"
                className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              />
              <datalist id="infinox-symbol-presets">
                {SYMBOL_PRESETS.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'عملة الحساب' : 'Account Currency'}
              </label>
              <select
                value={accountCurrency}
                onChange={(e) => setAccountCurrency(e.target.value as TradingToolCurrency)}
                dir="ltr"
                className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              >
                {CURRENCIES.map((cur) => (
                  <option key={cur} value={cur}>
                    {cur}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'حجم العقد (Lot Size)' : 'Lot Size'}
              </label>
              <input
                type="number"
                dir="ltr"
                step="0.01"
                min="0.01"
                max="1000"
                value={lotSize}
                onChange={(e) => setLotSize(e.target.value)}
                className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              />
            </div>

            <AnimatePresence mode="wait" initial={false}>
              {activeTab === 'MARGIN_CALCULATOR' ? (
                <motion.div
                  key="margin-fields"
                  initial={tabPanelMotion.initial}
                  animate={tabPanelMotion.animate}
                  exit={tabPanelMotion.exit}
                  transition={tabPanelMotion.transition}
                  className="grid gap-4 sm:col-span-2 sm:grid-cols-2"
                >
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-portal-secondary">
                      {isAr ? 'الرافعة المالية (1:N)' : 'Leverage (1:N)'}
                    </label>
                    <input
                      type="number"
                      dir="ltr"
                      min="1"
                      max="2000"
                      value={leverage}
                      onChange={(e) => setLeverage(e.target.value)}
                      className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-portal-secondary">
                      {isAr ? 'سعر الدخول' : 'Entry Price'}
                    </label>
                    <input
                      type="number"
                      dir="ltr"
                      step="0.0001"
                      min="0.0001"
                      value={entryPrice}
                      onChange={(e) => setEntryPrice(e.target.value)}
                      className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                    />
                  </div>
                </motion.div>
              ) : activeTab === 'SPREAD_COST' ? (
                <motion.div
                  key="spread-fields"
                  initial={tabPanelMotion.initial}
                  animate={tabPanelMotion.animate}
                  exit={tabPanelMotion.exit}
                  transition={tabPanelMotion.transition}
                  className="grid gap-4 sm:col-span-2 sm:grid-cols-2"
                >
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-portal-secondary">
                      {isAr ? 'السبريد (بالنقاط Pips)' : 'Spread (Pips)'}
                    </label>
                    <input
                      type="number"
                      dir="ltr"
                      step="0.1"
                      min="0"
                      max="500"
                      value={spreadPips}
                      onChange={(e) => setSpreadPips(e.target.value)}
                      className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-portal-secondary">
                      {isAr ? 'العمولة لكل لوت (اختياري)' : 'Commission / Lot (optional)'}
                    </label>
                    <input
                      type="number"
                      dir="ltr"
                      step="0.1"
                      min="0"
                      max="500"
                      value={commissionPerLot}
                      onChange={(e) => setCommissionPerLot(e.target.value)}
                      className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                    />
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'معدل التحويل (اختياري)' : 'Conversion Rate (optional)'}
              </label>
              <input
                type="number"
                dir="ltr"
                step="0.0001"
                value={conversionRate}
                onChange={(e) => setConversionRate(e.target.value)}
                placeholder="1.0"
                className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'ملاحظة اختيارية عند الحفظ' : 'Optional note (used only when saving)'}
              </label>
              <input
                type="text"
                maxLength={200}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={isAr ? 'مثال: اختبار إدارة مخاطرة على EURUSD' : 'e.g. Risk sizing practice on EURUSD'}
                className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              disabled={calculating || saving}
              onClick={() => {
                void runCalculation(false);
              }}
              className="inline-flex h-10 items-center gap-2 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
            >
              {calculating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Calculator className="h-4 w-4" />}
              <span>{isAr ? 'احسب الآن (بدون حفظ)' : 'Calculate (No Auto-Save)'}</span>
            </button>

            <button
              type="button"
              disabled={calculating || saving}
              onClick={() => {
                void runCalculation(true);
              }}
              className="inline-flex h-10 items-center gap-2 rounded-cta border border-copper-core/70 bg-portal-accentSurface px-4 text-xs font-bold text-gold-cta hover:border-gold-cta disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookmarkPlus className="h-4 w-4" />}
              <span>{isAr ? 'حفظ العملية' : 'Save Calculation'}</span>
            </button>
          </div>
        </div>

        {/* Results Card */}
        <div className="rounded-card border border-portal-border bg-portal-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-portal-ink">
              {isAr ? 'نتائج الحساب' : 'Calculation Results'}
            </h2>
            {resultOutputs ? (
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                  resultSaved
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-portal-elevated text-portal-muted'
                }`}
              >
                {resultSaved
                  ? isAr
                    ? 'محفوظ في السجل'
                    : 'Saved'
                  : isAr
                    ? 'غير محفوظ'
                    : 'Not Saved'}
              </span>
            ) : null}
          </div>

          {!resultOutputs ? (
            <p className="text-xs text-portal-muted leading-relaxed">
              {isAr
                ? 'أدخل القيم واضغط «احسب الآن» لعرض النتيجة فورًا.'
                : 'Enter values and click Calculate to view instant results.'}
            </p>
          ) : (
            <dl className="space-y-2.5 text-xs">
              {Object.entries(resultOutputs).map(([k, v]) => (
                <div
                  key={k}
                  className="flex items-center justify-between gap-2 border-b border-portal-border pb-2 last:border-0"
                >
                  <dt dir="ltr" className="font-mono text-portal-muted text-[11px]">
                    {k}
                  </dt>
                  <dd dir="ltr" className="font-mono font-bold text-gold-cta">
                    {typeof v === 'number' ? v.toLocaleString('en-US', { maximumFractionDigits: 6 }) : String(v)}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>

      {/* Saved Calculations Table */}
      <div className="rounded-card border border-portal-border bg-portal-card p-6 space-y-4">
        <h2 className="text-base font-bold text-portal-ink">
          {isAr ? 'سجل العمليات المحفوظة' : 'Saved Calculations History'}
        </h2>

        {loadingLogs ? (
          <PortalCardSkeleton rows={3} />
        ) : (
          <AnimatePresence mode="wait">
            {savedLogs.length === 0 ? (
              <motion.p
                key="saved-logs-empty"
                initial={tableEmptyMotion.initial}
                animate={tableEmptyMotion.animate}
                exit={tableEmptyMotion.exit}
                transition={tableEmptyMotion.transition}
                className="text-xs text-portal-muted"
              >
                {isAr
                  ? 'لا توجد عمليات محفوظة بعد. استخدم زر «حفظ العملية» لحفظ الحسابات التي ترغب بالرجوع إليها.'
                  : 'No saved calculations yet. Use Save Calculation to keep entries for future review.'}
              </motion.p>
            ) : (
              <motion.div
                key="saved-logs-table"
                initial={tableContainerMotion.initial}
                animate={tableContainerMotion.animate}
                exit={tableContainerMotion.exit}
                transition={tableContainerMotion.transition}
                className="overflow-x-auto"
              >
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-portal-border text-portal-muted">
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الأداة' : 'Tool'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الرمز' : 'Symbol'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'النتيجة الرئيسية' : 'Key Output'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'ملاحظة' : 'Note'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                      <th className="py-2.5 px-3 text-end">{isAr ? 'حذف' : 'Delete'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence>
                      {savedLogs.map((log, idx) => {
                        const keyVal =
                          log.outputsJson.pipValueAccountCurrency ??
                          log.outputsJson.requiredMargin ??
                          log.outputsJson.totalExecutionCost ??
                          '—';
                        const cur = String(log.outputsJson.accountCurrency ?? '');
                        const rowMotion = getTableRowMotionProps(idx, shouldReduceMotion);
                        return (
                          <motion.tr
                            key={log.id}
                            layout="position"
                            initial={rowMotion.initial}
                            animate={rowMotion.animate}
                            exit={rowMotion.exit}
                            transition={{ ...rowMotion.transition, layout: rowLayoutTransition }}
                            className="border-b border-portal-border/60 last:border-0 transition-colors hover:bg-portal-hover"
                          >
                            <td className="py-2.5 px-3 font-semibold text-portal-ink">
                              {toolLabel(log.toolType)}
                            </td>
                            <td dir="ltr" className="py-2.5 px-3 font-mono font-bold text-gold-cta">
                              {log.symbol}
                            </td>
                            <td dir="ltr" className="py-2.5 px-3 font-mono text-portal-ink">
                              {String(keyVal)} {cur}
                            </td>
                            <td className="py-2.5 px-3 text-portal-secondary max-w-xs truncate">
                              {log.note ?? '—'}
                            </td>
                            <td dir="ltr" className="py-2.5 px-3 font-mono text-portal-muted">
                              {new Date(log.createdAt).toLocaleDateString('en-GB')}
                            </td>
                            <td className="py-2.5 px-3 text-end">
                              <button
                                type="button"
                                onClick={() => {
                                  void handleDeleteLog(log.id);
                                }}
                                aria-label={isAr ? 'حذف الحساب المحفوظ' : 'Delete saved calculation'}
                                className="inline-flex h-8 w-8 items-center justify-center rounded border border-portal-border text-portal-muted hover:border-red-500/50 hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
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
        )}
      </div>
    </div>
  );
}
