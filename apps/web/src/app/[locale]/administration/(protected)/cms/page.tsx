'use client';

import React, { useCallback, useEffect, useState, useTransition } from 'react';
import { administrationApi } from '@/portals/administration/api';
import type {
  CmsSectionRecord,
  PublishStatusCode,
  RegulatoryLicenseRecord,
} from '@/portals/administration/types';
import {
  ActionButton,
  PortalCard,
  PortalInput,
  PortalModal,
  PortalTable,
  ProblemAlert,
  StatusBadge,
} from '@/components/ui/StateBlocks';
import { formatPublishStatusLabel, formatSafeDate } from '@/lib/i18n/friendly-error';
import {
  CheckCircle2,
  Edit3,
  FileCode2,
  Plus,
  Power,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';

function normalizeLicensePayload(
  lic: RegulatoryLicenseRecord,
  overrides?: Partial<Omit<RegulatoryLicenseRecord, 'id' | 'code'>>,
): Omit<RegulatoryLicenseRecord, 'id' | 'code'> {
  return {
    sortOrder: overrides?.sortOrder ?? lic.sortOrder ?? 0,
    jurisdictionAr: (overrides?.jurisdictionAr ?? lic.jurisdictionAr ?? '').trim(),
    jurisdictionEn: (overrides?.jurisdictionEn ?? lic.jurisdictionEn ?? '').trim(),
    entityName: (overrides?.entityName ?? lic.entityName ?? '').trim(),
    regulatorLabelAr: (overrides?.regulatorLabelAr ?? lic.regulatorLabelAr ?? '').trim(),
    regulatorLabelEn: (overrides?.regulatorLabelEn ?? lic.regulatorLabelEn ?? '').trim(),
    licenseNumber: (overrides?.licenseNumber ?? lic.licenseNumber ?? '').trim(),
    registeredAddress:
      overrides?.registeredAddress !== undefined
        ? overrides.registeredAddress
        : (lic.registeredAddress ?? null),
    isPrimaryFour: overrides?.isPrimaryFour ?? Boolean(lic.isPrimaryFour),
    isActive: overrides?.isActive ?? Boolean(lic.isActive),
  };
}

export default function AdminCmsPage() {
  const [activeTab, setActiveTab] = useState<'sections' | 'licenses'>('sections');
  const [sections, setSections] = useState<CmsSectionRecord[]>([]);
  const [licenses, setLicenses] = useState<RegulatoryLicenseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Section create/edit modal state
  const [sectionModalOpen, setSectionModalOpen] = useState(false);
  const [isNewSection, setIsNewSection] = useState(false);
  const [sectionKey, setSectionKey] = useState('');
  const [sectionTitleAr, setSectionTitleAr] = useState('');
  const [sectionTitleEn, setSectionTitleEn] = useState('');
  const [sectionStatus, setSectionStatus] = useState<PublishStatusCode>('PUBLISHED');
  const [sectionPayloadText, setSectionPayloadText] = useState('{}');
  const [payloadError, setPayloadError] = useState<string | null>(null);

  // License create/edit modal state
  const [licenseModalOpen, setLicenseModalOpen] = useState(false);
  const [isNewLicense, setIsNewLicense] = useState(false);
  const [licCode, setLicCode] = useState('');
  const [licSortOrder, setLicSortOrder] = useState(1);
  const [licJurisdictionAr, setLicJurisdictionAr] = useState('');
  const [licJurisdictionEn, setLicJurisdictionEn] = useState('');
  const [licEntityName, setLicEntityName] = useState('');
  const [licRegulatorAr, setLicRegulatorAr] = useState('');
  const [licRegulatorEn, setLicRegulatorEn] = useState('');
  const [licNumber, setLicNumber] = useState('');
  const [licAddress, setLicAddress] = useState('');
  const [licIsPrimaryFour, setLicIsPrimaryFour] = useState(false);
  const [licIsActive, setLicIsActive] = useState(true);

  const fetchCmsData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sRes, lRes] = await Promise.all([
        administrationApi.listCmsSections(),
        administrationApi.listRegulatoryLicenses(),
      ]);
      setSections(Array.isArray(sRes) ? sRes : []);
      setLicenses(Array.isArray(lRes) ? lRes : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCmsData();
  }, [fetchCmsData]);

  const openNewSectionModal = () => {
    setIsNewSection(true);
    setSectionKey('');
    setSectionTitleAr('');
    setSectionTitleEn('');
    setSectionStatus('DRAFT');
    setSectionPayloadText('{\n  \n}');
    setPayloadError(null);
    setSectionModalOpen(true);
  };

  const openEditSectionModal = (sec: CmsSectionRecord) => {
    setIsNewSection(false);
    setSectionKey(sec.key);
    setSectionTitleAr(sec.titleAr || '');
    setSectionTitleEn(sec.titleEn || '');
    setSectionStatus(sec.publishStatus || 'DRAFT');
    setSectionPayloadText(JSON.stringify(sec.payloadJson ?? {}, null, 2));
    setPayloadError(null);
    setSectionModalOpen(true);
  };

  const handleSaveSection = (e: React.FormEvent) => {
    e.preventDefault();
    setPayloadError(null);
    setError(null);
    setNotice(null);

    const normalizedKey = sectionKey.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    if (!normalizedKey) {
      setPayloadError('يرجى إدخال مفتاح صالح للقسم (أحرف إنجليزية كبيرة وأرقام وشرطة سفلية).');
      return;
    }

    let parsedPayload: Record<string, unknown> = {};
    try {
      const parsed: unknown = JSON.parse(sectionPayloadText || '{}');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setPayloadError('يجب أن يكون محتوى البيانات على شكل كائن JSON صحيح {}.');
        return;
      }
      parsedPayload = parsed as Record<string, unknown>;
    } catch {
      setPayloadError('تنسيق محتوى القسم غير صالح. تأكد من إغلاق الأقواس والفواصل بشكل سليم.');
      return;
    }

    startTransition(async () => {
      try {
        await administrationApi.upsertCmsSection(normalizedKey, {
          titleAr: sectionTitleAr.trim(),
          titleEn: sectionTitleEn.trim(),
          payloadJson: parsedPayload,
          publishStatus: sectionStatus,
        });
        setSectionModalOpen(false);
        setNotice(isNewSection ? 'تم إضافة القسم بنجاح.' : 'تم حفظ تعديلات القسم بنجاح.');
        await fetchCmsData();
      } catch (err) {
        setError(err);
      }
    });
  };

  const handleToggleSectionStatus = (sec: CmsSectionRecord) => {
    setError(null);
    setNotice(null);
    const nextStatus: PublishStatusCode =
      sec.publishStatus === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    startTransition(async () => {
      try {
        await administrationApi.upsertCmsSection(sec.key, {
          titleAr: sec.titleAr,
          titleEn: sec.titleEn,
          payloadJson: sec.payloadJson ?? {},
          publishStatus: nextStatus,
        });
        setNotice(
          nextStatus === 'PUBLISHED'
            ? `تم تفعيل ونشر القسم "${sec.titleAr}".`
            : `تم إيقاف نشر القسم "${sec.titleAr}".`,
        );
        await fetchCmsData();
      } catch (err) {
        setError(err);
      }
    });
  };

  const openNewLicenseModal = () => {
    setIsNewLicense(true);
    setLicCode('');
    setLicSortOrder(licenses.length + 1);
    setLicJurisdictionAr('');
    setLicJurisdictionEn('');
    setLicEntityName('');
    setLicRegulatorAr('');
    setLicRegulatorEn('');
    setLicNumber('');
    setLicAddress('');
    setLicIsPrimaryFour(false);
    setLicIsActive(true);
    setLicenseModalOpen(true);
  };

  const openEditLicenseModal = (lic: RegulatoryLicenseRecord) => {
    setIsNewLicense(false);
    setLicCode(lic.code);
    setLicSortOrder(lic.sortOrder ?? 0);
    setLicJurisdictionAr(lic.jurisdictionAr || '');
    setLicJurisdictionEn(lic.jurisdictionEn || '');
    setLicEntityName(lic.entityName || '');
    setLicRegulatorAr(lic.regulatorLabelAr || '');
    setLicRegulatorEn(lic.regulatorLabelEn || '');
    setLicNumber(lic.licenseNumber || '');
    setLicAddress(lic.registeredAddress || '');
    setLicIsPrimaryFour(Boolean(lic.isPrimaryFour));
    setLicIsActive(Boolean(lic.isActive));
    setLicenseModalOpen(true);
  };

  const handleSaveLicense = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const normalizedCode = licCode.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    if (!normalizedCode) {
      setError('يرجى إدخال رمز صالح للترخيص.');
      return;
    }

    startTransition(async () => {
      try {
        await administrationApi.upsertRegulatoryLicense(normalizedCode, {
          sortOrder: Number.isFinite(Number(licSortOrder)) ? Number(licSortOrder) : 0,
          jurisdictionAr: licJurisdictionAr.trim(),
          jurisdictionEn: licJurisdictionEn.trim(),
          entityName: licEntityName.trim(),
          regulatorLabelAr: licRegulatorAr.trim(),
          regulatorLabelEn: licRegulatorEn.trim(),
          licenseNumber: licNumber.trim(),
          registeredAddress: licAddress.trim() || null,
          isPrimaryFour: licIsPrimaryFour,
          isActive: licIsActive,
        });
        setLicenseModalOpen(false);
        setNotice(isNewLicense ? 'تم إضافة الترخيص بنجاح.' : 'تم تحديث بيانات الترخيص بنجاح.');
        await fetchCmsData();
      } catch (err) {
        setError(err);
      }
    });
  };

  const handleToggleLicenseActive = (lic: RegulatoryLicenseRecord) => {
    setError(null);
    setNotice(null);
    const nextActive = !lic.isActive;
    startTransition(async () => {
      try {
        await administrationApi.upsertRegulatoryLicense(
          lic.code,
          normalizeLicensePayload(lic, { isActive: nextActive }),
        );
        setNotice(
          nextActive
            ? `تم تفعيل الترخيص ${lic.licenseNumber}.`
            : `تم تعطيل الترخيص ${lic.licenseNumber}.`,
        );
        await fetchCmsData();
      } catch (err) {
        setError(err);
      }
    });
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl sm:text-2xl font-bold text-portal-ink">
            <FileCode2 className="h-6 w-6 shrink-0 text-gold-cta" />
            <span>إدارة المحتوى والتراخيص التنظيمية</span>
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-portal-secondary">
            إدارة أقسام الصفحة الرئيسية ثنائية اللغة وبيانات التراخيص الرسمية المعروضة للزوار والطلاب.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ActionButton variant="secondary" onClick={() => void fetchCmsData()} disabled={loading || isPending}>
            <RefreshCw className={`h-3.5 w-3.5 ml-1.5 ${loading ? 'animate-spin' : ''}`} />
            تحديث
          </ActionButton>
          {activeTab === 'sections' ? (
            <ActionButton variant="gold" onClick={openNewSectionModal}>
              <Plus className="h-3.5 w-3.5 ml-1.5" />
              إضافة قسم
            </ActionButton>
          ) : (
            <ActionButton variant="gold" onClick={openNewLicenseModal}>
              <Plus className="h-3.5 w-3.5 ml-1.5" />
              إضافة ترخيص
            </ActionButton>
          )}
        </div>
      </div>

      {error ? <ProblemAlert error={error} onRetry={() => void fetchCmsData()} /> : null}
      {notice ? (
        <div className="flex items-center gap-2 rounded-card border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {/* Tabs */}
      <div className="flex flex-wrap border-b border-portal-border gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('sections')}
          className={`px-4 pb-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'sections'
              ? 'border-gold-cta text-gold-cta'
              : 'border-transparent text-portal-secondary hover:text-portal-ink'
          }`}
        >
          أقسام الموقع ({sections.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('licenses')}
          className={`px-4 pb-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'licenses'
              ? 'border-gold-cta text-gold-cta'
              : 'border-transparent text-portal-secondary hover:text-portal-ink'
          }`}
        >
          التراخيص التنظيمية ({licenses.length})
        </button>
      </div>

      {activeTab === 'sections' ? (
        <PortalCard className="p-4 sm:p-6 space-y-4">
          {loading ? (
            <div className="py-10 text-center text-xs text-portal-muted">جاري تحميل الأقسام...</div>
          ) : sections.length === 0 ? (
            <div className="py-10 text-center text-xs text-portal-muted">
              لا توجد أقسام محتوى مسجلة بعد. يمكنك إضافة قسم جديد من الزر أعلاه.
            </div>
          ) : (
            <>
              <div className="space-y-3 md:hidden">
                {sections.map((sec) => {
                  const isPublished = sec.publishStatus === 'PUBLISHED';
                  return (
                    <div
                      key={sec.key}
                      className="rounded-card border border-portal-border bg-portal-elevated/40 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div dir="ltr" className="font-mono text-[11px] font-bold text-gold-cta text-start">
                            {sec.key}
                          </div>
                          <div className="text-xs font-semibold text-portal-ink mt-0.5">{sec.titleAr}</div>
                          <div dir="ltr" className="text-[11px] text-portal-muted text-start">
                            {sec.titleEn}
                          </div>
                        </div>
                        <StatusBadge
                          status={isPublished ? 'ACTIVE' : 'DRAFT'}
                          label={formatPublishStatusLabel(sec.publishStatus, 'ar')}
                        />
                      </div>
                      <div className="text-[11px] text-portal-secondary">
                        آخر تحديث: {formatSafeDate(sec.updatedAt, 'ar', '—')}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-portal-border/60">
                        <button
                          type="button"
                          onClick={() => openEditSectionModal(sec)}
                          className="inline-flex h-8 items-center gap-1 rounded-cta border border-gold-cta/50 bg-gold-cta/10 px-2.5 text-[11px] font-semibold text-gold-cta"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>تعديل</span>
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleToggleSectionStatus(sec)}
                          className={`inline-flex h-8 items-center gap-1 rounded-cta border px-2.5 text-[11px] font-semibold disabled:opacity-50 ${
                            isPublished
                              ? 'border-portal-border text-portal-secondary'
                              : 'border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
                          }`}
                        >
                          <Power className="h-3.5 w-3.5" />
                          <span>{isPublished ? 'تعطيل' : 'تفعيل'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="hidden md:block">
                <PortalTable
                  headers={['رمز القسم', 'العنوان (عربي / إنجليزي)', 'الحالة', 'آخر تحديث', 'الإجراءات']}
                >
                  {sections.map((sec) => {
                    const isPublished = sec.publishStatus === 'PUBLISHED';
                    return (
                      <tr key={sec.key} className="hover:bg-portal-elevated/50 transition-colors">
                        <td className="px-4 py-3 font-mono text-xs font-bold text-gold-cta whitespace-nowrap">
                          <span dir="ltr">{sec.key}</span>
                        </td>
                        <td className="px-4 py-3 text-xs text-portal-ink min-w-[200px]">
                          <div className="font-semibold">{sec.titleAr}</div>
                          <div dir="ltr" className="text-[11px] text-portal-muted mt-0.5 text-start">
                            {sec.titleEn}
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusBadge
                            status={isPublished ? 'ACTIVE' : 'DRAFT'}
                            label={formatPublishStatusLabel(sec.publishStatus, 'ar')}
                          />
                        </td>
                        <td className="px-4 py-3 text-xs text-portal-secondary whitespace-nowrap">
                          {formatSafeDate(sec.updatedAt, 'ar', '—')}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditSectionModal(sec)}
                              className="inline-flex h-8 items-center gap-1 rounded-cta border border-gold-cta/50 bg-gold-cta/10 px-2.5 text-[11px] font-semibold text-gold-cta hover:bg-gold-cta/20 transition-colors whitespace-nowrap"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>تعديل</span>
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleToggleSectionStatus(sec)}
                              className={`inline-flex h-8 items-center gap-1 rounded-cta border px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                                isPublished
                                  ? 'border-portal-border text-portal-secondary hover:border-copper-glow hover:text-copper-amber'
                                  : 'border-emerald-500/40 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/10'
                              }`}
                            >
                              <Power className="h-3.5 w-3.5" />
                              <span>{isPublished ? 'تعطيل' : 'تفعيل'}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </PortalTable>
              </div>
            </>
          )}
        </PortalCard>
      ) : (
        <PortalCard className="p-4 sm:p-6 space-y-4">
          <div className="flex items-start gap-2.5 rounded-card border border-gold-cta/30 bg-gold-cta/10 p-3.5 text-xs text-portal-ink">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-gold-cta" />
            <span>
              تظهر التراخيص المفعّلة في تذييل المنصة وصفحات الامتثال القانوني وفق المتطلبات التنظيمية الرسمية.
            </span>
          </div>

          {loading ? (
            <div className="py-10 text-center text-xs text-portal-muted">جاري تحميل التراخيص...</div>
          ) : licenses.length === 0 ? (
            <div className="py-10 text-center text-xs text-portal-muted">
              لا توجد تراخيص مسجلة حاليًا.
            </div>
          ) : (
            <>
              <div className="space-y-3 md:hidden">
                {licenses.map((lic) => (
                  <div
                    key={lic.code}
                    className="rounded-card border border-portal-border bg-portal-elevated/40 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-portal-ink">{lic.jurisdictionAr}</div>
                        <div dir="ltr" className="text-[11px] text-portal-secondary text-start">
                          {lic.entityName}
                        </div>
                      </div>
                      <StatusBadge
                        status={lic.isActive ? 'ACTIVE' : 'INACTIVE'}
                        label={lic.isActive ? 'مفعل' : 'غير مفعل'}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-portal-secondary">
                      <div>الهيئة: {lic.regulatorLabelAr}</div>
                      <div>
                        رقم الترخيص:{' '}
                        <span dir="ltr" className="font-mono font-bold text-gold-cta">
                          {lic.licenseNumber}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-portal-border/60">
                      <button
                        type="button"
                        onClick={() => openEditLicenseModal(lic)}
                        className="inline-flex h-8 items-center gap-1 rounded-cta border border-gold-cta/50 bg-gold-cta/10 px-2.5 text-[11px] font-semibold text-gold-cta"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>تعديل</span>
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleToggleLicenseActive(lic)}
                        className={`inline-flex h-8 items-center gap-1 rounded-cta border px-2.5 text-[11px] font-semibold disabled:opacity-50 ${
                          lic.isActive
                            ? 'border-portal-border text-portal-secondary'
                            : 'border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
                        }`}
                      >
                        <Power className="h-3.5 w-3.5" />
                        <span>{lic.isActive ? 'تعطيل' : 'تفعيل'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden md:block">
                <PortalTable
                  headers={[
                    'الولاية / الجهة',
                    'الهيئة التنظيمية',
                    'رقم الترخيص',
                    'الترتيب',
                    'الحالة',
                    'الإجراءات',
                  ]}
                >
                  {licenses.map((lic) => (
                    <tr key={lic.code} className="hover:bg-portal-elevated/50 transition-colors">
                      <td className="px-4 py-3 text-xs min-w-[200px]">
                        <div className="font-bold text-portal-ink">{lic.jurisdictionAr}</div>
                        <div dir="ltr" className="text-[11px] text-portal-muted text-start mt-0.5">
                          {lic.jurisdictionEn}
                        </div>
                        <div dir="ltr" className="text-[11px] text-portal-secondary text-start mt-0.5">
                          {lic.entityName}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs min-w-[160px]">
                        <div className="text-portal-ink">{lic.regulatorLabelAr}</div>
                        <div dir="ltr" className="text-[11px] text-portal-muted text-start mt-0.5">
                          {lic.regulatorLabelEn}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span dir="ltr" className="font-mono text-xs font-bold text-gold-cta">
                          {lic.licenseNumber}
                        </span>
                        {lic.isPrimaryFour ? (
                          <div className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5">
                            رئيسي
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-mono text-xs text-portal-secondary">
                        <span dir="ltr">{lic.sortOrder}</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge
                          status={lic.isActive ? 'ACTIVE' : 'INACTIVE'}
                          label={lic.isActive ? 'مفعل' : 'غير مفعل'}
                        />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditLicenseModal(lic)}
                            className="inline-flex h-8 items-center gap-1 rounded-cta border border-gold-cta/50 bg-gold-cta/10 px-2.5 text-[11px] font-semibold text-gold-cta hover:bg-gold-cta/20 transition-colors whitespace-nowrap"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>تعديل</span>
                          </button>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleToggleLicenseActive(lic)}
                            className={`inline-flex h-8 items-center gap-1 rounded-cta border px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                              lic.isActive
                                ? 'border-portal-border text-portal-secondary hover:border-copper-glow hover:text-copper-amber'
                                : 'border-emerald-500/40 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/10'
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                            <span>{lic.isActive ? 'تعطيل' : 'تفعيل'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </PortalTable>
              </div>
            </>
          )}
        </PortalCard>
      )}

      {/* Create / Edit CMS Section Modal */}
      <PortalModal
        isOpen={sectionModalOpen}
        onClose={() => setSectionModalOpen(false)}
        title={isNewSection ? 'إضافة قسم محتوى جديد' : 'تعديل قسم المحتوى'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveSection} className="space-y-4">
          {payloadError ? (
            <div className="rounded-card border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-500 dark:text-red-300">
              {payloadError}
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                رمز القسم
              </label>
              <PortalInput
                required
                dir="ltr"
                disabled={!isNewSection}
                value={sectionKey}
                onChange={(e) => setSectionKey(e.target.value.toUpperCase())}
                placeholder="HERO_SLIDES"
                className="font-mono disabled:opacity-60"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                حالة النشر
              </label>
              <select
                value={sectionStatus}
                onChange={(e) => setSectionStatus(e.target.value as PublishStatusCode)}
                className="h-[34px] w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              >
                <option value="PUBLISHED">مفعل (منشور)</option>
                <option value="DRAFT">غير مفعل (مسودة)</option>
                <option value="IN_REVIEW">قيد المراجعة</option>
                <option value="ARCHIVED">مؤرشف</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                العنوان (عربي)
              </label>
              <PortalInput
                required
                value={sectionTitleAr}
                onChange={(e) => setSectionTitleAr(e.target.value)}
                placeholder="عنوان القسم بالعربية"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                العنوان (إنجليزي)
              </label>
              <PortalInput
                required
                dir="ltr"
                value={sectionTitleEn}
                onChange={(e) => setSectionTitleEn(e.target.value)}
                placeholder="Section title in English"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-portal-secondary">
              محتوى القسم (JSON)
            </label>
            <textarea
              dir="ltr"
              rows={8}
              value={sectionPayloadText}
              onChange={(e) => setSectionPayloadText(e.target.value)}
              className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <ActionButton variant="secondary" onClick={() => setSectionModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPending}>
              {isPending ? 'جاري الحفظ...' : 'حفظ التعديلات'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>

      {/* Create / Edit Regulatory License Modal */}
      <PortalModal
        isOpen={licenseModalOpen}
        onClose={() => setLicenseModalOpen(false)}
        title={isNewLicense ? 'إضافة ترخيص تنظيمي' : 'تعديل بيانات الترخيص التنظيمي'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveLicense} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                رمز الترخيص
              </label>
              <PortalInput
                required
                dir="ltr"
                disabled={!isNewLicense}
                value={licCode}
                onChange={(e) => setLicCode(e.target.value.toUpperCase())}
                placeholder="FCA_UK"
                className="font-mono disabled:opacity-60"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                رقم الترخيص الرسمي
              </label>
              <PortalInput
                required
                dir="ltr"
                value={licNumber}
                onChange={(e) => setLicNumber(e.target.value)}
                placeholder="FRN 501057"
                className="font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                الترتيب
              </label>
              <PortalInput
                type="number"
                dir="ltr"
                value={licSortOrder}
                onChange={(e) => setLicSortOrder(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                الولاية القضائية (عربي)
              </label>
              <PortalInput
                required
                value={licJurisdictionAr}
                onChange={(e) => setLicJurisdictionAr(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                الولاية القضائية (إنجليزي)
              </label>
              <PortalInput
                required
                dir="ltr"
                value={licJurisdictionEn}
                onChange={(e) => setLicJurisdictionEn(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-portal-secondary">
              الاسم القانوني للشركة (Entity Name)
            </label>
            <PortalInput
              required
              dir="ltr"
              value={licEntityName}
              onChange={(e) => setLicEntityName(e.target.value)}
              placeholder="INFINOX Capital Ltd"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                اسم الهيئة التنظيمية (عربي)
              </label>
              <PortalInput
                required
                value={licRegulatorAr}
                onChange={(e) => setLicRegulatorAr(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                اسم الهيئة التنظيمية (إنجليزي)
              </label>
              <PortalInput
                required
                dir="ltr"
                value={licRegulatorEn}
                onChange={(e) => setLicRegulatorEn(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-portal-secondary">
              العنوان المسجل (اختياري)
            </label>
            <PortalInput
              dir="ltr"
              value={licAddress}
              onChange={(e) => setLicAddress(e.target.value)}
              placeholder="Registered legal address"
            />
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-portal-ink cursor-pointer">
              <input
                type="checkbox"
                checked={licIsActive}
                onChange={(e) => setLicIsActive(e.target.checked)}
                className="h-4 w-4 accent-gold-cta"
              />
              <span>ترخيص مفعل</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-portal-ink cursor-pointer">
              <input
                type="checkbox"
                checked={licIsPrimaryFour}
                onChange={(e) => setLicIsPrimaryFour(e.target.checked)}
                className="h-4 w-4 accent-gold-cta"
              />
              <span>ضمن التراخيص الأربعة الرئيسية</span>
            </label>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <ActionButton variant="secondary" onClick={() => setLicenseModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPending}>
              {isPending ? 'جاري الحفظ...' : 'حفظ الترخيص'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>
    </div>
  );
}
