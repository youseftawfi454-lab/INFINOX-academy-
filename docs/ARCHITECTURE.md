# المعمارية التقنية — أكاديمية INFINOX التعليمية (INFINOX Trading Academy)

> **الإصدار:** 2.0 (بعد اكتمال الدفعات A1، A2، وB1–B4b)  
> **الحالة:** جاهز للتسليم والتوثيق النهائي — مع ملاحظات تدقيق صريحة في القسم 10 قبل بناء الإنتاج.  
> **المرجع الموازي للموبايل:** راجع [`docs/mobile-two-apps-plan.md`](./mobile-two-apps-plan.md) لخطة تطبيقَي Flutter المستقلَّين (`Clients App` و`Instructors App`).

---

## 1. النظرة العامة والمكوّنات الأساسية

تعتمد أكاديمية INFINOX التعليمية معمارية Monorepo منظّمة تفصل تمامًا بين طبقة العرض، وطبقة الـ API، وطابور المعالجة الخلفية، وتطبيقات الموبايل المستقبلية:

```
apps/
├── web/                  # Next.js (App Router) + TypeScript + Tailwind CSS (AR RTL / EN LTR)
│   ├── src/portals/      # النوى المستقلة للبوابات الثلاث (administration / instructors / clients)
│   ├── src/app/[locale]/ # المسارات المعزولة + الصفحة العامة + التحقق من الشهادات
│   └── messages/         # ar.json (747 مفتاحًا) و en.json (747 مفتاحًا) — تماثل 100%
├── api/                  # NestJS + Node.js + Prisma ORM + PostgreSQL + BullMQ (Redis)
│   ├── src/modules/      # 21 موديول فعلي على القرص (تنبيه: backups/ مفقود — انظر القسم 10)
│   ├── src/worker.ts     # عامل المعالجة الخلفية (FXBO Webhooks + Backup Queue Consumer)
│   └── prisma/migrations/# 0001_init + 0002_portal_isolation_and_modules
└── mobile/               # محجوز لتطبيقَي Flutter المستقلَّين (لم يُعدَّل في الدفعة C)
docs/                     # التوثيق المعماري والأمني والتشغيلي وخطط التسليم
infra/                    # Docker Compose وNginx وملفات سكربتات الفحص (pre-deploy-scan.sh)
```

---

## 2. عزل البوابات الثلاث (Strict Portal Isolation)

بدلًا من بوابة موحّدة واحدة، يفرض النظام **ثلاث بوابات مستقلة ومعزولة بالكامل** على مستوى المسارات، والكوكيز، وقيم `JWT aud`، والأدوار (`RBAC`)، ورموز التحديث (`refresh_tokens.portal_type`):

| البوابة | المسار في `apps/web` | نواة الكود | `PortalType` | قيمة JWT `aud` | كوكي الوصول (`HttpOnly`) | كوكي التحديث (`HttpOnly` + Path مقيّد) | الأدوار المسموحة | التسجيل الذاتي |
|---|---|---|---|---|---|---|---|---|
| **الإدارة المركزية** | `/[locale]/administration/*` | `src/portals/administration/` | `ADMINISTRATION` | `infinox-academy-admin` | `infx_admin_at` (`Path=/`) | `infx_admin_rt` (`Path=/api/v1/auth/portals/administration/refresh`) | `SUPER_ADMIN`, `ACADEMY_MANAGER`, `CONTENT_EDITOR`, `SUPPORT_AGENT` | معطّل (`false`) |
| **المحاضرين** | `/[locale]/instructors/*` | `src/portals/instructors/` | `INSTRUCTORS` | `infinox-academy-instructor` | `infx_instructor_at` (`Path=/`) | `infx_instructor_rt` (`Path=/api/v1/auth/portals/instructors/refresh`) | `INSTRUCTOR` | معطّل (`false`) |
| **العملاء / الطلاب** | `/[locale]/clients/*` | `src/portals/clients/` | `CLIENTS` | `infinox-academy-client` | `infx_client_at` (`Path=/`) | `infx_client_rt` (`Path=/api/v1/auth/portals/clients/refresh`) | `STUDENT` | مفعّل (`true`) |

