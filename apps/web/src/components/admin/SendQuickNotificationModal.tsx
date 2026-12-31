'use client';

import { useState } from 'react';
import { Bell, CheckCircle2, Loader2, Send, X } from 'lucide-react';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { useLocale } from '@/lib/i18n/locale-context';
import { administrationApi } from '@/portals/administration/api';

interface SendQuickNotificationModalProps {
  recipient: {
    id: string;
    fullName: string;
    academyId?: string;
    roleCode?: string;
  } | null;
  onClose: () => void;
  onSent?: () => void;
}

export function SendQuickNotificationModal({
  recipient,
  onClose,
  onSent,
}: SendQuickNotificationModalProps) {
  const { locale } = useLocale();
  const isAr = locale === 'ar';

  const [kind, setKind] = useState<'NOTIFICATION' | 'ACTION_REQUEST'>('NOTIFICATION');
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [bodyAr, setBodyAr] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [actionPath, setActionPath] = useState('');
  const [sendPush, setSendPush] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [sentOk, setSentOk] = useState(false);

  if (!recipient) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (titleAr.trim().length < 2 || bodyAr.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      await administrationApi.broadcastNotification({
        audience: 'SINGLE',
        userId: recipient.id,
        kind,
        type: kind === 'ACTION_REQUEST' ? 'SYSTEM' : 'ANNOUNCEMENT',
        titleAr: titleAr.trim(),
        titleEn: titleEn.trim() || titleAr.trim(),
        bodyAr: bodyAr.trim(),
        bodyEn: bodyEn.trim() || bodyAr.trim(),
        actionPath: kind === 'ACTION_REQUEST' && actionPath.trim() ? actionPath.trim() : null,
        sendPush,
      });
      setSentOk(true);
      onSent?.();
      window.setTimeout(() => {
        setSentOk(false);
        setTitleAr('');
        setTitleEn('');
        setBodyAr('');
        setBodyEn('');
        setActionPath('');
        onClose();
      }, 900);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-lg rounded-card border border-portal-border bg-portal-card p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gold-cta/15 text-gold-cta border border-gold-cta/40">
              <Bell className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-portal-ink">
                {isAr ? 'إرسال إشعار مباشر (باتجاه واحد)' : 'Send One-Way Notification'}
              </h3>
              <p className="text-[11px] text-portal-secondary">
                {recipient.fullName}
                {recipient.academyId ? (
                  <span dir="ltr" className="ms-1.5 font-mono text-portal-accentInk">
                    ({recipient.academyId})
                  </span>
                ) : null}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-portal-muted hover:text-portal-ink"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error ? <ProblemAlert error={error} /> : null}
        {sentOk ? (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
            <span>{isAr ? 'تم إرسال الإشعار بنجاح.' : 'Notification sent successfully.'}</span>
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as 'NOTIFICATION' | 'ACTION_REQUEST')}
            className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
          >
            <option value="NOTIFICATION">{isAr ? 'إشعار عام' : 'Notification'}</option>
            <option value="ACTION_REQUEST">{isAr ? 'طلب إجراء (مع نافذة منبثقة)' : 'Action Request (Modal)'}</option>
          </select>
          <label className="flex items-center gap-2 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-secondary">
            <input
              type="checkbox"
              checked={sendPush}
              onChange={(e) => setSendPush(e.target.checked)}
              className="accent-amber-500"
            />
            <span>{isAr ? 'إرسال إشعار جهاز (Push)' : 'Send device push'}</span>
          </label>
        </div>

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
          placeholder={isAr ? 'نص الإشعار بالعربية *' : 'Message body (Arabic) *'}
          className="w-full resize-none rounded-lg border border-portal-border bg-portal-input p-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
        />

        <textarea
          dir="ltr"
          rows={2}
          maxLength={2000}
          value={bodyEn}
          onChange={(e) => setBodyEn(e.target.value)}
          placeholder="Message body (English — optional)"
          className="w-full resize-none rounded-lg border border-portal-border bg-portal-input p-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
        />

        {kind === 'ACTION_REQUEST' ? (
          <input
            dir="ltr"
            value={actionPath}
            onChange={(e) => setActionPath(e.target.value)}
            placeholder={
              recipient.roleCode === 'INSTRUCTOR'
                ? '/instructors/notifications'
                : '/clients/settings'
            }
            className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
          />
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="h-10 rounded-cta border border-portal-border px-4 text-xs font-semibold text-portal-secondary"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={busy || titleAr.trim().length < 2 || bodyAr.trim().length < 3}
            className="inline-flex h-10 items-center gap-1.5 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            <span>{isAr ? 'إرسال الآن' : 'Send Now'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
