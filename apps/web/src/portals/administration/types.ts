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

export interface AdminUserAcademicSummary {
  enrolledCoursesCount: number;
  completedLessonsCount: number;
  totalEnrolledLessonsCount: number;
  overallProgressPercent: number;
  certificatesCount: number;
  quizAttemptsCount: number;
  liveBookingsCount: number;
  instructorCoursesCount?: number;
  instructorStudentsCount?: number;
}

export interface AdminTopCourseRecord {
  id: string;
  slug: string;
  titleAr: string;
  titleEn: string;
  publishStatus: PublishStatusCode;
  enrollmentsCount: number;
  certificatesCount: number;
}

export type AdminExtendedAnalyticsOverview = AdminAnalyticsOverview & {
  students: AdminAnalyticsOverview['students'] & {
    active7d?: number;
    active30d?: number;
  };
  learning: AdminAnalyticsOverview['learning'] & {
    pendingEssayReviews?: number;
    totalCompletedLessons?: number;
    publishedCourses?: number;
    totalLessonsReady?: number;
    topCourses?: AdminTopCourseRecord[];
  };
  kycSummary?: Record<KycStatusCode, number>;
  support?: {
    openTickets: number;
  };
  instructorQuality?: {
    averageApprovedRating: number | null;
    totalApprovedRatings: number;
    topInstructors?: Array<{
      instructorId: string;
      userId: string;
      fullName: string;
      specialtyAr: string;
      specialtyEn: string;
      coursesCount: number;
      certificatesIssued: number;
      certifiedStudentsCount: number;
      avgCourseRating: number | null;
      reviewsCount: number;
    }>;
    topRatedCourses?: Array<{
      id: string;
      slug: string;
      titleAr: string;
      titleEn: string;
      avgRating: number | null;
      reviewsCount: number;
      enrollmentsCount: number;
      certificatesCount: number;
    }>;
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

export interface AdminPushStatsResponse {
  configured: boolean;
  unavailableReason: 'missing_env' | 'missing_dependency' | null;
  totalSubscriptions: number;
}

export interface AdminBroadcastAudiencePayload {
  audience: 'SINGLE' | 'ALL_STUDENTS' | 'BY_TIER' | 'BY_COURSE' | 'ALL_INSTRUCTORS';
  userId?: string;
  tierCode?: 'GUEST' | AccountTierCode;
  courseId?: string;
}

export interface AdminBroadcastHistoryItem {
  id: string;
  action: string;
  actorRoleCode: string | null;
  entityId: string | null;
  severity: string;
  metadataJson: Record<string, unknown> | null;
  createdAt: string;
  actor?: {
    id: string;
    fullName: string;
    academyId: string;
  } | null;
}

export type AdminUserExtendedRecord = UserProfileRecord & {
  tierSource?: string | null;
  fxboLink?: {
    fxboClientId?: string | null;
    accountType?: string;
    tradingAccountType?: TradingAccountSubtype;
    accountStatus?: string;
    lastSyncedAt?: string | null;
  } | null;
  academicSummary?: AdminUserAcademicSummary;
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

export interface Instructor360CourseMetric {
  id: string;
  slug: string;
  titleAr: string;
  titleEn: string;
  publishStatus: string;
  requiredTier: string;
  lessonsCount: number;
  readyVideosCount: number;
  studentsCount: number;
  completedStudentsCount: number;
  completionPercent: number;
  certificatesCount: number;
  avgRating: number | null;
  reviewsCount: number;
}

export interface Instructor360CertificatesByStudentRow {
  userId: string;
  studentName: string;
  studentCode: string;
  certificatesCount: number;
  courseTitlesAr: string[];
  courseTitlesEn: string[];
  latestIssuedAt: string;
}

export interface Instructor360CertificateRecord {
  id: string;
  serialCode: string;
  userId: string;
  studentName: string;
  studentCode: string;
  courseId: string;
  courseTitleAr: string;
  courseTitleEn: string;
  issuedAt: string;
  revokedAt: string | null;
  revokeReason: string | null;
}

export interface Instructor360ReviewItem {
  id: string;
  courseId: string;
  courseTitleAr: string;
  courseTitleEn: string;
  studentName: string;
  studentCode: string;
  rating: number;
  comment: string | null;
  status: ReviewStatusCode;
  createdAt: string;
}

export interface Instructor360Analytics {
  attributionMode: 'COURSE_INSTRUCTOR';
  profile: {
    id: string;
    userId: string;
    fullName: string;
    academyId: string;
    bioAr: string;
    bioEn: string;
    specialtyAr: string;
    specialtyEn: string;
    avatarObjectKey: string | null;
    isVerified: boolean;
    isActive: boolean;
    createdAt: string;
    email?: string;
    status?: string;
    lastLoginAt?: string | null;
  };
  kpis: {
    totalCourses: number;
    publishedCourses: number;
    draftCourses: number;
    totalUniqueStudents: number;
    totalEnrollments: number;
    completedEnrollments: number;
    averageCompletionPercent: number;
    totalCertificatesIssued: number;
    certifiedStudentsCount: number;
    totalLiveSessions: number;
    totalLiveBookings: number;
    pendingEssayCount: number;
    gradedEssayCount: number;
    avgEssayTurnaroundMinutes: number | null;
    avgCourseRating: number | null;
    courseReviewsCount: number;
    avgInstructorRating: number | null;
    instructorRatingsCount: number;
  };
  courses: Instructor360CourseMetric[];
  certificatesByStudent: Instructor360CertificatesByStudentRow[];
  certificates: Instructor360CertificateRecord[];
  courseReviews: Instructor360ReviewItem[];
  ratingDistribution: Record<'1' | '2' | '3' | '4' | '5', number>;
  pendingEssayAttempts: Array<{
    id: string;
    submittedAt: string | null;
    quizTitleAr: string;
    quizTitleEn: string;
    studentId: string;
    studentName: string;
    studentCode: string;
  }>;
}

export interface AdminInstructorRecord extends Omit<InstructorRecord, 'user'> {
  isVerified?: boolean;
  isActive?: boolean;
  avatarObjectKey?: string | null;
  createdAt?: string;
  metrics?: {
    studentsCount: number;
    certificatesIssuedCount: number;
    certifiedStudentsCount: number;
    averageCourseRating: number | null;
    courseReviewsCount: number;
  };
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
  academicSummary?: AdminUserAcademicSummary;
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

export interface AdminDirectNotificationRecord {
  id: string;
  kind: 'NOTIFICATION' | 'ACTION_REQUEST';
  type: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  actionPath: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface AdminUserOverviewRecord {
  user: {
    id: string;
    academyId: string;
    email: string;
    fullName: string;
    shortName: string;
    phoneMasked: string | null;
    preferredLocale: 'ar' | 'en';
    preferredTheme: 'DARK' | 'LIGHT';
    status: UserStatusCode;
    tierSource: string;
    tierOverrideExpiresAt: string | null;
    certificateDisplayMode: 'FULL_NAME' | 'FIRST_NAME_INITIAL';
    emailVerifiedAt: string | null;
    mfaEnabled: boolean;
    lastLoginAt: string | null;
    suspendedAt: string | null;
    suspendReason: string | null;
    createdAt: string;
    updatedAt: string;
    role: {
      id: string;
      code: UserRoleCode;
      nameAr: string;
      nameEn: string;
      requireMfa: boolean;
      recommendMfa: boolean;
      permissions: string[];
    };
    accountTier: {
      id: string;
      code: AccountTierCode;
      nameAr: string;
      nameEn: string;
      rank: number;
      entitlement: {
        maxCourseLevelOrder: number;
        allowExclusiveCourses: boolean;
        allowAllBooks: boolean;
        monthlyLiveSessionsLimit: number | null;
        allowPrivateVipSessions: boolean;
        quizMaxAttempts: number | null;
        quizCooldownHours: number;
        maxConcurrentVideoDevices: number;
        maxRegisteredDevices: number;
        certificateEligible: boolean;
        exclusiveCertificatesEligible: boolean;
      } | null;
    };
  };
  fxboLink: {
    id: string;
    fxboClientId: string | null;
    accountType: string;
    tradingAccountType: TradingAccountSubtype;
    accountStatus: string;
    kycSyncStatus: string | null;
    lastSyncedAt: string | null;
    syncErrorCount: number;
    lastSyncErrorCode: string | null;
  } | null;
  kycRecord: {
    id: string;
    status: KycStatusCode;
    providerName: string;
    externalKycRef: string | null;
    sanitizedRejectReason: string | null;
    verifiedAt: string | null;
    expiresAt: string | null;
    updatedAt: string;
  } | null;
  availableTiers: Array<{
    id: string;
    code: AccountTierCode;
    nameAr: string;
    nameEn: string;
    rank: number;
  }>;
  metrics: {
    averageCourseCompletion: number;
    enrolledCoursesCount: number;
    completedCoursesCount: number;
    monthlyBookedSessionsCount: number;
    pendingEssayGradingsCount: number;
    certificatesCount: number;
    loyaltyBalance: number;
    activeSessionsCount: number;
    openVideoIncidentsCount: number;
  };
  enrollments: Array<{
    id: string;
    progressPercent: number;
    enrolledAt: string;
    lastAccessedAt: string | null;
    completedAt: string | null;
    instructorId?: string | null;
    instructorName?: string | null;
    course: { id: string; slug: string; titleAr: string; titleEn: string; requiredTier: AccountTierCode };
  }>;
  sessionBookings: Array<{
    id: string;
    status: string;
    bookedAt: string;
    attendedAt: string | null;
    attendanceMinutes: number;
    liveSession: {
      id: string;
      titleAr: string;
      titleEn: string;
      startAt: string;
      endAt: string;
      requiredTier: AccountTierCode;
      status: string;
    };
  }>;
  quizAttempts: Array<{
    id: string;
    attemptNumber: number;
    status: string;
    startedAt: string;
    submittedAt: string | null;
    earnedPoints: number;
    totalPoints: number;
    scorePercent: number | null;
    passed: boolean | null;
    quiz: {
      id: string;
      titleAr: string;
      titleEn: string;
      passScorePercent: number;
      course: { id: string; titleAr: string; titleEn: string };
    };
  }>;
  certificates: Array<{
    id: string;
    serialCode: string;
    issuedAt: string;
    revokedAt: string | null;
    revokeReason: string | null;
    instructorId?: string | null;
    instructorName?: string | null;
    course: { id: string; titleAr: string; titleEn: string };
  }>;
  certificatesByInstructor?: Array<{
    instructorId: string;
    instructorName: string;
    specialtyAr: string;
    specialtyEn: string;
    certificatesCount: number;
    courseTitlesAr: string[];
    courseTitlesEn: string[];
  }>;
  courseReviews?: Array<{
    id: string;
    rating: number;
    comment: string | null;
    status: ReviewStatusCode;
    createdAt: string;
    updatedAt: string;
    course: { id: string; slug: string; titleAr: string; titleEn: string };
  }>;
  loyalty: {
    balance: number;
    ledger: Array<{
      id: string;
      eventType: string;
      pointsDelta: number;
      balanceAfter: number;
      badgeCode: string | null;
      note: string | null;
      createdAt: string;
    }>;
  };
  security: {
    activeRefreshSessions: Array<{
      id: string;
      familyId: string;
      portalType: string;
      deviceLabel: string | null;
      createdAt: string;
      expiresAt: string;
    }>;
    activeVideoSessions: Array<{
      id: string;
      platform: string;
      lastHeartbeatAt: string;
      expiresAt: string;
      videoAsset: { id: string; title: string };
    }>;
    videoIncidents: Array<{
      id: string;
      incidentType: string;
      severity: string;
      status: string;
      createdAt: string;
      videoAsset: { id: string; title: string } | null;
    }>;
  };
  notifications: AdminDirectNotificationRecord[];
  instructor: (Instructor360Analytics & {
    liveSessionsCount?: number;
    pendingEssayAttemptsCount?: number;
    ratingAvg?: number | null;
    ratingCount?: number;
  }) | null;
  auditActivity: Array<{
    id: string;
    actorId: string | null;
    actorRoleCode: string | null;
    action: string;
    entityType: string;
    entityId: string | null;
    severity: string;
    reason: string | null;
    createdAt: string;
  }>;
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