### مبادئ العزل الأمني للبوابات
- كل طلب API يمر عبر ترويسة `X-Portal-Type` مطابقة لبوابة المستخدم ومربوطة بـ `PortalGuard`.
- لا يمكن استخدام كوكي أو توكن بوابة `CLIENTS` أو `INSTRUCTORS` للوصول إلى مسارات `ADMINISTRATION` والعكس صحيح.
- **حذف مسار التسجيل الذاتي للمحاضرين:** لا توجد صفحة `/instructors/register`؛ يتم إنشاء حسابات المحاضرين من بوابة الإدارة فقط.
- **السمات (Dark / Light):** يتم حفظ تفضيل الثيم في كوكي غير مصادق مشترك باسم `infx_theme` (`DARK | LIGHT`) للزوار، ومزامنته عبر `PATCH /api/v1/users/me/theme` **للمستخدمين المسجّلين فقط** (لا يُرسَل أي طلب `PATCH` للضيوف).
- **إدارة الجلسات:**
  - مصادقة الحساب (`Auth Refresh Sessions`): يدعم الـ Backend الإبطال الجماعي لنطاق البوابة عبر `POST /api/v1/auth/portals/:portal/logout-all` (وتغيير كلمة المرور عبر `POST /api/v1/users/me/change-password` يُبطل الجلسات الأخرى). لا يوجد حاليًا مسار `GET/DELETE` لإدارة جلسات المصادقة الفردية.
  - جلسات بث الفيديو المحمية (`Video Playback Sessions`): يدعم الـ Backend العرض الفردي والإبطال لكل جهاز عبر `GET /api/v1/video-sessions/active` و`DELETE /api/v1/video-sessions/:sessionId`.

---

## 3. المعمارية اللغوية والهوية البصرية

- **اللغة الافتراضية:** العربية (`ar`, `dir="rtl"`) مع دعم الإنجليزية (`en`, `dir="ltr"`).
- **تماثل ملفات الترجمة:** يحتوي كلٌّ من `apps/web/messages/ar.json` و`apps/web/messages/en.json` على **747 مفتاحًا ورقيًا (leaf keys)** بنسبة تطابق 100%.
- **الأرقام والأكواد التنظيمية:** يُفرض `dir="ltr"` على الأرقام، التواريخ الرقمية، أرقام التراخيص التنظيمية، ومعرّفات الشهادات والحسابات.
- **الهوية البصرية:** خلفيات سوداء (`#000000` / `#0A0A0A`) في الوضع الداكن مع تباين كامل للوضع الفاتح، تدرجات برتقالي/نحاسي متوهّج، أزرار CTA باللون الأصفر الذهبي (`#F5C400`) مع نص أسود، وشعار **Q ثلاثي الأبعاد دوّار** (عبر `three` + `@react-three/fiber` + `@react-three/drei`).

---

## 4. هيكل المحتوى التعليمي والمنصات

- **المسارات التعليمية الأربعة (Education Tracks):** منفصلة عن المستويات الأربعة، وتشمل:
  1. أساسيات السوق
  2. فئات الأصول
  3. استراتيجيات التداول
  4. إدارة المخاطر
- **المستويات الأربعة (`course_levels`):** `01`، `02`، `03`، `04` (تستخدم الحقلَين `titleAr` و`titleEn`).
- **المنصات المدعومة (`TradingPlatformCode`):** `MT4`، `MT5`، `IX_APP`، `IX_SOCIAL`.
- **الاختبارات (`quizzes`):** تدعم الأسئلة الموضوعية والمقالية (`ESSAY`) مع حالة `PENDING_MANUAL_REVIEW` لتصحيح المحاضرين وحفظ الملاحظات (`instructor_feedback`).

---

## 5. حماية الفيديو والملفات (الأولوية القصوى)

