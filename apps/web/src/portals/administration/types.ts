import type {
  AccountTierRecord,
  AdminAnalyticsOverview,
  AuditLogRecord,
  ClientRecord,
  CmsSectionRecord,
  FxboWebhookEventRecord,
  InstructorRecord,
  PermissionRecord,
  PublishStatusCode,
  RegulatoryLicenseRecord,
  RoleRecord,
  StudentCertificateRecord,
  UserProfileRecord,
  UserStatusCode,
  VideoAssetRecord,
  VideoEncryptionCode,
  VideoProviderCode,
  VideoSecurityIncidentRecord,
  WatermarkProfileRecord,
  WatermarkScopeCode,
} from '@/lib/api/dashboard-types';
import type { AccountTierCode, PaginatedResponse, UserRoleCode } from '@/lib/api/types';

export type KycStatusCode = 'NOT_STARTED' | 'PENDING' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';
export type TradingAccountSubtype = 'DEMO' | 'STP' | 'ECN' | 'PAMM' | 'SWAP_FREE';
export type ReviewStatusCode = 'PENDING' | 'APPROVED' | 'HIDDEN';
export type InstructorComplianceCode = 'ON_TIME' | 'LATE' | 'ABSENT' | 'EXCUSED';
export type BackupJobTypeCode = 'BACKUP' | 'RESTORE_TEST' | 'RESTORE';
export type BackupStatusCode = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';
export type TicketPriorityCode = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type TicketStatusCode = 'OPEN' | 'IN_PROGRESS' | 'WAITING_USER' | 'RESOLVED' | 'CLOSED';

export type AdminExtendedAnalyticsOverview = AdminAnalyticsOverview & {
  learning: AdminAnalyticsOverview['learning'] & {
    pendingEssayReviews?: number;
  };
  kycSummary?: Record<KycStatusCode, number>;
  support?: {
    openTickets: number;
  };
  instructorQuality?: {
    averageApprovedRating: number | null;
    totalApprovedRatings: number;
  };
  backups?: {
    latestJob: {
      id: string;
      jobType: BackupJobTypeCode;
      triggerType: string;
      status: BackupStatusCode;
      encrypted: boolean;
      sizeBytes: number | null;
      createdAt: string;
      finishedAt?: string | null;
    } | null;
  };
  fxboDualStatus?: FxboDualStatusRecord | null;
};

export interface FxboAdapterStatusSnapshot {
  mode: 'MOCK' | 'HTTP';
  health: { healthy: boolean; latencyMs?: number; detail?: string };
  circuitBreaker: {
    state: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
    failures?: number;
    openedAt?: string | null;
  };
}

export interface FxboDualStatusRecord {
  adapterMode: 'MOCK' | 'HTTP';
  health: { healthy: boolean; latencyMs?: number; detail?: string };
  circuitBreaker: { state: 'CLOSED' | 'OPEN' | 'HALF_OPEN' };
  restApi: FxboAdapterStatusSnapshot;
  clientApi: FxboAdapterStatusSnapshot;
  webhookCounts: Record<string, number>;
  configurationChecklist: {
    baseUrlConfigured: boolean;
    apiKeyConfigured: boolean;
    clientApiBaseUrlConfigured: boolean;
    clientApiKeyConfigured: boolean;
    webhookSecretConfigured: boolean;
    ssoSecretConfigured: boolean;
  };
  generatedAt?: string;
}

export interface AdminInstructorRecord extends Omit<InstructorRecord, 'user'> {
  isVerified?: boolean;
  isActive?: boolean;
  avatarObjectKey?: string | null;
  createdAt?: string;
  user: {
    id: string;
    fullName: string;
    shortName?: string | null;
    academyId?: string;
    email?: string;
    status?: UserStatusCode;
  };
}

export interface AdminClientExtendedRecord extends Omit<ClientRecord, 'email' | 'accountTier'> {
  email?: string;
  shortName?: string | null;
  preferredLocale?: 'ar' | 'en';
  tierSource?: string;
  tierOverrideExpiresAt?: string | null;
  lastLoginAt?: string | null;
  accountTier: { code: 'GUEST' | AccountTierCode; nameAr: string; nameEn: string };
  tradingAccountType?: TradingAccountSubtype | null;
  kycStatus?: KycStatusCode | null;
  fxboLink?: {
    fxboClientId?: string | null;
    status?: string;
    accountStatus?: string;
    accountType?: string;
    tradingAccountType?: TradingAccountSubtype;
    kycStatus?: KycStatusCode;
    manualOverrideLocked?: boolean;
    lastSyncedAt?: string | null;
  } | null;
  _count?: {
    enrollments: number;
    certificates: number;
    sessionBookings: number;
    quizAttempts: number;
  };
}

