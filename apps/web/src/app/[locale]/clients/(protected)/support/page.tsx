'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  ExternalLink,
  LifeBuoy,
  Loader2,
  Paperclip,
  Plus,
  Send,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AnimatedCheckmark } from '@/components/ui/AnimatedCheckmark';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import {
  PortalCardSkeleton,
  StatusBadge,
} from '@/portals/shared/PortalLayoutPrimitives';
import { clientsApi } from '@/portals/clients/api';
import type {
  AllowedSupportMime,
  ClientSupportTicketRecord,
  SupportAttachmentPayload,
  SupportTicketPriority,
} from '@/portals/clients/types';
import type { SupportedLocale } from '@/lib/i18n/locale-context';
import { isSafeHttpUrl } from '@/lib/security/safe-text';

const ALLOWED_SUPPORT_MIMES: AllowedSupportMime[] = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
];
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MiB (strictly matches backend support.service.ts)

const CATEGORIES = [
  { code: 'TECHNICAL', ar: 'مشكلة تقنية', en: 'Technical Issue' },
  { code: 'ACCOUNT_VERIFICATION', ar: 'حالة الحساب والتحقق', en: 'Account & Verification' },
  { code: 'COURSES_ACCESS', ar: 'الوصول للكورسات', en: 'Course Access' },
  { code: 'CERTIFICATES', ar: 'الشهادات المعتمدة', en: 'Certificates' },
  { code: 'LIVE_SESSIONS', ar: 'الجلسات المباشرة', en: 'Live Sessions' },
];

function sanitizeAttachmentFilename(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned.length > 120 ? cleaned.slice(-120) : cleaned || 'attachment.bin';
}

