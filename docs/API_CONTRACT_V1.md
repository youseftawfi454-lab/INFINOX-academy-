# عقد واجهة البرمجة — INFINOX Trading Academy API v1

> **البادئة الأساسية:** `/api/v1`  
> **صيغة الأخطاء:** `RFC 7807 Problem Details` (`status`, `title`, `detail`, `type`, `instance`) + احترام ترويسة `Retry-After` عند `429 Too Many Requests`.  
> **المصدر المرجعي:** متطابق حرفيًا مع متحكّمات `apps/api/src/modules/**/*.controller.ts`.

---

## 1. الترويسات القياسية ومعالجة البوابات

| الترويسة | الاستخدام |
|---|---|
| `X-Portal-Type` | إلزامية لتحديد نطاق البوابة: `ADMINISTRATION` \| `INSTRUCTORS` \| `CLIENTS` |
| `X-Client-Platform` | `web` (الافتراضي، يعتمد كوكيز `HttpOnly`) أو `mobile` / `flutter` (تطبيقات Flutter المستقبلية مع `Bearer` + `refresh_token` مؤمّن في `flutter_secure_storage`) |
| `Accept-Language` | `ar` (الافتراضي) أو `en` |
| `Authorization` | `Bearer <accessToken>` عند العمل بتطبيقات الموبايل (الويب يستخدم كوكيز البوابة المعزولة) |
| `X-Backup-Totp` / `totpCode` | مطلوب لعمليات النسخ الاحتياطي والاستعادة الحساسة (`Step-up TOTP` لدور `SUPER_ADMIN`) |

---

## 2. المصادقة وعزل البوابات (`/api/v1/auth`)

### المسارات المعزولة حسب البوابة (المعتمدة رسميًا)
قيمة `:portal` هي: `administration` | `instructors` | `clients`.

| الطريقة | المسار | الوصف |
|---|---|---|
| `POST` | `/auth/portals/:portal/register` | متاح **فقط** لبوابة `clients` (معطّل لـ `administration` و`instructors`) |
| `POST` | `/auth/portals/:portal/login` | تسجيل دخول وإصدار كوكيز البوابة المعزولة (`infx_admin_*` / `infx_instructor_*` / `infx_client_*`) أو التوكن للموبايل |
| `POST` | `/auth/portals/:portal/refresh` | تدوير رمز التحديث ضمن نطاق `portal_type` ذاته فقط |
| `POST` | `/auth/portals/:portal/logout` | إبطال الجلسة الحالية وحذف كوكيز البوابة فقط |
| `POST` | `/auth/portals/:portal/logout-all` | إبطال **جميع** جلسات المستخدم ضمن هذه البوابة (`portal_type`) |
| `GET` | `/auth/portals/:portal/me` | جلب بيانات المستخدم الحالي داخل نطاق البوابة |
| `POST` | `/auth/portals/:portal/2fa/setup` | بدء إعداد المصادقة الثنائية TOTP |
| `POST` | `/auth/portals/:portal/2fa/enable` | تفعيل 2FA برمز تحقق صحيح |
| `POST` | `/auth/portals/:portal/2fa/verify` | إكمال خطوة 2FA عند تسجيل الدخول أو `Step-up` |
| `POST` | `/auth/portals/:portal/2fa/disable` | تعطيل 2FA بعد التحقق |

> **ملاحظة تدقيقية حول الجلسات:** لا يوفّر الـ API حاليًا مسارات `GET /sessions` أو `DELETE /sessions/:id` لإدارة جلسات المصادقة الفردية؛ يُعتمد الإبطال الجماعي عبر `POST /auth/portals/:portal/logout-all` (وتغيير كلمة المرور عبر `POST /users/me/change-password`). في المقابل، جلسات **بث الفيديو المحمية** تدعم العرض والإبطال الفردي لكل جهاز عبر `/video-sessions/active` و`DELETE /video-sessions/:sessionId`.

### مسارات استعادة الحساب والمسارات العامة (للتوافق الخلفي والعملاء)
- `POST /auth/verify-email` | `POST /auth/resend-verification`
- `POST /auth/forgot-password` | `POST /auth/reset-password`
- *(مسارات `/auth/register|login|refresh|logout|logout-all|me|2fa/*` موجودة للتوافق الخلفي، ويجب على جميع الواجهات الجديدة استخدام `/auth/portals/:portal/*` حصريًا.)*

---

## 3. المستخدمون والأدوار والإحصائيات

