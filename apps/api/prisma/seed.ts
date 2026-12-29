import {
  AccountTierCode,
  AnnouncementTarget,
  LessonType,
  LiveProviderType,
  LiveSessionStatus,
  PrismaClient,
  PublishStatus,
  QuestionType,
  ThemeMode,
  TierSource,
  TradingPlatformCode,
  UserStatus,
  VideoAssetStatus,
  VideoEncryptionMode,
  VideoProvider,
  WatermarkScope,
} from '@prisma/client';
import { randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

// Deterministic UUIDs make every relational seed record 100% idempotent across re-runs.
const SEED_IDS = {
  demoInstructorUser: '11111111-1111-4111-8111-111111111001',
  demoInstructorProfile: '11111111-1111-4111-8111-111111111002',
  sampleVideoAssetIntro: '22222222-2222-4222-8222-222222222001',
  sampleVideoAssetCore: '22222222-2222-4222-8222-222222222002',
  sampleCourse: '33333333-3333-4333-8333-333333333001',
  sampleModule: '33333333-3333-4333-8333-333333333002',
  sampleQuiz: '44444444-4444-4444-8444-444444444001',
  sampleQuestion1: '44444444-4444-4444-8444-444444444101',
  sampleQuestion2: '44444444-4444-4444-8444-444444444102',
  sampleQuestion3: '44444444-4444-4444-8444-444444444103',
  sampleWatermarkDefault: '55555555-5555-4555-8555-555555555001',
  sampleLiveSession: '66666666-6666-4666-8666-666666666001',
  sampleInstructorContract: '77777777-7777-4777-8777-777777777001',
  defaultBackupPolicy: '88888888-8888-4888-8888-888888888001',
  sampleAnnouncement: '99999999-9999-4999-8999-999999999001',
} as const;

interface PermissionSeed {
  code: string;
  resource: string;
  action: string;
  descriptionAr: string;
  descriptionEn: string;
}

const PERMISSIONS: PermissionSeed[] = [
  { code: 'analytics:read_all', resource: 'analytics', action: 'read_all', descriptionAr: 'عرض جميع إحصائيات الأكاديمية', descriptionEn: 'View all academy analytics' },
  { code: 'analytics:read_content', resource: 'analytics', action: 'read_content', descriptionAr: 'عرض إحصائيات المحتوى', descriptionEn: 'View content analytics' },
  { code: 'analytics:read_own', resource: 'analytics', action: 'read_own', descriptionAr: 'عرض إحصائيات الكورسات المسندة', descriptionEn: 'View own course analytics' },
  { code: 'analytics:read_support', resource: 'analytics', action: 'read_support', descriptionAr: 'عرض إحصائيات الدعم والحجوزات', descriptionEn: 'View support analytics' },
  { code: 'users:manage_staff', resource: 'users', action: 'manage_staff', descriptionAr: 'إدارة حسابات الموظفين', descriptionEn: 'Manage staff accounts' },
  { code: 'users:suspend', resource: 'users', action: 'suspend', descriptionAr: 'إيقاف وتفعيل المستخدمين', descriptionEn: 'Suspend and reactivate users' },
  { code: 'rbac:write', resource: 'rbac', action: 'write', descriptionAr: 'تعديل الأدوار والصلاحيات', descriptionEn: 'Modify roles and permissions' },
  { code: 'audit:read_all', resource: 'audit', action: 'read_all', descriptionAr: 'استعراض كامل سجل التدقيق', descriptionEn: 'View full audit log' },
  { code: 'audit:read_operational', resource: 'audit', action: 'read_operational', descriptionAr: 'استعراض سجل التدقيق التشغيلي', descriptionEn: 'View operational audit log' },
  { code: 'integrations:secrets', resource: 'integrations', action: 'secrets', descriptionAr: 'إدارة مفاتيح التكامل والأسرار', descriptionEn: 'Manage integration keys and secrets' },
  { code: 'fxbo:monitor', resource: 'fxbo', action: 'monitor', descriptionAr: 'مراقبة حالة تكامل FXBackOffice', descriptionEn: 'Monitor FXBackOffice integration' },
  { code: 'fxbo:resync', resource: 'fxbo', action: 'resync', descriptionAr: 'إعادة مزامنة حسابات FXBackOffice', descriptionEn: 'Trigger FXBackOffice resynchronization' },
  { code: 'fxbo:read_single', resource: 'fxbo', action: 'read_single', descriptionAr: 'عرض حالة ربط طالب واحد للدعم', descriptionEn: 'Read single student FXBO link status' },
  { code: 'instructors:write', resource: 'instructors', action: 'write', descriptionAr: 'إدارة ملفات المحاضرين', descriptionEn: 'Manage instructor profiles' },
  { code: 'instructors:read', resource: 'instructors', action: 'read', descriptionAr: 'عرض المحاضرين', descriptionEn: 'View instructors' },
  { code: 'students:read', resource: 'students', action: 'read', descriptionAr: 'عرض بيانات الطلاب', descriptionEn: 'View student profiles' },
  { code: 'students:override_tier', resource: 'students', action: 'override_tier', descriptionAr: 'تعديل فئة الطالب يدويًا مع سبب', descriptionEn: 'Manually override student account tier' },
  { code: 'students:notes_write', resource: 'students', action: 'notes_write', descriptionAr: 'إضافة ملاحظات الدعم على الطالب', descriptionEn: 'Add support notes for students' },
  { code: 'tiers:write', resource: 'tiers', action: 'write', descriptionAr: 'تعديل قواعد وحدود فئات الحسابات', descriptionEn: 'Edit account tier rules and entitlements' },
  { code: 'tiers:read', resource: 'tiers', action: 'read', descriptionAr: 'عرض فئات الحسابات', descriptionEn: 'View account tiers' },
  { code: 'courses:write', resource: 'courses', action: 'write', descriptionAr: 'إنشاء وتعديل الكورسات والدروس', descriptionEn: 'Create and edit courses and lessons' },
  { code: 'courses:write_own', resource: 'courses', action: 'write_own', descriptionAr: 'تعديل الكورسات المسندة للمحاضر فقط', descriptionEn: 'Edit assigned instructor courses only' },
  { code: 'courses:publish', resource: 'courses', action: 'publish', descriptionAr: 'نشر وأرشفة الكورسات', descriptionEn: 'Publish and archive courses' },
  { code: 'courses:read', resource: 'courses', action: 'read', descriptionAr: 'عرض الكورسات', descriptionEn: 'View courses' },
  { code: 'video:upload', resource: 'video', action: 'upload', descriptionAr: 'رفع الأصول للفيديو المشفر', descriptionEn: 'Upload encrypted video assets' },
  { code: 'video:upload_own', resource: 'video', action: 'upload_own', descriptionAr: 'رفع فيديو للدروس المسندة', descriptionEn: 'Upload video for assigned lessons' },
  { code: 'video_security:review', resource: 'video_security', action: 'review', descriptionAr: 'مراجعة حوادث حماية الفيديو', descriptionEn: 'Review video security incidents' },
  { code: 'books:write', resource: 'books', action: 'write', descriptionAr: 'إدارة الكتب والمراجع', descriptionEn: 'Manage books and references' },
  { code: 'books:read', resource: 'books', action: 'read', descriptionAr: 'عرض الكتب والمراجع', descriptionEn: 'View books and references' },
  { code: 'quizzes:write', resource: 'quizzes', action: 'write', descriptionAr: 'إدارة الاختبارات وبنك الأسئلة', descriptionEn: 'Manage quizzes and question bank' },
  { code: 'quizzes:write_own', resource: 'quizzes', action: 'write_own', descriptionAr: 'إدارة اختبارات الكورسات المسندة', descriptionEn: 'Manage own course quizzes' },
  { code: 'quizzes:attempt', resource: 'quizzes', action: 'attempt', descriptionAr: 'أداء الاختبارات التعليمية', descriptionEn: 'Attempt educational quizzes' },
  { code: 'certificates:issue', resource: 'certificates', action: 'issue', descriptionAr: 'إصدار الشهادات المعتمدة', descriptionEn: 'Issue verified certificates' },
  { code: 'certificates:revoke', resource: 'certificates', action: 'revoke', descriptionAr: 'إلغاء الشهادات مع سبب موثق', descriptionEn: 'Revoke certificates with reason' },
  { code: 'certificates:read', resource: 'certificates', action: 'read', descriptionAr: 'عرض والتحقق من الشهادات', descriptionEn: 'View and verify certificates' },
  { code: 'live:write', resource: 'live', action: 'write', descriptionAr: 'جدولة وإدارة المحاضرات المباشرة', descriptionEn: 'Schedule and manage live sessions' },
  { code: 'live:write_own', resource: 'live', action: 'write_own', descriptionAr: 'إدارة الجلسات المباشرة المسندة', descriptionEn: 'Manage assigned live sessions' },
  { code: 'live:book', resource: 'live', action: 'book', descriptionAr: 'حجز وحضور المحاضرات المباشرة', descriptionEn: 'Book and attend live sessions' },
  { code: 'live:read', resource: 'live', action: 'read', descriptionAr: 'عرض جدول المحاضرات المباشرة', descriptionEn: 'View live session schedule' },
  { code: 'cms:write', resource: 'cms', action: 'write', descriptionAr: 'تحرير محتوى الصفحات باللغتين', descriptionEn: 'Edit bilingual CMS sections' },
  { code: 'cms:publish', resource: 'cms', action: 'publish', descriptionAr: 'نشر محتوى الصفحات والتراخيص', descriptionEn: 'Publish CMS sections and licenses' },
  { code: 'profile:self', resource: 'profile', action: 'self', descriptionAr: 'إدارة الملف الشخصي والأجهزة الخاصة', descriptionEn: 'Manage own profile and devices' },
  { code: 'kyc:read', resource: 'kyc', action: 'read', descriptionAr: 'عرض حالة توثيق الهوية KYC', descriptionEn: 'View KYC verification status' },
  { code: 'kyc:write', resource: 'kyc', action: 'write', descriptionAr: 'تحديث أو مزامنة حالة KYC', descriptionEn: 'Sync or update KYC status' },
  { code: 'contracts:manage', resource: 'contracts', action: 'manage', descriptionAr: 'إدارة عقود المحاضرين ونسب الأرباح', descriptionEn: 'Manage instructor contracts and revenue share' },
  { code: 'reviews:read', resource: 'reviews', action: 'read', descriptionAr: 'استعراض تقييمات الكورسات والمحاضرين', descriptionEn: 'View course and instructor reviews' },
  { code: 'reviews:moderate', resource: 'reviews', action: 'moderate', descriptionAr: 'اعتماد أو إخفاء التقييمات', descriptionEn: 'Approve or hide reviews' },
  { code: 'backups:read', resource: 'backups', action: 'read', descriptionAr: 'استعراض سياسات وسجل النسخ الاحتياطية', descriptionEn: 'View backup policies and job logs' },
  { code: 'backups:manage', resource: 'backups', action: 'manage', descriptionAr: 'تشغيل واستعادة النسخ الاحتياطية المشفرة', descriptionEn: 'Trigger and restore encrypted backups' },
  { code: 'support:read', resource: 'support', action: 'read', descriptionAr: 'استعراض تذاكر الدعم الفني', descriptionEn: 'View support tickets' },
  { code: 'support:manage', resource: 'support', action: 'manage', descriptionAr: 'إدارة تذاكر الدعم والرد عليها', descriptionEn: 'Manage and reply to support tickets' },
  { code: 'engagement:manage', resource: 'engagement', action: 'manage', descriptionAr: 'إدارة الإعلانات وإعدادات الولاء والمسابقات', descriptionEn: 'Manage announcements, loyalty, and contests' },
  { code: 'qa:answer', resource: 'qa', action: 'answer', descriptionAr: 'الإجابة عن أسئلة الطلاب والتصحيح المقالي', descriptionEn: 'Answer student Q&A and grade essay answers' },
  { code: 'tools:use', resource: 'tools', action: 'use', descriptionAr: 'استخدام حاسبات التداول وأدوات السوق', descriptionEn: 'Use trading calculators and market tools' },
];

const ROLE_SEEDS = [
  {
    code: 'SUPER_ADMIN',
    nameAr: 'المشرف الأعلى',
    nameEn: 'Super Admin',
    descriptionAr: 'تحكم كامل بالنظام والصلاحيات ومفاتيح التكامل وسجل التدقيق',
    descriptionEn: 'Full system control, RBAC, integration secrets, and audit logs',
    requireMfa: true,
    recommendMfa: true,
    permissions: PERMISSIONS.map((p) => p.code),
  },
  {
    code: 'ACADEMY_MANAGER',
    nameAr: 'مدير الأكاديمية',
    nameEn: 'Academy Manager',
    descriptionAr: 'إدارة التشغيل والكورسات والمحاضرين والطلاب والشهادات',
    descriptionEn: 'Manage operations, courses, instructors, students, and certificates',
    requireMfa: true,
    recommendMfa: true,
    permissions: [
      'analytics:read_all',
      'users:suspend',
      'audit:read_operational',
      'fxbo:monitor',
      'fxbo:resync',
      'instructors:write',
      'instructors:read',
      'students:read',
      'students:override_tier',
      'students:notes_write',
      'tiers:write',
      'tiers:read',
      'courses:write',
      'courses:publish',
      'courses:read',
      'video:upload',
      'video_security:review',
      'books:write',
      'books:read',
      'quizzes:write',
      'certificates:issue',
      'certificates:revoke',
      'certificates:read',
      'live:write',
      'live:read',
      'cms:write',
      'cms:publish',
      'profile:self',
      'kyc:read',
      'kyc:write',
      'contracts:manage',
      'reviews:read',
      'reviews:moderate',
      'support:read',
      'support:manage',
      'engagement:manage',
      'qa:answer',
    ],
  },
  {
    code: 'CONTENT_EDITOR',
    nameAr: 'محرر المحتوى',
    nameEn: 'Content Editor',
    descriptionAr: 'إدارة المحتوى والكورسات والكتب وبنك الأسئلة وCMS فقط',
    descriptionEn: 'Manage courses, books, question bank, and CMS only',
    requireMfa: false,
    recommendMfa: true,
    permissions: [
      'analytics:read_content',
      'instructors:read',
      'tiers:read',
      'courses:write',
      'courses:publish',
      'courses:read',
      'video:upload',
      'books:write',
      'books:read',
      'quizzes:write',
      'live:read',
      'cms:write',
      'cms:publish',
      'reviews:read',
      'engagement:manage',
      'profile:self',
    ],
  },
  {
    code: 'INSTRUCTOR',
    nameAr: 'محاضر',
    nameEn: 'Instructor',
    descriptionAr: 'إدارة كورساته ودروسه واختباراته وجلساته وطلابه فقط',
    descriptionEn: 'Manage assigned courses, lessons, quizzes, sessions, and students',
    requireMfa: false,
    recommendMfa: true,
    permissions: [
      'analytics:read_own',
      'instructors:read',
      'students:read',
      'tiers:read',
      'courses:write_own',
      'courses:read',
      'video:upload_own',
      'books:read',
      'quizzes:write_own',
      'live:write_own',
      'live:read',
      'reviews:read',
      'qa:answer',
      'support:read',
      'profile:self',
    ],
  },
  {
    code: 'SUPPORT_AGENT',
    nameAr: 'موظف الدعم',
    nameEn: 'Support Agent',
    descriptionAr: 'عرض بيانات الطالب وحالة الربط والحجوزات لأغراض الدعم',
    descriptionEn: 'View student details, linkage status, and bookings for support',
    requireMfa: false,
    recommendMfa: true,
    permissions: [
      'analytics:read_support',
      'fxbo:read_single',
      'instructors:read',
      'students:read',
      'students:notes_write',
      'tiers:read',
      'courses:read',
      'books:read',
      'certificates:read',
      'live:read',
      'kyc:read',
      'reviews:read',
      'support:read',
      'support:manage',
      'profile:self',
    ],
  },
  {
    code: 'STUDENT',
    nameAr: 'طالب / عميل',
    nameEn: 'Student / Client',
    descriptionAr: 'المتعلّم الموحّد وتُحدّد استحقاقاته التعليمية عبر فئة الحساب',
    descriptionEn: 'Unified learner whose educational entitlements come from account tier',
    requireMfa: false,
    recommendMfa: false,
    permissions: [
      'instructors:read',
      'tiers:read',
      'courses:read',
      'books:read',
      'quizzes:attempt',
      'certificates:read',
      'live:book',
      'live:read',
      'support:read',
      'tools:use',
      'profile:self',
    ],
  },
];

const TIER_SEEDS = [
  {
    code: AccountTierCode.GUEST,
    rank: 0,
    nameAr: 'زائر',
    nameEn: 'Guest',
    descriptionAr: 'تصفح ومعاينات عامة فقط دون تسجيل حساب',
    descriptionEn: 'Browse and view public previews without an account',
    fxboAutoSyncEnabled: false,
    gracePeriodDays: 0,
    entitlement: {
      maxCourseLevelOrder: 0,
      allowExclusiveCourses: false,
      allowAllBooks: false,
      allowedBookCategories: ['preview'],
      monthlyLiveSessionsLimit: 0,
      allowPrivateVipSessions: false,
      quizMaxAttempts: null,
      quizCooldownHours: 24,
      maxConcurrentVideoDevices: 0,
      maxRegisteredDevices: 0,
      certificateEligible: false,
      exclusiveCertificatesEligible: false,
    },
  },
  {
    code: AccountTierCode.ACADEMY_FREE,
    rank: 1,
    nameAr: 'حساب أكاديمية مجاني',
    nameEn: 'Academy Free',
    descriptionAr: 'المستوى الأول والكتب التمهيدية والندوات التعريفية العامة',
    descriptionEn: 'Level 01 courses, introductory books, and public webinars',
    fxboAutoSyncEnabled: true,
    gracePeriodDays: 0,
    entitlement: {
      maxCourseLevelOrder: 1,
      allowExclusiveCourses: false,
      allowAllBooks: false,
      allowedBookCategories: ['introductory'],
      monthlyLiveSessionsLimit: 2,
      allowPrivateVipSessions: false,
      quizMaxAttempts: 2,
      quizCooldownHours: 24,
      maxConcurrentVideoDevices: 1,
      maxRegisteredDevices: 2,
      certificateEligible: false,
      exclusiveCertificatesEligible: false,
    },
  },
  {
    code: AccountTierCode.DEMO_TRADER,
    rank: 2,
    nameAr: 'متداول تجريبي',
    nameEn: 'Demo Trader',
    descriptionAr: 'حساب تجريبي مربوط بـ FXBO: المستويات الأساسية والتطبيقية',
    descriptionEn: 'FXBO-linked demo account: core and applied levels',
    fxboAutoSyncEnabled: true,
    gracePeriodDays: 14,
    entitlement: {
      maxCourseLevelOrder: 2,
      allowExclusiveCourses: false,
      allowAllBooks: false,
      allowedBookCategories: ['introductory', 'practical'],
      monthlyLiveSessionsLimit: 6,
      allowPrivateVipSessions: false,
      quizMaxAttempts: 3,
      quizCooldownHours: 12,
      maxConcurrentVideoDevices: 2,
      maxRegisteredDevices: 3,
      certificateEligible: true,
      exclusiveCertificatesEligible: false,
    },
  },
  {
    code: AccountTierCode.LIVE_CLIENT,
    rank: 3,
    nameAr: 'عميل حقيقي',
    nameEn: 'Live Client',
    descriptionAr: 'حساب تداول حقيقي مفعّل في FXBO: وصول كامل وشهادات معتمدة',
    descriptionEn: 'Active FXBO live client: full curriculum access and verified certificates',
    fxboAutoSyncEnabled: true,
    gracePeriodDays: 14,
    entitlement: {
      maxCourseLevelOrder: 4,
      allowExclusiveCourses: false,
      allowAllBooks: true,
      allowedBookCategories: ['introductory', 'practical', 'advanced', 'strategies'],
      monthlyLiveSessionsLimit: null,
      allowPrivateVipSessions: false,
      quizMaxAttempts: 5,
      quizCooldownHours: 6,
      maxConcurrentVideoDevices: 2,
      maxRegisteredDevices: 4,
      certificateEligible: true,
      exclusiveCertificatesEligible: false,
    },
  },
  {
    code: AccountTierCode.VIP_CLIENT,
    rank: 4,
    nameAr: 'عميل VIP',
    nameEn: 'VIP Client',
    descriptionAr: 'عميل VIP وفق تصنيف FXBO: محتوى حصري وجلسات متابعة خاصة',
    descriptionEn: 'FXBO VIP client: exclusive content and private mentorship sessions',
    fxboAutoSyncEnabled: true,
    gracePeriodDays: 30,
    entitlement: {
      maxCourseLevelOrder: 4,
      allowExclusiveCourses: true,
      allowAllBooks: true,
      allowedBookCategories: ['introductory', 'practical', 'advanced', 'strategies', 'vip_exclusive'],
      monthlyLiveSessionsLimit: null,
      allowPrivateVipSessions: true,
      quizMaxAttempts: 10,
      quizCooldownHours: 1,
      maxConcurrentVideoDevices: 3,
      maxRegisteredDevices: 5,
      certificateEligible: true,
      exclusiveCertificatesEligible: true,
    },
  },
];

const LEVEL_SEEDS = [
  {
    code: '01',
    sortOrder: 1,
    titleAr: 'مبتدئ',
    titleEn: 'Beginner',
    descriptionAr: 'أساسيات الأسواق المالية، أزواج العملات، إدارة الحساب والمصطلحات الجوهرية.',
    descriptionEn: 'Financial market foundations, currency pairs, account basics, and core terminology.',
    requiredTierCode: AccountTierCode.ACADEMY_FREE,
  },
  {
    code: '02',
    sortOrder: 2,
    titleAr: 'متوسط',
    titleEn: 'Intermediate',
    descriptionAr: 'التحليل الفني التطبيقي، قراءة الشموع، هيكل السوق، وبناء خطة التداول.',
    descriptionEn: 'Applied technical analysis, price action, market structure, and trading plans.',
    requiredTierCode: AccountTierCode.DEMO_TRADER,
  },
  {
    code: '03',
    sortOrder: 3,
    titleAr: 'متقدم',
    titleEn: 'Advanced',
    descriptionAr: 'إدارة المخاطر المتقدمة، التحليل الأساسي والاقتصاد الكلي، وعلم نفس التداول.',
    descriptionEn: 'Advanced risk management, macroeconomics, fundamentals, and trading psychology.',
    requiredTierCode: AccountTierCode.LIVE_CLIENT,
  },
  {
    code: '04',
    sortOrder: 4,
    titleAr: 'احترافي',
    titleEn: 'Professional',
    descriptionAr: 'استراتيجيات تنفيذ مؤسسية، تحسين المحافظ، وورش تطبيقية ودراسات حالة حصرية.',
    descriptionEn: 'Institutional execution strategies, portfolio optimization, and exclusive case studies.',
    requiredTierCode: AccountTierCode.LIVE_CLIENT,
  },
];

const LICENSE_SEEDS = [
  {
    code: 'MU_FSC',
    sortOrder: 1,
    jurisdictionAr: 'موريشيوس',
    jurisdictionEn: 'Mauritius',
    entityName: 'INFINOX Limited',
    regulatorLabelAr: 'ترخيص FSC رقم GB20025832',
    regulatorLabelEn: 'FSC License No. GB20025832',
    licenseNumber: 'GB20025832',
    registeredAddress:
      'Credentia International Management, Cyberati Lounge, Ground Floor, The Catalyst Building, 40 Cybercity, Ebene, Republic of Mauritius',
    isPrimaryFour: true,
    isActive: true,
  },
  {
    code: 'AE_CMA',
    sortOrder: 2,
    jurisdictionAr: 'الإمارات العربية المتحدة',
    jurisdictionEn: 'United Arab Emirates',
    entityName: 'INFINOX Financial Consultants L.L.C S.O.C',
    regulatorLabelAr: 'ترخيص CMA من الفئة 5 رقم 20200000379',
    regulatorLabelEn: 'CMA Category 5 License No. 20200000379',
    licenseNumber: '20200000379',
    registeredAddress:
      'Office 203-226, Building Khalid Shaban, Al Garhoud, Dubai, United Arab Emirates',
    isPrimaryFour: true,
    isActive: true,
  },
  {
    code: 'UK_FCA',
    sortOrder: 3,
    jurisdictionAr: 'المملكة المتحدة',
    jurisdictionEn: 'United Kingdom',
    entityName: 'INFINOX Capital Ltd',
    regulatorLabelAr: 'ترخيص FCA رقم FRN 501057',
    regulatorLabelEn: 'FCA License FRN 501057',
    licenseNumber: 'FRN 501057',
    registeredAddress: null,
    isPrimaryFour: true,
    isActive: true,
  },
  {
    code: 'AI_REG',
    sortOrder: 4,
    jurisdictionAr: 'أنغويلا',
    jurisdictionEn: 'Anguilla',
    entityName: 'INFINOX Global Limited',
    regulatorLabelAr: 'رقم الشركة: A000001246',
    regulatorLabelEn: 'Company No. A000001246',
    licenseNumber: 'A000001246',
    registeredAddress: 'Victoria House, The Valley, A-12640, Anguilla',
    isPrimaryFour: true,
    isActive: true,
  },
  {
    code: 'CY_EU_SUPPORT',
    sortOrder: 5,
    jurisdictionAr: 'قبرص (كيان خدمات الدفع والدعم)',
    jurisdictionEn: 'Cyprus (Payment & Support Entity)',
    entityName: 'INFINOX Services EU Limited',
    regulatorLabelAr: 'رقم التسجيل: HE440832',
    regulatorLabelEn: 'Registration No. HE440832',
    licenseNumber: 'HE440832',
    registeredAddress:
      '1st Floor, 8 Georgiou Christoforou Street, Strovolos, 2012, Nicosia, Cyprus',
    isPrimaryFour: false,
    isActive: true,
  },
];

const CMS_SECTIONS = [
  {
    key: 'hero',
    titleAr: 'القسم الرئيسي — الهيرو',
    titleEn: 'Hero Section',
    payloadJson: {
      eyebrowAr: 'الأمر ليس شخصيًا. إنه فقط لمن يستطيعون التعامل مع ذلك.',
      eyebrowEn: "It's not personal. It's only for those who can handle it.",
      headlineAr: 'التداول ليس مناسب للجميع',
      headlineEn: 'Trading is not for everyone',
      academyHeadlineAr: 'مبني للمتداولين. ومدعوم بالخبرة',
      academyHeadlineEn: 'Built for traders. Backed by experience.',
      descriptionAr:
        'إنه مخصّص لمن يحافظون على انضباطهم عند تصاعد المشاعر، وعلى تركيزهم عند تحرّك الأسواق بسرعة، وعلى سيطرتهم عند اشتداد الضغوط.',
      descriptionEn:
        'It is built for those who stay disciplined when emotions run high, focused when markets move fast, and in control under pressure.',
      primaryCtaAr: 'تداول مع INFINOX',
      primaryCtaEn: 'Trade with INFINOX',
      secondaryCtaAr: 'استكشف المسارات التعليمية',
      secondaryCtaEn: 'Explore Academy Tracks',
    },
  },
  {
    key: 'stats',
    titleAr: 'الإحصائيات الرئيسية',
    titleEn: 'Key Statistics',
    payloadJson: {
      items: [
        { value: '2009', labelAr: 'سنة التأسيس', labelEn: 'Year Founded', dir: 'ltr' },
        { value: '+900', labelAr: 'أداة مالية', labelEn: 'Financial Instruments', dir: 'ltr' },
        { value: '24/7', labelAr: 'دعم متواصل', labelEn: 'Dedicated Support', dir: 'ltr' },
        { value: '4', labelAr: 'أطر تنظيمية رئيسية', labelEn: 'Core Regulatory Frameworks', dir: 'ltr' },
      ],
    },
  },
  {
    key: 'about',
    titleAr: 'مبني للمتداولين. ومدعوم بالخبرة',
    titleEn: 'Built for Traders. Backed by Experience',
    payloadJson: {
      headlineAr: 'مبني للمتداولين. ومدعوم بالخبرة',
      headlineEn: 'Built for traders. Backed by experience.',
      bodyAr:
        'تأسست شركة INFINOX عام 2009، وهي وسيط عالمي لتداول العملات الأجنبية (FX) والعقود مقابل الفروقات (CFDs)، وتوفر إمكانية الوصول إلى أكثر من 900 أداة مالية، ومنصات موثوقة، ودعمًا على مدار الساعة طوال أيام الأسبوع.',
      bodyEn:
        'Founded in 2009, INFINOX is a global FX and CFDs broker offering access to over 900 financial instruments, reliable platforms, and 24/7 support.',
    },
  },
  {
    key: 'evidence',
    titleAr: 'الادلة لا الوعود',
    titleEn: 'Evidence, Not Promises',
    payloadJson: {
      headlineAr: 'الادلة لا الوعود',
      headlineEn: 'Evidence, not promises',
      bodyAr: 'السجل مهم، وكذلك الخبرة التي تقف وراءه.',
      bodyEn: 'Track record matters, and so does the experience behind it.',
    },
  },
  {
    key: 'regulation_header',
    titleAr: 'منظم. شفاف. مبني على اسس قوية.',
    titleEn: 'Regulated. Transparent. Built on Strong Foundations.',
    payloadJson: {
      headlineAr: 'منظم. شفاف. مبني على اسس قوية.',
      headlineEn: 'Regulated. Transparent. Built on strong foundations.',
      bodyAr:
        'تعمل INFINOX ضمن إطار تنظيمي متعدد الاختصاصات القضائية، صُمّم لتعزيز الثقة والمساءلة والاطمئنان على المدى الطويل.',
      bodyEn:
        'INFINOX operates within a multi-jurisdictional regulatory framework designed to foster trust, accountability, and long-term confidence.',
    },
  },
  {
    key: 'why_infinox',
    titleAr: 'لماذا يختار المتداولون INFINOX',
    titleEn: 'Why Traders Choose INFINOX',
    payloadJson: {
      subtitleAr: 'الثقة تُبنى من خلال جودة التجربة التي تقف وراء كل صفقة.',
      subtitleEn: 'Trust is built through the quality of the experience behind every trade.',
      cards: [
        {
          titleAr: 'نهج اكثر انضباطا',
          titleEn: 'A More Disciplined Approach',
          bodyAr: 'INFINOX مبنية للمتداولين الذين يقدرون الوضوح والتحكم والاستمرارية فوق الضجيج.',
          bodyEn: 'INFINOX is built for traders who value clarity, control, and consistency over noise.',
        },
        {
          titleAr: 'دعم ذو قيمة حقيقية',
          titleEn: 'Support With Real Value',
          bodyAr: '24/7 يساعد الدعم المتميّز على ضمان حصول العملاء على مساعدة فعلية، وليس مجرد إمكانية الوصول إلى الأسواق.',
          bodyEn: '24/7 dedicated support helps ensure clients receive real assistance, not just market access.',
        },
        {
          titleAr: 'الثقة مدمجة من الاساس',
          titleEn: 'Trust Built In From The Start',
          bodyAr: 'استنادًا إلى أسس تنظيمية قوية ونهج أعمال طويل الأمد، INFINOX صممت لكسب الثقة مع مرور الوقت.',
          bodyEn: 'Backed by strong regulatory foundations and a long-term mindset, INFINOX is designed to earn trust over time.',
        },
      ],
    },
  },
  {
    key: 'recognition',
    titleAr: 'معترف بها في مختلف انحاء القطاع',
    titleEn: 'Recognised Across The Industry',
    payloadJson: {
      headlineAr: 'معترف بها في مختلف انحاء القطاع',
      headlineEn: 'Recognised across the industry',
      bodyAr: 'يساعد التقدير المستقل في تعزيز ما يهم اكثر: الاستمرارية والمصداقية وجودة تجربة التداول.',
      bodyEn: 'Independent recognition reinforces what matters most: consistency, credibility, and quality of experience.',
    },
  },
  {
    key: 'pre_footer_cta',
    titleAr: 'تداول مع وسيط بني على الثقة',
    titleEn: 'Trade With a Broker Built on Trust',
    payloadJson: {
      headlineAr: 'تداول مع وسيط بني على الثقة',
      headlineEn: 'Trade with a broker built on trust',
      bodyAr:
        'سواء كنت تبحث عن الوصول إلى الاسواق العالمية، او تجربة تداول اكثر انضباطا، او شريكا وسيطا على المدى الطويل، فقد صممت INFINOX لدعم خطوتك التالية.',
      bodyEn:
        'Whether you seek global market access, a more disciplined trading experience, or a long-term partner, INFINOX is built to support your next step.',
      primaryCtaAr: 'افتح حسابا',
      primaryCtaEn: 'Open an Account',
      secondaryCtaAr: 'اصبح شريكا',
      secondaryCtaEn: 'Become a Partner',
    },
  },
  {
    key: 'risk_warning',
    titleAr: 'تحذير المخاطر الرسمي',
    titleEn: 'Official Risk Warning',
    payloadJson: {
      taglineAr: 'التداول ليس للجميع بل لمن يستطيع التعامل معه فقط',
      taglineEn: 'Trading is not for everyone, only for those who can handle it',
      bodyAr:
        'المشتقات المالية أدوات معقّدة وتنطوي على مخاطر عالية لخسارة الأموال بسرعة نتيجة الرفع المالي. ينبغي أن تفكّر فيما إذا كنت تفهم كيفية عمل المشتقات وما إذا كان بوسعك تحمّل المخاطر العالية لخسارة أموالك.',
      bodyEn:
        'Financial derivatives are complex instruments and come with a high risk of losing money rapidly due to leverage. You should consider whether you understand how derivatives work and whether you can afford to take the high risk of losing your money.',
    },
  },
];

async function main(): Promise<void> {
  const now = new Date();

  // 1. Permissions
  const permissionIdByCode = new Map<string, string>();
  for (const perm of PERMISSIONS) {
    const row = await prisma.permission.upsert({
      where: { code: perm.code },
      update: {
        resource: perm.resource,
        action: perm.action,
        descriptionAr: perm.descriptionAr,
        descriptionEn: perm.descriptionEn,
      },
      create: perm,
    });
    permissionIdByCode.set(row.code, row.id);
  }

  // 2. Roles & Role-Permission mappings
  const roleIdByCode = new Map<string, string>();
  for (const roleSeed of ROLE_SEEDS) {
    const role = await prisma.role.upsert({
      where: { code: roleSeed.code },
      update: {
        nameAr: roleSeed.nameAr,
        nameEn: roleSeed.nameEn,
        descriptionAr: roleSeed.descriptionAr,
        descriptionEn: roleSeed.descriptionEn,
        requireMfa: roleSeed.requireMfa,
        recommendMfa: roleSeed.recommendMfa,
        isSystem: true,
      },
      create: {
        code: roleSeed.code,
        nameAr: roleSeed.nameAr,
        nameEn: roleSeed.nameEn,
        descriptionAr: roleSeed.descriptionAr,
        descriptionEn: roleSeed.descriptionEn,
        requireMfa: roleSeed.requireMfa,
        recommendMfa: roleSeed.recommendMfa,
        isSystem: true,
      },
    });
    roleIdByCode.set(role.code, role.id);

    for (const permCode of roleSeed.permissions) {
      const permissionId = permissionIdByCode.get(permCode);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId,
          },
        },
        update: {},
        create: {
          roleId: role.id,
          permissionId,
        },
      });
    }
  }

  // 3. Account Tiers & Entitlements
  const tierIdByCode = new Map<AccountTierCode, string>();
  for (const tierSeed of TIER_SEEDS) {
    const tier = await prisma.accountTier.upsert({
      where: { code: tierSeed.code },
      update: {
        rank: tierSeed.rank,
        nameAr: tierSeed.nameAr,
        nameEn: tierSeed.nameEn,
        descriptionAr: tierSeed.descriptionAr,
        descriptionEn: tierSeed.descriptionEn,
        fxboAutoSyncEnabled: tierSeed.fxboAutoSyncEnabled,
        gracePeriodDays: tierSeed.gracePeriodDays,
        isActive: true,
      },
      create: {
        code: tierSeed.code,
        rank: tierSeed.rank,
        nameAr: tierSeed.nameAr,
        nameEn: tierSeed.nameEn,
        descriptionAr: tierSeed.descriptionAr,
        descriptionEn: tierSeed.descriptionEn,
        fxboAutoSyncEnabled: tierSeed.fxboAutoSyncEnabled,
        gracePeriodDays: tierSeed.gracePeriodDays,
        isActive: true,
      },
    });
    tierIdByCode.set(tier.code, tier.id);

    await prisma.tierEntitlement.upsert({
      where: { tierId: tier.id },
      update: tierSeed.entitlement,
      create: {
        tierId: tier.id,
        ...tierSeed.entitlement,
      },
    });
  }

  // 4. Course Levels (01 .. 04)
  const levelIdByCode = new Map<string, string>();
  for (const levelSeed of LEVEL_SEEDS) {
    const level = await prisma.courseLevel.upsert({
      where: { code: levelSeed.code },
      update: {
        sortOrder: levelSeed.sortOrder,
        titleAr: levelSeed.titleAr,
        titleEn: levelSeed.titleEn,
        descriptionAr: levelSeed.descriptionAr,
        descriptionEn: levelSeed.descriptionEn,
        requiredTierCode: levelSeed.requiredTierCode,
        isActive: true,
      },
      create: levelSeed,
    });
    levelIdByCode.set(level.code, level.id);
  }

  // 5. Regulatory Licenses (4 primary + EU support entity)
  for (const licenseSeed of LICENSE_SEEDS) {
    await prisma.regulatoryLicense.upsert({
      where: { code: licenseSeed.code },
      update: licenseSeed,
      create: licenseSeed,
    });
  }

  // 6. Official Verbatim CMS Sections
  for (const section of CMS_SECTIONS) {
    await prisma.cmsSection.upsert({
      where: { key: section.key },
      update: {
        titleAr: section.titleAr,
        titleEn: section.titleEn,
        payloadJson: section.payloadJson,
        publishStatus: PublishStatus.PUBLISHED,
        publishedAt: now,
      },
      create: {
        key: section.key,
        titleAr: section.titleAr,
        titleEn: section.titleEn,
        payloadJson: section.payloadJson,
        version: 1,
        publishStatus: PublishStatus.PUBLISHED,
        publishedAt: now,
      },
    });
  }

  // 7. Default Global Watermark Profile
  await prisma.watermarkProfile.upsert({
    where: { id: SEED_IDS.sampleWatermarkDefault },
    update: {
      name: 'العلامة المائية الافتراضية العالمية',
      templateText: '{{academyId}} | {{maskedEmail}} | {{sessionShort}} | {{utcTimestamp}}',
      opacity: 0.28,
      fontSize: 14,
      moveIntervalSeconds: 10,
      rotationDegrees: -18,
      enabled: true,
      isDefault: true,
    },
    create: {
      id: SEED_IDS.sampleWatermarkDefault,
      scope: WatermarkScope.GLOBAL_DEFAULT,
      name: 'العلامة المائية الافتراضية العالمية',
      templateText: '{{academyId}} | {{maskedEmail}} | {{sessionShort}} | {{utcTimestamp}}',
      opacity: 0.28,
      fontSize: 14,
      moveIntervalSeconds: 10,
      rotationDegrees: -18,
      enabled: true,
      isDefault: true,
    },
  });

  // 7.5 Super Admin User (strictly environment-driven — ZERO hardcoded credentials)
  const superAdminRoleId = roleIdByCode.get('SUPER_ADMIN');
  const freeTierId = tierIdByCode.get(AccountTierCode.ACADEMY_FREE);
  const seedAdminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const seedAdminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (superAdminRoleId && freeTierId && seedAdminEmail) {
    const existingAdmin = await prisma.user.findUnique({
      where: { email: seedAdminEmail },
      select: { id: true },
    });

    if (!existingAdmin) {
      if (!seedAdminPassword || seedAdminPassword.length < 16) {
        throw new Error(
          'SEED_ADMIN_PASSWORD must be set and at least 16 characters when creating a new SUPER_ADMIN account.',
        );
      }

      const adminPasswordHash = await argon2.hash(seedAdminPassword, {
        type: argon2.argon2id,
        memoryCost: 65536,
        timeCost: 3,
        parallelism: 1,
        hashLength: 32,
      });

      await prisma.user.upsert({
        where: { email: seedAdminEmail },
        update: {},
        create: {
          academyId: 'INF-ADM-0001',
          email: seedAdminEmail,
          passwordHash: adminPasswordHash,
          fullName: 'System Administrator',
          shortName: 'Admin',
          preferredLocale: 'ar',
          preferredTheme: ThemeMode.DARK,
          status: UserStatus.ACTIVE,
          roleId: superAdminRoleId,
          accountTierId: freeTierId,
          tierSource: TierSource.SYSTEM_DEFAULT,
          emailVerifiedAt: now,
        },
      });
    }
  }

  // 8. Sample Instructor (uses env-supplied hash or locked random non-usable value — ZERO hardcoded credentials)
  const instructorRoleId = roleIdByCode.get('INSTRUCTOR');
  const vipTierId = tierIdByCode.get(AccountTierCode.VIP_CLIENT);
  const level01Id = levelIdByCode.get('01');
  if (!instructorRoleId || !vipTierId || !level01Id) {
    throw new Error('Core seed references missing (INSTRUCTOR role, VIP_CLIENT tier, or level 01).');
  }

  const lockedDemoHash =
    process.env.SEED_INSTRUCTOR_PASSWORD_HASH ??
    `$disabled-seed$${randomBytes(24).toString('hex')}`;

  const instructorUser = await prisma.user.upsert({
    where: { email: 'academy-lead@infinox.example' },
    update: {
      fullName: 'طارق المنصور',
      shortName: 'طارق م.',
      preferredLocale: 'ar',
      preferredTheme: ThemeMode.DARK,
      roleId: instructorRoleId,
      accountTierId: vipTierId,
      tierSource: TierSource.SYSTEM_DEFAULT,
    },
    create: {
      id: SEED_IDS.demoInstructorUser,
      academyId: 'INF-IN-0001',
      email: 'academy-lead@infinox.example',
      passwordHash: lockedDemoHash,
      fullName: 'طارق المنصور',
      shortName: 'طارق م.',
      preferredLocale: 'ar',
      preferredTheme: ThemeMode.DARK,
      status: UserStatus.ACTIVE,
      roleId: instructorRoleId,
      accountTierId: vipTierId,
      tierSource: TierSource.SYSTEM_DEFAULT,
      emailVerifiedAt: now,
    },
  });

  const instructor = await prisma.instructor.upsert({
    where: { userId: instructorUser.id },
    update: {
      isVerified: true,
      isActive: true,
    },
    create: {
      id: SEED_IDS.demoInstructorProfile,
      userId: instructorUser.id,
      bioAr: 'محلل أسواق مالية ومدرب معتمد في إدارة المخاطر وتداول العملات الأجنبية.',
      bioEn: 'Financial market analyst and certified educator in risk management and FX trading.',
      specialtyAr: 'أسواق العملات وإدارة المخاطر',
      specialtyEn: 'FX Markets & Risk Management',
      avatarObjectKey: 'private/instructors/inf-in-0001/avatar.webp',
      isVerified: true,
      isActive: true,
    },
  });

  // 9. Sample Encrypted Video Assets (ZERO raw / MP4 URLs)
  const videoIntro = await prisma.videoAsset.upsert({
    where: {
      provider_providerVideoId: {
        provider: VideoProvider.INTERNAL_SANDBOX,
        providerVideoId: 'infx-vid-intro-001',
      },
    },
    update: {
      status: VideoAssetStatus.ENCRYPTED,
      encryptionMode: VideoEncryptionMode.HLS_AES_128,
      durationSeconds: 420,
      availableQualities: ['360p', '480p', '720p', '1080p'],
    },
    create: {
      id: SEED_IDS.sampleVideoAssetIntro,
      provider: VideoProvider.INTERNAL_SANDBOX,
      providerVideoId: 'infx-vid-intro-001',
      title: 'مقدمة في أسواق العملات الأجنبية',
      status: VideoAssetStatus.ENCRYPTED,
      encryptionMode: VideoEncryptionMode.HLS_AES_128,
      drmKeyReference: 'kms://infinox-academy/keys/vid-intro-001',
      durationSeconds: 420,
      availableQualities: ['360p', '480p', '720p', '1080p'],
      sourceDeletedAt: now,
    },
  });

  const videoCore = await prisma.videoAsset.upsert({
    where: {
      provider_providerVideoId: {
        provider: VideoProvider.INTERNAL_SANDBOX,
        providerVideoId: 'infx-vid-core-002',
      },
    },
    update: {
      status: VideoAssetStatus.ENCRYPTED,
      encryptionMode: VideoEncryptionMode.HLS_AES_128,
      durationSeconds: 960,
      availableQualities: ['360p', '480p', '720p', '1080p'],
    },
    create: {
      id: SEED_IDS.sampleVideoAssetCore,
      provider: VideoProvider.INTERNAL_SANDBOX,
      providerVideoId: 'infx-vid-core-002',
      title: 'قراءة أزواج العملات والنقاط والفروق السعرية',
      status: VideoAssetStatus.ENCRYPTED,
      encryptionMode: VideoEncryptionMode.HLS_AES_128,
      drmKeyReference: 'kms://infinox-academy/keys/vid-core-002',
      durationSeconds: 960,
      availableQualities: ['360p', '480p', '720p', '1080p'],
      sourceDeletedAt: now,
    },
  });

  // 10. Sample Course + Module + Lessons
  const sampleCourse = await prisma.course.upsert({
    where: { slug: 'fx-market-foundations' },
    update: {
      publishStatus: PublishStatus.PUBLISHED,
      levelId: level01Id,
      instructorId: instructor.id,
      targetPlatforms: [
        TradingPlatformCode.MT4,
        TradingPlatformCode.MT5,
        TradingPlatformCode.IX_APP,
      ],
      publishedAt: now,
    },
    create: {
      id: SEED_IDS.sampleCourse,
      slug: 'fx-market-foundations',
      titleAr: 'أساسيات سوق العملات الأجنبية (FX)',
      titleEn: 'Foreign Exchange (FX) Market Foundations',
      summaryAr: 'مدخل منظم لفهم آلية تسعير العملات، الفروق السعرية، والرافعة المالية بانضباط.',
      summaryEn: 'A structured introduction to currency pricing, spreads, and disciplined leverage.',
      descriptionAr:
        'يغطي هذا المسار التمهيدي البنية الأساسية لسوق الفوركس، أزواج العملات الرئيسية والثانوية، ساعات التداول العالمية، وأسس إدارة رأس المال للمبتدئين.',
      descriptionEn:
        'This foundational track covers FX market structure, major and minor pairs, global trading sessions, and core capital protection principles.',
      levelId: level01Id,
      instructorId: instructor.id,
      requiredTier: AccountTierCode.ACADEMY_FREE,
      isExclusive: false,
      targetPlatforms: [
        TradingPlatformCode.MT4,
        TradingPlatformCode.MT5,
        TradingPlatformCode.IX_APP,
      ],
      publishStatus: PublishStatus.PUBLISHED,
      thumbnailKey: 'private/courses/fx-market-foundations/cover.webp',
      estimatedMinutes: 45,
      sortOrder: 1,
      publishedAt: now,
    },
  });

  const sampleModule = await prisma.module.upsert({
    where: {
      courseId_sortOrder: {
        courseId: sampleCourse.id,
        sortOrder: 1,
      },
    },
    update: {
      titleAr: 'الوحدة 01: كيف يعمل سوق الفوركس',
      titleEn: 'Module 01: How the FX Market Works',
    },
    create: {
      id: SEED_IDS.sampleModule,
      courseId: sampleCourse.id,
      sortOrder: 1,
      titleAr: 'الوحدة 01: كيف يعمل سوق الفوركس',
      titleEn: 'Module 01: How the FX Market Works',
      descriptionAr: 'مفاهيم السيولة والجلسات العالمية وأزواج العملات.',
      descriptionEn: 'Liquidity concepts, global sessions, and currency pairs.',
    },
  });

  await prisma.lesson.upsert({
    where: { moduleId_sortOrder: { moduleId: sampleModule.id, sortOrder: 1 } },
    update: { videoAssetId: videoIntro.id, isPreview: true, publishStatus: PublishStatus.PUBLISHED },
    create: {
      moduleId: sampleModule.id,
      sortOrder: 1,
      titleAr: 'نظرة عامة على الأسواق المالية والسيولة',
      titleEn: 'Overview of Financial Markets & Liquidity',
      lessonType: LessonType.ENCRYPTED_VIDEO,
      durationSeconds: 420,
      videoAssetId: videoIntro.id,
      isPreview: true,
      publishStatus: PublishStatus.PUBLISHED,
    },
  });

  await prisma.lesson.upsert({
    where: { moduleId_sortOrder: { moduleId: sampleModule.id, sortOrder: 2 } },
    update: { videoAssetId: videoCore.id, isPreview: false, publishStatus: PublishStatus.PUBLISHED },
    create: {
      moduleId: sampleModule.id,
      sortOrder: 2,
      titleAr: 'أزواج العملات والنقاط (Pips) والفروق السعرية',
      titleEn: 'Currency Pairs, Pips & Spreads',
      lessonType: LessonType.ENCRYPTED_VIDEO,
      durationSeconds: 960,
      videoAssetId: videoCore.id,
      isPreview: false,
      publishStatus: PublishStatus.PUBLISHED,
    },
  });

  await prisma.lesson.upsert({
    where: { moduleId_sortOrder: { moduleId: sampleModule.id, sortOrder: 3 } },
    update: { publishStatus: PublishStatus.PUBLISHED },
    create: {
      moduleId: sampleModule.id,
      sortOrder: 3,
      titleAr: 'دليل الانضباط ومخاطر الرافعة المالية',
      titleEn: 'Discipline Guide & Leverage Risks',
      lessonType: LessonType.ARTICLE,
      durationSeconds: 300,
      isPreview: false,
      contentAr:
        'الرافعة المالية أداة تضخّم الأرباح والخسائر على حدّ سواء. التزم دائمًا بتحديد حجم الصفقة ومستوى إيقاف الخسارة قبل الدخول.',
      contentEn:
        'Leverage magnifies both gains and losses equally. Always define position size and stop-loss levels before entering the market.',
      publishStatus: PublishStatus.PUBLISHED,
    },
  });

  // 11. Sample Quiz + Questions + Options
  const sampleQuiz = await prisma.quiz.upsert({
    where: { id: SEED_IDS.sampleQuiz },
    update: {
      publishStatus: PublishStatus.PUBLISHED,
      passScorePercent: 75,
    },
    create: {
      id: SEED_IDS.sampleQuiz,
      courseId: sampleCourse.id,
      moduleId: sampleModule.id,
      titleAr: 'اختبار أساسيات سوق العملات',
      titleEn: 'FX Market Foundations Quiz',
      descriptionAr: 'قيّم فهمك لأزواج العملات، الفروق السعرية، وإدارة المخاطر الأساسية.',
      descriptionEn: 'Assess your grasp of currency pairs, spreads, and core risk concepts.',
      durationMinutes: 15,
      passScorePercent: 75,
      maxAttempts: 2,
      shuffleQuestions: true,
      shuffleOptions: true,
      showExplanationsAfter: true,
      publishStatus: PublishStatus.PUBLISHED,
    },
  });

  const q1 = await prisma.question.upsert({
    where: { quizId_sortOrder: { quizId: sampleQuiz.id, sortOrder: 1 } },
    update: {},
    create: {
      id: SEED_IDS.sampleQuestion1,
      quizId: sampleQuiz.id,
      sortOrder: 1,
      questionType: QuestionType.MCQ,
      promptAr: 'في الزوج EUR/USD، أي عملة تُسمّى عملة الأساس؟',
      promptEn: 'In the pair EUR/USD, which currency is the base currency?',
      explanationAr: 'العملة الأولى على اليسار (EUR) هي عملة الأساس.',
      explanationEn: 'The first currency listed (EUR) is the base currency.',
      points: 1,
    },
  });

  const q1Options = [
    { sortOrder: 1, labelAr: 'اليورو (EUR)', labelEn: 'Euro (EUR)', isCorrect: true },
    { sortOrder: 2, labelAr: 'الدولار الأمريكي (USD)', labelEn: 'US Dollar (USD)', isCorrect: false },
    { sortOrder: 3, labelAr: 'كلا العملتين بالتساوي', labelEn: 'Both currencies equally', isCorrect: false },
  ];
  for (const opt of q1Options) {
    await prisma.questionOption.upsert({
      where: { questionId_sortOrder: { questionId: q1.id, sortOrder: opt.sortOrder } },
      update: { labelAr: opt.labelAr, labelEn: opt.labelEn, isCorrect: opt.isCorrect },
      create: { questionId: q1.id, ...opt },
    });
  }

  const q2 = await prisma.question.upsert({
    where: { quizId_sortOrder: { quizId: sampleQuiz.id, sortOrder: 2 } },
    update: {},
    create: {
      id: SEED_IDS.sampleQuestion2,
      quizId: sampleQuiz.id,
      sortOrder: 2,
      questionType: QuestionType.TRUE_FALSE,
      promptAr: 'الرافعة المالية تضخّم الأرباح المحتملة فقط ولا تؤثر على حجم الخسائر.',
      promptEn: 'Leverage magnifies potential profits only and does not affect losses.',
      explanationAr: 'خطأ؛ الرافعة المالية تضخّم كلًا من الأرباح والخسائر بنسبة متماثلة.',
      explanationEn: 'False; leverage amplifies both profits and losses proportionally.',
      points: 1,
    },
  });

  const q2Options = [
    { sortOrder: 1, labelAr: 'صحيح', labelEn: 'True', isCorrect: false },
    { sortOrder: 2, labelAr: 'خطأ', labelEn: 'False', isCorrect: true },
  ];
  for (const opt of q2Options) {
    await prisma.questionOption.upsert({
      where: { questionId_sortOrder: { questionId: q2.id, sortOrder: opt.sortOrder } },
      update: { labelAr: opt.labelAr, labelEn: opt.labelEn, isCorrect: opt.isCorrect },
      create: { questionId: q2.id, ...opt },
    });
  }

  const q3 = await prisma.question.upsert({
    where: { quizId_sortOrder: { quizId: sampleQuiz.id, sortOrder: 3 } },
    update: {},
    create: {
      id: SEED_IDS.sampleQuestion3,
      quizId: sampleQuiz.id,
      sortOrder: 3,
      questionType: QuestionType.MULTI_SELECT,
      promptAr: 'اختر جميع العناصر التي تُعد من ممارسات الانضباط وإدارة المخاطر:',
      promptEn: 'Select all practices that represent disciplined risk management:',
      explanationAr: 'تحديد حجم الصفقة ووضع إيقاف الخسارة من ركائز إدارة المخاطر.',
      explanationEn: 'Sizing positions properly and using stop-losses are core risk practices.',
      points: 2,
    },
  });

  const q3Options = [
    { sortOrder: 1, labelAr: 'تحديد إيقاف الخسارة قبل فتح الصفقة', labelEn: 'Setting a stop-loss before entering', isCorrect: true },
    { sortOrder: 2, labelAr: 'المخاطرة بنسبة صغيرة ومنضبطة من الرصيد', labelEn: 'Risking a small fixed percentage per trade', isCorrect: true },
    { sortOrder: 3, labelAr: 'مضاعفة حجم الصفقة عشوائيًا لتعويض خسارة سابقة', labelEn: 'Randomly doubling size to chase losses', isCorrect: false },
  ];
  for (const opt of q3Options) {
    await prisma.questionOption.upsert({
      where: { questionId_sortOrder: { questionId: q3.id, sortOrder: opt.sortOrder } },
      update: { labelAr: opt.labelAr, labelEn: opt.labelEn, isCorrect: opt.isCorrect },
      create: { questionId: q3.id, ...opt },
    });
  }

  // 12. Sample Book (private object key ONLY — zero public download URL)
  await prisma.book.upsert({
    where: { slug: 'fx-beginners-handbook' },
    update: { publishStatus: PublishStatus.PUBLISHED },
    create: {
      slug: 'fx-beginners-handbook',
      titleAr: 'الدليل التمهيدي لتداول العملات الأجنبية',
      titleEn: 'Introductory Guide to FX Trading',
      descriptionAr: 'مرجع منظم يغطي أساسيات التسعير والجلسات وقواعد إدارة المخاطر للمبتدئين.',
      descriptionEn: 'Structured handbook covering pricing basics, sessions, and risk rules.',
      authorName: 'INFINOX Trading Academy',
      category: 'introductory',
      levelId: level01Id,
      storageObjectKey: 'private/books/fx-beginners-handbook-v1.pdf',
      coverObjectKey: 'private/books/fx-beginners-handbook-cover.webp',
      mimeType: 'application/pdf',
      sizeBytes: BigInt(2_458_624),
      pageCount: 48,
      watermarkEnabled: true,
      requiredTier: AccountTierCode.ACADEMY_FREE,
      isPreview: true,
      publishStatus: PublishStatus.PUBLISHED,
    },
  });

  // 13. Sample Live Session (scheduled 7 days ahead)
  const sessionStart = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  sessionStart.setUTCHours(17, 0, 0, 0);
  const sessionEnd = new Date(sessionStart.getTime() + 60 * 60 * 1000);

  await prisma.liveSession.upsert({
    where: { id: SEED_IDS.sampleLiveSession },
    update: {
      instructorId: instructor.id,
      status: LiveSessionStatus.SCHEDULED,
    },
    create: {
      id: SEED_IDS.sampleLiveSession,
      instructorId: instructor.id,
      titleAr: 'ندوة تعريفية: الانضباط وإدارة المخاطر قبل تنفيذ الصفقة الأولى',
      titleEn: 'Intro Webinar: Discipline & Risk Management Before Your First Trade',
      descriptionAr: 'جلسة تفاعلية مفتوحة لطلاب الأكاديمية لاستعراض أساسيات السوق والإجابة عن الأسئلة.',
      descriptionEn: 'An interactive webinar covering market fundamentals and live Q&A.',
      startAt: sessionStart,
      endAt: sessionEnd,
      timezone: 'UTC',
      capacity: 150,
      bookedCount: 0,
      providerType: LiveProviderType.INTERNAL_SANDBOX,
      externalMeetingRef: 'sandbox-room-intro-001',
      recordingVideoAssetId: null,
      requiredTier: AccountTierCode.ACADEMY_FREE,
      status: LiveSessionStatus.SCHEDULED,
    },
  });

  // 14. Instructor Contract, Default Backup Policy, Loyalty Settings & Welcome Announcement
  await prisma.instructorContract.upsert({
    where: { id: SEED_IDS.sampleInstructorContract },
    update: {
      instructorId: instructor.id,
      isActive: true,
    },
    create: {
      id: SEED_IDS.sampleInstructorContract,
      instructorId: instructor.id,
      contractTitle: 'اتفاقية محاضر رئيسي — المسارات التأسيسية',
      revenueSharePct: 30,
      fixedRetainerUsd: 1500,
      termsNotes: 'يشمل إدارة الجلسات الأسبوعية ومراجعة أسئلة الطلاب والاختبارات المقالية.',
      effectiveFrom: now,
      isActive: true,
    },
  });

  await prisma.backupPolicy.upsert({
    where: { name: 'daily-encrypted-backup' },
    update: {
      cronExpression: '15 2 * * *',
      retentionDays: 30,
      encryptionEnabled: true,
      destinationBucket: 'infinox-academy-private-backups',
      isActive: true,
    },
    create: {
      id: SEED_IDS.defaultBackupPolicy,
      name: 'daily-encrypted-backup',
      cronExpression: '15 2 * * *',
      retentionDays: 30,
      encryptionEnabled: true,
      destinationBucket: 'infinox-academy-private-backups',
      isActive: true,
    },
  });

  await prisma.loyaltySetting.upsert({
    where: { key: 'DEFAULT' },
    update: {},
    create: {
      key: 'DEFAULT',
      isEnabled: true,
      contestsEnabled: false,
      pointsPerLesson: 10,
      pointsPerQuizPass: 25,
      pointsPerCourseComplete: 100,
      activeContestTitleAr: 'تحدي الانضباط التعليمي الفصلي',
      activeContestTitleEn: 'Quarterly Trading Discipline Challenge',
    },
  });

  await prisma.announcement.upsert({
    where: { id: SEED_IDS.sampleAnnouncement },
    update: {
      isActive: true,
    },
    create: {
      id: SEED_IDS.sampleAnnouncement,
      titleAr: 'انطلاق التحديث الموحّد لبوابة المتعلمين في أكاديمية INFINOX',
      titleEn: 'Launch of the Unified Client Portal at INFINOX Academy',
      bodyAr:
        'استكشف المسارات التعليمية المصنّفة لمنصات MT4 وMT5 وتطبيق IX، وتابع الجلسات المباشرة وحاسبات التداول المدمجة من بوابة العملاء.',
      bodyEn:
        'Explore structured learning tracks for MT4, MT5, and the IX App, plus live sessions and integrated trading calculators directly from the Clients portal.',
      targetPortal: AnnouncementTarget.CLIENTS,
      isPinned: true,
      isActive: true,
      startsAt: now,
    },
  });

  console.log(
    `[SEED OK] Seeded ${PERMISSIONS.length} permissions, ${ROLE_SEEDS.length} roles, ` +
      `${TIER_SEEDS.length} account tiers, ${LEVEL_SEEDS.length} levels, ` +
      `${LICENSE_SEEDS.length} regulatory entities, ${CMS_SECTIONS.length} CMS sections, ` +
      `plus backup policy, loyalty settings, announcement, and sample curriculum records.`,
  );
}

main()
  .catch((error) => {
    console.error('[SEED FAILED]', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
