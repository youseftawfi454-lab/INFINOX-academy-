# دليل التشغيل والإنتاج (Production Runbook) — أكاديمية INFINOX التعليمية

> يوضّح هذا الدليل خطوات التثبيت، الترحيل، البناء، الفحص، والتشغيل اليومي على خادم **VPS / Cloud Server** (يدعم Docker أو Node.js + PostgreSQL + Redis). **لا يصلح Shared cPanel العادي.**

---

## 1. المتطلبات المسبقة ومتغيّرات البيئة

- **Node.js:** `>= 20 LTS` مع `npm`.
- **PostgreSQL:** `>= 15` (مع نسخ احتياطي آلي وتشفير At-Rest).
- **Redis:** `>= 7` (لطوابير `BullMQ`: مهام FXBO Webhooks ومهام النسخ الاحتياطي).
- **تخزين خاص (Private Object Storage):** S3 أو Cloudflare R2 لملفات PDF ومرفقات الدعم (`<= 5 MiB`, `PDF/PNG/JPG/WEBP`) والنسخ الاحتياطية المشفّرة.
- **بث الفيديو:** Cloudflare Stream أو Mux (مع روابط موقّعة مؤقتة فقط — صفر ملفات فيديو خام).

### متغيّرات البيئة الأساسية (في `.env` — ممنوع رفعها للمستودع)
- قاعدة البيانات والطابور: `DATABASE_URL`, `REDIS_URL`.
- المفاتيح والأمان: أسرار توقيع JWT المستقلة للبوابات الثلاث، `FXBO_WEBHOOK_SECRET`، مفتاح تشفير 2FA/TOTP، ونطاقات CORS المعتمدة.
- التكاملات الخارجية: `FXBO_MODE=mock|live`, `FXBO_REST_BASE_URL`, `FXBO_CLIENT_API_BASE_URL`, `FXBO_API_KEY`, `FXBO_SSO_REDIRECT_URI` (ويب + Deep Links)، مزوّد البريد (`RESEND`/`SES`/`SENDGRID`)، ومزوّد البث (`HLS/DASH`).
- تفضيل الواجهة: يتم حفظ تفضيل الثيم للزوار في كوكي غير مصادق `infx_theme` (`DARK | LIGHT`).

---

## 2. مسارات الدخول الرسمية للبوابات الثلاث

| البوابة | المسار الافتراضي (عربي) | المسار الإنجليزي |
|---|---|---|
| **بوابة الإدارة المركزية** | `/ar/administration/login` | `/en/administration/login` |
| **بوابة المحاضرين** | `/ar/instructors/login` | `/en/instructors/login` |
| **بوابة العملاء / الطلاب** | `/ar/clients/login` | `/en/clients/login` |
| **التسجيل الذاتي للطلاب فقط** | `/ar/clients/register` | `/en/clients/register` |

*(تم إلغاء المسار القديم `/ar/login` كمدخل للإدارة؛ ولا يوجد مسار `/instructors/register` إطلاقًا.)*

---

## 3. أوامر التثبيت والترحيل والبناء والتحقق الدقيقة

> **ملاحظة مهمة حول فحص TypeScript:** استخدم دائمًا الراية **`-p`** مع `tsc` (`npx tsc -p apps/api/tsconfig.json --noEmit` و`npx tsc -p apps/web/tsconfig.json --noEmit`) لضمان قراءة إعدادات المشروع الصحيحة وعدم إعطاء نتيجة نظيفة مضلّلة.

### أ) تثبيت الاعتماديات
تأكد من تثبيت اعتماديات الواجهة والـ API محليًا (جميع حزم `three`, `@react-three/fiber`, `@react-three/drei`, `qrcode`, `@types/three`, `@types/qrcode` معرّفة في `apps/web/package.json`):

```bash
npm --prefix apps/api install
npm --prefix apps/web install
```

### ب) توليد عميل Prisma وتطبيق الترحيلات والبذر (Seed)
```bash
npm --prefix apps/api exec prisma generate
npm --prefix apps/api exec prisma migrate deploy
npm --prefix apps/api run seed
```

