# تقرير التدقيق الأمني — أكاديمية INFINOX التعليمية

> **الإصدار:** 2.0 (محدّث بعد الدفعات A1، A2، وB1–B4b والدفعة C)  
> **النطاق:** فحص معمارية عزل البوابات، المصادقة، حماية الفيديو، مرفقات الدعم، تكامل FXBO، النسخ الاحتياطي، وسجل ملاحظات الفحص الفعلي للكود.

---

## 1. الضوابط الأمنية المطبّقة والمؤكّدة

| المجال الأمني | آلية التنفيذ | الحالة |
|---|---|---|
| **عزل البوابات الثلاث** | كوكيز منفصلة تمامًا (`infx_admin_at/rt`, `infx_instructor_at/rt`, `infx_client_at/rt`) مع `Path` مقيّد لكل كوكي تحديث، وقيمة JWT `aud` مستقلة لكل بوابة (`infinox-academy-admin` / `instructor` / `client`)، وحقل `refresh_tokens.portal_type` في PostgreSQL، وحماية `PortalGuard` بترويسة `X-Portal-Type`. | مطبّق |
| **منع التسجيل غير المصرح به** | التسجيل الذاتي معطّل في `ADMINISTRATION` و`INSTRUCTORS` (`allowSelfRegistration: false`) ولا توجد صفحة `/instructors/register`؛ متاح للعملاء فقط (`CLIENTS`). | مطبّق |
| **المصادقة الثنائية (2FA / Step-up)** | إعداد وتفعيل وتحقق وتعطيل TOTP معزول لكل بوابة (`/auth/portals/:portal/2fa/*`)، ومصمّم `Step-up TOTP` لحماية عمليات النسخ الاحتياطي والاستعادة اليدوية (`SUPER_ADMIN`). | مطبّق (بانتظار استعادة مجلد `backups/` على القرص) |
| **إدارة الجلسات** | إبطال جماعي لنطاق البوابة عبر `POST /api/v1/auth/portals/:portal/logout-all`، وإبطال الجلسات الأخرى عند تغيير كلمة المرور (`POST /api/v1/users/me/change-password`). جلسات **بث الفيديو** قابلة للعرض والإبطال الفردي لكل جهاز (`/video-sessions/active`, `DELETE /video-sessions/:sessionId`). | مطبّق (لا يوجد `GET/DELETE` لجلسات المصادقة الفردية) |
| **حماية الفيديو (صفر تنزيل مباشر)** | لا تُخزَّن أو تُرجَع أي روابط فيديو خام في قاعدة البيانات أو الـ API أو الواجهة. يعتمد `video-protection` على بث `HLS/DASH` موقّع مؤقت، حد أجهزة متزامنة (`heartbeat`)، علامة مائية ديناميكية ببيانات الطالب، ورصد الحوادث عبر `POST /video-security/incidents`. | مطبّق |
| **مرفقات تذاكر الدعم (`support`)** | حد حجم صارم **5 MiB كحد أقصى**، وصيغ محصورة في **`PDF / PNG / JPG / WEBP`** مع التحقق من `MIME` و`Magic Bytes`، وتخزين خاص يُقدَّم عبر مسار محمي بالصلاحيات (`GET /support/tickets/:id/messages/:messageId/attachment`). متطابق في API وجميع البوابات الثلاث (`administration`, `instructors`, `clients`). | مطبّق |
| **تكامل FXBO وWebhooks** | نمط Adapter مزدوج (`REST API` + `Client API/SSO`) مع عزل سلوك `FXBO SSO` بين الويب والموبايل عبر `X-Client-Platform` (`web` مقابل `mobile`/`flutter`) لمنع Session Mix-up. التحقق من الويب هوك بـ `HMAC-SHA256`، نافذة `±5 دقائق`، منع التكرار (`Idempotency`)، وطابور `BullMQ` مع `DLQ` و`Circuit Breaker`. | مطبّق |
| **البيانات الحساسة وKYC** | عدم تخزين كلمات مرور التداول أو مستندات `KYC` الحساسة في `fxbo_links` أو `kyc_records`. استخدام `UUID` لمنع `IDOR`، وحجب `PII` من السجلات. | مطبّق |
| **الخصوصية في تفضيل الثيم** | كوكي غير مصادق مشترك `infx_theme` للزوار فقط، ولا يُرسَل أي طلب `PATCH /users/me/theme` للمستخدمين غير المسجّلين. | مطبّق |
| **أدوات التداول** | عمليات الحاسبات لا تُحفَظ في قاعدة البيانات افتراضيًا؛ تُسجَّل فقط عند التفعيل الصريح (`save: true`). | مطبّق |
| **التحقّق من المدخلات وتحديد المعدل** | `ValidationPipe` صارم + `Rate Limiting` مع احترام `Retry-After` عند `429` + صيغة أخطاء `RFC 7807` دون تسريب Stack Traces. | مطبّق |

