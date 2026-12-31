import { buildApiUrl } from '@/lib/api/http-client';
import { createPortalHttpClient, ProblemDetailsError } from '@/portals/shared/portal-http-client';
import type {
  AccountTierCode,
  AccountTierRecord,
  AdminAnnouncementRecord,
  AdminBroadcastAudiencePayload,
  AdminBroadcastHistoryItem,
  AdminClientExtendedRecord,
  AdminDirectNotificationRecord,
  AdminExtendedAnalyticsOverview,
  AdminInstructorRecord,
  AdminKycRecord,
  AdminLoyaltySettingsRecord,
  AdminPushStatsResponse,
  AdminReviewsBundle,
  AdminSupportTicketRecord,
  AdminUserExtendedRecord,
  AdminUserOverviewRecord,
  AuditLogRecord,
  BackupJobRecord,
  BackupPolicyRecord,
  CmsSectionRecord,
  FxboDualStatusRecord,
  FxboWebhookEventRecord,
  Instructor360Analytics,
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
    accountTierCode?: 'GUEST' | AccountTierCode | '';
    activity?: 'active_7d' | 'inactive_30d' | 'never_logged_in' | '';
  }) =>
    adminHttpClient.request<PaginatedResponse<AdminUserExtendedRecord>>(
      `/users${qs({
        page: query.page ?? 1,
        limit: query.limit ?? 20,
        search: query.search,
        roleCode: query.roleCode,
        status: query.status || undefined,
        accountTierCode: query.accountTierCode || undefined,
        activity: query.activity || undefined,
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

  getUserOverview: (userId: string) =>
    adminHttpClient.request<AdminUserOverviewRecord>(
      `/users/${encodeURIComponent(userId)}/overview`,
    ),

  updateUserProfile: (
    userId: string,
    payload: {
      fullName?: string;
      phoneMasked?: string | null;
      preferredLocale?: 'ar' | 'en';
      certificateDisplayMode?: 'FULL_NAME' | 'FIRST_NAME_INITIAL';
      bioAr?: string;
      bioEn?: string;
      specialtyAr?: string;
      specialtyEn?: string;
    },
  ) =>
    adminHttpClient.request<UserProfileRecord>(`/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: payload,
    }),

  updateUserTier: (
    userId: string,
    payload: { tierCode: AccountTierCode; reason: string; expiresAt?: string | null },
  ) =>
    adminHttpClient.request<UserProfileRecord>(`/users/${encodeURIComponent(userId)}/tier`, {
      method: 'PATCH',
      body: payload,
    }),

  revokeUserSession: (userId: string, sessionFamilyId: string) =>
    adminHttpClient.request<{ revokedCount: number }>(
      `/users/${encodeURIComponent(userId)}/sessions/${encodeURIComponent(sessionFamilyId)}`,
      { method: 'DELETE' },
    ),

  sendDirectNotification: (payload: {
    userId: string;
    kind: 'NOTIFICATION' | 'ACTION_REQUEST';
    type?: string;
    titleAr: string;
    titleEn: string;
    bodyAr: string;
    bodyEn: string;
    actionPath?: string | null;
  }) =>
    adminHttpClient.request<AdminDirectNotificationRecord>('/engagement/admin/notifications', {
      method: 'POST',
      body: payload,
    }),

  listUserNotifications: (userId: string) =>
    adminHttpClient.request<{ items: AdminDirectNotificationRecord[] }>(
      `/engagement/admin/notifications/user/${encodeURIComponent(userId)}`,
    ),

  getAdminPushStats: () =>
    adminHttpClient.request<AdminPushStatsResponse>('/engagement/admin/notifications/push-stats'),

  previewBroadcastCount: (payload: AdminBroadcastAudiencePayload) =>
    adminHttpClient.request<{
      recipientsCount: number;
      pushSubscribedDevices: number;
      pushConfigured: boolean;
    }>('/engagement/admin/notifications/preview-count', {
      method: 'POST',
      body: payload,
    }),

  broadcastNotification: (
    payload: AdminBroadcastAudiencePayload & {
      kind: 'NOTIFICATION' | 'ACTION_REQUEST';
      type?: string;
      titleAr: string;
      titleEn: string;
      bodyAr: string;
      bodyEn: string;
      actionPath?: string | null;
      sendPush?: boolean;
    },
  ) =>
    adminHttpClient.request<{ sentCount: number; audience: string; pushQueued: boolean }>(
      '/engagement/admin/notifications/broadcast',
      {
        method: 'POST',
        body: payload,
      },
    ),

  listBroadcastHistory: (page = 1, limit = 20) =>
    adminHttpClient.request<PaginatedResponse<AdminBroadcastHistoryItem>>(
      `/engagement/admin/notifications/history${qs({ page, limit })}`,
    ),

  changeOwnPassword: (payload: { currentPassword: string; newPassword: string }) =>
    adminHttpClient.request<{ changed: boolean; revokedOtherSessions: number }>(
      '/auth/change-password',
      {
        method: 'POST',
        body: payload,
      },
    ),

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

  getInstructor360: (id: string, search?: string) =>
    adminHttpClient.request<Instructor360Analytics>(
      `/instructors/admin/${encodeURIComponent(id)}/360${qs({ search })}`,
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

  getVideoSystemStatus: () =>
    adminHttpClient.request<{
      ffmpeg: {
        available: boolean;
        version: string | null;
        checkedAt: string;
        messageAr: string;
        messageEn: string;
      };
      storage?: {
        writable: boolean;
      };
    }>('/video-assets/system-status'),

  listVideoAssets: () => adminHttpClient.request<Array<VideoAssetRecord & { errorMessage?: string | null; lessons?: Array<{ id: string; titleAr: string; titleEn: string; module?: { courseId: string; course?: { id: string; titleAr: string; titleEn: string } } }> }>>('/video-assets'),

  getVideoAsset: (assetId: string) =>
    adminHttpClient.request<VideoAssetRecord & { errorMessage?: string | null }>(`/video-assets/${encodeURIComponent(assetId)}`),

  deleteVideoAsset: (assetId: string) =>
    adminHttpClient.request<{ deleted: boolean; id: string }>(
      `/video-assets/${encodeURIComponent(assetId)}`,
      { method: 'DELETE' },
    ),

  uploadVideoMp4: (params: {
    file: File;
    title: string;
    lessonId?: string;
    signal?: AbortSignal;
    onProgress?: (percent: number, loadedBytes: number, totalBytes: number) => void;
    onUploadSent?: () => void;
  }): Promise<{
    asset: VideoAssetRecord & { errorMessage?: string | null };
    linkedLessonId: string | null;
    uploadedBytes?: number;
    fileName?: string | null;
  }> =>
    new Promise((resolve, reject) => {
      if (params.signal?.aborted) {
        reject(new DOMException('Upload cancelled', 'AbortError'));
        return;
      }

      const xhr = new XMLHttpRequest();
      const query = new URLSearchParams({ title: params.title.trim() });
      if (params.lessonId) query.set('lessonId', params.lessonId);
      const uploadBody = params.file.slice(0, params.file.size, 'application/octet-stream');
      let settled = false;

      const onAbort = () => {
        xhr.abort();
      };
      params.signal?.addEventListener('abort', onAbort, { once: true });

      const cleanup = () => {
        params.signal?.removeEventListener('abort', onAbort);
      };

      const finishReject = (err: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };

      xhr.open('POST', buildApiUrl(`/video-assets/upload?${query.toString()}`), true);
      xhr.withCredentials = true;
      xhr.timeout = 300_000;
      xhr.setRequestHeader('Accept', 'application/json');
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');
      xhr.setRequestHeader('X-Requested-With', 'INFINOX-Academy-Web');
      xhr.setRequestHeader('X-Portal-Type', 'ADMINISTRATION');
      xhr.setRequestHeader('X-Video-Title', encodeURIComponent(params.title.trim()));
      xhr.setRequestHeader('X-Video-Filename', encodeURIComponent(params.file.name || 'video.mp4'));
      if (params.lessonId) {
        xhr.setRequestHeader('X-Lesson-Id', params.lessonId);
      }

      xhr.upload.onprogress = (evt) => {
        if (settled) return;
        if (evt.lengthComputable && params.onProgress) {
          const pct = Math.min(100, Math.round((evt.loaded / evt.total) * 100));
          params.onProgress(pct, evt.loaded, evt.total);
        }
      };

      xhr.upload.onload = () => {
        if (settled) return;
        if (params.onUploadSent) {
          params.onUploadSent();
        }
      };

      xhr.onload = () => {
        if (settled) return;
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const parsed = JSON.parse(xhr.responseText);
            if (!parsed || typeof parsed !== 'object') {
              throw new Error('Invalid JSON response');
            }
            settled = true;
            cleanup();
            resolve(parsed);
          } catch {
            finishReject(
              new ProblemDetailsError({
                status: xhr.status,
                code: 'UPLOAD_FAILED',
                title: 'فشل رفع الفيديو',
                detail: 'تعذّر قراءة استجابة الخادم بعد رفع الفيديو. يرجى المحاولة مرة أخرى.',
              }),
            );
          }
          return;
        }
        try {
          const payload = JSON.parse(xhr.responseText || '');
          if (!payload || typeof payload !== 'object') {
            throw new Error('Invalid error payload');
          }
          finishReject(
            new ProblemDetailsError({
              status: payload.status ?? xhr.status,
              code: payload.code ?? 'UPLOAD_FAILED',
              title: payload.title ?? 'فشل رفع الفيديو',
              detail: payload.detail ?? 'تعذّر رفع أو معالجة ملف الفيديو. يرجى المحاولة مرة أخرى.',
              invalidParams: Array.isArray(payload.invalidParams) ? payload.invalidParams : [],
              fieldErrors: Array.isArray(payload.fieldErrors) ? payload.fieldErrors : [],
            }),
          );
        } catch {
          const passThroughStatusCode =
            xhr.status === 401 || xhr.status === 403 || xhr.status === 429 ? '' : 'UPLOAD_FAILED';
          finishReject(
            new ProblemDetailsError({
              status: xhr.status || 500,
              code: xhr.status === 413 ? 'VIDEO_FILE_TOO_LARGE' : passThroughStatusCode,
              title: 'فشل رفع الفيديو',
              detail:
                xhr.status === 413
                  ? 'حجم الفيديو أكبر من الحد المسموح به على الخادم.'
                  : 'تعذّر رفع ملف الفيديو. تأكد من الاتصال وحجم الملف وحاول مرة أخرى.',
            }),
          );
        }
      };

      xhr.onabort = () => {
        finishReject(new DOMException('Upload cancelled', 'AbortError'));
      };
      xhr.onerror = () => {
        finishReject(
          new ProblemDetailsError({
            status: 0,
            code: 'NETWORK_ERROR',
            title: 'تعذّر الاتصال بالخادم',
            detail: 'انقطع الاتصال بالخادم أثناء رفع الفيديو. تحقق من اتصال الإنترنت ثم حاول مرة أخرى.',
          }),
        );
      };
      xhr.ontimeout = () => {
        finishReject(
          new ProblemDetailsError({
            status: 408,
            code: 'REQUEST_TIMEOUT',
            title: 'انتهت مهلة الرفع',
            detail: 'استغرق رفع الفيديو وقتًا أطول من المسموح. يرجى المحاولة مرة أخرى.',
          }),
        );
      };
      xhr.send(uploadBody);
    }),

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

  updateWatermarkProfile: (
    profileId: string,
    payload: Partial<{
      name: string;
      templateText: string;
      opacity: number;
      fontSize: number;
      moveIntervalSeconds: number;
      rotationDegrees: number;
      enabled: boolean;
      isDefault: boolean;
    }>,
  ) =>
    adminHttpClient.request<WatermarkProfileRecord>(
      `/watermark-profiles/${encodeURIComponent(profileId)}`,
      { method: 'PATCH', body: payload },
    ),

  deleteWatermarkProfile: (profileId: string) =>
    adminHttpClient.request<{ deleted: boolean; id: string }>(
      `/watermark-profiles/${encodeURIComponent(profileId)}`,
      { method: 'DELETE' },
    ),

  listSecurityIncidents: () =>
    adminHttpClient.request<VideoSecurityIncidentRecord[]>('/video-security/incidents'),

  revokeVideoSession: (sessionId: string) =>
    adminHttpClient.request<{ revoked: boolean }>(
      `/video-sessions/${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' },
    ),

  verifyCertificateByCode: (serialCode: string) =>
    adminHttpClient.request<{
      serialCode: string;
      status: 'VALID' | 'REVOKED';
      holderName: string;
      displayMode: string;
      courseTitleAr: string;
      courseTitleEn: string;
      issuedAt: string;
      revokedAt: string | null;
      qrVerifyUrl?: string;
    }>(`/certificates/verify/${encodeURIComponent(serialCode.trim().toUpperCase())}`),

  revokeCertificate: (certId: string, reason: string) =>
    adminHttpClient.request<{ revoked?: boolean; id?: string; serialCode?: string; revokedAt?: string }>(
      `/certificates/${encodeURIComponent(certId)}/revoke`,
      { method: 'POST', body: { reason } },
    ),

  reissueCertificate: (certId: string) =>
    adminHttpClient.request<{ reissued?: boolean; id?: string; serialCode?: string }>(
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

  listPendingQuizReviews: (query?: { page?: number; limit?: number; courseId?: string; quizId?: string }) =>
    adminHttpClient.request<
      PaginatedResponse<{
        id: string;
        attemptNumber: number;
        status: string;
        submittedAt: string | null;
        totalPoints: number;
        user: { id: string; academyId: string; shortName: string };
        quiz: {
          id: string;
          titleAr: string;
          titleEn: string;
          passScorePercent: number;
          course: { id: string; slug: string; titleAr: string; titleEn: string };
        };
      }>
    >(
      `/quizzes/attempts/pending-review${qs({
        page: query?.page ?? 1,
        limit: query?.limit ?? 20,
        courseId: query?.courseId,
        quizId: query?.quizId,
      })}`,
    ),

  getQuizAttemptReview: (attemptId: string) =>
    adminHttpClient.request<{
      attemptId: string;
      status: string;
      submittedAt: string | null;
      student: { id: string; academyId: string; fullName: string; shortName: string };
      quiz: {
        id: string;
        titleAr: string;
        titleEn: string;
        passScorePercent: number;
        course: { id: string; titleAr: string; titleEn: string };
      };
      items: Array<{
        questionId: string;
        questionType: 'MCQ' | 'MULTI_SELECT' | 'TRUE_FALSE' | 'ESSAY';
        promptAr: string;
        promptEn: string;
        maxPoints: number;
        essayResponse: string | null;
        awardedPoints: number;
        instructorFeedback: string | null;
        gradedAt: string | null;
      }>;
    }>(`/quizzes/attempts/${encodeURIComponent(attemptId)}/review`),

  gradeQuizAttempt: (
    attemptId: string,
    payload: {
      grades: Array<{
        questionId: string;
        awardedPoints: number;
        instructorFeedback?: string;
      }>;
    },
  ) =>
    adminHttpClient.request<{
      attemptId: string;
      status: string;
      earnedPoints: number;
      totalPoints: number;
      scorePercent: number;
      passed: boolean;
      gradedAt: string;
      certificate: { id: string; serialCode: string } | null;
    }>(`/quizzes/attempts/${encodeURIComponent(attemptId)}/grade`, {
      method: 'POST',
      body: payload,
    }),

  listCourseLevels: () =>
    adminHttpClient.request<
      Array<{
        id: string;
        code: string;
        titleAr: string;
        titleEn: string;
        descriptionAr?: string;
        descriptionEn?: string;
        requiredTierCode?: AccountTierCode;
        isActive?: boolean;
        sortOrder: number;
      }>
    >('/courses/levels'),

  listCourses: () =>
    adminHttpClient.request<PaginatedResponse<Record<string, unknown>> | Array<Record<string, unknown>>>(
      '/courses/admin?limit=50',
    ),

  getAdminCourseDetail: (courseId: string) =>
    adminHttpClient.request<Record<string, unknown>>(`/courses/admin/${encodeURIComponent(courseId)}`),

  createCourse: (payload: {
    slug?: string;
    titleAr: string;
    titleEn?: string;
    summaryAr?: string;
    summaryEn?: string;
    descriptionAr?: string;
    descriptionEn?: string;
    levelId: string;
    instructorId?: string;
    requiredTier: AccountTierCode;
    targetPlatforms: Array<'MT4' | 'MT5' | 'IX_APP' | 'IX_SOCIAL'>;
    publishStatus: 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'ARCHIVED';
    thumbnailKey?: string | null;
    isExclusive?: boolean;
    estimatedMinutes?: number;
  }) =>
    adminHttpClient.request<Record<string, unknown>>('/courses', {
      method: 'POST',
      body: payload,
    }),

  updateCourse: (
    courseId: string,
    payload: Partial<{
      titleAr: string;
      titleEn: string;
      summaryAr: string;
      summaryEn: string;
      descriptionAr: string;
      descriptionEn: string;
      levelId: string;
      instructorId: string;
      requiredTier: AccountTierCode;
      targetPlatforms: Array<'MT4' | 'MT5' | 'IX_APP' | 'IX_SOCIAL'>;
      publishStatus: 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'ARCHIVED';
      thumbnailKey: string | null;
      isExclusive: boolean;
      estimatedMinutes: number;
    }>,
  ) =>
    adminHttpClient.request<Record<string, unknown>>(`/courses/${encodeURIComponent(courseId)}`, {
      method: 'PATCH',
      body: payload,
    }),

  deleteCourse: (courseId: string) =>
    adminHttpClient.request<{ deleted: boolean; id: string }>(
      `/courses/${encodeURIComponent(courseId)}`,
      { method: 'DELETE' },
    ),

  addModule: (
    courseId: string,
    payload: { sortOrder: number; titleAr: string; titleEn?: string; descriptionAr?: string; descriptionEn?: string },
  ) =>
    adminHttpClient.request<Record<string, unknown>>(
      `/courses/${encodeURIComponent(courseId)}/modules`,
      { method: 'POST', body: payload },
    ),

  updateModule: (
    moduleId: string,
    payload: Partial<{ sortOrder: number; titleAr: string; titleEn: string }>,
  ) =>
    adminHttpClient.request<Record<string, unknown>>(
      `/courses/modules/${encodeURIComponent(moduleId)}`,
      { method: 'PATCH', body: payload },
    ),

  deleteModule: (moduleId: string) =>
    adminHttpClient.request<{ deleted: boolean; id: string }>(
      `/courses/modules/${encodeURIComponent(moduleId)}`,
      { method: 'DELETE' },
    ),

  addLesson: (
    moduleId: string,
    payload: {
      sortOrder: number;
      titleAr: string;
      titleEn?: string;
      lessonType: 'ENCRYPTED_VIDEO' | 'ARTICLE' | 'LIVE_REPLAY';
      durationSeconds?: number;
      videoAssetId?: string;
      isPreview?: boolean;
      contentAr?: string;
      contentEn?: string;
      publishStatus?: 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'ARCHIVED';
    },
  ) =>
    adminHttpClient.request<Record<string, unknown>>(
      `/courses/modules/${encodeURIComponent(moduleId)}/lessons`,
      { method: 'POST', body: payload },
    ),

  updateLesson: (
    lessonId: string,
    payload: Partial<{
      sortOrder: number;
      titleAr: string;
      titleEn: string;
      lessonType: 'ENCRYPTED_VIDEO' | 'ARTICLE' | 'LIVE_REPLAY';
      durationSeconds: number;
      videoAssetId: string | null;
      isPreview: boolean;
      contentAr: string | null;
      contentEn: string | null;
      publishStatus: 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'ARCHIVED';
    }>,
  ) =>
    adminHttpClient.request<Record<string, unknown>>(
      `/courses/lessons/${encodeURIComponent(lessonId)}`,
      { method: 'PATCH', body: payload },
    ),

  deleteLesson: (lessonId: string) =>
    adminHttpClient.request<{ deleted: boolean; id: string }>(
      `/courses/lessons/${encodeURIComponent(lessonId)}`,
      { method: 'DELETE' },
    ),

  listAdminBooks: (query?: { page?: number; limit?: number; search?: string }) =>
    adminHttpClient.request<PaginatedResponse<Record<string, unknown>>>(
      `/books/admin${qs({ page: query?.page ?? 1, limit: query?.limit ?? 50, search: query?.search })}`,
    ),

  createBook: (payload: {
    slug: string;
    titleAr: string;
    titleEn: string;
    descriptionAr: string;
    descriptionEn: string;
    authorName: string;
    category: string;
    levelId?: string;
    originalFileName: string;
    mimeType: 'application/pdf';
    contentBase64: string;
    pageCount?: number;
    watermarkEnabled?: boolean;
    requiredTier?: AccountTierCode;
    isPreview?: boolean;
    publishStatus?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  }) =>
    adminHttpClient.request<Record<string, unknown>>('/books', {
      method: 'POST',
      body: payload,
    }),

  updateBook: (
    bookId: string,
    payload: Partial<{
      titleAr: string;
      titleEn: string;
      descriptionAr: string;
      descriptionEn: string;
      authorName: string;
      category: string;
      levelId: string | null;
      pageCount: number | null;
      watermarkEnabled: boolean;
      requiredTier: AccountTierCode;
      isPreview: boolean;
      publishStatus: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
      originalFileName: string;
      mimeType: 'application/pdf';
      contentBase64: string;
    }>,
  ) =>
    adminHttpClient.request<Record<string, unknown>>(`/books/${encodeURIComponent(bookId)}`, {
      method: 'PATCH',
      body: payload,
    }),

  deleteBook: (bookId: string) =>
    adminHttpClient.request<{ deleted: boolean; id: string }>(
      `/books/${encodeURIComponent(bookId)}`,
      { method: 'DELETE' },
    ),

  listLiveSessions: () =>
    adminHttpClient.request<PaginatedResponse<Record<string, unknown>> | Array<Record<string, unknown>>>(
      '/live-sessions/admin',
    ),

  createLiveSession: (payload: {
    instructorId?: string;
    titleAr: string;
    titleEn: string;
    descriptionAr: string;
    descriptionEn: string;
    capacity: number;
    startAt: string;
    endAt: string;
    requiredTier?: AccountTierCode;
  }) =>
    adminHttpClient.request<Record<string, unknown>>('/live-sessions', {
      method: 'POST',
      body: payload,
    }),

  updateLiveSession: (
    sessionId: string,
    payload: Partial<{
      titleAr: string;
      titleEn: string;
      descriptionAr: string;
      descriptionEn: string;
      capacity: number;
      startAt: string;
      endAt: string;
      requiredTier: AccountTierCode;
      status: 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED';
    }>,
  ) =>
    adminHttpClient.request<Record<string, unknown>>(
      `/live-sessions/${encodeURIComponent(sessionId)}`,
      { method: 'PATCH', body: payload },
    ),

  deleteLiveSession: (sessionId: string) =>
    adminHttpClient.request<{ deleted: boolean; id: string }>(
      `/live-sessions/${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' },
    ),

  linkSessionRecording: (sessionId: string, payload: { recordingVideoAssetId: string }) =>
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
