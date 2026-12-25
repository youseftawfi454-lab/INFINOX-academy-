# قائمة التحقق النهائية للإطلاق (Go-Live Checklist) — أكاديمية INFINOX

> لا يُصرَّح بالإطلاق الإنتاجي إلا بعد استيفاء جميع البنود الحرجة أدناه وتوثيق المسؤول عن كل بند.

---

## 1. جاهزية الكود والبناء (حرج — بوابة إطلاق)
- [ ] استعادة مجلد `apps/api/src/modules/backups/` كاملًا (`module`, `controller`, `service`, `backup-queue.service`, `dto`) ومطابقته مع مسارات `/api/v1/admin/backups/*` ومستهلك `worker.ts`.
- [ ] إغلاق أخطاء TypeScript السابقة خارج `B4b` في `apps/web` (`instructors/*` و`administration/*`).
- [ ] تشغيل `npm --prefix apps/api install` و`npm --prefix apps/web install` بنجاح (بما يشمل `three`, `@react-three/fiber`, `qrcode`).
- [ ] نجاح `npm --prefix apps/api exec prisma generate && prisma migrate deploy` (الترحيلان `0001_init` و`0002_portal_isolation_and_modules`) وتنفيذ `seed`.
- [ ] نجاح `npx tsc -p apps/api/tsconfig.json --noEmit` و`npx tsc -p apps/web/tsconfig.json --noEmit` بـ **0 أخطاء**.
- [ ] نجاح `npm --prefix apps/api run lint` و`npm --prefix apps/web run lint` و`build` لكلٍّ من `api` و`web`.
- [ ] نجاح `bash ./infra/scripts/pre-deploy-scan.sh` دون مخالفات أمنية.

---

## 2. عزل البوابات الثلاث والمصادقة
- [ ] التحقق من عمل بوابة الإدارة (`/ar/administration/login`) ورفض دخول أي مستخدم لا يحمل دورًا إداريًا.
- [ ] التحقق من عمل بوابة المحاضرين (`/ar/instructors/login`) وتأكيد **عدم وجود** `/instructors/register`.
- [ ] التحقق من عمل بوابة العملاء (`/ar/clients/login` و`/ar/clients/register`) واسترداد كلمة المرور وتأكيد البريد.
- [ ] التحقق من فصل الكوكيز (`infx_admin_at/rt`, `infx_instructor_at/rt`, `infx_client_at/rt`) وتأكيد رفض Cross-Portal Token.
- [ ] تفعيل `2FA (TOTP)` لجميع حسابات `SUPER_ADMIN` والتحقق من `Step-up TOTP` لعمليات النسخ الاحتياطي.
- [ ] التحقق من حفظ تفضيل الثيم للزوار في `infx_theme` دون إرسال طلبات `PATCH /users/me/theme` لغير المسجّلين.
- [ ] التحقق من تطابق ملفَي الترجمة `ar.json` و`en.json` (**747 مفتاحًا لكل منهما**) وسلامة `dir="rtl"`/`dir="ltr"` للأرقام والأكواد التنظيمية.

---

## 3. حماية الفيديو ومرفقات الدعم
- [ ] تأكيد عدم وجود أي روابط فيديو خام أو ملفات قابلة للتنزيل المباشر في DB أو API أو الواجهة.
- [ ] اختبار بث `HLS/DASH` موقّع، حد الأجهزة المتزامنة (`heartbeat`)، وإبطال جهاز واحد من `/ar/clients/devices`.
- [ ] التحقق من ظهور العلامة المائية المتحركة ببيانات الطالب وتسجيل حادث تجريبي في `/video-security/incidents`.
- [ ] اختبار رفع مرفقات الدعم في البوابات الثلاث: قبول `PDF/PNG/JPG/WEBP` بحجم `<= 5 MiB` ورفض ما يتجاوز 5 MiB أو يزيف الصيغة (`Magic Bytes`).

---

## 4. التكامل المزدوج مع FXBO والامتثال القانوني
- [ ] تحويل `FXBO_MODE` من `mock` إلى `live` باستخدام مفاتيح `FXBO REST API` و`FXBO Client API` الرسمية.
- [ ] التحقق من تدفق `FXBO SSO` على الويب (وربط `FXBO_SSO_REDIRECT_URI` مع Deep Links للموبايل لاحقًا) مع فصل `X-Client-Platform`.
- [ ] اختبار `POST /api/v1/webhooks/fxbo` بتوقيع `HMAC-SHA256` صحيح، رفض التوقيع الخاطئ، رفض طابع زمني خارج `±5 دقائق`، ومنع التكرار (`Idempotency`).
- [ ] تأكيد معالجة `BullMQ` في `worker.ts` وآلية `DLQ` و`Circuit Breaker`.
- [ ] التحقق من عدم تخزين كلمات مرور التداول أو مستندات `KYC` الحساسة.
- [ ] مراجعة قانونية نهائية للتراخيص الأربعة الرسمية — وعلى رأسها الصياغة المعتمدة:
  **`الإمارات العربية المتحدة — INFINOX Financial Consultants L.L.C S.O.C — ترخيص CMA من الفئة 5`** — وإخلاء مسؤولية `FX / CFD`.

---

## 5. البنية التحتية والتشغيل اليومي
- [ ] استضافة على **VPS / Cloud Server** (وليس Shared cPanel) مع `HTTPS/TLS` مفعّل وسجلات `SPF/DKIM/DMARC` للبريد.
- [ ] نجاح `GET /api/v1/health/live` و`GET /api/v1/health/ready`.
- [ ] تنفيذ أول نسخة احتياطية فعلية واختبار استعادة (`RESTORE_TEST`) وتأكيد سلامة البيانات.
- [ ] تفعيل مراقبة الأخطاء والتنبيهات مع حجب `PII` من السجلات.

---

## 6. جاهزية المرحلة المستقبلية لتطبيقَي الموبايل (Flutter)
*(لا يُشترط لإطلاق الويب، لكنه شرط لإطلاق الموبايل وفق [`docs/mobile-two-apps-plan.md`](./mobile-two-apps-plan.md))*
- [ ] جاهزية حسابات **Google Play Console** و**Apple Developer Program** ومفاتيح التوقيع.
- [ ] نشر `assetlinks.json` و`apple-app-site-association` للروابط العميقة (`FXBO SSO`).
- [ ] تفعيل واختبار `FLAG_SECURE` (Android) وكشف `UIScreen.isCaptured` (iOS) على أجهزة حقيقية.