| المجموعة | الطريقة والمسار | الوصف |
|---|---|---|
| **الملف الشخصي (`users`)** | `GET /users/me` | بيانات المستخدم الحالي |
| | `PATCH /users/me` | تحديث بيانات الملف الشخصي |
| | `PATCH /users/me/theme` | حفظ تفضيل الثيم (`DARK` \| `LIGHT`) — للمسجّلين فقط |
| | `POST /users/me/change-password` | تغيير كلمة المرور وإبطال الجلسات الأخرى |
| **إدارة المستخدمين (`users`)** | `GET /users` / `GET /users/:id` | قائمة وتفاصيل المستخدمين (للإدارة) |
| | `PATCH /users/:id/status` / `PATCH /users/:id/role` / `PATCH /users/:id/profile` | إدارة الحالة والدور والملف |
| | `POST /users/:id/force-logout` | تسجيل خروج قسري للمستخدم |
| **الصلاحيات (`admin/rbac`)** | `GET /admin/rbac/roles` / `GET /admin/rbac/permissions` / `PUT /admin/rbac/roles/:id/permissions` | إدارة RBAC |
| **العملاء والمستويات** | `GET /admin/clients` / `GET /admin/clients/:id` / `POST /admin/clients/:id/tier-override` | إدارة العملاء وتجاوز الفئة |
| | `GET /account-tiers` / `GET /account-tiers/:id` / `PUT /account-tiers/:id` | إدارة فئات الحسابات والصلاحيات |
| **التحليلات (`admin/analytics`)** | `GET /admin/analytics/overview` | مؤشرات لوحة الإدارة المركزية |
| **الفحص (`health`)** | `GET /health/live` / `GET /health/ready` | جاهزية الخدمة وقاعدة البيانات |

---

## 4. الدورات والمحاضرون والاختبارات والشهادات

| المجموعة | الطريقة والمسار |
|---|---|
| **الدورات (`courses`)** | `GET /courses/levels` \| `GET /courses` \| `GET /courses/:slug` \| `POST /courses` \| `PATCH /courses/:id` \| `POST /courses/:id/modules` \| `POST /courses/modules/:moduleId/lessons` \| `POST /courses/:id/enroll` \| `POST /courses/lessons/:lessonId/progress` \| `GET /courses/lessons/:lessonId/notes` \| `POST /courses/lessons/:lessonId/notes` \| `DELETE /courses/notes/:noteId` |
| **الكتب (`books`)** | `GET /books` \| `POST /books` \| `GET /books/:id/access` |
| **الاختبارات (`quizzes`)** | `POST /quizzes` \| `POST /quizzes/:quizId/questions` (يدعم `ESSAY`) \| `GET /quizzes/attempts/pending-review` \| `GET /quizzes/attempts/:attemptId/review` \| `POST /quizzes/attempts/:attemptId/grade` \| `POST /quizzes/:quizId/start` \| `POST /quizzes/attempts/:attemptId/submit` |
| **الشهادات (`certificates`)** | `GET /certificates/verify/:code` (عام) \| `GET /certificates/me` \| `GET /certificates/:id/download` \| `POST /certificates/:id/revoke` \| `POST /certificates/:id/reissue` |
| **الجلسات المباشرة (`live-sessions`)** | `GET /live-sessions` \| `POST /live-sessions` \| `POST /live-sessions/:id/book` \| `DELETE /live-sessions/:id/book` \| `POST /live-sessions/:id/join-token` \| `POST /live-sessions/:id/attendance` \| `POST /live-sessions/:id/recording` |
| **المحاضرون (`instructors`)** | عام/إدارة: `GET /instructors` \| `GET /instructors/:id` \| `POST /instructors` \| `PATCH /instructors/:id` \| `GET /instructors/:id/contracts` \| `POST /instructors/:id/contracts` \| `PATCH /instructors/contracts/:contractId` |
| | بوابة المحاضر: `GET /instructors/me/contracts` \| `GET /instructors/me/attendance` \| `POST /instructors/attendance` \| `GET /instructors/me/questions` \| `PATCH /instructors/questions/:questionId/answer` |
| | طلاب وإشراف الإدارة: `POST /instructors/questions` \| `GET /instructors/questions/my` \| `GET /instructors/admin/attendance-report` \| `GET /instructors/admin/questions` \| `PATCH /instructors/admin/questions/:questionId/moderate` |

---

## 5. حماية الفيديو والأجهزة (`video-protection`)

| الطريقة | المسار | الوصف |
|---|---|---|
| `POST` | `/lessons/:lessonId/playback-session` | إصدار جلسة بث `HLS/DASH` موقّعة ومؤقتة مع علامة مائية (صفر روابط MP4 خام) |
| `POST` | `/video-sessions/:sessionId/heartbeat` | تجديد صلاحية الجلسة ومراقبة حد الأجهزة المتزامنة |
| `GET` | `/video-sessions/active` | عرض جلسات بث الفيديو النشطة للمستخدم |
| `DELETE` | `/video-sessions/:sessionId` | إنهاء جلسة بث الفيديو لجهاز محدد |
| `POST` | `/video-security/incidents` | الإبلاغ عن حادث أمني (تصوير شاشة، أداة فحص، إلخ) |
| `GET` | `/video-security/incidents` | مراجعة الحوادث الأمنية (الإدارة) |
| `GET` / `POST` | `/video-assets` | إدارة أصول الفيديو المشفّرة |
| `GET` / `POST` | `/watermark-profiles` | إدارة أنماط العلامة المائية الديناميكية |

---

## 6. التكامل مع FXBO وKYC

