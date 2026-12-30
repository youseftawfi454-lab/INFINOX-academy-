'use client';

import React, { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  LifeBuoy,
  MessageSquare,
  Paperclip,
  Send,
  X,
} from 'lucide-react';
import { administrationApi } from '@/portals/administration/api';
import { useLocale } from '@/lib/i18n/locale-context';
import type { AdminSupportTicketRecord } from '@/portals/administration/types';
import {
  ActionButton,
  PortalCard,
  PortalModal,
  PortalTable,
  StatusBadge,
} from '@/components/ui/StateBlocks';

const ALLOWED_ATTACHMENT_MIMES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

type AllowedMime = (typeof ALLOWED_ATTACHMENT_MIMES)[number];

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MiB (matches backend support.service.ts)

interface AttachmentPayload {
  filename: string;
  mimeType: AllowedMime;
  base64: string;
}

interface TicketMessage {
  id: string;
  body: string;
  isInternalNote: boolean;
  senderRoleCode: string;
  attachmentStorageKey?: string | null;
  createdAt: string;
  sender?: { id: string; fullName: string; academyId?: string };
}

function sanitizeFilename(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned.length > 120 ? cleaned.slice(-120) : cleaned || 'attachment.bin';
}

export default function AdminSupportPage() {
  const { locale } = useLocale();
  const [tickets, setTickets] = useState<AdminSupportTicketRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedTicket, setSelectedTicket] = useState<AdminSupportTicketRecord | null>(null);
  const [threadMessages, setThreadMessages] = useState<TicketMessage[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [replyMessage, setReplyMessage] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [attachment, setAttachment] = useState<AttachmentPayload | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const reloadTickets = () => {
    administrationApi
      .listSupportTickets({ page: 1 })
      .then((res) => {
        setTickets(res.items || []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'فشل تحميل تذاكر الدعم الفني.');
      });
  };

  useEffect(() => {
    let active = true;
    administrationApi
      .listSupportTickets({ page: 1 })
      .then((res) => {
        if (!active) return;
        setTickets(res.items || []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'فشل تحميل تذاكر الدعم الفني.');
      });
    return () => {
      active = false;
    };
  }, []);

  const openTicketModal = async (ticket: AdminSupportTicketRecord) => {
    setSelectedTicket(ticket);
    setReplyMessage('');
    setIsInternalNote(false);
    setAttachment(null);
    setAttachmentError(null);
    setLoadingThread(true);
    setError(null);
    try {
      const detail = await administrationApi.getSupportTicket(ticket.id);
      setThreadMessages(detail.messages ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر تحميل سجل محادثة التذكرة.');
      setThreadMessages([]);
    } finally {
      setLoadingThread(false);
    }
  };

  const handleUpdateTicketStatus = async (ticketId: string, status: 'RESOLVED' | 'CLOSED') => {
    setError(null);
    setNotice(null);
    try {
      await administrationApi.updateSupportTicket(ticketId, { status });
      setNotice('تم تحديث حالة التذكرة بنجاح.');
      reloadTickets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'فشل تحديث حالة التذكرة.');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setAttachmentError(null);
    setAttachment(null);
    if (!file) return;

    if (!ALLOWED_ATTACHMENT_MIMES.includes(file.type as AllowedMime)) {
      setAttachmentError(
        'نوع الملف غير مدعوم. الصيغ المسموحة فقط: PDF / PNG / JPG / WEBP.',
      );
      e.target.value = '';
      return;
    }

    if (file.size > MAX_ATTACHMENT_BYTES) {
      setAttachmentError('حجم المرفق يتجاوز الحد الأقصى المسموح به (5 MB).');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] ?? '' : result;
      if (!base64) {
        setAttachmentError('تعذّر قراءة بيانات المرفق.');
        return;
      }
      setAttachment({
        filename: sanitizeFilename(file.name),
        mimeType: file.type as AllowedMime,
        base64,
      });
    };
    reader.onerror = () => {
      setAttachmentError('حدث خطأ أثناء قراءة الملف.');
    };
    reader.readAsDataURL(file);
  };

  const handleSendReply = () => {
    if (!selectedTicket || replyMessage.trim().length < 2) {
      setError('يرجى كتابة نص الرد (حرفان على الأقل).');
      return;
    }
    setError(null);
    setNotice(null);
    startTransition(async () => {
      try {
        await administrationApi.replySupportTicket(selectedTicket.id, {
          body: replyMessage.trim(),
          isInternalNote,
          ...(attachment ? { attachment } : {}),
        });
        setReplyMessage('');
        setAttachment(null);
        setAttachmentError(null);
        setNotice(
          isInternalNote ? 'تمت إضافة الملاحظة الداخلية.' : 'تم إرسال الرد بنجاح.',
        );
        const detail = await administrationApi.getSupportTicket(selectedTicket.id);
        setThreadMessages(detail.messages ?? []);
        reloadTickets();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'فشل إرسال الرد على التذكرة.');
      }
    });
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <LifeBuoy className="w-6 h-6 text-amber-500" />
            إدارة تذاكر الدعم الفني وتكامل Service Desk
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            متابعة استفسارات العملاء والمحاضرين، الرد الآمن مع مرفقات مفحوصة (حد أقصى 5 MB — PDF / PNG / JPG / WEBP)، ومزامنة التذاكر.
          </p>
        </div>
      </div>

      {error ? (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {error}
        </div>
      ) : null}

      {notice ? (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      <PortalCard className="p-6 space-y-4">
        <PortalTable
          headers={['رقم التذكرة', 'البوابة', 'الموضوع', 'المرسل', 'الأولوية', 'الحالة', 'الإجراءات']}
        >
          {tickets.map((t) => (
            <tr key={t.id} className="border-b border-portal-border hover:bg-portal-card-hover transition-colors">
              <td className="py-3 px-4 font-mono text-xs text-amber-400 font-bold" dir="ltr">
                {t.ticketNumber}
              </td>
              <td className="py-3 px-4 font-mono text-xs text-portal-muted" dir="ltr">
                {t.portalType}
              </td>
              <td className="py-3 px-4 font-medium text-portal-text text-xs max-w-xs truncate">
                {t.subject}
              </td>
              <td className="py-3 px-4 text-xs text-portal-text">
                <div>
                  {t.requester?.id ? (
                    <Link
                      href={`/${locale}/administration/users/${t.requester.id}`}
                      className="font-semibold hover:text-gold-cta hover:underline"
                    >
                      {t.requester.fullName}
                    </Link>
                  ) : (
                    t.requester?.fullName
                  )}
                </div>
                <div className="text-portal-muted font-mono text-[11px]" dir="ltr">
                  {t.requester?.email}
                </div>
              </td>
              <td className="py-3 px-4 font-mono text-xs font-semibold text-portal-text" dir="ltr">
                {t.priority}
              </td>
              <td className="py-3 px-4">
                <StatusBadge status={t.status} />
              </td>
              <td className="py-3 px-4">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void openTicketModal(t);
                    }}
                    className="px-2.5 py-1 text-xs font-semibold rounded bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors flex items-center gap-1"
                  >
                    <MessageSquare className="w-3 h-3" /> عرض والرد
                  </button>
                  {t.status === 'OPEN' || t.status === 'IN_PROGRESS' ? (
                    <button
                      type="button"
                      onClick={() => {
                        void handleUpdateTicketStatus(t.id, 'RESOLVED');
                      }}
                      className="px-2.5 py-1 text-xs font-semibold rounded bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 transition-colors"
                    >
                      إغلاق كـ حل
                    </button>
                  ) : null}
                </div>
              </td>
            </tr>
          ))}
        </PortalTable>
      </PortalCard>

      <PortalModal
        isOpen={Boolean(selectedTicket)}
        onClose={() => setSelectedTicket(null)}
        title={`تفاصيل التذكرة #${selectedTicket?.ticketNumber ?? ''}`}
      >
        {selectedTicket ? (
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-lg bg-portal-card border border-portal-border space-y-1.5">
              <div className="font-bold text-portal-text text-sm">{selectedTicket.subject}</div>
              <div className="text-portal-muted">
                المرسل:{' '}
                {selectedTicket.requester?.id ? (
                  <Link
                    href={`/${locale}/administration/users/${selectedTicket.requester.id}`}
                    className="font-semibold text-portal-text hover:text-gold-cta hover:underline"
                  >
                    {selectedTicket.requester.fullName}
                  </Link>
                ) : (
                  selectedTicket.requester?.fullName
                )}{' '}
                <span dir="ltr" className="font-mono">
                  ({selectedTicket.requester?.email})
                </span>
              </div>
            </div>

            <div className="max-h-52 overflow-y-auto space-y-2 rounded-lg border border-portal-border p-3 bg-portal-elevated">
              {loadingThread ? (
                <p className="text-portal-muted">جاري تحميل المحادثة...</p>
              ) : threadMessages.length === 0 ? (
                <p className="text-portal-muted">لا توجد رسائل مسجلة بعد.</p>
              ) : (
                threadMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-lg border p-2.5 space-y-1 ${
                      msg.isInternalNote
                        ? 'border-amber-500/40 bg-amber-500/10'
                        : 'border-portal-border bg-portal-card'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-portal-muted">
                      <span className="font-semibold text-portal-text">
                        {msg.sender?.fullName ?? msg.senderRoleCode}{' '}
                        {msg.isInternalNote ? '(ملاحظة داخلية)' : ''}
                      </span>
                      <span dir="ltr" className="font-mono">
                        {new Date(msg.createdAt).toLocaleString('en-GB')}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-portal-text">{msg.body}</p>
                    {msg.attachmentStorageKey ? (
                      <div className="inline-flex items-center gap-1 text-[11px] text-gold-cta">
                        <Paperclip className="w-3 h-3" />
                        <span>مرفق محفوظ</span>
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </div>

            <div>
              <label className="block font-medium text-portal-muted mb-1">
                كتابة رد رسمي أو ملاحظة داخلية
              </label>
              <textarea
                rows={4}
                value={replyMessage}
                onChange={(e) => setReplyMessage(e.target.value)}
                className="w-full bg-portal-card border border-portal-border rounded-lg p-3 text-portal-text text-xs focus:outline-none focus:border-amber-500"
                placeholder="اكتب رد فريق الدعم الفني هنا..."
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-portal-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={isInternalNote}
                  onChange={(e) => setIsInternalNote(e.target.checked)}
                  className="accent-gold-cta"
                />
                <span>ملاحظة داخلية (مخفية عن العميل والمحاضر)</span>
              </label>

              <label className="inline-flex items-center gap-1.5 rounded-cta border border-portal-border bg-portal-card px-3 py-1.5 text-[11px] font-semibold text-portal-text hover:border-amber-500 cursor-pointer">
                <Paperclip className="w-3.5 h-3.5 text-amber-400" />
                <span>إرفاق ملف (5 MB max)</span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            {attachment ? (
              <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-300">
                <span dir="ltr" className="font-mono truncate">
                  {attachment.filename} ({attachment.mimeType})
                </span>
                <button
                  type="button"
                  onClick={() => setAttachment(null)}
                  aria-label="إزالة المرفق"
                  className="text-emerald-200 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : null}

            {attachmentError ? (
              <p className="text-[11px] text-red-400">{attachmentError}</p>
            ) : null}

            <div className="flex justify-end gap-3 pt-2">
              <ActionButton variant="secondary" onClick={() => setSelectedTicket(null)}>
                إلغاء
              </ActionButton>
              <ActionButton
                variant="gold"
                disabled={isPending || replyMessage.trim().length < 2}
                onClick={handleSendReply}
              >
                <Send className="w-3.5 h-3.5 ml-1" />
                <span>{isPending ? 'جاري الإرسال...' : 'إرسال الرد'}</span>
              </ActionButton>
            </div>
          </div>
        ) : null}
      </PortalModal>
    </div>
  );
}
