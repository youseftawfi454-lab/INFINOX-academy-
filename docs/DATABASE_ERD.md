# مخطط قاعدة البيانات — أكاديمية INFINOX التعليمية (PostgreSQL + Prisma)

> **المرجع الفعلي للترحيلات:**
> - `apps/api/prisma/migrations/0001_init/migration.sql` (36 جدولًا أساسيًا)
> - `apps/api/prisma/migrations/0002_portal_isolation_and_modules/migration.sql` (تعديلات `ENUM`، تحديث 5 جداول، وإنشاء 14 جدولًا جديدًا)
>
> **الإجمالي الحالي:** **50 جدولًا** منظّمة حول النواة التعليمية، عزل البوابات، التكامل مع FXBO، الامتثال، الدعم، الولاء، والنسخ الاحتياطي.

---

## 1. الـ Enums المضافة والمعدّلة في `0002_portal_isolation_and_modules`

### تعديلات على Enums قائمة (من `0001_init`)
- `QuestionType`: أُضيفت قيمة `'ESSAY'`.
- `QuizAttemptStatus`: أُضيفت قيمة `'PENDING_MANUAL_REVIEW'`.
- `BookingStatus`: أُضيفت قيمة `'NO_SHOW'`.
- `NotificationType`: أُضيفت `'ANNOUNCEMENT'`, `'SUPPORT_TICKET'`, `'KYC_UPDATE'`, `'BACKUP_ALERT'`.

### Enums جديدة كليًا
| اسم النوع (`ENUM`) | القيم المعتمدة |
|---|---|
| `PortalType` | `ADMINISTRATION`, `INSTRUCTORS`, `CLIENTS` |
| `ThemeMode` | `DARK`, `LIGHT` |
| `TradingAccountSubtype` | `DEMO`, `STP`, `ECN`, `PAMM`, `SWAP_FREE` |
| `KycStatus` | `NOT_STARTED`, `PENDING`, `VERIFIED`, `REJECTED`, `EXPIRED` |
| `ReviewStatus` | `PENDING`, `APPROVED`, `HIDDEN` |
| `QuestionStatus` | `OPEN`, `ANSWERED`, `CLOSED` |
| `TicketPriority` | `LOW`, `MEDIUM`, `HIGH`, `URGENT` |
| `TicketStatus` | `OPEN`, `IN_PROGRESS`, `WAITING_USER`, `RESOLVED`, `CLOSED` |
| `BackupJobType` | `BACKUP`, `RESTORE_TEST`, `RESTORE` |
| `BackupTriggerType` | `SCHEDULED`, `MANUAL_SUPER_ADMIN` |
| `BackupStatus` | `QUEUED`, `RUNNING`, `SUCCEEDED`, `FAILED` |
| `AnnouncementTarget` | `ALL_PORTALS`, `ADMINISTRATION`, `INSTRUCTORS`, `CLIENTS` |
| `LoyaltyEventType` | `LESSON_COMPLETED`, `QUIZ_PASSED`, `COURSE_COMPLETED`, `CONTEST_REWARD`, `ADMIN_ADJUSTMENT` |
| `TradingPlatformCode` | `MT4`, `MT5`, `IX_APP`, `IX_SOCIAL` |
| `TradingToolType` | `PIP_VALUE`, `MARGIN_CALCULATOR`, `SPREAD_COST` |
| `InstructorComplianceStatus` | `ON_TIME`, `LATE`, `ABSENT`, `EXCUSED` |

---

## 2. الجداول الأساسية من `0001_init` (36 جدولًا)

| المجموعة | الجداول |
|---|---|
| **الهوية والصلاحيات (RBAC)** | `roles`, `permissions`, `role_permissions`, `users`, `refresh_tokens`, `email_verification_tokens`, `password_reset_tokens`, `audit_logs` |
| **الحسابات والربط مع FXBO** | `account_tiers`, `tier_entitlements`, `fxbo_links`, `webhook_events` |
| **المحتوى التعليمي والمستويات** | `instructors`, `course_levels`, `courses`, `modules`, `lessons`, `books` |
| **التقدم والتعلّم** | `enrollments`, `lesson_progress`, `lesson_notes` |
| **حماية الفيديو (صفر روابط خام)** | `video_assets`, `video_access_sessions`, `watermark_profiles`, `video_security_incidents` |
| **الاختبارات والشهادات** | `quizzes`, `questions`, `question_options`, `quiz_attempts`, `quiz_answers`, `certificates` |
| **الجلسات المباشرة** | `live_sessions`, `session_bookings` |
| **المحتوى والتراخيص والإشعارات** | `cms_sections`, `regulatory_licenses`, `notifications` |

