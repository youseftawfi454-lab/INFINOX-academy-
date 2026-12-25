import { apiRequest } from './http-client';
import type {
  AccountTierCode,
  PaginatedResponse,
  UserRoleCode,
} from './types';
import type {
  AccountTierRecord,
  AdminAnalyticsOverview,
  AuditLogRecord,
  ClientRecord,
  CmsSectionRecord,
  FxboAdminStatusRecord,
  FxboWebhookEventRecord,
  InstructorRecord,
  PublishStatusCode,
  RegulatoryLicenseRecord,
  RoleRecord,
  PermissionRecord,
  StudentCertificateRecord,
  UserProfileRecord,
  UserStatusCode,
  VideoAssetRecord,
  VideoEncryptionCode,
  VideoProviderCode,
  VideoSecurityIncidentRecord,
  WatermarkProfileRecord,
  WatermarkScopeCode,
} from './dashboard-types';

function qs(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      sp.set(k, String(v).trim());
    }
  });
  const encoded = sp.toString();
  return encoded ? `?${encoded}` : '';
}

export const studentDashboardApi = {
  getProfile: () => apiRequest<UserProfileRecord>('/users/me'),

  updateProfile: (payload: {
    fullName?: string;
    preferredLocale?: 'ar' | 'en';
    certificateDisplayMode?: 'FULL_NAME' | 'FIRST_NAME_INITIAL';
  }) =>
    apiRequest<UserProfileRecord>('/users/me', {
      method: 'PATCH',
      body: payload,
    }),

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    apiRequest<{ updated: boolean }>('/users/me/change-password', {
      method: 'POST',
      body: payload,
    }),

  listMyCertificates: () => apiRequest<StudentCertificateRecord[]>('/certificates/me'),

  getCertificateDownloadUrl: (certId: string) =>
    apiRequest<{ signedUrl: string; expiresAt: string }>(
      `/certificates/${encodeURIComponent(certId)}/download`,
    ),
};

export const contentAdminApi = {
  createCourse: (payload: {
    slug: string;
    titleAr: string;
    titleEn: string;
    summaryAr: string;
    summaryEn: string;
    descriptionAr: string;
    descriptionEn: string;
    levelId: string;
    prerequisiteCourseId?: string;
    requiredTier?: AccountTierCode;
    isExclusive?: boolean;
    publishStatus?: PublishStatusCode;
    estimatedMinutes?: number;
  }) =>
    apiRequest<{ id: string; slug: string }>('/courses', {
      method: 'POST',
      body: payload,
    }),

  updateCourse: (
    courseId: string,
    payload: {
      titleAr?: string;
      titleEn?: string;
      summaryAr?: string;
      summaryEn?: string;
      descriptionAr?: string;
      descriptionEn?: string;
      requiredTier?: AccountTierCode;
      isExclusive?: boolean;
      publishStatus?: PublishStatusCode;
      prerequisiteCourseId?: string | null;
    },
  ) =>
    apiRequest<{ id: string }>(`/courses/${encodeURIComponent(courseId)}`, {
      method: 'PATCH',
      body: payload,
    }),

  addModule: (
    courseId: string,
    payload: { sortOrder: number; titleAr: string; titleEn: string; descriptionAr?: string; descriptionEn?: string },
  ) =>
    apiRequest<{ id: string }>(`/courses/${encodeURIComponent(courseId)}/modules`, {
      method: 'POST',
      body: payload,
    }),

  addLesson: (
    moduleId: string,
    payload: {
      sortOrder: number;
      titleAr: string;
      titleEn: string;
      lessonType: 'ENCRYPTED_VIDEO' | 'ARTICLE' | 'PDF_GUIDE' | 'QUIZ' | 'LIVE_REPLAY';
      durationSeconds?: number;
      videoAssetId?: string;
      isPreview?: boolean;
      contentAr?: string;
      contentEn?: string;
      publishStatus?: PublishStatusCode;
    },
  ) =>
    apiRequest<{ id: string }>(`/courses/modules/${encodeURIComponent(moduleId)}/lessons`, {
      method: 'POST',
      body: payload,
    }),

  listVideoAssets: () => apiRequest<VideoAssetRecord[]>('/video-assets'),

  registerVideoAsset: (payload: {
    provider: VideoProviderCode;
    providerVideoId: string;
    title: string;
    encryptionMode: VideoEncryptionCode;
    durationSeconds?: number;
    availableQualities?: string[];
  }) =>
    apiRequest<VideoAssetRecord>('/video-assets', {
      method: 'POST',
      body: payload,
    }),

  listWatermarkProfiles: () => apiRequest<WatermarkProfileRecord[]>('/watermark-profiles'),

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
    apiRequest<WatermarkProfileRecord>('/watermark-profiles', {
      method: 'POST',
      body: payload,
    }),

  listSecurityIncidents: () => apiRequest<VideoSecurityIncidentRecord[]>('/video-security/incidents'),

  uploadBook: (payload: {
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
    requiredTier: AccountTierCode;
    isPreview?: boolean;
    publishStatus?: PublishStatusCode;
  }) =>
    apiRequest<{ id: string }>('/books', {
      method: 'POST',
      body: payload,
    }),

  createQuiz: (payload: {
    courseId: string;
    moduleId?: string;
    titleAr: string;
    titleEn: string;
    descriptionAr?: string;
    descriptionEn?: string;
    durationMinutes: number;
    passScorePercent: number;
    maxAttempts?: number | null;
    shuffleQuestions?: boolean;
    shuffleOptions?: boolean;
    showExplanationsAfter?: boolean;
    publishStatus?: PublishStatusCode;
  }) =>
    apiRequest<{ id: string }>('/quizzes', {
      method: 'POST',
      body: payload,
    }),

  addQuestion: (
    quizId: string,
    payload: {
      sortOrder: number;
      questionType: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE';
      promptAr: string;
      promptEn: string;
      explanationAr?: string;
      explanationEn?: string;
      points: number;
      options: Array<{ sortOrder: number; labelAr: string; labelEn: string; isCorrect: boolean }>;
    },
  ) =>
    apiRequest<{ id: string }>(`/quizzes/${encodeURIComponent(quizId)}/questions`, {
      method: 'POST',
      body: payload,
    }),

  createLiveSession: (payload: {
    instructorId?: string;
    titleAr: string;
    titleEn: string;
    descriptionAr: string;
    descriptionEn: string;
    startAt: string;
    endAt: string;
    timezone?: string;
    capacity: number;
    requiredTier: AccountTierCode;
  }) =>
    apiRequest<{ id: string }>('/live-sessions', {
      method: 'POST',
      body: payload,
    }),

  recordAttendance: (sessionId: string, payload: { userId: string; attended: boolean }) =>
    apiRequest<{ recorded: boolean }>(`/live-sessions/${encodeURIComponent(sessionId)}/attendance`, {
      method: 'POST',
      body: payload,
    }),

  linkSessionRecording: (sessionId: string, videoAssetId: string) =>
    apiRequest<{ linked: boolean }>(`/live-sessions/${encodeURIComponent(sessionId)}/recording`, {
      method: 'POST',
      body: { videoAssetId },
    }),
};

