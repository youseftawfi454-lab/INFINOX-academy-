# دليل النشر الإنتاجي على cPanel — أكاديمية INFINOX التعليمية

يشرح هذا الدليل خطوات نشر **الواجهة (`apps/web`)** و**الخادم البرمجي (`apps/api`)** مع **PostgreSQL (Prisma)** على استضافة **cPanel** باستخدام **Setup Node.js App (Phusion Passenger)** عبر **GitHub Actions (SSH + rsync)** أو الرفع اليدوي بملفَي `.zip`.

---

## 1. المتطلبات المسبقة قبل البدء

- **Node.js 20.x** مفعّل في cPanel (**Setup Node.js App**).
- **PostgreSQL 14+** (أو الإصدار المتاح في **cPanel → PostgreSQL Databases**).
- **Redis إلزامي للـ API في الإنتاج:**
  - يفرض `apps/api/src/config/env.schema.ts` وجود `REDIS_URL` (`redis://` أو `rediss://`).
  - يعتمد الحارس العالمي `RedisThrottlerGuard` (`apps/api/src/app.module.ts`)، وحالة `FXBO SSO`، وطابور الـ Webhooks، وفحص `/api/v1/health/ready` على Redis.
  - إذا لم توفّر الاستضافة خدمة Redis محلية، استخدم خدمة Redis مُدارة خارجيًا عبر TLS (`rediss://...`).
- **عامل المهام الخلفية (`worker.ts`) و`pg_dump`:**
  - تشغيل **API + PostgreSQL + Redis** يكفي لاستقبال طلبات HTTP الأساسية (تسجيل الدخول، الكورسات، الدروس).
  - أما `apps/api/dist/worker.js` فيُشغّل كل 30 ثانية لمعالجة إعادة محاولات FXBO Webhooks، والنسخ الاحتياطي المجدول، وإلغاء جلسات الفيديو المنتهية، وحذف رموز التحديث القديمة. على استضافة مشتركة بدون عملية دائمة للـ Worker، شغّل `worker.ts` على VPS منفصل أو عبر خدمة Cron/Process manager مخصّصة.
  - ميزة النسخ الاحتياطي الفعلي (`BACKUP_ENABLED=true`) تتطلب `pg_dump` ومساحة تخزين خاصة آمنة خارج `public_html`.

---

## 2. إنشاء قاعدة بيانات PostgreSQL في cPanel

1. افتح **cPanel → PostgreSQL Databases**.
2. أنشئ قاعدة بيانات جديدة (مثلًا: `cpaneluser_infinox_db`).
3. أنشئ مستخدمًا جديدًا بكلمة مرور عالية التعقيد (مثلًا: `cpaneluser_infinox_usr`).
4. اربط المستخدم بقاعدة البيانات مع منح **`ALL PRIVILEGES`**.
5. دوّن رابط الاتصال لاستخدامه في `apps/api/.env`:
   ```env
   DATABASE_URL=postgresql://cpaneluser_infinox_usr:STRONG_PASSWORD@127.0.0.1:5432/cpaneluser_infinox_db?schema=public
   ```
6. تحقّق من إصدار PostgreSQL والاتصال من **cPanel Terminal**:
   ```bash
   psql --version
   ```

---

## 3. إنشاء تطبيقَي Node.js في **Setup Node.js App**

> **تحذير حاسم:**
> - **ممنوع تمامًا الضغط على `Run NPM Install`** داخل cPanel (الحزم الإنتاجية مجمّعة مسبقًا داخل `standalone/node_modules/` و`app/node_modules/`).
> - تأكّد من **عدم وجود** مجلد `node_modules` داخل المجلد الأب (`Application Root`) حتى لا يتعارض مع symlink الخاص بـ CloudLinux `nodevenv`.

### أ) تطبيق الواجهة (`apps/web`)
- **Node.js version:** `20.x`
- **Application mode:** `Production`
- **Application root:** مثلًا `/home/CPANEL_USER/infinox-web`
- **Application URL:** `academy.YOUR_DOMAIN.com`
- **Application startup file:** `app.js`

انسخ `apps/web/.env.cpanel.example` إلى `/home/CPANEL_USER/infinox-web/.env` واضبط القيم الفعلية:
- `NEXT_PUBLIC_SITE_URL=https://academy.YOUR_DOMAIN.com`
- `API_URL=https://api.YOUR_DOMAIN.com/api/v1`
- `NEXT_PUBLIC_API_BASE_URL=https://api.YOUR_DOMAIN.com/api/v1`
- `NEXT_PUBLIC_FXBO_PORTAL_URL=https://fxbackoffice.com`

### ب) تطبيق الـ API (`apps/api`)
- **Node.js version:** `20.x`
- **Application mode:** `Production`
- **Application root:** مثلًا `/home/CPANEL_USER/infinox-api`
- **Application URL:** `api.YOUR_DOMAIN.com`
- **Application startup file:** `app.js`

انسخ `apps/api/.env.cpanel.example` إلى `/home/CPANEL_USER/infinox-api/.env` وولّد أسرارًا حقيقية عالية العشوائية (لا تستخدم القيم النموذجية أبدًا):
- `openssl rand -base64 48` لكل من `JWT_ACCESS_SECRET` و`HASH_PEPPER_SECRET`
- `openssl rand -hex 32` لقيمة `MFA_ENCRYPTION_KEY_HEX` (64 حرفًا ست عشريًا بالضبط)
- اضبط `DATABASE_URL` و`REDIS_URL` و`CORS_ALLOWED_ORIGINS=https://academy.YOUR_DOMAIN.com` و`TRUST_PROXY=true`.
- تأكّد أن أوضاع المحاكاة معطّلة (`FXBO_ADAPTER_MODE=webhook_and_api`، `VIDEO_PROVIDER_MODE=hls_aes_128`، `EMAIL_PROVIDER_MODE=smtp`، `ENABLE_SWAGGER=false`).

