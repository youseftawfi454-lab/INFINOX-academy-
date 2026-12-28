import type { AccountTierCode, UserRoleCode } from './types';

export type UserStatusCode = 'ACTIVE' | 'SUSPENDED' | 'LOCKED' | 'PENDING_VERIFICATION';
export type PublishStatusCode = 'DRAFT' | 'REVIEW' | 'IN_REVIEW' | 'PUBLISHED' | 'ARCHIVED';
export type VideoProviderCode =
  | 'INTERNAL_SANDBOX'
  | 'MUX'
  | 'CLOUDFLARE_STREAM'
  | 'BUNNY_STREAM'
  | 'AWS_MEDIA_CONVERT'
  | 'MOCK_ENCRYPTED';
export type VideoEncryptionCode = 'HLS_AES_128' | 'MULTI_DRM_READY';
export type VideoAssetStatusCode =
  | 'UPLOADING'
  | 'QUEUED'
  | 'TRANSCODING'
  | 'UPLOADED'
  | 'PROCESSING'
  | 'ENCRYPTED'
  | 'FAILED'
  | 'ARCHIVED';
export type WatermarkScopeCode = 'GLOBAL_DEFAULT' | 'COURSE' | 'LESSON';
export type WebhookStatusCode = 'PENDING' | 'VERIFIED' | 'PROCESSED' | 'FAILED' | 'DLQ';

export interface UserProfileRecord {
  id: string;
  academyId: string;
  email: string;
  fullName: string;
  shortName?: string | null;
  preferredLocale: 'ar' | 'en';
  status: UserStatusCode;
  roleCode: UserRoleCode;
  role?: { id: string; code: UserRoleCode; nameAr: string; nameEn: string };
  accountTierCode?: AccountTierCode;
  accountTier?: { code: AccountTierCode; nameAr: string; nameEn: string };
  certificateDisplayMode: 'FULL_NAME' | 'FIRST_NAME_INITIAL';
  mfaEnabled: boolean;
  emailVerified: boolean;
  fxboClientId?: string | null;
  createdAt: string;
  lastLoginAt?: string | null;
}

export interface RoleRecord {
  id: string;
  code: UserRoleCode;
  nameAr: string;
  nameEn: string;
  descriptionAr?: string | null;
  descriptionEn?: string | null;
  requireMfa: boolean;
  recommendMfa: boolean;
  permissions: Array<{ id: string; code: string; group?: string; description?: string | null }>;
  _count?: { users: number };
}

export interface PermissionRecord {
  id: string;
  code: string;
  group?: string | null;
  description?: string | null;
}

export interface AccountTierEntitlementRecord {
  id: string;
  maxCourseLevelOrder: number;
  allowExclusiveCourses: boolean;
  allowAllBooks: boolean;
  allowedBookCategories: string[];
  monthlyLiveSessionsLimit: number | null;
  allowPrivateVipSessions: boolean;
  quizMaxAttempts: number | null;
  quizCooldownHours: number;
  maxConcurrentVideoDevices: number;
  maxRegisteredDevices: number;
  certificateEligible: boolean;
  exclusiveCertificatesEligible: boolean;
}

export interface AccountTierRecord {
  id: string;
  code: 'GUEST' | AccountTierCode;
  nameAr: string;
  nameEn: string;
  descriptionAr?: string | null;
  descriptionEn?: string | null;
  rank: number;
  fxboAutoSyncEnabled: boolean;
  gracePeriodDays: number;
  entitlement: AccountTierEntitlementRecord | null;
}

export interface InstructorRecord {
  id: string;
  userId: string;
  specialtyAr?: string | null;
  specialtyEn?: string | null;
  bioAr?: string | null;
  bioEn?: string | null;
  isFeatured?: boolean;
  user: {
    id: string;
    fullName: string;
    shortName?: string | null;
    email?: string;
    status?: UserStatusCode;
  };
  _count?: { courses: number; liveSessions: number };
}

export interface ClientRecord {
  id: string;
  academyId: string;
  email: string;
  fullName: string;
  status: UserStatusCode;
  accountTier: { code: AccountTierCode; nameAr: string; nameEn: string };
  fxboClientId?: string | null;
  fxboLinked?: boolean;
  tierOverrideLocked?: boolean;
  lastSyncedAt?: string | null;
  createdAt: string;
}

export interface AdminAnalyticsOverview {
  students: {
    total: number;
    byTier: Array<{ tierCode: string; nameAr: string; nameEn: string; count: number }>;
  };
  learning: {
    totalEnrollments: number;
    completedEnrollments: number;
    courseCompletionRate: number;
    quizAttemptsSubmitted: number;
    quizPassRate: number;
  };
  certificates: {
    issued: number;
    revoked: number;
  };
  liveSessions: {
    confirmedBookings: number;
    waitlistedBookings: number;
  };
  videoSecurity: {
    activePlaybackSessions: number;
    openSecurityIncidents: number;
  };
  generatedAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorId?: string | null;
  actorRoleCode?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface VideoAssetRecord {
  id: string;
  provider: VideoProviderCode;
  providerVideoId: string;
  title: string;
  encryptionMode: VideoEncryptionCode;
  status: VideoAssetStatusCode;
  durationSeconds: number;
  availableQualities: string[];
  createdAt: string;
}

export interface WatermarkProfileRecord {
  id: string;
  scope: WatermarkScopeCode;
  courseId?: string | null;
  lessonId?: string | null;
  name: string;
  templateText: string;
  opacity: number;
  fontSize: number;
  moveIntervalSeconds: number;
  rotationDegrees: number;
  enabled: boolean;
  isDefault: boolean;
}

export interface VideoSecurityIncidentRecord {
  id: string;
  incidentType: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: string;
  userId?: string | null;
  videoAssetId?: string | null;
  sanitizedDetails?: Record<string, unknown> | null;
  createdAt: string;
}

export interface CmsSectionRecord {
  id?: string;
  key: string;
  titleAr: string;
  titleEn: string;
  payloadJson: Record<string, unknown>;
  publishStatus: PublishStatusCode;
  updatedAt?: string;
}

export interface RegulatoryLicenseRecord {
  id?: string;
  code: string;
  sortOrder: number;
  jurisdictionAr: string;
  jurisdictionEn: string;
  entityName: string;
  regulatorLabelAr: string;
  regulatorLabelEn: string;
  licenseNumber: string;
  registeredAddress?: string | null;
  isPrimaryFour: boolean;
  isActive: boolean;
}

export interface FxboAdminStatusRecord {
  mode: 'MOCK' | 'HTTP';
  healthy: boolean;
  circuitBreakerState: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
  apiKeyConfigured?: boolean;
  webhookSecretConfigured?: boolean;
  queueCounts?: {
    pending?: number;
    failed?: number;
    dlq?: number;
    processed?: number;
  };
  lastCheckAt?: string;
}

export interface FxboWebhookEventRecord {
  id: string;
  eventId: string;
  eventType: string;
  status: WebhookStatusCode;
  attempts: number;
  errorMessage?: string | null;
  createdAt: string;
  processedAt?: string | null;
}

export interface StudentCertificateRecord {
  id: string;
  serialCode: string;
  holderName?: string;
  publicDisplayMode?: 'FULL_NAME' | 'FIRST_NAME_INITIAL';
  course?: { titleAr: string; titleEn: string; slug: string };
  courseTitleAr?: string;
  courseTitleEn?: string;
  issuedAt: string;
  revokedAt?: string | null;
  revokeReason?: string | null;
  status?: 'VALID' | 'REVOKED';
}