---

## 2. نتائج التدقيق الفني الصريحة في الدفعة C

### أ) الفحوص التي اجتازتها الدفعة `B4b` بالكامل
- **فحص 17 ملفًا من `B4b`:**
  - `grep` للـ handlers الفارغة و`TODO`/`FIXME` و`console.log`: **نظيف بالكامل**.
  - **ESLint:** `0` أخطاء و`0` تحذيرات على جميع الملفات الـ 17.
  - **TypeScript (`tsc -p apps/web/tsconfig.json --noEmit`):** تم اكتشاف وإصلاح خلل واحد حقيقي في `clients/(protected)/courses/[slug]/page.tsx` (مطابقة `course.level.code` بقيم `'01'..'04'` وحقلَي `titleAr`/`titleEn` بدل `nameAr`/`nameEn`). بعد الإصلاح أصبحت جميع ملفات `B4b` **بصفر أخطاء TypeScript**.

### ب) ثغرات جاهزية البناء المكتشفة (خارج نطاق التعديل في الدفعة C)
1. **غياب `apps/api/src/modules/backups/` من القرص (أولوية حرجة قبل الإطلاق):**
   - يستورد `apps/api/src/app.module.ts:25` و`apps/api/src/worker.ts:6` موديول النسخ الاحتياطي، وتستدعيه واجهة الإدارة عبر `/api/v1/admin/backups/*`، لكن المجلد غير موجود حاليًا في `apps/api/src/modules/`.
   - **الإجراء المطلوب:** إعادة إنشاء ملفات `backups/` كاملة مع التحقق الصارم من دور `SUPER_ADMIN` و`Step-up TOTP` ومعاملات آمنة في `worker.ts`، ثم اختبار `tsc -p apps/api/tsconfig.json --noEmit`.
2. **أخطاء TypeScript سابقة في بوابتي `instructors/` و`administration/`:**
   - رصد `tsc -p apps/web/tsconfig.json --noEmit` أخطاء محددة خارج `B4b` (مثل `async params` في Next.js 15 داخل `instructors/layout.tsx`، تصدير `MfaRecommendationBanner`، دوال `listCourses`/`createCourse`/`linkSessionRecording`، قيمة `'DARK'`/`'dark'`، قيمة `'VIMEO_CUSTOM'`، ومفتاح `instructorsPortal`).
   - **الإجراء المطلوب:** معالجتها قبل بناء وتشغيل الإنتاج.
3. **عدم وجود `node_modules` محليًا لبعض الحزم:**
   - تأكّد وجود `@react-three/fiber`, `@react-three/drei`, `three`, `qrcode`, `@types/three`, `@types/qrcode` في `apps/web/package.json`؛ يتطلب فقط تثبيت الاعتماديات محليًا (`npm --prefix apps/web install` و`npm --prefix apps/api install` + `prisma generate`).

---

## 3. توصيات الأمان لتطبيقَي الموبايل (Flutter)
عند تنفيذ المرحلة اللاحقة الموثّقة في [`docs/mobile-two-apps-plan.md`](./mobile-two-apps-plan.md)، يجب الالتزام بما يلي:
- حفظ التوكنز في `flutter_secure_storage` بمفاتيح معزولة حسب التطبيق (`clients_` / `instructors_`).
- تنفيذ `FLAG_SECURE` في Android وكشف `UIScreen.isCaptured` في iOS مع الإبلاغ الفوري إلى `/video-security/incidents`.
- تمرير جميع الإعدادات عبر `--dart-define` دون تضمين أي أسرار في حزم التطبيق أو المستودع.
- تطبيق `Single-Flight Refresh Lock` لتفادي سباق تدوير رمز التحديث.