> **قيد أمان أساسي:** جدول `video_assets` لا يحتوي على أي عمود لروابط الفيديو الخام أو ملفات MP4 القابلة للتنزيل؛ يخزّن معرّفات البث المشفّر لدى المزوّد فقط (`HLS/DASH`). كما لا يخزّن `fxbo_links` أي كلمات مرور تداول أو مستندات `KYC` الحساسة.

---

## 3. التعديلات على الجداول القائمة في `0002_portal_isolation_and_modules`

| الجدول | الأعمدة المضافة | الفهارس والقيود المضافة | الغرض |
|---|---|---|---|
| `users` | `preferred_theme ThemeMode NOT NULL DEFAULT 'DARK'` | — | حفظ تفضيل الوضع الداكن/الفاتح للمستخدم المسجّل |
| `fxbo_links` | `trading_account_type TradingAccountSubtype NOT NULL DEFAULT 'DEMO'`, `kyc_sync_status VARCHAR(48)` | `idx_fxbo_links_trad_type(trading_account_type)` | تمييز نوع حساب التداول وحالة مزامنة KYC دون تخزين مستندات |
| `refresh_tokens` | `portal_type PortalType NOT NULL DEFAULT 'CLIENTS'` | `idx_refresh_tok_usr_prt(user_id, portal_type, revoked_at)`، `idx_refresh_tok_prt_exp(portal_type, expires_at)` | عزل صارم لرموز التحديث لكل بوابة ومنع Cross-Portal Replay |
| `courses` | `target_platforms TradingPlatformCode[] NOT NULL DEFAULT ARRAY['MT4','MT5']` | — | ربط الدورة بالمنصات المدعومة (`MT4`, `MT5`, `IX_APP`, `IX_SOCIAL`) |
| `quiz_answers` | `essay_response TEXT`, `instructor_feedback TEXT`, `graded_by_id UUID`, `graded_at TIMESTAMP(3)` | `idx_q_ans_graded_by` + FK `fk_q_ans_graded_by` → `users(id)` (`ON DELETE SET NULL`) | دعم الأسئلة المقالية (`ESSAY`) والتصحيح اليدوي من المحاضر |

---

## 4. الجداول الجديدة في `0002_portal_isolation_and_modules` (14 جدولًا)

