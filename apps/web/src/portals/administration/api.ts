import { createPortalHttpClient } from '@/portals/shared/portal-http-client';
import type {
  AccountTierCode,
  AccountTierRecord,
  AdminAnnouncementRecord,
  AdminClientExtendedRecord,
  AdminExtendedAnalyticsOverview,
  AdminInstructorRecord,
  AdminKycRecord,
  AdminLoyaltySettingsRecord,
  AdminReviewsBundle,
  AdminSupportTicketRecord,
  AuditLogRecord,
  BackupJobRecord,
  BackupPolicyRecord,
  CmsSectionRecord,
  FxboDualStatusRecord,
  FxboWebhookEventRecord,
  InstructorAttendanceReportResponse,
  InstructorComplianceCode,
  InstructorContractRecord,
  KycStatusCode,
  PaginatedResponse,
  PermissionRecord,
  PublishStatusCode,
  RegulatoryLicenseRecord,
  ReviewStatusCode,
  RoleRecord,
  TicketPriorityCode,
  TicketStatusCode,
  TradingAccountSubtype,
  UserProfileRecord,
  UserStatusCode,
  VideoAssetRecord,
  VideoEncryptionCode,
  VideoProviderCode,
  VideoSecurityIncidentRecord,
  WatermarkProfileRecord,
  WatermarkScopeCode,
} from './types';

export const adminHttpClient = createPortalHttpClient('ADMINISTRATION');

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      sp.set(k, String(v).trim());
    }
  });
  const encoded = sp.toString();
  return encoded ? `?${encoded}` : '';
}

