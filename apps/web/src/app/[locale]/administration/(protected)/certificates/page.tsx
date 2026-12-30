'use client';

import React, { useState, useTransition } from 'react';
import { administrationApi } from '@/portals/administration/api';
import {
  ActionButton,
  EmptyState,
  PortalCard,
  PortalInput,
  PortalModal,
  PortalTable,
  ProblemAlert,
  StatusBadge,
} from '@/components/ui/StateBlocks';
import { Award, RefreshCw, Search, ShieldAlert } from 'lucide-react';

interface VerifiedCertificateRow {
  serialCode: string;
  status: 'VALID' | 'REVOKED';
  holderName: string;
  displayMode: string;
  courseTitleAr: string;
  courseTitleEn: string;
  issuedAt: string;
  revokedAt: string | null;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function AdminCertificatesPage() {
  const [certificates, setCertificates] = useState<VerifiedCertificateRow[]>([]);
  const [searchCode, setSearchCode] = useState('');
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [actionCertId, setActionCertId] = useState('');
  const [revokeModalOpen, setRevokeModalOpen] = useState(false);
  const [revokeReason, setRevokeReason] = useState('');
  const [isPending, startTransition] = useTransition();

  const handleVerifySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = searchCode.trim().toUpperCase();
    if (!cleaned) return;

    setError(null);
    setStatusMessage(null);
    setSearching(true);
    try {
      const verified = await administrationApi.verifyCertificateByCode(cleaned);
      setCertificates((prev) => [
        verified,
        ...prev.filter((item) => item.serialCode !== verified.serialCode),
      ]);
    } catch (err) {
      setError(err);
    } finally {
      setSearching(false);
    }
  };

  const handleRevokeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = actionCertId.trim();
    if (!UUID_REGEX.test(targetId) || !revokeReason.trim()) return;

    setError(null);
    setStatusMessage(null);
    startTransition(async () => {
      try {
        await administrationApi.revokeCertificate(targetId, revokeReason.trim());
        setRevokeModalOpen(false);
        setRevokeReason('');
        setStatusMessage('تم إلغاء الشهادة وتسجيل الإجراء في سجل التدقيق.');
        if (searchCode.trim()) {
          const refreshed = await administrationApi
            .verifyCertificateByCode(searchCode.trim())
            .catch(() => null);
          if (refreshed) {
            setCertificates((prev) => [
              refreshed,
              ...prev.filter((item) => item.serialCode !== refreshed.serialCode),
            ]);
          }
        }
      } catch (err) {
        setError(err);
      }
    });
  };

  const handleReissueById = () => {
    const targetId = actionCertId.trim();
    if (!UUID_REGEX.test(targetId)) {
      setError(new Error('يرجى إدخال معرّف الشهادة (UUID) أولاً لإعادة الإصدار.'));
      return;
    }

    setError(null);
    setStatusMessage(null);
    startTransition(async () => {
      try {
        await administrationApi.reissueCertificate(targetId);
        setStatusMessage('تمت إعادة إصدار ملف PDF للشهادة بنجاح.');
      } catch (err) {
        setError(err);
      }
    });
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-ink flex items-center gap-2">
            <Award className="w-6 h-6 text-amber-500" />
            إدارة الشهادات الأكاديمية والاعتماد (Certificates Management)
          </h1>
          <p className="text-sm text-portal-secondary mt-1">
            التحقق المباشر من الشهادات بالكود التسلسلي، وإعادة الإصدار أو الإلغاء التدقيقي عبر معرّف الشهادة.
          </p>
        </div>
      </div>

      {error ? <ProblemAlert error={error} /> : null}

      {statusMessage ? (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-medium">
          {statusMessage}
        </div>
      ) : null}

      <PortalCard className="p-6 space-y-5">
        <form onSubmit={handleVerifySearch} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="flex-1">
            <PortalInput
              dir="ltr"
              placeholder="INF-2026-CERT-..."
              value={searchCode}
              onChange={(e) => setSearchCode(e.target.value)}
            />
          </div>
          <ActionButton variant="gold" type="submit" disabled={searching || !searchCode.trim()}>
            <Search className="w-3.5 h-3.5 me-1.5" />
            {searching ? 'جاري التحقق...' : 'تحقق بالكود التسلسلي'}
          </ActionButton>
        </form>

        {certificates.length === 0 ? (
          <EmptyState
            title="لا توجد شهادات محمّلة"
            description="أدخل الكود التسلسلي للشهادة للتحقق من حالتها الفعلية عبر الخادم (لا تتوفر قائمة سجل إداري مجمّعة في الخادم حالياً)."
          />
        ) : (
          <PortalTable
            headers={['الكود التسلسلي', 'صاحب الشهادة', 'الكورس / البرنامج', 'تاريخ الإصدار', 'الحالة']}
          >
            {certificates.map((cert) => (
              <tr key={cert.serialCode} className="border-b border-portal-border hover:bg-portal-elevated/60 transition-colors">
                <td dir="ltr" className="py-3 px-4 font-mono text-xs text-amber-400 font-bold">
                  {cert.serialCode}
                </td>
                <td className="py-3 px-4 font-medium text-portal-ink text-xs">
                  {cert.holderName}
                </td>
                <td className="py-3 px-4 text-xs text-portal-ink">
                  {cert.courseTitleAr || cert.courseTitleEn}
                </td>
                <td dir="ltr" className="py-3 px-4 font-mono text-xs text-portal-muted">
                  {new Date(cert.issuedAt).toLocaleDateString('en-US')}
                </td>
                <td className="py-3 px-4">
                  <StatusBadge status={cert.status} />
                </td>
              </tr>
            ))}
          </PortalTable>
        )}
      </PortalCard>

      <PortalCard className="p-6 space-y-4">
        <h2 className="text-sm font-bold text-portal-ink">إجراءات الاعتماد والإلغاء عبر معرّف الشهادة (UUID)</h2>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <PortalInput
              dir="ltr"
              placeholder="Certificate UUID (xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx)"
              value={actionCertId}
              onChange={(e) => setActionCertId(e.target.value)}
            />
          </div>
          <ActionButton
            variant="secondary"
            onClick={handleReissueById}
            disabled={isPending || !UUID_REGEX.test(actionCertId.trim())}
          >
            <RefreshCw className="w-3.5 h-3.5 me-1.5" />
            إعادة إصدار PDF
          </ActionButton>
          <ActionButton
            variant="danger"
            onClick={() => setRevokeModalOpen(true)}
            disabled={isPending || !UUID_REGEX.test(actionCertId.trim())}
          >
            <ShieldAlert className="w-3.5 h-3.5 me-1.5" />
            إلغاء الشهادة
          </ActionButton>
        </div>
      </PortalCard>

      <PortalModal
        isOpen={revokeModalOpen}
        onClose={() => setRevokeModalOpen(false)}
        title="إلغاء الشهادة الأكاديمية (إجراء تدقيقي)"
      >
        <form onSubmit={handleRevokeSubmit} className="space-y-4">
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
            تحذير: إلغاء الشهادة سيقوم بتسجيل العملية فوراً في سجل التدقيق وإبطال كود التحقق العام.
          </div>
          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">سبب الإلغاء الإلزامي</label>
            <PortalInput
              required
              placeholder="مثال: اكتشاف مخالفة لشروط النزاهة الأكاديمية في الاختبار النهائي"
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <ActionButton variant="secondary" onClick={() => setRevokeModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="danger" type="submit" disabled={isPending || !revokeReason.trim()}>
              {isPending ? 'جاري الإلغاء...' : 'تأكيد وإلغاء الشهادة'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>
    </div>
  );
}