export default function ClientSupportPage() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const shouldReduceMotion = Boolean(useReducedMotion());

  const [tickets, setTickets] = useState<ClientSupportTicketRecord[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<ClientSupportTicketRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);

  // Create Ticket State
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('TECHNICAL');
  const [priority, setPriority] = useState<SupportTicketPriority>('MEDIUM');
  const [message, setMessage] = useState('');
  const [createAttachment, setCreateAttachment] = useState<SupportAttachmentPayload | null>(null);
  const [creating, setCreating] = useState(false);

  // Reply State
  const [replyBody, setReplyBody] = useState('');
  const [replyAttachment, setReplyAttachment] = useState<SupportAttachmentPayload | null>(null);
  const [replying, setReplying] = useState(false);

  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    clientsApi
      .listMySupportTickets({ page: 1, limit: 30 })
      .then((res) => {
        if (active) setTickets(res.items ?? []);
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const reloadTickets = async () => {
    const res = await clientsApi.listMySupportTickets({ page: 1, limit: 30 });
    setTickets(res.items ?? []);
  };

  const openThread = async (ticketId: string) => {
    setLoadingThread(true);
    setError(null);
    setAttachmentError(null);
    try {
      const detail = await clientsApi.getSupportTicket(ticketId);
      setSelectedTicket(detail);
    } catch (err) {
      setError(err);
    } finally {
      setLoadingThread(false);
    }
  };

  const readValidatedAttachment = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: SupportAttachmentPayload | null) => void,
  ) => {
    const file = e.target.files?.[0];
    setAttachmentError(null);
    setter(null);
    if (!file) return;

    if (!ALLOWED_SUPPORT_MIMES.includes(file.type as AllowedSupportMime)) {
      setAttachmentError(
        isAr
          ? 'صيغة المرفق غير مدعومة. الصيغ المسموحة فقط: PDF / PNG / JPG / WEBP.'
          : 'Unsupported file format. Only PDF, PNG, JPG, and WEBP are allowed.',
      );
      e.target.value = '';
      return;
    }

    if (file.size > MAX_ATTACHMENT_BYTES) {
      setAttachmentError(
        isAr
          ? 'حجم الملف يتجاوز الحد الأقصى المسموح به (5 MB).'
          : 'Attachment size exceeds the maximum allowed limit (5 MB).',
      );
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] ?? '' : dataUrl;
      if (!base64) {
        setAttachmentError(isAr ? 'تعذّر قراءة بيانات الملف.' : 'Failed to read file contents.');
        return;
      }
      setter({
        filename: sanitizeAttachmentFilename(file.name),
        mimeType: file.type as AllowedSupportMime,
        base64,
      });
    };
    reader.onerror = () => {
      setAttachmentError(isAr ? 'حدث خطأ أثناء قراءة الملف.' : 'File reading error.');
    };
    reader.readAsDataURL(file);
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (subject.trim().length < 5 || message.trim().length < 10) {
      setError(
        new Error(
          isAr
            ? 'يرجى إدخال عنوان (5 أحرف على الأقل) ووصف واضح (10 أحرف على الأقل).'
            : 'Please provide a subject (min 5 chars) and message (min 10 chars).',
        ),
      );
      return;
    }
    setCreating(true);
    try {
      const created = await clientsApi.createSupportTicket({
        category,
        priority,
        subject: subject.trim(),
        message: message.trim(),
        ...(createAttachment ? { attachment: createAttachment } : {}),
      });
      setSubject('');
      setMessage('');
      setCreateAttachment(null);
      setShowCreateForm(false);
      setNotice(
        isAr
          ? `تم فتح التذكرة #${created.ticketNumber} بنجاح.`
          : `Ticket #${created.ticketNumber} created successfully.`,
      );
      await reloadTickets();
      setSelectedTicket(created);
    } catch (err) {
      setError(err);
    } finally {
      setCreating(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || replyBody.trim().length < 2) return;
    setError(null);
    setNotice(null);
    setReplying(true);
    try {
      await clientsApi.replySupportTicket(selectedTicket.id, {
        body: replyBody.trim(),
        ...(replyAttachment ? { attachment: replyAttachment } : {}),
      });
      setReplyBody('');
      setReplyAttachment(null);
      setNotice(isAr ? 'تم إرسال ردك بنجاح.' : 'Your reply was sent.');
      await openThread(selectedTicket.id);
      await reloadTickets();
    } catch (err) {
      setError(err);
    } finally {
      setReplying(false);
    }
  };

  const handleOpenAttachment = async (ticketId: string, messageId: string) => {
    setError(null);
    try {
      const res = await clientsApi.getSupportAttachmentUrl(ticketId, messageId);
      if (isSafeHttpUrl(res.url)) {
        const anchor = document.createElement('a');
        anchor.href = res.url;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        anchor.click();
      }
    } catch (err) {
      setError(err);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-bold text-portal-ink">
            <LifeBuoy className="h-6 w-6 text-gold-cta" />
            <span>{isAr ? 'الدعم الفني والتذاكر' : 'Support Tickets'}</span>
          </h1>
          <p className="text-xs text-portal-secondary">
            {isAr
              ? 'افتح تذاكر دعم وتابع الردود بأمان. المرفقات المسموحة: PDF / PNG / JPG / WEBP بحد أقصى 5 MB.'
              : 'Open and track support tickets securely. Allowed attachments: PDF / PNG / JPG / WEBP up to 5 MB.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowCreateForm((v) => !v);
            setAttachmentError(null);
          }}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold hover:bg-gold-hover"
        >
          <Plus className="h-4 w-4" />
          <span>{isAr ? 'فتح تذكرة جديدة' : 'New Ticket'}</span>
        </button>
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

      {showCreateForm ? (
        <form
          onSubmit={(e) => {
            void handleCreateTicket(e);
          }}
          className="rounded-card border border-copper-core/50 bg-portal-card p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-portal-ink">
            {isAr ? 'تفاصيل التذكرة الجديدة' : 'New Support Ticket'}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <label className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'الموضوع' : 'Subject'}
              </label>
              <input
                type="text"
                required
                minLength={5}
                maxLength={200}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'التصنيف' : 'Category'}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {isAr ? c.ar : c.en}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'الأولوية' : 'Priority'}
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as SupportTicketPriority)}
                dir="ltr"
                className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              >
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="URGENT">URGENT</option>
              </select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'تفاصيل الرسالة' : 'Message Details'}
              </label>
              <textarea
                rows={4}
                required
                minLength={10}
                maxLength={4000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full rounded-lg border border-portal-border bg-portal-input p-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-cta border border-portal-border bg-portal-elevated px-3 py-2 text-xs font-semibold text-portal-ink hover:border-copper-core">
              <Paperclip className="h-3.5 w-3.5 text-gold-cta" />
              <span>{isAr ? 'إرفاق ملف (5 MB max — PDF/PNG/JPG/WEBP)' : 'Attach File (5 MB max — PDF/PNG/JPG/WEBP)'}</span>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                onChange={(e) => readValidatedAttachment(e, setCreateAttachment)}
                className="hidden"
              />
            </label>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="h-10 rounded-cta border border-portal-border px-4 text-xs font-semibold text-portal-ink"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex h-10 items-center gap-1.5 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
              >
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                <span>{isAr ? 'إرسال التذكرة' : 'Submit Ticket'}</span>
              </button>
            </div>
          </div>

          {createAttachment ? (
            <div className="flex items-center justify-between rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              <span dir="ltr" className="font-mono truncate">
                {createAttachment.filename}
              </span>
              <button
                type="button"
                onClick={() => setCreateAttachment(null)}
                aria-label="Remove attachment"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {attachmentError ? <p className="text-xs text-red-400">{attachmentError}</p> : null}
        </form>
      ) : null}

      {loading ? (
        <PortalCardSkeleton rows={4} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Tickets List */}
          <div className="rounded-card border border-portal-border bg-portal-card p-4 space-y-2 lg:col-span-1">
            <h2 className="px-2 pb-2 text-sm font-bold text-portal-ink">
              {isAr ? 'تذاكري' : 'My Tickets'} ({tickets.length})
            </h2>
            {tickets.length === 0 ? (
              <p className="px-2 py-6 text-xs text-portal-muted">
                {isAr ? 'لا توجد تذاكر دعم مفتوحة حتى الآن.' : 'No support tickets yet.'}
              </p>
            ) : (
              tickets.map((t) => {
                const active = selectedTicket?.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      void openThread(t.id);
                    }}
                    className={`w-full rounded-lg border p-3 text-start transition-colors space-y-1.5 ${
                      active
                        ? 'border-gold-cta bg-portal-accentSurface'
                        : 'border-portal-border bg-portal-elevated hover:border-copper-core'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span dir="ltr" className="font-mono text-[11px] font-bold text-gold-cta">
                        {t.ticketNumber}
                      </span>
                      <StatusBadge status={t.status} />
                    </div>
                    <p className="text-xs font-semibold text-portal-ink truncate">{t.subject}</p>
                    <div className="flex items-center justify-between text-[10px] text-portal-muted">
                      <span dir="ltr" className="font-mono">{t.priority}</span>
                      <span dir="ltr" className="font-mono">
                        {new Date(t.updatedAt).toLocaleDateString('en-GB')}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Ticket Thread */}
          <div className="rounded-card border border-portal-border bg-portal-card p-6 space-y-4 lg:col-span-2">
            {!selectedTicket ? (
              <div className="py-16 text-center text-xs text-portal-muted">
                {isAr
                  ? 'اختر تذكرة من القائمة لعرض سجل المحادثة والرد.'
                  : 'Select a ticket from the list to view the conversation and reply.'}
              </div>
            ) : loadingThread ? (
              <PortalCardSkeleton rows={3} />
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-portal-border pb-4">
                  <div className="space-y-1">
                    <span dir="ltr" className="font-mono text-xs font-bold text-gold-cta">
                      #{selectedTicket.ticketNumber}
                    </span>
                    <h2 className="text-base font-bold text-portal-ink">{selectedTicket.subject}</h2>
                  </div>
                  <StatusBadge status={selectedTicket.status} />
                </div>

                <div className="max-h-96 overflow-y-auto space-y-3 pe-1">
                  {(selectedTicket.messages ?? []).map((msg) => (
                    <div
                      key={msg.id}
                      className="rounded-lg border border-portal-border bg-portal-elevated p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-portal-muted">
                        <span className="font-bold text-portal-ink">
                          {msg.sender?.fullName ?? msg.senderRoleCode}
                        </span>
                        <span dir="ltr" className="font-mono">
                          {new Date(msg.createdAt).toLocaleString('en-GB')}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap text-xs text-portal-secondary leading-relaxed">
                        {msg.body}
                      </p>
                      {msg.attachmentStorageKey ? (
                        <button
                          type="button"
                          onClick={() => {
                            void handleOpenAttachment(selectedTicket.id, msg.id);
                          }}
                          className="inline-flex items-center gap-1.5 rounded border border-copper-core/50 bg-portal-accentSurface px-2.5 py-1 text-[11px] font-semibold text-gold-cta hover:border-gold-cta"
                        >
                          <Paperclip className="h-3 w-3" />
                          <span>{isAr ? 'فتح المرفق الآمن' : 'Open Signed Attachment'}</span>
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>

                {selectedTicket.status !== 'CLOSED' ? (
                  <form
                    onSubmit={(e) => {
                      void handleSendReply(e);
                    }}
                    className="space-y-3 border-t border-portal-border pt-4"
                  >
                    <textarea
                      rows={3}
                      required
                      minLength={2}
                      maxLength={4000}
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      placeholder={isAr ? 'اكتب ردك هنا...' : 'Write your reply...'}
                      className="w-full rounded-lg border border-portal-border bg-portal-input p-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-cta border border-portal-border px-3 py-1.5 text-[11px] font-semibold text-portal-ink hover:border-copper-core">
                        <Paperclip className="h-3.5 w-3.5 text-gold-cta" />
                        <span>{isAr ? 'إرفاق (5 MB max)' : 'Attach (5 MB max)'}</span>
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                          onChange={(e) => readValidatedAttachment(e, setReplyAttachment)}
                          className="hidden"
                        />
                      </label>

                      <button
                        type="submit"
                        disabled={replying || replyBody.trim().length < 2}
                        className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
                      >
                        {replying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                        <span>{isAr ? 'إرسال الرد' : 'Send Reply'}</span>
                      </button>
                    </div>

                    {replyAttachment ? (
                      <div className="flex items-center justify-between rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-300">
                        <span dir="ltr" className="font-mono truncate">
                          {replyAttachment.filename}
                        </span>
                        <button
                          type="button"
                          onClick={() => setReplyAttachment(null)}
                          aria-label="Remove attachment"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : null}

                    {attachmentError ? (
                      <p className="text-[11px] text-red-400">{attachmentError}</p>
                    ) : null}
                  </form>
                ) : (
                  <p className="text-xs text-portal-muted border-t border-portal-border pt-3">
                    {isAr
                      ? 'هذه التذكرة مغلقة. افتح تذكرة جديدة للمتابعة.'
                      : 'This ticket is closed. Open a new ticket for further inquiries.'}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
