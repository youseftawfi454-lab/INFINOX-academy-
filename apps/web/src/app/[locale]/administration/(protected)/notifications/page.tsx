'use client';

import { use, useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Loader2,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { AdminGuard } from '@/portals/administration/AdminGuard';
import { administrationApi } from '@/portals/administration/api';
import type {
  AccountTierCode,
  AdminBroadcastAudiencePayload,
  AdminBroadcastHistoryItem,
  AdminPushStatsResponse,
} from '@/portals/administration/types';
import { PortalCardSkeleton, StatusBadge } from '@/portals/shared/PortalLayoutPrimitives';

interface SimpleCourseOption {
  id: string;
  titleAr: string;
  titleEn: string;
}

export default function AdministrationNotificationsBroadcastPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const { messages } = useLocale();

  const [pushStats, setPushStats] = useState<AdminPushStatsResponse | null>(null);
  const [history, setHistory] = useState<AdminBroadcastHistoryItem[]>([]);
  const [courses, setCourses] = useState<SimpleCourseOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Composer state
  const [audience, setAudience] = useState<AdminBroadcastAudiencePayload['audience']>('ALL_STUDENTS');
  const [userId, setUserId] = useState('');
  const [tierCode, setTierCode] = useState<'GUEST' | AccountTierCode>('ACADEMY_FREE');
  const [courseId, setCourseId] = useState('');
  const [kind, setKind] = useState<'NOTIFICATION' | 'ACTION_REQUEST'>('NOTIFICATION');
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [bodyAr, setBodyAr] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [actionPath, setActionPath] = useState('');
  const [sendPush, setSendPush] = useState(true);

  const [previewData, setPreviewData] = useState<{
    recipientsCount: number;
    pushSubscribedDevices: number;
    pushConfigured: boolean;
  } | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsRes, histRes, coursesRes] = await Promise.all([
        administrationApi.getAdminPushStats().catch(() => null),
        administrationApi.listBroadcastHistory(1, 25).catch(() => ({ items: [] as AdminBroadcastHistoryItem[] })),
        administrationApi.listCourses().catch(() => ({ items: [] as SimpleCourseOption[] })),
      ]);
      setPushStats(statsRes);
      setHistory(Array.isArray(histRes?.items) ? histRes.items : []);
      const list = Array.isArray(coursesRes) ? coursesRes : (coursesRes?.items ?? []);
      setCourses(
        list.map((c) => {
          const rec = c as unknown as { id: string; titleAr: string; titleEn: string };
          return { id: rec.id, titleAr: rec.titleAr, titleEn: rec.titleEn };
        }),
      );
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const buildAudiencePayload = (): AdminBroadcastAudiencePayload => {
    if (audience === 'SINGLE') return { audience, userId: userId.trim() };
    if (audience === 'BY_TIER') return { audience, tierCode };
    if (audience === 'BY_COURSE') return { audience, courseId };
    return { audience };
  };

  const handlePreviewAndConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (titleAr.trim().length < 2 || bodyAr.trim().length < 3) return;
    setPreviewBusy(true);
    setError(null);
    setNotice(null);
    try {
      const preview = await administrationApi.previewBroadcastCount(buildAudiencePayload());
      setPreviewData(preview);
      setConfirmOpen(true);
    } catch (err) {
      setError(err);
    } finally {
      setPreviewBusy(false);
    }
  };

  const handleConfirmSend = async () => {
    setSending(true);
    setError(null);
    try {
      const res = await administrationApi.broadcastNotification({
        ...buildAudiencePayload(),
        kind,
        type: kind === 'ACTION_REQUEST' ? 'SYSTEM' : 'ANNOUNCEMENT',
        titleAr: titleAr.trim(),
        titleEn: titleEn.trim() || titleAr.trim(),
        bodyAr: bodyAr.trim(),
        bodyEn: bodyEn.trim() || bodyAr.trim(),
        actionPath: kind === 'ACTION_REQUEST' && actionPath.trim() ? actionPath.trim() : null,
        sendPush,
      });
      setConfirmOpen(false);
      setTitleAr('');
      setTitleEn('');
      setBodyAr('');
      setBodyEn('');
      setActionPath('');
      setNotice(
        isAr
          ? `تم إرسال الإشعار بنجاح إلى ${res.sentCount} مستخدم${res.pushQueued ? ' مع جدولة إشعارات الجهاز (Web Push).' : '.'}`
          : `Sent notification to ${res.sentCount} user(s)${res.pushQueued ? ' with Web Push queued.' : '.'}`,
      );
      await loadData();
    } catch (err) {
      setError(err);
      setConfirmOpen(false);
    } finally {
      setSending(false);
    }
  };

  return (
    <AdminGuard locale={locale} allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER']}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-portal-ink">{messages.admin.navNotifications}</h2>
            <p className="text-xs text-portal-secondary">{messages.admin.broadcastSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-portal-border bg-portal-card px-3 text-xs font-semibold text-portal-secondary hover:border-gold-cta hover:text-portal-ink"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
        </div>

        {/* Web Push Server Readiness Card */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-card border border-portal-border bg-portal-card p-4 flex items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-bold text-portal-ink">
                {isAr ? 'حالة خدمة Web Push (VAPID)' : 'Web Push Service (VAPID)'}
              </p>
              <p className="text-[11px] text-portal-secondary">
                {pushStats?.configured
                  ? isAr
                    ? 'الخدمة جاهزة وتعمل لإرسال الإشعارات بالخلفية.'
                    : 'Ready for background push notifications.'
                  : pushStats?.unavailableReason === 'missing_dependency'
                    ? isAr
                      ? 'حزمة web-push غير مثبتة على الخادم بعد. تعمل الإشعارات داخل البوابة فقط.'
                      : 'web-push package is not installed on server. In-portal notifications work normally.'
                    : isAr
                      ? 'مفاتيح VAPID غير مضبوطة في .env بعد. تعمل الإشعارات داخل البوابة فقط.'
                      : 'VAPID keys are not configured in .env yet. In-portal notifications work normally.'}
              </p>
            </div>
            <StatusBadge
              status={pushStats?.configured ? 'ACTIVE' : 'PENDING'}
              label={pushStats?.configured ? (isAr ? 'مفعّل' : 'READY') : isAr ? 'غير مهيأ' : 'OFFLINE'}
            />
          </div>

          <div className="rounded-card border border-portal-border bg-portal-card p-4 flex items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-bold text-portal-ink">
                {isAr ? 'الأجهزة المشتركة في إشعارات الخلفية' : 'Subscribed Push Devices'}
              </p>
              <p className="text-[11px] text-portal-secondary">
                {isAr ? 'إجمالي الأجهزة النشطة المسجلة حالياً' : 'Total active registered push endpoints'}
              </p>
            </div>
            <span dir="ltr" className="font-mono text-2xl font-black text-gold-cta">
              {pushStats?.totalSubscriptions ?? 0}
            </span>
          </div>
        </div>

        {error ? <ProblemAlert error={error} onRetry={loadData} /> : null}
        {notice ? (
          <div className="flex items-center gap-2 rounded-card border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-400">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        ) : null}

        {/* One-Way Broadcaster Composer */}
        <form
          onSubmit={(e) => void handlePreviewAndConfirm(e)}
          className="rounded-card border border-portal-border bg-portal-card p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-gold-cta" />
            <h3 className="text-sm font-bold text-portal-ink">
              {isAr ? 'إرسال إشعار أو طلب إجراء جديد (باتجاه واحد)' : 'Compose One-Way Broadcast'}
            </h3>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <select
              value={audience}
              onChange={(e) =>
                setAudience(e.target.value as AdminBroadcastAudiencePayload['audience'])
              }
              className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
            >
              <option value="ALL_STUDENTS">{isAr ? 'جميع الطلاب النشطين' : 'All Active Students'}</option>
              <option value="BY_TIER">{isAr ? 'حسب فئة الحساب' : 'By Account Tier'}</option>
              <option value="BY_COURSE">{isAr ? 'المسجلون في كورس محدد' : 'Enrolled in Specific Course'}</option>
              <option value="ALL_INSTRUCTORS">{isAr ? 'جميع المحاضرين' : 'All Active Instructors'}</option>
              <option value="SINGLE">{isAr ? 'مستخدم واحد (UUID)' : 'Single User (UUID)'}</option>
            </select>

            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as 'NOTIFICATION' | 'ACTION_REQUEST')}
              className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
            >
              <option value="NOTIFICATION">{isAr ? 'إشعار عام (Notification)' : 'Standard Notification'}</option>
              <option value="ACTION_REQUEST">{isAr ? 'طلب إجراء (Modal / Action)' : 'Action Request (Modal)'}</option>
            </select>

            <label className="flex items-center gap-2 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-secondary">
              <input
                type="checkbox"
                checked={sendPush}
                onChange={(e) => setSendPush(e.target.checked)}
                className="accent-amber-500"
              />
              <span>{isAr ? 'إرسال Web Push للأجهزة' : 'Send Web Push to devices'}</span>
            </label>
          </div>

          {audience === 'SINGLE' ? (
            <input
              required
              dir="ltr"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              placeholder="Target User UUID (v4)"
              className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
            />
          ) : null}

          {audience === 'BY_TIER' ? (
            <select
              value={tierCode}
              onChange={(e) => setTierCode(e.target.value as 'GUEST' | AccountTierCode)}
              className="h-10 w-full sm:w-64 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
            >
              <option value="GUEST">{messages.tiers.GUEST}</option>
              <option value="ACADEMY_FREE">{messages.tiers.ACADEMY_FREE}</option>
              <option value="DEMO_TRADER">{messages.tiers.DEMO_TRADER}</option>
              <option value="LIVE_CLIENT">{messages.tiers.LIVE_CLIENT}</option>
              <option value="VIP_CLIENT">{messages.tiers.VIP_CLIENT}</option>
            </select>
          ) : null}

          {audience === 'BY_COURSE' ? (
            <select
              required
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
            >
              <option value="">{isAr ? 'اختر الكورس...' : 'Select course...'}</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {isAr ? c.titleAr : c.titleEn}
                </option>
              ))}
            </select>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              required
              minLength={2}
              maxLength={200}
              value={titleAr}
              onChange={(e) => setTitleAr(e.target.value)}
              placeholder={isAr ? 'العنوان (عربي) *' : 'Title (Arabic) *'}
              className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
            />
            <input
              dir="ltr"
              maxLength={200}
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
              placeholder="Title (English — optional)"
              className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
            />
          </div>

          <textarea
            required
            rows={3}
            minLength={3}
            maxLength={2000}
            value={bodyAr}
            onChange={(e) => setBodyAr(e.target.value)}
            placeholder={isAr ? 'نص الإشعار أو الطلب بالعربية *' : 'Notification body (Arabic) *'}
            className="w-full resize-none rounded-lg border border-portal-border bg-portal-input p-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
          />

          <textarea
            dir="ltr"
            rows={2}
            maxLength={2000}
            value={bodyEn}
            onChange={(e) => setBodyEn(e.target.value)}
            placeholder="Notification body (English — optional)"
            className="w-full resize-none rounded-lg border border-portal-border bg-portal-input p-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
          />

          {kind === 'ACTION_REQUEST' ? (
            <input
              dir="ltr"
              value={actionPath}
              onChange={(e) => setActionPath(e.target.value)}
              placeholder="/clients/settings (optional relative path)"
              className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
            />
          ) : null}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={previewBusy || titleAr.trim().length < 2 || bodyAr.trim().length < 3}
              className="inline-flex h-10 items-center gap-2 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold hover:brightness-105 disabled:opacity-50"
            >
              {previewBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>{isAr ? 'معاينة عدد المستلمين والإرسال' : 'Preview Count & Send'}</span>
            </button>
          </div>
        </form>

        {/* Audit History Table */}
        <div className="rounded-card border border-portal-border bg-portal-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-gold-cta" />
            <h3 className="text-sm font-bold text-portal-ink">
              {isAr ? 'سجل الإشعارات المرسلة (Audit Log)' : 'Sent Broadcast Audit History'}
            </h3>
          </div>

          {loading ? (
            <PortalCardSkeleton rows={3} />
          ) : history.length === 0 ? (
            <div className="rounded-xl border border-dashed border-portal-border py-10 text-center">
              <Bell className="mx-auto h-6 w-6 text-portal-muted" />
              <p className="mt-2 text-xs text-portal-muted">
                {isAr ? 'لا توجد عمليات إرسال مسجلة بعد.' : 'No sent notifications recorded yet.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-portal-border text-portal-muted">
                    <th className="py-2 text-start font-semibold">{isAr ? 'العملية' : 'Action'}</th>
                    <th className="py-2 text-start font-semibold">{isAr ? 'العنوان' : 'Title'}</th>
                    <th className="py-2 text-center font-semibold">{isAr ? 'المستلمون' : 'Recipients'}</th>
                    <th className="py-2 text-start font-semibold">{isAr ? 'المرسِل' : 'Sender'}</th>
                    <th className="py-2 text-end font-semibold">{isAr ? 'التاريخ' : 'Date'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-portal-border/60">
                  {history.map((item) => {
                    const meta = (item.metadataJson ?? {}) as Record<string, unknown>;
                    return (
                      <tr key={item.id}>
                        <td className="py-2.5">
                          <StatusBadge
                            status={item.action === 'ADMIN_NOTIFICATION_BROADCAST' ? 'ACTIVE' : 'PENDING'}
                            label={
                              typeof meta.audience === 'string'
                                ? meta.audience
                                : item.action
                            }
                          />
                        </td>
                        <td className="py-2.5 font-semibold text-portal-ink">
                          {isAr
                            ? String(meta.titleAr ?? '—')
                            : String(meta.titleEn ?? meta.titleAr ?? '—')}
                        </td>
                        <td dir="ltr" className="py-2.5 text-center font-mono text-gold-cta">
                          {typeof meta.recipientsCount === 'number' ? meta.recipientsCount : 1}
                        </td>
                        <td className="py-2.5 text-portal-secondary">
                          {item.actor?.fullName ?? item.actorRoleCode ?? '—'}
                        </td>
                        <td dir="ltr" className="py-2.5 text-end font-mono text-[11px] text-portal-muted">
                          {new Date(item.createdAt).toLocaleString(
                            isAr ? 'ar-AE' : 'en-US',
                            { dateStyle: 'short', timeStyle: 'short' },
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Confirm Modal backed by preview-count */}
        {confirmOpen && previewData ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-md rounded-card border border-gold-cta/40 bg-portal-card p-6 shadow-2xl space-y-4">
              <div className="flex items-center gap-2 text-gold-cta">
                <AlertTriangle className="h-5 w-5" />
                <h3 className="text-sm font-bold text-portal-ink">
                  {isAr ? 'تأكيد إرسال الإشعار' : 'Confirm Notification Dispatch'}
                </h3>
              </div>

              <div className="rounded-xl border border-portal-border bg-portal-input p-3.5 text-xs space-y-1.5">
                <p>
                  {isAr ? 'عدد المستلمين المطابقين:' : 'Matched recipients:'}{' '}
                  <strong dir="ltr" className="font-mono text-gold-cta">
                    {previewData.recipientsCount}
                  </strong>
                </p>
                <p>
                  {isAr ? 'الأجهزة المشتركة في Web Push:' : 'Push-subscribed devices:'}{' '}
                  <strong dir="ltr" className="font-mono text-emerald-400">
                    {previewData.pushSubscribedDevices}
                  </strong>
                </p>
                <p className="text-[11px] text-portal-muted pt-1">
                  {isAr ? 'العنوان:' : 'Title:'} {titleAr}
                </p>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => setConfirmOpen(false)}
                  className="h-10 rounded-cta border border-portal-border px-4 text-xs font-semibold text-portal-secondary"
                >
                  {messages.common.cancel}
                </button>
                <button
                  type="button"
                  disabled={sending || previewData.recipientsCount === 0}
                  onClick={() => void handleConfirmSend()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold disabled:opacity-50"
                >
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  <span>{isAr ? 'تأكيد الإرسال الآن' : 'Confirm & Send'}</span>
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </AdminGuard>
  );
}