1. **منع الروابط الخام:** لا يُخزَّن ولا يُرجَع أي رابط فيديو خام أو ملف تنزيل مباشر في قاعدة البيانات أو الـ API أو الواجهة.
2. **البث المشفّر:** يُعتمد `HLS / DASH` مشفّر عبر `VideoAsset` بروابط مؤقتة موقّعة ومحدودة الصلاحية (توافق مع Cloudflare Stream / Mux).
3. **التحكم في الجلسات:** حد أقصى للأجهزة المتزامنة لكل مستخدم عبر `video_access_sessions` مع `heartbeat` دوري وإمكانية إنهاء الجهاز من بوابة العملاء (`clients/(protected)/devices`).
4. **العلامة المائية الديناميكية:** ملفات `watermark_profiles` قابلة للتخصيص ببيانات الطالب وتتحرّك ديناميكيًا فوق المشغّل.
5. **رصد الحوادث:** تسجيل محاولات الاختراق أو التلاعب أو تسجيل الشاشة عبر `POST /api/v1/video-security/incidents`.
6. **تطبيقات الموبايل المستقبلية:** تطبيق `FLAG_SECURE` في Android وكشف `UIScreen.isCaptured` في iOS (مفصّلة في `docs/mobile-two-apps-plan.md`).
7. **حماية PDF ومرفقات الدعم:**
   - الكتب التعليمية تُعرض عبر `GET /api/v1/books/:id/access` مع علامة مائية.
   - مرفقات تذاكر الدعم (`support`) تخضع لحد صارم قدره **5 MiB كحد أقصى** وللصيغ **`PDF / PNG / JPG / WEBP`** فقط مع فحص `MIME` و`Magic Bytes`، وموحّدة في الـ API والبوابات الثلاث (`administration`, `instructors`, `clients`).

---

## 6. التكامل مع FXBackOffice (نمط Adapter المزدوج)

يعمل التكامل مع `fxbackoffice.com` بنمط **Adapter Pattern** مزدوج دون اختراع أي Endpoints غير موثّقة (يدعم وضع `mock` للتطوير والتبديل إلى `live` بمجرد تسليم الوثائق الرسمية):

- **المحوّل الأول — `FXBO REST API` (خادم ← خادم):** لمزامنة حالات العملاء، ترقيات الحسابات (`DEMO | STP | ECN | PAMM | SWAP_FREE`)، وحالة `KYC` دون تخزين كلمات مرور التداول أو مستندات `KYC` الحساسة.
- **المحوّل الثاني — `FXBO Client API` / `SSO`:** لإطلاق جلسة SSO وربط الأدوات/الودجت عبر `GET /api/v1/fxbo/me/widget-token`، `POST /api/v1/fxbo/sso/initiate`، و`POST /api/v1/fxbo/sso/callback`.
  - **توافق الويب والموبايل في `FXBO SSO`:** يعتمد التدفق على ترويسة `X-Client-Platform` (`web` مقابل `mobile` / `flutter`) لضبط معالجة الجلسة والـ Redirect / Deep Link بشكل آمن ومنع Session Mix-up.
- **الاعتمادية للـ Webhooks (`POST /api/v1/webhooks/fxbo`):**
  - التحقق من توقيع `HMAC-SHA256`.
  - نافذة قبول زمنية **`±5 دقائق`** لمنع هجمات Replay.
  - منع التكرار (`Idempotency`) عبر تخزين `webhook_events`.
  - معالجة غير متزامنة في `apps/api/src/worker.ts` عبر **BullMQ** مع إعادة محاولة أسّية، وقائمة مهام ميتة (**DLQ**)، ونمط **Circuit Breaker**.
- **الخدمات المرتبطة:** استدعاء `Service Desk` ومؤشرات `Trading Insights` (`GET /api/v1/trading-tools/insights`) تبقى مفصولة بنمط Adapter قابل للتفعيل عند تزويد العميل ببيانات الربط الرسمية.

---

## 7. النسخ الاحتياطي والاستعادة (Backups Architecture)

صُمّمت منظومة النسخ الاحتياطي لتُدار حصريًا من بوابة `ADMINISTRATION` بدور `SUPER_ADMIN` ومع تحقق إضافي **Step-up TOTP** (`2FA`):
- الجداول المعتمدة في Migration `0002`: `backup_policies` و`backup_jobs`.
- الأنواع المدعومة: `BACKUP`، `RESTORE_TEST`، `RESTORE` (المُشغّلات: `SCHEDULED`، `MANUAL_SUPER_ADMIN`).
- واجهة الإدارة (`apps/web/src/portals/administration/api.ts`) تستدعي:
  - `GET /api/v1/admin/backups/policies`
  - `PATCH /api/v1/admin/backups/policies/:policyId`
  - `GET /api/v1/admin/backups/jobs`
  - `POST /api/v1/admin/backups/run`
  - `POST /api/v1/admin/backups/restore-test`
  - `POST /api/v1/admin/backups/restore`