---

## 4. التحقق من الحزمة الأصلية (`argon2`) وتشغيل الترحيلات لمرة واحدة

بعد رفع ملفات الـ API إلى `/home/CPANEL_USER/infinox-api` افتح **cPanel Terminal**:

1. تحقّق من توافق حزمة `argon2` الأصلية مع `glibc` على السيرفر:
   ```bash
   cd ~/infinox-api/app
   node -e "const a = require('argon2'); console.log('argon2 OK:', typeof a.hash)"
   ```
2. شغّل ترحيلات Prisma (مرّة واحدة فقط — لا يُشغّل تلقائيًا عند إعادة تشغيل Passenger):
   ```bash
   cd ~/infinox-api
   bash scripts/cpanel-db-setup.sh
   ```
3. عند التهيئة الأولى فقط (قاعدة بيانات فارغة)، شغّل البذر الأولي:
   ```bash
   bash scripts/cpanel-db-setup.sh --seed
   ```
4. أنشئ/فعّل حساب `SUPER_ADMIN` الأول ثم اربطه بتطبيق 2FA (TOTP) فور تسجيل الدخول الأول.
5. أعد تشغيل التطبيقين:
   ```bash
   mkdir -p ~/infinox-api/tmp && touch ~/infinox-api/tmp/restart.txt
   mkdir -p ~/infinox-web/tmp && touch ~/infinox-web/tmp/restart.txt
   ```

---

## 5. إعداد GitHub Actions (SSH + rsync)

### GitHub Repository Variables (`Settings → Secrets and variables → Actions → Variables`)
| Variable | الوصف |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | رابط الأكاديمية العام (مثال: `https://academy.example.com`) |
| `NEXT_PUBLIC_API_BASE_URL` | رابط الـ API العام متضمنًا `/api/v1` |
| `NEXT_PUBLIC_FXBO_PORTAL_URL` | رابط بوابة FXBackOffice (`https://fxbackoffice.com`) |

### GitHub Repository Secrets (`Settings → Secrets and variables → Actions → Secrets`)
| Secret | الوصف |
|---|---|
| `CPANEL_HOST` | اسم المضيف أو IP للاتصال بـ SSH |
| `CPANEL_USER` | اسم مستخدم cPanel |
| `CPANEL_SSH_PORT` | منفذ SSH (عادةً `22` أو منفذ مخصّص من الاستضافة) |
| `CPANEL_SSH_KEY` | المفتاح الخاص SSH (OpenSSH format) المصرح به في `~/.ssh/authorized_keys` |
| `CPANEL_WEB_DIR` | المسار المطلق لتطبيق الويب (مثال: `/home/user/infinox-web`) |
| `CPANEL_API_DIR` | المسار المطلق لتطبيق الـ API (مثال: `/home/user/infinox-api`) |
| `API_URL` | اختياري: رابط داخلي/خارجي للـ API وقت بناء SSR |

> يستخدم `rsync` الخيار `--exclude='/node_modules'` بشرطة مائلة أولية حتى لا يستثني `standalone/node_modules/` ولا `app/node_modules/` بينما يحافظ على `.env` و`.htaccess` و`tmp/` و`stderr.log` و`uploads/` و`backups/`.

---

## 6. الرفع اليدوي الاحتياطي عبر `.zip`

1. من تبويب **Actions** في GitHub، حمّل الـ artifact `infinox-cpanel-<sha>` (يحتوي على `infinox-web-cpanel.zip` و`infinox-api-cpanel.zip`).
2. أو محليًا (على جهاز التطوير وليس أثناء عمل `next dev`):
   ```bash
   npm --prefix apps/web ci && npm --prefix apps/web run build
   npm --prefix apps/api ci --ignore-scripts && npm --prefix apps/api run prisma:generate && npm --prefix apps/api run build
   bash infra/scripts/package-cpanel.sh --target=all --zip
   ```
3. ارفع كل `.zip` عبر **cPanel File Manager** إلى Application Root المقابل وفك الضغط مباشرةً بحيث يظهر `app.js` في الجذر، ثم نفّذ `touch tmp/restart.txt`.

---

## 7. قائمة فحوصات ما بعد الرفع

- [ ] `https://api.YOUR_DOMAIN.com/api/v1/health/live` يعيد `200` (`status: ok`).
- [ ] `https://api.YOUR_DOMAIN.com/api/v1/health/ready` يعيد `200` (`database: up`, `redis: up`).
- [ ] `https://academy.YOUR_DOMAIN.com/ar` و`/en` و`/ar/courses` تعيد `200` مع تحميل `layout.css` (تصميم Tailwind سليم بالكامل).
- [ ] `/robots.txt` و`/sitemap.xml` يعيدان `200` بدون كشف مسارات `administration` أو `instructors` أو `/admin`.
- [ ] صفحات تسجيل دخول الإدارة والمحاضرين تعيد `200` مع `<meta name="robots" content="noindex, nofollow"/>` وتوجيه البوابات الثلاث معزول.
- [ ] فحص `X-Frame-Options: DENY` في الإنتاج نشط على جميع المسارات لحماية الواجهة والبوابات من clickjacking.
- [ ] التأكد من عدم وجود روابط `.mp4` خام، وأن `ENABLE_SWAGGER=false` يمنع الوصول إلى `/api/docs`.