export interface AdminKycRecord {
  id: string;
  userId: string;
  status: KycStatusCode;
  fxboKycStatus?: KycStatusCode | null;
  fxboClientId?: string | null;
  provider?: string;
  providerName?: string;
  externalKycRef?: string | null;
  manualEditLocked: boolean;
  requireVerifiedForAdvanced: boolean;
  sanitizedRejectReason?: string | null;
  lastSyncedAt?: string | null;
  fxboSyncedAt?: string | null;
  verifiedAt?: string | null;
  reviewedAt?: string | null;
  expiresAt?: string | null;
  updatedAt: string;
  user?: {
    id: string;
    academyId: string;
    fullName: string;
    email?: string;
    accountTier?: { code: 'GUEST' | AccountTierCode; nameAr?: string; nameEn?: string };
  };
  reviewedBy?: { id: string; fullName: string } | null;
}

export interface InstructorContractRecord {
  id: string;
  instructorId: string;
  contractTitle: string;
  revenueSharePct: number;
  fixedRetainerUsd: number;
  termsNotes?: string | null;
  effectiveFrom: string;
  effectiveTo?: string | null;
  isActive: boolean;
  acceptedByInstructorAt?: string | null;
  approvedBy?: { id: string; fullName: string; academyId?: string } | null;
  createdAt: string;
}

export interface InstructorAttendanceRecord {
  id: string;
  instructorId: string;
  liveSessionId: string;
  joinedAt?: string | null;
  leftAt?: string | null;
  durationMinutes?: number | null;
  complianceStatus: InstructorComplianceCode;
  notes?: string | null;
  createdAt: string;
  instructor?: {
    id: string;
    user: { id?: string; fullName: string; academyId?: string; email?: string };
  };
  liveSession?: {
    id: string;
    titleAr: string;
    titleEn: string;
    startAt: string;
    endAt?: string;
  };
}

export interface InstructorAttendanceReportResponse {
  items: InstructorAttendanceRecord[];
  summary: Array<{ complianceStatus: InstructorComplianceCode; count: number }>;
  meta: PaginatedResponse<InstructorAttendanceRecord>['meta'];
}

export interface AdminReviewsBundle {
  courseReviews: Array<{
    id: string;
    courseId: string;
    rating: number;
    comment?: string | null;
    status: ReviewStatusCode;
    createdAt: string;
    course?: { id: string; slug?: string; titleAr: string; titleEn: string };
    student?: { id: string; fullName: string; academyId: string };
    user?: { id: string; fullName: string; academyId: string };
  }>;
  instructorRatings: Array<{
    id: string;
    instructorId: string;
    rating: number;
    comment?: string | null;
    status: ReviewStatusCode;
    createdAt: string;
    instructor?: { id: string; user: { id?: string; fullName: string; academyId?: string } };
    student?: { id: string; fullName: string; academyId: string };
    user?: { id: string; fullName: string; academyId: string };
  }>;
}

export interface BackupPolicyRecord {
  id: string;
  name: string;
  cronExpression: string;
  retentionDays: number;
  encryptionEnabled: boolean;
  destinationBucket: string;
  isActive: boolean;
  lastRunAt?: string | null;
  updatedAt: string;
}

export interface BackupJobRecord {
  id: string;
  policyId?: string | null;
  jobType: BackupJobTypeCode;
  triggerType: string;
  status: BackupStatusCode;
  sizeBytes?: number | null;
  checksumSha256?: string | null;
  encrypted: boolean;
  targetSourceJobId?: string | null;
  errorSummary?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  createdAt: string;
  requestedBy?: { id: string; fullName: string; roleCode?: string } | null;
}

export interface AdminSupportTicketRecord {
  id: string;
  ticketNumber: string;
  portalType: 'CLIENTS' | 'INSTRUCTORS' | 'ADMINISTRATION';
  priority: TicketPriorityCode;
  status: TicketStatusCode;
  category: string;
  subject: string;
  externalServiceDeskRef?: string | null;
  createdAt: string;
  updatedAt: string;
  requester?: { id: string; fullName: string; email: string };
  assignedAgent?: { id: string; fullName: string } | null;
  _count?: { messages: number };
}

export interface AdminAnnouncementRecord {
  id: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  targetPortal?: 'CLIENTS' | 'INSTRUCTORS' | 'ADMINISTRATION' | null;
  targetTierCode?: AccountTierCode | null;
  isPinned: boolean;
  isActive: boolean;
  publishedAt: string;
  expiresAt?: string | null;
}

export interface AdminLoyaltySettingsRecord {
  id?: string;
  enabled: boolean;
  lessonCompletePoints: number;
  quizPassPoints: number;
  liveAttendancePoints: number;
  dailyStreakBonusPoints: number;
  referralBonusPoints: number;
  updatedAt?: string;
}

export type {
  AccountTierCode,
  AccountTierRecord,
  AuditLogRecord,
  CmsSectionRecord,
  FxboWebhookEventRecord,
  InstructorRecord,
  PaginatedResponse,
  PermissionRecord,
  PublishStatusCode,
  RegulatoryLicenseRecord,
  RoleRecord,
  StudentCertificateRecord,
  UserProfileRecord,
  UserRoleCode,
  UserStatusCode,
  VideoAssetRecord,
  VideoEncryptionCode,
  VideoProviderCode,
  VideoSecurityIncidentRecord,
  WatermarkProfileRecord,
  WatermarkScopeCode,
};
