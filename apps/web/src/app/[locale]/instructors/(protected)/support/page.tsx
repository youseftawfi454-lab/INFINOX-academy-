'q-disable-ssr';
'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { instructorsApi } from '@/portals/instructors/api';
import type { InstructorSupportTicketRecord } from '@/portals/instructors/types';
import {
  ActionButton,
  StatusBadge,
  PortalCard,
  PortalTable,
  PortalInput,
  PortalModal,
} from '@/components/ui/StateBlocks';
import {
  LifeBuoy,
  Plus,
  Send,
  Paperclip,
  CheckCircle2,
  Clock,
  User,
  Headphones,
} from 'lucide-react';
import { useLocale } from '@/lib/i18n/locale-context';

export default function InstructorSupportPage() {
  const { locale } = useLocale();
  const [tickets, setTickets] = useState<InstructorSupportTicketRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // New Ticket Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newCategory, setNewCategory] = useState('TECHNICAL');
  const [newPriority, setNewPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>('MEDIUM');
  const [newMessage, setNewMessage] = useState('');
  const [isPendingCreate, startCreateTransition] = useTransition();

  // Active Ticket Thread
  const [selectedTicket, setSelectedTicket] = useState<InstructorSupportTicketRecord | null>(null);
  const [threadReplyMessage, setThreadReplyMessage] = useState('');
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [attachedFileName, setAttachedFileName] = useState<string | null>(null);
  const [isPendingReply, startReplyTransition] = useTransition();

  const reloadTickets = (activeTicketId?: string) => {
    instructorsApi
      .listMyTickets()
      .then((res) => {
        const list = res || [];
        setTickets(list);
        const targetId = activeTicketId ?? selectedTicket?.id;
        if (targetId) {
          const updated = list.find((t) => t.id === targetId);
          if (updated) setSelectedTicket(updated);
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'فشل تحميل تذاكر الدعم الفني.');
      });
  };

  useEffect(() => {
    let active = true;
    instructorsApi
      .listMyTickets()
      .then((res) => {
        if (!active) return;
        setTickets(res || []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'فشل تحميل تذاكر الدعم الفني.');
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCreateTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubject.trim() || !newMessage.trim()) return;

    startCreateTransition(async () => {
      try {
        await instructorsApi.createSupportTicket({
          subject: newSubject.trim(),
          category: newCategory,
          priority: newPriority,
          message: newMessage.trim(),
        });
        setCreateModalOpen(false);
        setNewSubject('');
        setNewMessage('');
        setSuccessMessage('تم فتح تذكرة الدعم الفني بنجاح وجاري متابعتها مع فريق الإدارة.');
        reloadTickets();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'فشل فتح تذكرة الدعم الفني.');
      }
    });
  };

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !threadReplyMessage.trim()) return;

    startReplyTransition(async () => {
      try {
        await instructorsApi.replySupportTicket(selectedTicket.id, {
          message: threadReplyMessage.trim(),
        });
        setThreadReplyMessage('');
        setAttachedFileName(null);
        setAttachmentError(null);
        setSuccessMessage('تم إرسال ردك إلى فريق الدعم الفني.');
        reloadTickets();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'فشل إرسال الرد على التذكرة.');
      }
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setAttachmentError(null);
    if (!file) {
      setAttachedFileName(null);
      return;
    }

    // Strict client-side file security validation (aligned with backend 5 MiB + Magic Bytes check)
    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
    const maxSizeBytes = 5 * 1024 * 1024; // 5 MiB

    if (!allowedTypes.includes(file.type)) {
      setAttachmentError('نوع الملف غير مدعوم. يُسمح فقط بملفات الصور (PNG, JPG, WEBP) ومستندات PDF.');
      setAttachedFileName(null);
      e.target.value = '';
      return;
    }

    if (file.size > maxSizeBytes) {
      setAttachmentError('حجم الملف يتجاوز الحد الأقصى المسموح به (5 ميجابايت).');
      setAttachedFileName(null);
      e.target.value = '';
      return;
    }

    setAttachedFileName(file.name);
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <LifeBuoy className="w-6 h-6 text-amber-500" />
            الدعم الفني والمساندة الأكاديمية (Instructor Support & Tickets)
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            التواصل المباشر مع إدارة الأكاديمية وفريق الدعم التقني لحل المشاكل الفنية، مراجعة العقود، وتسهيل البث.
          </p>
        </div>
        <ActionButton variant="gold" onClick={() => setCreateModalOpen(true)}>
          <Plus className="w-4 h-4 ml-1" />
          فتح تذكرة دعم جديدة
        </ActionButton>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-xs font-bold text-red-400">
            إغلاق
          </button>
        </div>
      )}

      {successMessage && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {successMessage}
          </span>
          <button onClick={() => setSuccessMessage(null)} className="text-xs font-bold text-emerald-400">
            إغلاق
          </button>
        </div>
      )}

      {/* Tickets List */}
      <PortalCard className="p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-portal-border pb-3">
          <h2 className="text-lg font-bold text-portal-text flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-500" />
            سجل تذاكر الدعم الفني الخاصة بك
          </h2>
          <span className="text-xs text-portal-muted">
            إجمالي التذاكر: <strong className="text-portal-text ltr-code">{tickets.length}</strong>
          </span>
        </div>

        {tickets.length === 0 ? (
          <div className="py-12 text-center text-portal-muted">
            <LifeBuoy className="w-8 h-8 text-amber-500 mx-auto mb-2 opacity-50" />
            <p className="text-sm font-semibold text-portal-text">لا توجد لديك تذاكر دعم مفتوحة حالياً.</p>
            <p className="text-xs mt-1">إذا واجهتك أي صعوبة تقنية أو استفسار إداري يمكنك فتح تذكرة جديدة وسنرد سريعاً.</p>
            <div className="mt-4">
              <ActionButton variant="gold" onClick={() => setCreateModalOpen(true)}>
                <Plus className="w-4 h-4 ml-1" /> فتح أول تذكرة
              </ActionButton>
            </div>
          </div>
        ) : (
          <PortalTable
            headers={[
              'رقم التذكرة',
              'موضوع التذكرة',
              'التصنيف',
              'الأولوية',
              'الحالة',
              'تاريخ الإنشاء',
              'الإجراء',
            ]}
          >
            {tickets.map((t) => (
              <tr
                key={t.id}
                className="border-b border-portal-border hover:bg-portal-card-hover transition-colors"
              >
                <td className="py-3 px-4 font-bold text-amber-400 text-xs ltr-code">
                  #{t.ticketNumber}
                </td>
                <td className="py-3 px-4 text-xs font-semibold text-portal-text">
                  {t.subject}
                </td>
                <td className="py-3 px-4 text-xs text-portal-muted">
                  {t.category === 'TECHNICAL'
                    ? 'مشكلة تقنية'
                    : t.category === 'LIVE_STREAMING'
                      ? 'بث مباشر'
                      : t.category === 'CONTRACT_BILLING'
                        ? 'عقود ومستحقات'
                        : 'محتوى ومناهج'}
                </td>
                <td className="py-3 px-4 text-xs">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      t.priority === 'URGENT'
                        ? 'bg-red-500/15 text-red-400'
                        : t.priority === 'HIGH'
                          ? 'bg-amber-500/15 text-amber-400'
                          : 'bg-portal-elevated text-portal-muted'
                    }`}
                  >
                    {t.priority}
                  </span>
                </td>
                <td className="py-3 px-4">
                  <StatusBadge status={t.status} />
                </td>
                <td className="py-3 px-4 text-xs text-portal-muted ltr-code">
                  {new Date(t.createdAt).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </td>
                <td className="py-3 px-4">
                  <button
                    onClick={() => setSelectedTicket(t)}
                    className="px-3 py-1 text-xs font-semibold rounded bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors"
                  >
                    عرض المحادثة ({t.messages?.length || 0})
                  </button>
                </td>
              </tr>
            ))}
          </PortalTable>
        )}
      </PortalCard>

      {/* Ticket Conversation Thread Modal */}
      <PortalModal
        isOpen={Boolean(selectedTicket)}
        onClose={() => setSelectedTicket(null)}
        title={`محادثة التذكرة #${selectedTicket?.ticketNumber || ''} — ${selectedTicket?.subject || ''}`}
      >
        {selectedTicket && (
          <div className="space-y-4">
            <div className="flex items-center justify-between p-2.5 rounded-lg bg-portal-card border border-portal-border text-xs">
              <span className="text-portal-muted">
                الحالة: <StatusBadge status={selectedTicket.status} />
              </span>
              <span className="text-portal-muted ltr-code font-bold">
                الأولوية: {selectedTicket.priority}
              </span>
            </div>

            {/* Messages Stream */}
            <div className="space-y-3 max-h-80 overflow-y-auto p-2">
              {(!selectedTicket.messages || selectedTicket.messages.length === 0) ? (
                <p className="text-xs text-portal-muted italic text-center py-4">
                  لا توجد رسائل سابقة في هذه التذكرة.
                </p>
              ) : (
                selectedTicket.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                      m.isStaff
                        ? 'bg-amber-500/10 border-amber-500/30 text-portal-text mr-4'
                        : 'bg-portal-card border-portal-border text-portal-text ml-4'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold flex items-center gap-1">
                        {m.isStaff ? (
                          <>
                            <Headphones className="w-3.5 h-3.5 text-amber-400" />
                            فريق دعم الأكاديمية ({m.senderName})
                          </>
                        ) : (
                          <>
                            <User className="w-3.5 h-3.5 text-portal-muted" />
                            {m.senderName} (أنت)
                          </>
                        )}
                      </span>
                      <span className="text-portal-muted ltr-code">
                        {new Date(m.createdAt).toLocaleTimeString('en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <p className="leading-relaxed pt-1">{m.message}</p>

                    {m.attachmentFileName && (
                      <div className="pt-1.5 flex items-center gap-1.5 text-amber-400 text-[11px] font-semibold">
                        <Paperclip className="w-3.5 h-3.5" />
                        <span>مرفق آمن: {m.attachmentFileName}</span>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Reply Form */}
            {selectedTicket.status !== 'CLOSED' ? (
              <form onSubmit={handleSendReply} className="space-y-3 border-t border-portal-border pt-3">
                {attachmentError && (
                  <div className="p-2 rounded bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
                    {attachmentError}
                  </div>
                )}

                <div>
                  <textarea
                    rows={3}
                    required
                    value={threadReplyMessage}
                    onChange={(e) => setThreadReplyMessage(e.target.value)}
                    placeholder="اكتب ردك ومتابعتك هنا..."
                    className="w-full resize-none rounded-lg border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none leading-relaxed"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-portal-border hover:border-amber-500 text-portal-muted transition-colors">
                      <Paperclip className="w-3.5 h-3.5" />
                      <span>{attachedFileName ? attachedFileName : 'إرفاق ملف آمن (PDF / صورة)'}</span>
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp,.pdf"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="flex items-center gap-2">
                    <ActionButton variant="secondary" onClick={() => setSelectedTicket(null)}>
                      إغلاق
                    </ActionButton>
                    <ActionButton variant="gold" type="submit" disabled={isPendingReply}>
                      <Send className="w-3.5 h-3.5 ml-1" />
                      {isPendingReply ? 'جاري الإرسال...' : 'إرسال الرد'}
                    </ActionButton>
                  </div>
                </div>
              </form>
            ) : (
              <div className="p-3 text-center text-xs text-portal-muted bg-portal-card border border-portal-border rounded-lg">
                هذه التذكرة مغلقة حالياً. إذا كانت لديك استفسارات جديدة يرجى فتح تذكرة جديدة.
              </div>
            )}
          </div>
        )}
      </PortalModal>

      {/* New Ticket Modal */}
      <PortalModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="فتح تذكرة دعم فني جديدة"
      >
        <form onSubmit={handleCreateTicket} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">
              موضوع التذكرة
            </label>
            <PortalInput
              required
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="مثال: استفسار حول إعدادات البث المباشر بتقنية RTMP"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                تصنيف المشكلة
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              >
                <option value="TECHNICAL">مشاكل تقنية وتوافقية</option>
                <option value="LIVE_STREAMING">غرف التداول والبث المباشر</option>
                <option value="CONTENT">مراجعة واعتماد المناهج والكورسات</option>
                <option value="CONTRACT_BILLING">عقود المحاضرين والعمولات</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                درجة الأولوية
              </label>
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as any)}
                className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              >
                <option value="LOW">عادية (Low)</option>
                <option value="MEDIUM">متوسطة (Medium)</option>
                <option value="HIGH">عالية (High)</option>
                <option value="URGENT">عاجلة جداً (Urgent)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">
              تفاصيل الرسالة والاستفسار
            </label>
            <textarea
              rows={4}
              required
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder="يرجى كتابة التفاصيل والخطوات بدقة..."
              className="w-full resize-none rounded-lg border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none leading-relaxed"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <ActionButton variant="secondary" onClick={() => setCreateModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPendingCreate}>
              {isPendingCreate ? 'جاري فتح التذكرة...' : 'تأكيد وفتح التذكرة'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>
    </div>
  );
}
