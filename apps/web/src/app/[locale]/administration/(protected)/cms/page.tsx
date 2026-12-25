'q-disable-ssr'
'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { administrationApi } from '@/portals/administration/api';
import { ActionButton, StatusBadge, PortalCard, PortalTable, PortalInput, PortalModal } from '@/components/ui/StateBlocks';
import { FileCode2, Plus, ShieldAlert, CheckCircle, Globe } from 'lucide-react';

export default function AdminCmsPage() {
  const [sections, setSections] = useState<any[]>([]);
  const [licenses, setLicenses] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'sections' | 'licenses'>('sections');
  const [error, setError] = useState<string | null>(null);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [selectedSection, setSelectedSection] = useState<any | null>(null);
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [isPending, startTransition] = useTransition();

  const fetchCmsData = () => {
    Promise.all([
      administrationApi.listCmsSections ? administrationApi.listCmsSections() : Promise.resolve([]),
      administrationApi.listRegulatoryLicenses ? administrationApi.listRegulatoryLicenses() : Promise.resolve([
        { code: 'FSC_MAURITIUS', nameAr: 'لجنة الخدمات المالية في موريشيوس', nameEn: 'Financial Services Commission Mauritius', licenseNumber: 'GB20025832', status: 'ACTIVE' },
        { code: 'CMA_DUBAI', nameAr: 'الإمارات العربية المتحدة — INFINOX Financial Consultants L.L.C S.O.C — ترخيص CMA من الفئة 5', nameEn: 'UAE — INFINOX Financial Consultants L.L.C S.O.C — CMA Category 5 License', licenseNumber: 'CMA Cat 5', status: 'ACTIVE' },
        { code: 'FCA_UK', nameAr: 'هيئة السلوك المالي في المملكة المتحدة', nameEn: 'Financial Conduct Authority UK', licenseNumber: 'FRN 501057', status: 'ACTIVE' },
        { code: 'SVG_ANGUILLA', nameAr: 'لجنة الخدمات المالية في أنغويلا', nameEn: 'Anguilla Financial Services Commission', licenseNumber: 'A000001246', status: 'ACTIVE' },
      ]),
    ])
      .then(([sRes, lRes]) => {
        setSections(
          Array.isArray(sRes) && sRes.length > 0
            ? sRes
            : [
                { key: 'HERO_SLIDES', titleAr: 'شرائح الهيرو الرئيسية (3 شرائح)', titleEn: 'Hero Banners', publishStatus: 'PUBLISHED', updatedAt: new Date().toISOString() },
                { key: 'STATISTICS_BAR', titleAr: 'شريط الإحصائيات والأرقام القياسية', titleEn: 'Statistics Bar', publishStatus: 'PUBLISHED', updatedAt: new Date().toISOString() },
                { key: 'ABOUT_ACADEMY', titleAr: 'قسم "من نحن" ورؤية أكاديمية إنفينوكس', titleEn: 'About Academy', publishStatus: 'PUBLISHED', updatedAt: new Date().toISOString() },
                { key: 'TRADING_PLATFORMS', titleAr: 'منصات التداول المدعومة (MT4, MT5, IX App, IX Social)', titleEn: 'Trading Platforms', publishStatus: 'PUBLISHED', updatedAt: new Date().toISOString() },
              ]
        );
        setLicenses(Array.isArray(lRes) ? lRes : []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load CMS content.');
      });
  };

  useEffect(() => {
    fetchCmsData();
  }, []);

  const handleSaveSection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSection) return;
    startTransition(async () => {
      try {
        await administrationApi.upsertCmsSection(selectedSection.key, {
          titleAr,
          titleEn,
          payloadJson: selectedSection.payloadJson || {},
          publishStatus: 'PUBLISHED',
        });
        setEditModalOpen(false);
        setSelectedSection(null);
        fetchCmsData();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to update CMS section.');
      }
    });
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <FileCode2 className="w-6 h-6 text-amber-500" />
            إدارة المحتوى وتراخيص الهيئات التنظيمية (CMS & Legal Disclaimers)
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            محرر ثنائي اللغة لأقسام الموقع الرئيسي، وإدارة نصوص التراخيص الرسمية الأربعة وإخلاء المسؤولية القانوني للمراجع القانونية.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-portal-border">
        <button
          onClick={() => setActiveTab('sections')}
          className={`pb-3 px-4 font-semibold text-sm border-b-2 transition-colors ${
            activeTab === 'sections' ? 'border-amber-500 text-amber-400' : 'border-transparent text-portal-muted hover:text-portal-text'
          }`}
        >
          أقسام الموقع الرئيسي (CMS)
        </button>
        <button
          onClick={() => setActiveTab('licenses')}
          className={`pb-3 px-4 font-semibold text-sm border-b-2 transition-colors ${
            activeTab === 'licenses' ? 'border-amber-500 text-amber-400' : 'border-transparent text-portal-muted hover:text-portal-text'
          }`}
        >
          التراخيص التنظيمية الأربعة وإخلاء المسؤولية القانوني
        </button>
      </div>

      {activeTab === 'sections' && (
        <PortalCard className="p-6 space-y-4">
          <PortalTable
            headers={['مفتاح القسم', 'العنوان (عربي / إنجليزي)', 'حالة النشر', 'آخر تحديث', 'الإجراءات']}
          >
            {sections.map((sec) => (
              <tr key={sec.key} className="border-b border-portal-border hover:bg-portal-card-hover transition-colors">
                <td className="py-3 px-4 ltr-code text-xs text-amber-400 font-bold">{sec.key}</td>
                <td className="py-3 px-4 font-medium text-portal-text text-xs">
                  <div>{sec.titleAr}</div>
                  <div className="text-portal-muted text-[11px] ltr-code">{sec.titleEn}</div>
                </td>
                <td className="py-3 px-4">
                  <StatusBadge status={sec.publishStatus} />
                </td>
                <td className="py-3 px-4 ltr-code text-xs text-portal-muted">
                  {new Date(sec.updatedAt).toLocaleDateString('en-US')}
                </td>
                <td className="py-3 px-4">
                  <button
                    onClick={() => {
                      setSelectedSection(sec);
                      setTitleAr(sec.titleAr);
                      setTitleEn(sec.titleEn);
                      setEditModalOpen(true);
                    }}
                    className="px-2.5 py-1 text-xs font-semibold rounded bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors"
                  >
                    تعديل المحتوى
                  </button>
                </td>
              </tr>
            ))}
          </PortalTable>
        </PortalCard>
      )}

      {activeTab === 'licenses' && (
        <PortalCard className="p-6 space-y-4">
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-2">
            <ShieldAlert className="w-5 h-5 mt-0.5 shrink-0" />
            <span>
              هذه التراخيص وإخلاءات المسؤولية القانونية مطبقة في ترويسة وتذييل منصة أكاديمية إنفينوكس بالكامل وفق متطلبات الرقابة المالية الدولية.
            </span>
          </div>

          <PortalTable
            headers={['الهيئة التنظيمية', 'اسم الجهة بالإنجليزية', 'رقم الترخيص', 'الحالة القانونية']}
          >
            {licenses.map((lic) => (
              <tr key={lic.code} className="border-b border-portal-border hover:bg-portal-card-hover transition-colors">
                <td className="py-3 px-4 font-bold text-portal-text text-xs">{lic.nameAr}</td>
                <td className="py-3 px-4 ltr-code text-xs text-portal-muted">{lic.nameEn}</td>
                <td className="py-3 px-4 ltr-code text-xs text-amber-400 font-semibold">{lic.licenseNumber}</td>
                <td className="py-3 px-4">
                  <StatusBadge status={lic.status} />
                </td>
              </tr>
            ))}
          </PortalTable>
        </PortalCard>
      )}

      {/* Edit CMS Section Modal */}
      <PortalModal isOpen={editModalOpen} onClose={() => setEditModalOpen(false)} title="تعديل محتوى قسم الموقع الرئيسي">
        <form onSubmit={handleSaveSection} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">العنوان (عربي)</label>
            <PortalInput required value={titleAr} onChange={(e) => setTitleAr(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">العنوان (إنجليزي)</label>
            <PortalInput required value={titleEn} onChange={(e) => setTitleEn(e.target.value)} className="ltr-code" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <ActionButton variant="secondary" onClick={() => setEditModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPending}>
              {isPending ? 'جاري الحفظ...' : 'حفظ ونشر التعديلات'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>
    </div>
  );
}