export const administrationApi = {
  getAnalyticsOverview: () =>
    adminHttpClient.request<AdminExtendedAnalyticsOverview>('/admin/analytics/overview'),

  listUsers: (query: {
    page?: number;
    limit?: number;
    search?: string;
    roleCode?: string;
    status?: UserStatusCode | '';
  }) =>
    adminHttpClient.request<PaginatedResponse<UserProfileRecord>>(
      `/users${qs({
        page: query.page ?? 1,
        limit: query.limit ?? 20,
        search: query.search,
        roleCode: query.roleCode,
        status: query.status || undefined,
      })}`,
    ),

  updateUserStatus: (userId: string, status: UserStatusCode, reason: string) =>
    adminHttpClient.request<UserProfileRecord>(`/users/${encodeURIComponent(userId)}/status`, {
      method: 'PATCH',
      body: { status, reason },
    }),

  assignUserRole: (userId: string, roleId: string, reason: string) =>
    adminHttpClient.request<UserProfileRecord>(`/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      body: { roleId, reason },
    }),

  forceLogoutUser: (userId: string, reason: string) =>
    adminHttpClient.request<{ loggedOut: boolean }>(
      `/users/${encodeURIComponent(userId)}/force-logout`,
      {
        method: 'POST',
        body: { reason },
      },
    ),

  changeOwnPassword: (payload: { currentPassword: string; newPassword: string }) =>
    adminHttpClient.request<{ updated: boolean }>('/users/me/change-password', {
      method: 'POST',
      body: payload,
    }),

  listRoles: () => adminHttpClient.request<RoleRecord[]>('/admin/rbac/roles'),

  listPermissions: () => adminHttpClient.request<PermissionRecord[]>('/admin/rbac/permissions'),

  updateRolePermissions: (
    roleId: string,
    payload: {
      permissionCodes: string[];
      requireMfa?: boolean;
      recommendMfa?: boolean;
      reason: string;
    },
  ) =>
    adminHttpClient.request<RoleRecord>(
      `/admin/rbac/roles/${encodeURIComponent(roleId)}/permissions`,
      {
        method: 'PUT',
        body: payload,
      },
    ),

  listAuditLogs: (query: {
    page?: number;
    limit?: number;
    action?: string;
    actorId?: string;
    severity?: string;
  }) =>
    adminHttpClient.request<PaginatedResponse<AuditLogRecord>>(
      `/admin/audit-logs${qs({
        page: query.page ?? 1,
        limit: query.limit ?? 30,
        action: query.action,
        actorId: query.actorId,
        severity: query.severity,
      })}`,
    ),

  listAccountTiers: () => adminHttpClient.request<AccountTierRecord[]>('/account-tiers'),

  updateAccountTier: (
    tierId: string,
    payload: {
      maxCourseLevelOrder?: number;
      allowExclusiveCourses?: boolean;
      allowAllBooks?: boolean;
      monthlyLiveSessionsLimit?: number | null;
      allowPrivateVipSessions?: boolean;
      quizMaxAttempts?: number | null;
      quizCooldownHours?: number;
      maxConcurrentVideoDevices?: number;
      maxRegisteredDevices?: number;
      certificateEligible?: boolean;
      exclusiveCertificatesEligible?: boolean;
      fxboAutoSyncEnabled?: boolean;
      reason: string;
    },
  ) =>
    adminHttpClient.request<AccountTierRecord>(`/account-tiers/${encodeURIComponent(tierId)}`, {
      method: 'PUT',
      body: payload,
    }),

  listInstructors: (search?: string) =>
    adminHttpClient.request<PaginatedResponse<AdminInstructorRecord>>(
      `/instructors${qs({ page: 1, limit: 40, search })}`,
    ),

  createInstructor: (payload: {
    userId: string;
    specialtyAr: string;
    specialtyEn: string;
    bioAr: string;
    bioEn: string;
    isVerified?: boolean;
  }) =>
    adminHttpClient.request<AdminInstructorRecord>('/instructors', {
      method: 'POST',
      body: payload,
    }),

  updateInstructor: (
    instructorId: string,
    payload: { isVerified?: boolean; isActive?: boolean; specialtyAr?: string; specialtyEn?: string },
  ) =>
    adminHttpClient.request<AdminInstructorRecord>(`/instructors/${encodeURIComponent(instructorId)}`, {
      method: 'PATCH',
      body: payload,
    }),

  listInstructorContracts: (instructorId: string) =>
    adminHttpClient.request<InstructorContractRecord[]>(
      `/instructors/${encodeURIComponent(instructorId)}/contracts`,
    ),

  createInstructorContract: (
    instructorId: string,
    payload: {
      contractTitle: string;
      revenueSharePct: number;
      fixedRetainerUsd: number;
      termsNotes?: string;
      effectiveFrom: string;
      effectiveTo?: string;
      isActive?: boolean;
    },
  ) =>
    adminHttpClient.request<InstructorContractRecord>(
      `/instructors/${encodeURIComponent(instructorId)}/contracts`,
      {
        method: 'POST',
        body: payload,
      },
    ),

  updateInstructorContract: (
    contractId: string,
    payload: {
      contractTitle?: string;
      revenueSharePct?: number;
      fixedRetainerUsd?: number;
      termsNotes?: string | null;
      effectiveTo?: string | null;
      isActive?: boolean;
    },
  ) =>
    adminHttpClient.request<InstructorContractRecord>(
      `/instructors/contracts/${encodeURIComponent(contractId)}`,
      {
        method: 'PATCH',
        body: payload,
      },
    ),

  getInstructorAttendanceReport: (query?: {
    instructorId?: string;
    complianceStatus?: InstructorComplianceCode | '';
    page?: number;
    limit?: number;
  }) =>
    adminHttpClient.request<InstructorAttendanceReportResponse>(
      `/instructors/admin/attendance-report${qs({
        page: query?.page ?? 1,
        limit: query?.limit ?? 30,
        instructorId: query?.instructorId,
        complianceStatus: query?.complianceStatus || undefined,
      })}`,
    ),

  listReviewsForModeration: (query?: { status?: ReviewStatusCode | ''; page?: number; limit?: number }) =>
    adminHttpClient.request<AdminReviewsBundle>(
      `/reviews/admin${qs({
        page: query?.page ?? 1,
        limit: query?.limit ?? 30,
        status: query?.status || undefined,
      })}`,
    ),

  moderateCourseReview: (reviewId: string, status: ReviewStatusCode, reason: string) =>
    adminHttpClient.request<{ id: string; status: ReviewStatusCode }>(
      `/reviews/admin/courses/${encodeURIComponent(reviewId)}`,
      { method: 'PATCH', body: { status, reason } },
    ),

  moderateInstructorRating: (ratingId: string, status: ReviewStatusCode, reason: string) =>
    adminHttpClient.request<{ id: string; status: ReviewStatusCode }>(
      `/reviews/admin/instructors/${encodeURIComponent(ratingId)}`,
      { method: 'PATCH', body: { status, reason } },
    ),

  listClients: (query: {
    page?: number;
    limit?: number;
    search?: string;
    accountTierCode?: 'GUEST' | AccountTierCode | '';
    fxboType?: TradingAccountSubtype | '';
  }) =>
    adminHttpClient.request<PaginatedResponse<AdminClientExtendedRecord>>(
      `/admin/clients${qs({
        page: query.page ?? 1,
        limit: query.limit ?? 20,
        search: query.search,
        accountTierCode: query.accountTierCode || undefined,
        fxboType: query.fxboType || undefined,
      })}`,
    ),

  overrideClientTier: (
    clientId: string,
    payload: { tierCode: 'GUEST' | AccountTierCode; reason: string; expiresAt?: string },
  ) =>
    adminHttpClient.request<AdminClientExtendedRecord>(
      `/admin/clients/${encodeURIComponent(clientId)}/tier-override`,
      {
        method: 'POST',
        body: payload,
      },
    ),

  syncFxboClient: (userId: string) =>
    adminHttpClient.request<{ synced?: boolean; status?: string }>(
      `/admin/fxbo/clients/${encodeURIComponent(userId)}/sync`,
      { method: 'POST' },
    ),

  listKycRecords: (query: {
    page?: number;
    limit?: number;
    status?: KycStatusCode | '';
    manualEditLocked?: boolean;
    search?: string;
  }) =>
    adminHttpClient.request<PaginatedResponse<AdminKycRecord>>(
      `/kyc/admin${qs({
        page: query.page ?? 1,
        limit: query.limit ?? 20,
        status: query.status || undefined,
        manualEditLocked: query.manualEditLocked,
        search: query.search,
      })}`,
    ),

  reviewKycRecord: (
    userId: string,
    payload: {
      status: KycStatusCode;
      sanitizedRejectReason?: string | null;
      requireVerifiedForAdvanced?: boolean;
      reason: string;
    },
  ) =>
    adminHttpClient.request<AdminKycRecord>(`/kyc/admin/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: payload,
    }),

  toggleKycLock: (userId: string, manualEditLocked: boolean, reason: string) =>
    adminHttpClient.request<AdminKycRecord>(`/kyc/admin/${encodeURIComponent(userId)}/lock`, {
      method: 'PATCH',
      body: { manualEditLocked, reason },
    }),

  updateKycEligibility: (userId: string, requireVerifiedForAdvanced: boolean, reason: string) =>
    adminHttpClient.request<AdminKycRecord>(
      `/kyc/admin/${encodeURIComponent(userId)}/eligibility`,
      {
        method: 'PATCH',
        body: { requireVerifiedForAdvanced, reason },
      },
    ),

  syncKycWithFxbo: (userId: string) =>
    adminHttpClient.request<AdminKycRecord>(`/kyc/admin/${encodeURIComponent(userId)}/sync`, {
      method: 'POST',
    }),

  getFxboStatus: () => adminHttpClient.request<FxboDualStatusRecord>('/admin/fxbo/status'),

  listFxboWebhooks: (query: { page?: number; limit?: number; status?: string; eventType?: string }) =>
    adminHttpClient.request<PaginatedResponse<FxboWebhookEventRecord>>(
      `/admin/fxbo/webhooks${qs({
        page: query.page ?? 1,
        limit: query.limit ?? 20,
        status: query.status,
        eventType: query.eventType,
      })}`,
    ),

  retryFxboWebhook: (id: string) =>
    adminHttpClient.request<{ queued: boolean }>(
      `/admin/fxbo/webhooks/${encodeURIComponent(id)}/retry`,
      { method: 'POST' },
    ),

  listBackupPolicies: () => adminHttpClient.request<BackupPolicyRecord[]>('/backups/policies'),

  updateBackupPolicy: (payload: {
    name: string;
    cronExpression?: string;
    retentionDays?: number;
    encryptionEnabled?: boolean;
    destinationBucket?: string;
    isActive?: boolean;
    reason: string;
  }) =>
    adminHttpClient.request<BackupPolicyRecord>('/backups/policies', {
      method: 'PUT',
      body: payload,
    }),

  listBackupJobs: (query?: { page?: number; limit?: number; jobType?: 'BACKUP' | 'RESTORE_TEST' | 'RESTORE' }) =>
    adminHttpClient.request<PaginatedResponse<BackupJobRecord>>(
      `/backups/jobs${qs({ page: query?.page ?? 1, limit: query?.limit ?? 20, jobType: query?.jobType })}`,
    ),

  triggerBackupNow: (payload: { policyId?: string; reason?: string }) =>
    adminHttpClient.request<{ job: BackupJobRecord }>('/backups/jobs', {
      method: 'POST',
      body: payload,
    }),

  requestRestoreTestOrRestore: (payload: {
    sourceBackupJobId: string;
    totpCode?: string;
    reason: string;
    mode: 'RESTORE_TEST' | 'RESTORE';
  }) =>
    adminHttpClient.request<{ job: BackupJobRecord }>(
      payload.mode === 'RESTORE' ? '/backups/restore' : '/backups/restore-test',
      {
        method: 'POST',
        body: {
          sourceBackupJobId: payload.sourceBackupJobId,
          ...(payload.totpCode ? { totpCode: payload.totpCode } : {}),
          reason: payload.reason,
        },
      },
    ),

  listVideoAssets: () => adminHttpClient.request<VideoAssetRecord[]>('/video-assets'),

  registerVideoAsset: (payload: {
    provider: VideoProviderCode;
    providerVideoId: string;
    title: string;
    encryptionMode: VideoEncryptionCode;
    durationSeconds?: number;
    availableQualities?: string[];
  }) =>
    adminHttpClient.request<VideoAssetRecord>('/video-assets', {
      method: 'POST',
      body: payload,
    }),

  listWatermarkProfiles: () =>
    adminHttpClient.request<WatermarkProfileRecord[]>('/watermark-profiles'),

  createWatermarkProfile: (payload: {
    scope: WatermarkScopeCode;
    courseId?: string;
    lessonId?: string;
    name: string;
    templateText: string;
    opacity: number;
    fontSize: number;
    moveIntervalSeconds: number;
    rotationDegrees?: number;
    enabled?: boolean;
    isDefault?: boolean;
  }) =>
    adminHttpClient.request<WatermarkProfileRecord>('/watermark-profiles', {
      method: 'POST',
      body: payload,
    }),

  listSecurityIncidents: () =>
    adminHttpClient.request<VideoSecurityIncidentRecord[]>('/video-security/incidents'),

  revokeVideoSession: (sessionId: string) =>
    adminHttpClient.request<{ revoked: boolean }>(
      `/video-security/sessions/${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' },
    ),

  revokeCertificate: (certId: string, reason: string) =>
    adminHttpClient.request<{ revoked: boolean }>(
      `/certificates/${encodeURIComponent(certId)}/revoke`,
      { method: 'POST', body: { reason } },
    ),

  reissueCertificate: (certId: string) =>
    adminHttpClient.request<{ reissued: boolean }>(
      `/certificates/${encodeURIComponent(certId)}/reissue`,
      { method: 'POST' },
    ),

  listCmsSections: () => adminHttpClient.request<CmsSectionRecord[]>('/cms/admin/sections'),

  upsertCmsSection: (
    key: string,
    payload: {
      titleAr: string;
      titleEn: string;
      payloadJson: Record<string, unknown>;
      publishStatus: PublishStatusCode;
    },
  ) =>
    adminHttpClient.request<CmsSectionRecord>(`/cms/sections/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: payload,
    }),

  listRegulatoryLicenses: () =>
    adminHttpClient.request<RegulatoryLicenseRecord[]>('/cms/admin/regulatory-licenses'),

  upsertRegulatoryLicense: (code: string, payload: Omit<RegulatoryLicenseRecord, 'id' | 'code'>) =>
    adminHttpClient.request<RegulatoryLicenseRecord>(
      `/cms/regulatory-licenses/${encodeURIComponent(code)}`,
      { method: 'PUT', body: payload },
    ),

  listSupportTickets: (query?: { status?: TicketStatusCode | ''; priority?: TicketPriorityCode | ''; page?: number }) =>
    adminHttpClient.request<PaginatedResponse<AdminSupportTicketRecord>>(
      `/support/admin/tickets${qs({
        page: query?.page ?? 1,
        limit: 20,
        status: query?.status || undefined,
        priority: query?.priority || undefined,
      })}`,
    ),

  updateSupportTicket: (
    ticketId: string,
    payload: { status?: TicketStatusCode; priority?: TicketPriorityCode; assignedAgentId?: string | null },
  ) =>
    adminHttpClient.request<AdminSupportTicketRecord>(
      `/support/admin/tickets/${encodeURIComponent(ticketId)}`,
      { method: 'PATCH', body: payload },
    ),

  getSupportTicket: (ticketId: string) =>
    adminHttpClient.request<
      AdminSupportTicketRecord & {
        messages?: Array<{
          id: string;
          body: string;
          isInternalNote: boolean;
          senderRoleCode: string;
          attachmentStorageKey?: string | null;
          createdAt: string;
          sender?: { id: string; fullName: string; academyId?: string };
        }>;
      }
    >(`/support/tickets/${encodeURIComponent(ticketId)}`),

  replySupportTicket: (
    ticketId: string,
    payload: {
      body: string;
      isInternalNote?: boolean;
      attachment?: {
        filename: string;
        mimeType: 'application/pdf' | 'image/png' | 'image/jpeg' | 'image/webp';
        base64: string;
      };
    },
  ) =>
    adminHttpClient.request<{ id: string }>(
      `/support/tickets/${encodeURIComponent(ticketId)}/reply`,
      { method: 'POST', body: payload },
    ),

  listAnnouncements: () =>
    adminHttpClient.request<AdminAnnouncementRecord[]>('/engagement/admin/announcements'),

  createAnnouncement: (payload: Omit<AdminAnnouncementRecord, 'id' | 'publishedAt'>) =>
    adminHttpClient.request<AdminAnnouncementRecord>('/engagement/admin/announcements', {
      method: 'POST',
      body: payload,
    }),

  getLoyaltySettings: () =>
    adminHttpClient.request<AdminLoyaltySettingsRecord>('/engagement/admin/loyalty/settings'),

  updateLoyaltySettings: (payload: AdminLoyaltySettingsRecord) =>
    adminHttpClient.request<AdminLoyaltySettingsRecord>('/engagement/admin/loyalty/settings', {
      method: 'PUT',
      body: payload,
    }),

  listCourses: () =>
    adminHttpClient.request<PaginatedResponse<Record<string, unknown>> | Array<Record<string, unknown>>>(
      '/courses?limit=50',
    ),

  createCourse: (payload: {
    titleAr: string;
    titleEn: string;
    descriptionAr: string;
    descriptionEn: string;
    levelCode: string;
    requiredTierCode: AccountTierCode;
    platform: 'MT4' | 'MT5' | 'IX_APP' | 'IX_SOCIAL';
    assetCategory: string;
    isPublished: boolean;
  }) =>
    adminHttpClient.request<Record<string, unknown>>('/courses', {
      method: 'POST',
      body: payload,
    }),

  listLiveSessions: () =>
    adminHttpClient.request<PaginatedResponse<Record<string, unknown>> | Array<Record<string, unknown>>>(
      '/live-sessions',
    ),

  createLiveSession: (payload: {
    titleAr: string;
    titleEn: string;
    maxSeats: number;
    startAt: string;
  }) =>
    adminHttpClient.request<Record<string, unknown>>('/live-sessions', {
      method: 'POST',
      body: payload,
    }),

  linkSessionRecording: (sessionId: string, payload: { videoAssetId: string }) =>
    adminHttpClient.request<{ linked?: boolean }>(
      `/live-sessions/${encodeURIComponent(sessionId)}/recording`,
      { method: 'POST', body: payload },
    ),

  logoutAllAdminSessions: () =>
    adminHttpClient.request<{ loggedOut?: boolean; revoked?: number }>(
      '/auth/portals/administration/logout-all',
      { method: 'POST' },
    ),
};