### التكامل مع FXBO (`/fxbo`, `/webhooks/fxbo`, `/admin/fxbo`)
| الطريقة | المسار | الوصف |
|---|---|---|
| `POST` | `/fxbo/account-opening` | بدء طلب فتح حساب عبر المحوّل (`Adapter`) |
| `POST` | `/fxbo/account-upgrade` | طلب ترقية حساب (`DEMO`/`STP`/`ECN`/`PAMM`/`SWAP_FREE`) |
| `GET` | `/fxbo/me/widget-token` | إصدار توكن قصير العمر للودجت / Client API |
| `POST` | `/fxbo/sso/initiate` | بدء جلسة FXBO SSO (يدعم الويب وتطبيقات Flutter عبر `X-Client-Platform`) |
| `POST` | `/fxbo/sso/callback` | إكمال SSO؛ يفصل بين وضع الويب والموبايل (`mobile`/`flutter`) لمنع Session Mix-up |
| `GET` | `/fxbo/me/status` | حالة الربط مع حساب FXBO |
| `POST` | `/webhooks/fxbo` | استقبال Webhooks بتوقيع `HMAC-SHA256` ونافذة `±5 دقائق` و`Idempotency` |
| `GET` | `/admin/fxbo/status` / `/admin/fxbo/webhooks` | مراقبة حالة التكامل والـ DLQ |
| `POST` | `/admin/fxbo/webhooks/:id/retry` / `/admin/fxbo/clients/:userId/sync` / `/admin/fxbo/sandbox/simulate-webhook` | إعادة المعالجة والمزامنة والاختبار في Sandbox |

### التحقق من الهوية (`kyc` — بدون حفظ مستندات حساسة)
- **الطالب:** `GET /kyc/me` \| `POST /kyc/me/sync`
- **الإدارة:** `GET /kyc/admin` \| `GET /kyc/admin/:userId` \| `PATCH /kyc/admin/:userId/lock` \| `PATCH /kyc/admin/:userId` \| `PATCH /kyc/admin/:userId/eligibility` \| `POST /kyc/admin/:userId/sync`

---

## 7. التقييمات، الدعم الفني، الولاء، أدوات التداول، وCMS

| الموديول | المسارات المعتمدة |
|---|---|
| **التقييمات (`reviews`)** | `GET /reviews/public/courses/:courseId` \| `GET /reviews/public/instructors/:instructorId` \| `POST /reviews/courses/:courseId` \| `POST /reviews/instructors/:instructorId` \| `GET /reviews/instructors/me` \| `GET /reviews/admin` \| `PATCH /reviews/admin/courses/:reviewId` \| `PATCH /reviews/admin/instructors/:ratingId` |
| **الدعم الفني (`support`)** | `POST /support/tickets` \| `GET /support/tickets/my` \| `GET /support/tickets/:id` \| `POST /support/tickets/:id/reply` \| `GET /support/tickets/:id/messages/:messageId/attachment` \| `GET /support/admin/tickets` \| `PATCH /support/admin/tickets/:id` — **المرفقات:** حد أقصى **5 MiB**، الصيغ **`PDF / PNG / JPG / WEBP`** فقط مع فحص `MIME` و`Magic Bytes`. |
| **التفاعل والولاء (`engagement`)** | `GET /engagement/announcements` \| `GET /engagement/admin/announcements` \| `POST /engagement/admin/announcements` \| `PATCH /engagement/admin/announcements/:id` \| `DELETE /engagement/admin/announcements/:id` \| `GET /engagement/loyalty/me` \| `GET /engagement/admin/loyalty/settings` \| `PUT /engagement/admin/loyalty/settings` \| `POST /engagement/admin/loyalty/adjust` |
| **أدوات التداول (`trading-tools`)** | `GET /trading-tools/insights` \| `POST /trading-tools/pip-value` \| `POST /trading-tools/margin` \| `POST /trading-tools/spread-cost` (تقبل `save: false/true`) \| `GET /trading-tools/saved` \| `DELETE /trading-tools/saved/:id` |
| **المحتوى والتراخيص (`cms`)** | `GET /cms/sections` \| `GET /cms/admin/sections` \| `GET /cms/sections/:key` \| `PUT /cms/sections/:key` \| `GET /cms/regulatory-licenses` \| `GET /cms/admin/regulatory-licenses` \| `PUT /cms/regulatory-licenses/:code` |

---

## 8. النسخ الاحتياطي (`/api/v1/admin/backups/*`) — عقد الواجهة

تستدعي بوابة الإدارة (`apps/web/src/portals/administration/api.ts`) المسارات التالية (حصريًا لـ `SUPER_ADMIN` مع `Step-up TOTP`):
- `GET /admin/backups/policies`
- `PATCH /admin/backups/policies/:policyId`
- `GET /admin/backups/jobs?page=&limit=`
- `POST /admin/backups/run`
- `POST /admin/backups/restore-test`
- `POST /admin/backups/restore`

> **ملاحظة تدقيقية صريحة:** المجلد `apps/api/src/modules/backups/` غير موجود حاليًا على القرص رغم استيراده في `app.module.ts` و`worker.ts`. يجب استعادة ملفات الكنترولر والخدمة والطابور لتطابق العقد أعلاه قبل التشغيل الفعلي.