- المعالجة الخلفية مصمّمة عبر `backup-queue.service.ts` والمستهلك داخل `apps/api/src/worker.ts`.

> **تنبيه تدقيقي مهم:** راجع القسم 10 أدناه — مجلد `apps/api/src/modules/backups/` غير موجود حاليًا على القرص رغم استيراده في `app.module.ts` و`worker.ts`، ويجب استعادته قبل بناء وتشغيل الإنتاج.

---

## 8. أدوات التداول والولاء والإعلانات

- **أدوات التداول (`trading-tools`):** حاسبات `PIP_VALUE`، `MARGIN_CALCULATOR`، و`SPREAD_COST` تدعم الحساب الفوري دون تخزين افتراضيًا، وحفظ السجل اختياريًا (`save: true`) في `trading_tool_calculation_logs` فقط، بالإضافة إلى `GET /api/v1/trading-tools/insights`.
- **نقاط الولاء والإعلانات (`engagement`):** إعدادات مرنة في `loyalty_settings`، وسجل قيود غير قابل للتعديل `loyalty_point_ledger` (حساب الرصيد بالجمع)، وإعلانات موجّهة حسب `AnnouncementTarget` (`ALL_PORTALS`, `ADMINISTRATION`, `INSTRUCTORS`, `CLIENTS`).

---

## 9. التراخيص التنظيمية المعتمدة في CMS

تُدار عبر `regulatory_licenses` وتُعرض على الواجهة مع إخلاء مسؤولية مخاطر `FX / CFD`:
1. موريشيوس — `FSC` (رقم الترخيص: `GB20025832`)
2. **الإمارات العربية المتحدة — INFINOX Financial Consultants L.L.C S.O.C — ترخيص CMA من الفئة 5**
3. المملكة المتحدة — `FCA` (رقم المرجع: `FRN 501057`)
4. أنغويلا — رقم التسجيل: `A000001246`

---

## 10. ملاحظات التدقيق الصريحة قبل بناء الإنتاج (Pre-Production Findings)

أظهر الفحص الفعلي للمستودع في الدفعة C النقاط التالية التي يجب معالجتها قبل الإطلاق:

1. **مجلد `apps/api/src/modules/backups/` مفقود على القرص:** رغم أن `apps/api/src/app.module.ts:25` يستورد `./modules/backups/backups.module` و`apps/api/src/worker.ts:6` يستورد `./modules/backups/backup-queue.service`، يحتوي `apps/api/src/modules/` حاليًا على 21 موديولًا بدون `backups/`. يجب إعادة إنشاء ملفات الموديول الكاملة (`backups.module.ts`, `backups.controller.ts`, `backups.service.ts`, `backup-queue.service.ts`, `dto/backups.dto.ts`) قبل `npm run build` للـ API.
2. **حزم `node_modules` المحلية في بيئة البناء:** جميع حزم الواجهة (`@react-three/fiber`, `@react-three/drei`, `three`, `qrcode`, `@types/three`, `@types/qrcode`) موجودة فعلًا في `apps/web/package.json`، لكن يلزم تشغيل تثبيت الحزم (`npm --prefix apps/web install` و`npm --prefix apps/api install` + `prisma generate`) قبل تشغيل `build` و`tsc`.
3. **أخطاء TypeScript سابقة خارج ملفات B4b (تم رصدها عبر `npx tsc -p apps/web/tsconfig.json --noEmit`):**
   - جميع ملفات `B4b` (17 ملفًا) سليمة تمامًا (**0 أخطاء ESLint و0 أخطاء TypeScript** بعد إصلاح `courses/[slug]/page.tsx`).
   - بقيت أخطاء سابقة محدودة في ملفات بوابتي `instructors/` و`administration/` (`async params` في Next.js 15، `MfaRecommendationBanner`، دوال `listCourses`/`createCourse`/`linkSessionRecording`، مطابقة `'DARK'` مقابل `'dark'`، قيمة `'VIMEO_CUSTOM'`، ومفتاح `instructorsPortal`) يجب إغلاقها قبل نشر الإنتاج.
4. **أمنيًا — لا توجد ملفات أو روابط فيديو خام، ولا أسرار مُضمّنة، ولا تعديلات على `apps/mobile/`.**