| # | الجدول | الغرض والملاحظات الأمنية | العلاقات الرئيسية (FK) |
|---|---|---|---|
| 1 | `kyc_records` | تتبّع حالة التحقق `KycStatus`، القفل الإداري، وأهلية التداول/المزايا دون حفظ أي ملفات هوية أو جوازات سفر | `user_id` → `users(id)` |
| 2 | `instructor_contracts` | إدارة عقود المحاضرين وشروطهم ومواعيد السريان والإنهاء (بإشراف الإدارة) | `instructor_id` → `instructors(id)` |
| 3 | `instructor_attendance_logs` | سجل التزام وحضور المحاضرين للجلسات المباشرة (`ON_TIME`, `LATE`, `ABSENT`, `EXCUSED`) | `instructor_id` → `instructors(id)`، `live_session_id` → `live_sessions(id)` |
| 4 | `instructor_ratings` | تقييمات الطلاب للمحاضرين مع حالة الإشراف (`PENDING`, `APPROVED`, `HIDDEN`) | `instructor_id` → `instructors(id)`، `user_id` → `users(id)` |
| 5 | `course_reviews` | مراجعات الطلاب للدورات مع الإشراف الإداري قبل النشر العام | `course_id` → `courses(id)`، `user_id` → `users(id)` |
| 6 | `student_questions` | نظام الأسئلة والأجوبة (Q&A) بين الطلاب والمحاضرين مع إدارة الإدارة | `course_id`/`lesson_id`، `user_id`، `instructor_id` |
| 7 | `backup_policies` | سياسات وجدولة النسخ الاحتياطي وفترات الاحتفاظ (`retention`) | — |
| 8 | `backup_jobs` | سجل مهام `BACKUP` / `RESTORE_TEST` / `RESTORE` وحالاتها ومشغّلها (لا تخزّن الأسرار) | `policy_id` → `backup_policies(id)`، `triggered_by_id` → `users(id)` |
| 9 | `support_tickets` | تذاكر الدعم الفني لجميع البوابات مع الأولوية والحالة | `user_id` → `users(id)`، `assigned_to_id` → `users(id)` |
| 10 | `support_messages` | رسائل التذاكر ومرفقاتها المحمية (حد أقصى **5 MiB**، صيغ `PDF/PNG/JPG/WEBP` مع `Magic Bytes`، تُخزّن بمفتاح Private Storage وليس رابطًا عامًا) | `ticket_id` → `support_tickets(id)`، `sender_id` → `users(id)` |
| 11 | `announcements` | الإعلانات الداخلية الموجّهة عبر `AnnouncementTarget` | `created_by_id` → `users(id)` |
| 12 | `loyalty_settings` | إعدادات أوزان نقاط الولاء (`LESSON_COMPLETED`, `QUIZ_PASSED`, `COURSE_COMPLETED`, إلخ) | — |
| 13 | `loyalty_point_ledger` | دفتر أستاذ غير قابل للتعديل (Append-only Ledger) لتسجيل حركات النقاط ومنع التلاعب بالرصيد | `user_id` → `users(id)` |
| 14 | `trading_tool_calculation_logs` | حفظ عمليات الحاسبات **فقط عند طلب الطالب صراحة (`save: true`)** — لا تُسجّل الحسابات العابرة لتقليل الضغط وحماية الخصوصية | `user_id` → `users(id)` |

---

## 5. مخطط العلاقات عالي المستوى (ER Overview)

```
users (preferred_theme)
 ├── 1:1 ── fxbo_links (trading_account_type, kyc_sync_status)
 ├── 1:1 ── kyc_records (no sensitive KYC files)
 ├── 1:N ── refresh_tokens (portal_type isolated)
 ├── 1:N ── video_access_sessions (device limit & revoke)
 ├── 1:N ── enrollments ──> courses (target_platforms: MT4/MT5/IX_APP/IX_SOCIAL) ──> modules ──> lessons ──> video_assets
 ├── 1:N ── quiz_attempts ──> quiz_answers (essay_response, instructor_feedback, graded_by_id)
 ├── 1:N ── course_reviews / student_questions / instructor_ratings
 ├── 1:N ── support_tickets ──> support_messages (private attachment key, <= 5 MiB)
 ├── 1:N ── loyalty_point_ledger (append-only)
 └── 1:N ── trading_tool_calculation_logs (opt-in save only)

instructors
 ├── 1:N ── instructor_contracts
 ├── 1:N ── instructor_attendance_logs
 ├── 1:N ── instructor_ratings
 └── 1:N ── live_sessions ──> session_bookings

backup_policies ── 1:N ── backup_jobs (managed by SUPER_ADMIN + Step-up TOTP)
```

---

## 6. قواعد سلامة البيانات والامتثال

- **المفاتيح الأساسية:** `UUID` عشوائية (`gen_random_uuid()`) لمنع تخمين المعرّفات (`IDOR`).
- **حجب البيانات الحساسة:** لا يُسمح بتخزين كلمات مرور التداول، رموز البطاقات، أو صور الهوية/KYC داخل PostgreSQL.
- **حساب التراخيص:** جدول `regulatory_licenses` يخزّن الكيانات الأربعة الرسمية بما فيها الصياغة المعتمدة للإمارات:
  `الإمارات العربية المتحدة — INFINOX Financial Consultants L.L.C S.O.C — ترخيص CMA من الفئة 5`.
- **تطبيق الترحيلات:** راجع أوامر `prisma generate` و`prisma migrate deploy` و`seed` في [`docs/PRODUCTION_RUNBOOK.md`](./PRODUCTION_RUNBOOK.md).
