'q-disable-ssr'
'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { administrationApi } from '@/portals/administration/api';
import { ActionButton, StatusBadge, PortalCard, PortalTable, PortalInput, PortalModal } from '@/components/ui/StateBlocks';
import { Award, Search, ShieldAlert, RefreshCw, CheckCircle2 } from 'lucide-react';

export default function AdminCertificatesPage() {
  const [certificates, setCertificates] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [revokeModalOpen, setRevokeModalOpen] = useState(false);
  const [selectedCertId, setSelectedCertId] = useState('');
  const [revokeReason, setRevokeReason] = useState('');
  const [isPending, startTransition] = useTransition();

  const fetchCertificates = () => {
    Promise.resolve([
      {
        id: 'cert-1',
        serialCode: 'INF-2026-CERT-99821',
        student: { fullName: 'يوسف توفيق', academyId: 'INF-2026-0042' },
        course: { titleAr: 'مستوى أساسيات التداول والتحليل الفني', titleEn: 'Trading Foundations Level 1' },
        status: 'ACTIVE',
        issuedAt: new Date(Date.now() - 86400000 * 15).toISOString(),
      },
    ])
      .then((res) => {
        setCertificates(res);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load certificates.');
      });
  };

  useEffect(() => {
    fetchCertificates();
  }, []);

  const handleRevokeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCertId || !revokeReason.trim()) return;
    startTransition(async () => {
      try {
        await administrationApi.revokeCertificate(selectedCertId, revokeReason.trim());
        setRevokeModalOpen(false);
        setSelectedCertId('');
        setRevokeReason('');
        fetchCertificates();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to revoke certificate.');
      }
    });
  };

  const handleReissue = async (certId: string) => {
    try {
      await administrationApi.reissueCertificate(certId);
      fetchCertificates();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reissue certificate.');
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <Award className="w-6 h-6 text-amber-500" />
            إدارة الشهادات الأكاديمية والاعتماد (Certificates Management)
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            البحث بالكود التسلسلي أو اسم الطالب، التحقق من صلاحية الشهادات، إعادة الإصدار، وإلغاء الشهادات مع التدقيق الإلزامي.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {error}
        </div>
      )}

      <PortalCard className="p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex-1">
            <PortalInput
              placeholder="البحث بالكود التسلسلي للشهادة أو رقم الطالب..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <PortalTable
          headers={['الكود التسلسلي', 'الطالب', 'الكورس / البرنامج', 'تاريخ الإصدار', 'الحالة', 'الإجراءات']}
        >
          {certificates.map((cert) => (
            <tr key={cert.id} className="border-b border-portal-border hover:bg-portal-card-hover transition-colors">
              <td className="py-3 px-4 ltr-code text-xs text-amber-400 font-bold">{cert.serialCode}</td>
              <td className="py-3 px-4 font-medium text-portal-text text-xs">
                <div>{cert.student?.fullName}</div>
                <div className="text-portal-muted text-[11px] ltr-code">{cert.student?.academyId}</div>
              </td>
              <td className="py-3 px-4 text-xs text-portal-text">{cert.course?.titleAr}</td>
              <td className="py-3 px-4 ltr-code text-xs text-portal-muted">
                {new Date(cert.issuedAt).toLocaleDateString('en-US')}
              </td>
              <td className="py-3 px-4">
                <StatusBadge status={cert.status} />
              </td>
              <td className="py-3 px-4">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleReissue(cert.id)}
                    className="px-2.5 py-1 text-xs font-semibold rounded bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors flex items-center gap-1"
                  >
                    <RefreshCw className="w-3 h-3" /> إعادة إصدار
                  </button>
                  <button
                    onClick={() => {
                      setSelectedCertId(cert.id);
                      setRevokeModalOpen(true);
                    }}
                    className="px-2.5 py-1 text-xs font-semibold rounded bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors flex items-center gap-1"
                  >
                    <ShieldAlert className="w-3 h-3" /> إلغاء واعتماد
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </PortalTable>
      </PortalCard>

      {/* Revoke Certificate Modal */}
      <PortalModal isOpen={revokeModalOpen} onClose={() => setRevokeModalOpen(false)} title="إلغاء الشهادة الأكاديمية (إجراء تدقيقي)">
        <form onSubmit={handleRevokeSubmit} className="space-y-4">
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
            تحذير: إلغاء الشهادة سيقوم بتسجيل العملية فوراً في سجل التدقيق (AuditLog) وإبطال كود التحقق العام فوراً.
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
            <ActionButton variant="danger" type="submit" disabled={isPending}>
              {isPending ? 'جاري الإلغاء...' : 'تأكيد وإلغاء الشهادة'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>
    </div>
  );
}