### ج) الفحص الثابت والبناء
> **شرط مسبق حاسم قبل بناء الـ API:** يجب التأكد من استعادة مجلد `apps/api/src/modules/backups/` المفقود حاليًا على القرص قبل تشغيل `build` للـ API، وإغلاق أخطاء TypeScript السابقة في `instructors/*` و`administration/*` قبل `next build`.

```bash
# فحص TypeScript الفعلي
npx tsc -p apps/api/tsconfig.json --noEmit
npx tsc -p apps/web/tsconfig.json --noEmit

# فحص ESLint
npm --prefix apps/api run lint
npm --prefix apps/web run lint

# بناء الإنتاج
npm --prefix apps/api run build
npm --prefix apps/web run build
```

### د) الفحص الأمني قبل النشر
```bash
bash ./infra/scripts/pre-deploy-scan.sh
```

---

## 4. تشغيل الخدمات ومراقبة الصحة

يتكوّن التشغيل الإنتاجي من ثلاث عمليات أساسية:
1. **خادم الـ API (`apps/api`):** يخدم `/api/v1/*` ومؤشرات الصحة:
   - `GET /api/v1/health/live` (فحص حياة العملية)
   - `GET /api/v1/health/ready` (فحص الاتصال بـ PostgreSQL وRedis)
2. **العامل الخلفي (`apps/api/src/worker.ts`):** يستهلك طوابير `BullMQ` (معالجة `FXBO Webhooks` مع `DLQ` و`Circuit Breaker` + استهلاك مهام `backup-queue.service.ts` للنسخ الاحتياطي والاختبار).
3. **واجهة الويب (`apps/web`):** تطبيق Next.js App Router على المنفذ المُحدَّد خلف Nginx / Reverse Proxy مع `HTTPS/HSTS`.

---

## 5. إجراءات التشغيل الحساسة

### أ) النسخ الاحتياطي والاستعادة (`SUPER_ADMIN` + `Step-up TOTP`)
- تتم جميع عمليات `BACKUP` و`RESTORE_TEST` و`RESTORE` عبر `/ar/administration/backups` فقط، مع اشتراط دور `SUPER_ADMIN` ورمز تحقق `TOTP` جديد لكل إجراء يدوي حساس.
- يجب جدولة اختبار استعادة دوري (`RESTORE_TEST`) شهريًا للتأكد من سلامة النسخ الاحتياطية في التخزين الخاص.
- راجع تنبيه غياب مجلد `apps/api/src/modules/backups/` في القسم 10 من `ARCHITECTURE.md` قبل التشغيل الفعلي.

### ب) مرفقات الدعم الفني
- الحد الأقصى المعتمد: **5 MiB**.
- الصيغ المسموحة فقط: **`PDF / PNG / JPG / WEBP`** (تحقق مزدوج بـ `MIME` و`Magic Bytes`).
- عند الشك بأي ملف، يُرفَض فورًا ولا يُخزَّن في مساحة عامة.

### ج) التعامل مع أعطال FXBO Webhooks (`DLQ`)
1. راجع قائمة المهام المتعثرة من `/ar/administration/fxbo` (`GET /api/v1/admin/fxbo/webhooks`).
2. تحقّق من مطابقة `FXBO_WEBHOOK_SECRET` وفارق الساعة على الخادم (يجب ألا يتجاوز `±5 دقائق`).
3. بعد معالجة السبب الجذري، أعد المحاولة من الواجهة أو عبر `POST /api/v1/admin/fxbo/webhooks/:id/retry`.

### د) تدوير المفاتيح وتفعيل الصيانة
- يتم تدوير مفاتيح `JWT` وأسرار `FXBO` عبر خزنة الأسرار مع فترة تداخل قصيرة أو تنفيذ `logout-all` عند الطوارئ الأمنية.
- لعمليات الموبايل المستقبلية (`Clients App` / `Instructors App`)، راجع أوامر البناء والتوقيع الكاملة (`APK` / `AAB` / `IPA`) في [`docs/mobile-two-apps-plan.md`](./mobile-two-apps-plan.md).
