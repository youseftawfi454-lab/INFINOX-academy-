'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Award, Download, ExternalLink, Search, Users } from 'lucide-react';
import {
  CertificateBadgeReveal,
  CertificateBadgeStaggerGroup,
} from '@/components/certificates/CertificateBadgeReveal';
import { downloadCsv } from '@/lib/security/csv-export';
import type { SupportedLocale } from '@/lib/i18n/locale-context';
import type {
  Instructor360CertificateRecord,
  Instructor360CertificatesByStudentRow,
} from '@/portals/administration/types';
import { StatusBadge } from '@/portals/shared/PortalLayoutPrimitives';

export function InstructorCertificatesSection({
  instructorName,
  totalIssued,
  certifiedStudentsCount,
  certificatesByStudent,
  certificates,
  locale,
  isAdminView = false,
  onDownloadCertificate,
}: {
  instructorName: string;
  totalIssued: number;
  certifiedStudentsCount: number;
  certificatesByStudent: Instructor360CertificatesByStudentRow[];
  certificates: Instructor360CertificateRecord[];
  locale: SupportedLocale;
  isAdminView?: boolean;
  onDownloadCertificate?: (certificateId: string) => void;
}) {
  const isAr = locale === 'ar';
  const [mode, setMode] = useState<'by_student' | 'records'>('by_student');
  const [search, setSearch] = useState('');

  const q = search.trim().toLowerCase();

  const filteredByStudent = useMemo(() => {
    if (!q) return certificatesByStudent;
    return certificatesByStudent.filter(
      (row) =>
        row.studentName.toLowerCase().includes(q) ||
        row.studentCode.toLowerCase().includes(q) ||
        row.courseTitlesAr.some((t) => t.toLowerCase().includes(q)) ||
        row.courseTitlesEn.some((t) => t.toLowerCase().includes(q)),
    );
  }, [certificatesByStudent, q]);

  const filteredRecords = useMemo(() => {
    if (!q) return certificates;
    return certificates.filter(
      (row) =>
        row.studentName.toLowerCase().includes(q) ||
        row.studentCode.toLowerCase().includes(q) ||
        row.serialCode.toLowerCase().includes(q) ||
        row.courseTitleAr.toLowerCase().includes(q) ||
        row.courseTitleEn.toLowerCase().includes(q),
    );
  }, [certificates, q]);

  const handleExportByStudentCsv = () => {
    const safePrefix = instructorName.replace(/[^a-zA-Z0-9_-]/g, '_') || 'instructor';
    downloadCsv(
      `${safePrefix}_certificates_by_student`,
      isAr
        ? ['الطالب', 'كود الطالب', 'عدد الشهادات الممنوحة', 'الكورسات', 'تاريخ آخر شهادة']
        : ['Student', 'Student Code', 'Certificates Issued', 'Courses', 'Latest Issued At'],
      filteredByStudent.map((row) => [
        row.studentName,
        row.studentCode,
        row.certificatesCount,
        (isAr ? row.courseTitlesAr : row.courseTitlesEn).join(' | '),
        row.latestIssuedAt.slice(0, 10),
      ]),
    );
  };

  const handleExportRecordsCsv = () => {
    const safePrefix = instructorName.replace(/[^a-zA-Z0-9_-]/g, '_') || 'instructor';
    downloadCsv(
      `${safePrefix}_certificates_records`,
      isAr
        ? ['رقم الشهادة', 'الطالب', 'كود الطالب', 'الكورس', 'تاريخ الإصدار', 'الحالة']
        : ['Serial Code', 'Student', 'Student Code', 'Course', 'Issued At', 'Status'],
      filteredRecords.map((row) => [
        row.serialCode,
        row.studentName,
        row.studentCode,
        isAr ? row.courseTitleAr : row.courseTitleEn,
        row.issuedAt.slice(0, 10),
        row.revokedAt ? 'REVOKED' : 'VALID',
      ]),
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <CertificateBadgeStaggerGroup
          className="flex flex-wrap items-center gap-2 text-xs"
          staggerStep={0.07}
          delayChildren={0.04}
        >
          <CertificateBadgeReveal
            index={0}
            inGroup
            sheen
            glow
            className="inline-flex items-center gap-1.5 rounded-cta border border-gold-cta/40 bg-gold-cta/10 px-3 py-1.5 font-bold text-gold-cta"
          >
            <Award className="h-3.5 w-3.5 shrink-0" />
            <span>
              {isAr
                ? `إجمالي الشهادات الممنوحة: ${totalIssued}`
                : `Total issued: ${totalIssued}`}
            </span>
          </CertificateBadgeReveal>
          <CertificateBadgeReveal
            index={1}
            inGroup
            className="inline-flex items-center gap-1.5 rounded-cta border border-portal-border bg-portal-elevated px-3 py-1.5 font-semibold text-portal-ink"
          >
            <Users className="h-3.5 w-3.5 text-copper-core shrink-0" />
            <span>
              {isAr
                ? `لعدد ${certifiedStudentsCount} طالب`
                : `Awarded to ${certifiedStudentsCount} students`}
            </span>
          </CertificateBadgeReveal>
        </CertificateBadgeStaggerGroup>

        <div className="inline-flex rounded-cta border border-portal-border bg-portal-elevated p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode('by_student')}
            className={`h-8 rounded px-3 font-semibold transition-colors ${
              mode === 'by_student'
                ? 'bg-gold-cta text-ink-onGold'
                : 'text-portal-secondary hover:text-portal-ink'
            }`}
          >
            {isAr ? 'حسب الطالب (ملخص)' : 'By Student'}
          </button>
          <button
            type="button"
            onClick={() => setMode('records')}
            className={`h-8 rounded px-3 font-semibold transition-colors ${
              mode === 'records'
                ? 'bg-gold-cta text-ink-onGold'
                : 'text-portal-secondary hover:text-portal-ink'
            }`}
          >
            {isAr ? 'سجل الشهادات الفردية' : 'All Records'}
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto h-3.5 w-3.5 text-portal-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isAr ? 'ابحث باسم الطالب أو الكود أو الكورس...' : 'Search by student, code, or course...'
            }
            className="h-9 w-full rounded-cta border border-portal-border bg-portal-input ps-9 pe-3 text-xs text-portal-ink placeholder:text-portal-muted focus:border-gold-cta focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={mode === 'by_student' ? handleExportByStudentCsv : handleExportRecordsCsv}
          disabled={mode === 'by_student' ? filteredByStudent.length === 0 : filteredRecords.length === 0}
          className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-portal-border bg-portal-card px-3 text-xs font-semibold text-portal-ink hover:border-gold-cta disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{isAr ? 'تصدير CSV' : 'Export CSV'}</span>
        </button>
      </div>

      {mode === 'by_student' ? (
        filteredByStudent.length === 0 ? (
          <p className="rounded-card border border-portal-border bg-portal-card py-10 text-center text-xs text-portal-muted">
            {isAr ? 'لم تُمنَح شهادات بعد' : 'No certificates awarded yet'}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-card border border-portal-border bg-portal-card">
            <table className="w-full text-xs">
              <thead className="border-b border-portal-border bg-portal-elevated text-portal-muted">
                <tr>
                  <th className="px-4 py-3 text-start font-semibold">{isAr ? 'الطالب' : 'Student'}</th>
                  <th className="px-4 py-3 text-center font-semibold">
                    {isAr ? 'عدد الشهادات الممنوحة' : 'Certificates Count'}
                  </th>
                  <th className="px-4 py-3 text-start font-semibold">{isAr ? 'الكورسات' : 'Courses'}</th>
                  <th className="px-4 py-3 text-end font-semibold">
                    {isAr ? 'آخر شهادة' : 'Latest Issued'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-portal-border/60">
                {filteredByStudent.map((row, idx) => (
                  <tr key={row.userId} className="hover:bg-portal-elevated/40">
                    <td className="px-4 py-3">
                      {isAdminView ? (
                        <Link
                          href={`/${locale}/administration/users/${encodeURIComponent(row.userId)}`}
                          className="font-semibold text-gold-cta hover:underline"
                        >
                          {row.studentName}
                        </Link>
                      ) : (
                        <span className="font-semibold text-portal-ink">{row.studentName}</span>
                      )}
                      <div dir="ltr" className="font-mono text-[10px] text-portal-muted">
                        {row.studentCode}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <CertificateBadgeReveal
                        index={idx}
                        sheen={row.certificatesCount > 0}
                        glow={row.certificatesCount > 0 && idx < 4}
                        className="inline-flex items-center gap-1 rounded border border-gold-cta/40 bg-gold-cta/10 px-2.5 py-0.5 font-bold text-gold-cta"
                      >
                        <span>
                          {isAr ? `منحه ${row.certificatesCount} شهادة` : `${row.certificatesCount} certs`}
                        </span>
                      </CertificateBadgeReveal>
                    </td>
                    <td className="px-4 py-3 text-portal-secondary">
                      {(isAr ? row.courseTitlesAr : row.courseTitlesEn).join('، ')}
                    </td>
                    <td dir="ltr" className="px-4 py-3 text-end font-mono text-portal-muted">
                      {row.latestIssuedAt.slice(0, 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : filteredRecords.length === 0 ? (
        <p className="rounded-card border border-portal-border bg-portal-card py-10 text-center text-xs text-portal-muted">
          {isAr ? 'لم تُمنَح شهادات بعد' : 'No certificates issued yet'}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-card border border-portal-border bg-portal-card">
          <table className="w-full text-xs">
            <thead className="border-b border-portal-border bg-portal-elevated text-portal-muted">
              <tr>
                <th className="px-4 py-3 text-start font-semibold">{isAr ? 'رقم الشهادة' : 'Serial'}</th>
                <th className="px-4 py-3 text-start font-semibold">{isAr ? 'الطالب' : 'Student'}</th>
                <th className="px-4 py-3 text-start font-semibold">{isAr ? 'الكورس' : 'Course'}</th>
                <th className="px-4 py-3 text-center font-semibold">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="px-4 py-3 text-end font-semibold">{isAr ? 'تاريخ الإصدار' : 'Issued'}</th>
                <th className="px-4 py-3 text-end font-semibold">{isAr ? 'تحقق' : 'Verify'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-portal-border/60">
              {filteredRecords.map((cert) => (
                <tr key={cert.id} className="hover:bg-portal-elevated/40">
                  <td dir="ltr" className="px-4 py-3 font-mono font-semibold text-gold-cta">
                    {cert.serialCode}
                  </td>
                  <td className="px-4 py-3">
                    {isAdminView ? (
                      <Link
                        href={`/${locale}/administration/users/${encodeURIComponent(cert.userId)}`}
                        className="font-semibold text-portal-ink hover:text-gold-cta hover:underline"
                      >
                        {cert.studentName}
                      </Link>
                    ) : (
                      <span className="font-semibold text-portal-ink">{cert.studentName}</span>
                    )}
                    <div dir="ltr" className="font-mono text-[10px] text-portal-muted">
                      {cert.studentCode}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-portal-secondary">
                    {isAr ? cert.courseTitleAr : cert.courseTitleEn}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <StatusBadge status={cert.revokedAt ? 'REVOKED' : 'VALID'} />
                  </td>
                  <td dir="ltr" className="px-4 py-3 text-end font-mono text-portal-muted">
                    {cert.issuedAt.slice(0, 10)}
                  </td>
                  <td className="px-4 py-3 text-end">
                    <div className="inline-flex items-center gap-1.5">
                      {onDownloadCertificate && !cert.revokedAt ? (
                        <button
                          type="button"
                          onClick={() => onDownloadCertificate(cert.id)}
                          className="inline-flex h-7 items-center gap-1 rounded border border-portal-border px-2 text-[10px] font-semibold text-portal-ink hover:border-gold-cta"
                        >
                          <Download className="h-3 w-3" />
                        </button>
                      ) : null}
                      <Link
                        href={`/${locale}/verify/${encodeURIComponent(cert.serialCode)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-7 items-center gap-1 rounded border border-copper-core/50 px-2 text-[10px] font-semibold text-portal-accentInk hover:border-gold-cta"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>{isAr ? 'تحقق' : 'Verify'}</span>
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