export const adminDashboardApi = {
  getAnalyticsOverview: () => apiRequest<AdminAnalyticsOverview>('/admin/analytics/overview'),

  listUsers: (query: {
    page?: number;
    limit?: number;
    search?: string;
    roleCode?: string;
    status?: UserStatusCode | '';
  }) =>
    apiRequest<PaginatedResponse<UserProfileRecord>>(
      `/users${qs({
        page: query.page ?? 1,
        limit: query.limit ?? 15,
        search: query.search,
        roleCode: query.roleCode,
        status: query.status || undefined,
      })}`,
    ),

  updateUserStatus: (userId: string, status: UserStatusCode, reason: string) =>
    apiRequest<UserProfileRecord>(`/users/${encodeURIComponent(userId)}/status`, {
      method: 'PATCH',
      body: { status, reason },
    }),

  assignUserRole: (userId: string, roleId: string, reason: string) =>
    apiRequest<UserProfileRecord>(`/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      body: { roleId, reason },
    }),

  forceLogoutUser: (userId: string, reason: string) =>
    apiRequest<{ loggedOut: boolean }>(`/users/${encodeURIComponent(userId)}/force-logout`, {
      method: 'POST',
      body: { reason },
    }),

  listRoles: () => apiRequest<RoleRecord[]>('/admin/rbac/roles'),

  listPermissions: () => apiRequest<PermissionRecord[]>('/admin/rbac/permissions'),

  updateRolePermissions: (
    roleId: string,
    payload: {
      permissionCodes: string[];
      requireMfa?: boolean;
      recommendMfa?: boolean;
      reason: string;
    },
  ) =>
    apiRequest<RoleRecord>(`/admin/rbac/roles/${encodeURIComponent(roleId)}/permissions`, {
      method: 'PUT',
      body: payload,
    }),

  listAuditLogs: (query: { page?: number; limit?: number; action?: string; actorId?: string }) =>
    apiRequest<PaginatedResponse<AuditLogRecord>>(
      `/admin/audit-logs${qs({
        page: query.page ?? 1,
        limit: query.limit ?? 20,
        action: query.action,
        actorId: query.actorId,
      })}`,
    ),

  listAccountTiers: () => apiRequest<AccountTierRecord[]>('/account-tiers'),

  updateAccountTier: (
    tierId: string,
    payload: {
      maxCourseLevelOrder?: number;
      allowExclusiveCourses?: boolean;
      allowAllBooks?: boolean;
      monthlyLiveSessionsLimit?: number | null;
      allowPrivateVipSessions?: boolean;
      quizMaxAttempts?: number | null;
      maxConcurrentVideoDevices?: number;
      certificateEligible?: boolean;
      exclusiveCertificatesEligible?: boolean;
      reason: string;
    },
  ) =>
    apiRequest<AccountTierRecord>(`/account-tiers/${encodeURIComponent(tierId)}`, {
      method: 'PUT',
      body: payload,
    }),

  listInstructors: (search?: string) =>
    apiRequest<PaginatedResponse<InstructorRecord>>(
      `/instructors${qs({ page: 1, limit: 30, search })}`,
    ),

  createInstructor: (payload: {
    userId: string;
    specialtyAr: string;
    specialtyEn: string;
    bioAr: string;
    bioEn: string;
  }) =>
    apiRequest<InstructorRecord>('/instructors', {
      method: 'POST',
      body: payload,
    }),

  listClients: (query: {
    page?: number;
    limit?: number;
    search?: string;
    accountTierCode?: AccountTierCode | '';
  }) =>
    apiRequest<PaginatedResponse<ClientRecord>>(
      `/admin/clients${qs({
        page: query.page ?? 1,
        limit: query.limit ?? 15,
        search: query.search,
        accountTierCode: query.accountTierCode || undefined,
      })}`,
    ),

  overrideClientTier: (
    clientId: string,
    payload: { accountTierCode: AccountTierCode; reason: string; lockManualOverride?: boolean },
  ) =>
    apiRequest<ClientRecord>(`/admin/clients/${encodeURIComponent(clientId)}/tier-override`, {
      method: 'POST',
      body: payload,
    }),

  syncFxboClient: (userId: string) =>
    apiRequest<{ synced: boolean }>(`/admin/fxbo/clients/${encodeURIComponent(userId)}/sync`, {
      method: 'POST',
    }),

  revokeCertificate: (certId: string, reason: string) =>
    apiRequest<{ revoked: boolean }>(`/certificates/${encodeURIComponent(certId)}/revoke`, {
      method: 'POST',
      body: { reason },
    }),

  reissueCertificate: (certId: string) =>
    apiRequest<{ reissued: boolean }>(`/certificates/${encodeURIComponent(certId)}/reissue`, {
      method: 'POST',
    }),

  listCmsSections: () => apiRequest<CmsSectionRecord[]>('/cms/sections'),

  upsertCmsSection: (
    key: string,
    payload: {
      titleAr: string;
      titleEn: string;
      payloadJson: Record<string, unknown>;
      publishStatus: PublishStatusCode;
    },
  ) =>
    apiRequest<CmsSectionRecord>(`/cms/sections/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: payload,
    }),

  listRegulatoryLicenses: () => apiRequest<RegulatoryLicenseRecord[]>('/cms/regulatory-licenses'),

  upsertRegulatoryLicense: (code: string, payload: Omit<RegulatoryLicenseRecord, 'id' | 'code'>) =>
    apiRequest<RegulatoryLicenseRecord>(`/cms/regulatory-licenses/${encodeURIComponent(code)}`, {
      method: 'PUT',
      body: payload,
    }),

  getFxboStatus: () => apiRequest<FxboAdminStatusRecord>('/admin/fxbo/status'),

  listFxboWebhooks: (query: { page?: number; limit?: number; status?: string; eventType?: string }) =>
    apiRequest<PaginatedResponse<FxboWebhookEventRecord>>(
      `/admin/fxbo/webhooks${qs({
        page: query.page ?? 1,
        limit: query.limit ?? 20,
        status: query.status,
        eventType: query.eventType,
      })}`,
    ),

  retryFxboWebhook: (id: string) =>
    apiRequest<{ queued: boolean }>(`/admin/fxbo/webhooks/${encodeURIComponent(id)}/retry`, {
      method: 'POST',
    }),

  getRoleLabels: (): Record<UserRoleCode, string> => ({
    SUPER_ADMIN: 'SUPER_ADMIN',
    ACADEMY_MANAGER: 'ACADEMY_MANAGER',
    CONTENT_EDITOR: 'CONTENT_EDITOR',
    INSTRUCTOR: 'INSTRUCTOR',
    SUPPORT_AGENT: 'SUPPORT_AGENT',
    STUDENT: 'STUDENT',
  }),
};
