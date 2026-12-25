'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { Eye, Loader2, ShieldCheck } from 'lucide-react';
import { DashboardRoleGuard } from '@/components/dashboard/DashboardGuards';
import { StatusBadge } from '@/components/dashboard/DashboardKit';
import { ListSkeleton, ProblemAlert } from '@/components/ui/StateBlocks';
import { adminDashboardApi } from '@/lib/api/dashboard-services';
import type { CmsSectionRecord, PublishStatusCode, RegulatoryLicenseRecord } from '@/lib/api/dashboard-types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function AdminCmsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [sections, setSections] = useState<CmsSectionRecord[]>([]);
  const [licenses, setLicenses] = useState<RegulatoryLicenseRecord[]>([]);
  const [selectedKey, setSelectedKey] = useState('hero');
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [payloadText, setPayloadText] = useState('{}');
  const [publishStatus, setPublishStatus] = useState<PublishStatusCode>('PUBLISHED');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [secRes, licRes] = await Promise.all([
        adminDashboardApi.listCmsSections().catch(() => [] as CmsSectionRecord[]),
        adminDashboardApi.listRegulatoryLicenses().catch(() => [] as RegulatoryLicenseRecord[]),
      ]);
      const secList = Array.isArray(secRes) ? secRes : [];
      setSections(secList);
      setLicenses(Array.isArray(licRes) ? licRes : []);
      const active = secList.find((s) => s.key === selectedKey) ?? secList[0];
      if (active) {
        setSelectedKey(active.key);
        setTitleAr(active.titleAr);
        setTitleEn(active.titleEn);
        setPayloadText(JSON.stringify(active.payloadJson ?? {}, null, 2));
        setPublishStatus(active.publishStatus);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [selectedKey]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSelectSection = (sec: CmsSectionRecord) => {
    setSelectedKey(sec.key);
    setTitleAr(sec.titleAr);
    setTitleEn(sec.titleEn);
    setPayloadText(JSON.stringify(sec.payloadJson ?? {}, null, 2));
    setPublishStatus(sec.publishStatus);
    setNotice(null);
  };

  const handleSaveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const parsed = JSON.parse(payloadText) as Record<string, unknown>;
      await adminDashboardApi.upsertCmsSection(selectedKey, {
        titleAr: titleAr.trim(),
        titleEn: titleEn.trim(),
        payloadJson: parsed,
        publishStatus,
      });
      setNotice(messages.dashboard.savedSuccess);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveLicense = async (lic: RegulatoryLicenseRecord) => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await adminDashboardApi.upsertRegulatoryLicense(lic.code, {
        sortOrder: lic.sortOrder,
        jurisdictionAr: lic.jurisdictionAr,
        jurisdictionEn: lic.jurisdictionEn,
        entityName: lic.entityName,
        regulatorLabelAr: lic.regulatorLabelAr,
        regulatorLabelEn: lic.regulatorLabelEn,
        licenseNumber: lic.licenseNumber,
        registeredAddress: lic.registeredAddress ?? null,
        isPrimaryFour: lic.isPrimaryFour,
        isActive: lic.isActive,
      });
      setNotice(messages.dashboard.savedSuccess);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const updateLicenseLocal = (code: string, patch: Partial<RegulatoryLicenseRecord>) => {
    setLicenses((prev) => prev.map((l) => (l.code === code ? { ...l, ...patch } : l)));
  };

  return (
    <DashboardRoleGuard
      locale={locale}
      allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR']}
      enforceAdminMfa
    >
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-white">{messages.admin.navCms}</h2>
          <p className="text-xs text-ink-secondary">{messages.admin.cmsSubtitle}</p>
        </div>

        {error ? <ProblemAlert error={error} onRetry={load} /> : null}
        {notice ? (
          <div className="rounded-card border border-emerald-500/40 bg-emerald-950/30 p-3 text-xs text-emerald-300">
            {notice}
          </div>
        ) : null}

        {loading ? (
          <ListSkeleton rows={5} />
        ) : (
          <>
            {/* Section Editor + Live Preview */}
            <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
              <div className="space-y-2">
                {(sections.length > 0
                  ? sections
                  : ([
                      { key: 'hero', titleAr: 'Hero', titleEn: 'Hero', payloadJson: {}, publishStatus: 'PUBLISHED' },
                      { key: 'stats', titleAr: 'الإحصائيات', titleEn: 'Stats', payloadJson: {}, publishStatus: 'PUBLISHED' },
                      { key: 'about', titleAr: 'من نحن', titleEn: 'About', payloadJson: {}, publishStatus: 'PUBLISHED' },
                      { key: 'platforms', titleAr: 'المنصات', titleEn: 'Platforms', payloadJson: {}, publishStatus: 'PUBLISHED' },
                      { key: 'risk_warning', titleAr: 'تحذير المخاطر', titleEn: 'Risk Warning', payloadJson: {}, publishStatus: 'PUBLISHED' },
                    ] as CmsSectionRecord[])
                ).map((sec) => (
                  <button
                    key={sec.key}
                    type="button"
                    onClick={() => handleSelectSection(sec)}
                    className={`w-full rounded-lg border px-3 py-2.5 text-start text-xs font-semibold ${
                      selectedKey === sec.key
                        ? 'border-gold-cta bg-copper-deep/30 text-gold-cta'
                        : 'border-line-dark bg-[#121212] text-ink-secondary hover:text-white'
                    }`}
                  >
                    <span dir="ltr" className="font-mono">
                      {sec.key}
                    </span>
                  </button>
                ))}
              </div>

              <div className="space-y-4">
                <form onSubmit={handleSaveSection} className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span dir="ltr" className="font-mono text-xs font-bold text-copper-amber">
                      {selectedKey}
                    </span>
                    <select
                      value={publishStatus}
                      onChange={(e) => setPublishStatus(e.target.value as PublishStatusCode)}
                      dir="ltr"
                      className="h-8 rounded border border-line-dark bg-black px-2 font-mono text-[11px] text-white"
                    >
                      <option value="DRAFT">DRAFT</option>
                      <option value="REVIEW">REVIEW</option>
                      <option value="PUBLISHED">PUBLISHED</option>
                    </select>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={titleAr}
                      onChange={(e) => setTitleAr(e.target.value)}
                      placeholder={messages.instructor.titleArPlaceholder}
                      className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
                    />
                    <input
                      type="text"
                      required
                      dir="ltr"
                      value={titleEn}
                      onChange={(e) => setTitleEn(e.target.value)}
                      placeholder={messages.instructor.titleEnPlaceholder}
                      className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
                    />
                  </div>
                  <textarea
                    rows={8}
                    dir="ltr"
                    value={payloadText}
                    onChange={(e) => setPayloadText(e.target.value)}
                    className="w-full rounded-lg border border-line-dark bg-black p-3 font-mono text-[11px] text-emerald-300"
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex h-10 items-center gap-2 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    <span>{messages.dashboard.saveChanges}</span>
                  </button>
                </form>

                {/* Live Bilingual Preview Card */}
                <section className="rounded-card border border-copper-core/40 bg-[#0b0b0b] p-5 space-y-2">
                  <div className="flex items-center gap-2 text-xs text-gold-cta">
                    <Eye className="h-4 w-4" />
                    <span>{messages.admin.livePreviewLabel}</span>
                    <StatusBadge status={publishStatus} />
                  </div>
                  <p className="text-lg font-bold text-white">
                    {locale === 'ar' ? titleAr : titleEn}
                  </p>
                </section>
              </div>
            </div>

            {/* Official Regulatory Licenses Editor */}
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-gold-cta" />
                <h3 className="text-sm font-bold text-white">{messages.admin.licensesEditorTitle}</h3>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                {licenses.map((lic) => (
                  <div key={lic.code} className="rounded-card border border-line-dark bg-[#121212] p-4 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span dir="ltr" className="font-mono font-bold text-gold-cta">
                        {lic.code}
                      </span>
                      <StatusBadge status={lic.isActive ? 'ACTIVE' : 'DRAFT'} />
                    </div>
                    <input
                      type="text"
                      dir="ltr"
                      value={lic.licenseNumber}
                      onChange={(e) => updateLicenseLocal(lic.code, { licenseNumber: e.target.value })}
                      className="h-9 w-full rounded border border-line-dark bg-black px-3 font-mono text-white"
                    />
                    <input
                      type="text"
                      value={lic.entityName}
                      onChange={(e) => updateLicenseLocal(lic.code, { entityName: e.target.value })}
                      className="h-9 w-full rounded border border-line-dark bg-black px-3 text-white"
                    />
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveLicense(lic)}
                      className="inline-flex h-8 items-center rounded-cta border border-gold-cta/60 px-3 text-[11px] font-semibold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold"
                    >
                      {messages.dashboard.saveChanges}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </DashboardRoleGuard>
  );
}
