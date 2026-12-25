# خطة تطبيقي الموبايل (Flutter) — أكاديمية INFINOX التعليمية

> **الحالة:** مواصفة تنفيذية للمرحلة القادمة (تُنفَّذ بعد اعتماد العميل لمنصة الويب والبوابات الثلاث).
> **نطاق الدفعة C:** توثيق معماري وتشغيلي فقط — لم يتم تعديل أو كتابة أي كود Flutter جديد في هذه المرحلة.
> **التقنية المعتمدة:** Flutter (Android & iOS) بقاعدة كود موحّدة متصلة بنفس الخادم `/api/v1`.

---

## 1. الاستراتيجية المعمارية: كود مشترك + تطبيقَين مستقلَّين تمامًا

لضمان أعلى عزل أمني وصلاحياتي وسهولة الصيانة وتوحيد الهوية البصرية، تُبنى تطبيقات الجوال على نموذج **Shared Core + Dual Entry Points / Flavors** داخل Monorepo واحد:

```text
apps/mobile/
├── packages/
│   └── mobile_core/                  # الحزمة الداخلية المشتركة (صفر منطق صلاحيات متقاطع)
│       ├── lib/
│       │   ├── config/               # قراءة --dart-define فقط (API_BASE_URL, PORTAL_TYPE, ...)
│       │   ├── network/              # Dio Client + Single-Flight Refresh Lock + RFC 7807 + 429
│       │   ├── security/             # SecureStorage (Namespace معزول), ScreenProtection, DeviceID
│       │   ├── video/                # ProtectedHlsPlayer + DynamicWatermarkOverlay + Heartbeat
│       │   ├── theme/                # Dark (#000000/#0A0A0A, Copper Glow, #F5C400) & Light Mode
│       │   ├── l10n/                 # ARB ثنائي اللغة: العربية (RTL افتراضي) / الإنجليزية (LTR)
│       │   └── widgets/              # LtrText للأرقام/الأكواد، أزرار CTA، حالات Loading/Empty/Error
│       └── pubspec.yaml
├── lib/
│   ├── main_clients.dart             # نقطة دخول تطبيق العملاء والطلاب (Flavor: clients)
│   ├── main_instructors.dart         # نقطة دخول تطبيق المحاضرين (Flavor: instructors)
│   ├── apps/
│   │   ├── clients_app/              # جميع شاشات ومسارات بوابة CLIENTS
│   │   └── instructors_app/          # جميع شاشات ومسارات بوابة INSTRUCTORS (دون تسجيل ذاتي)
├── android/
│   ├── app/build.gradle              # productFlavors: clients & instructors
│   └── app/src/main/kotlin/.../MainActivity.kt   # MethodChannel لتفعيل FLAG_SECURE
└── ios/
    ├── Runner.xcodeproj              # Schemes: clients & instructors
    └── Runner/AppDelegate.swift      # UIScreen.capturedDidChangeNotification + willResignActive
```

### لماذا تطبيقان منفصلان بدل تطبيق واحد متعدد الأدوار؟
1. **تقليل سطح الهجوم:** تطبيق العملاء لا يحتوي على شاشات أو مسارات تصحيح الاختبارات المقالية أو كشوف حضور المحاضرين أو إدارة الموديولات.
2. **عزل الجلسات والبيانات:** كل تطبيق يمتلك `applicationId` / `Bundle ID` مستقلًا و`Namespace` مستقلًا داخل `flutter_secure_storage`، فلا يمكن مشاركة أو اختلاط التوكنات على نفس الجهاز.
3. **إدارة متاجر واضحة:** تحديث أو تقييد تطبيق المحاضرين داخليًا (أو عبر Unlisted/MDM/TestFlight) لا يؤثر إطلاقًا على تقييمات وإصدارات تطبيق الطلاب العام في Google Play وApp Store.

---

## 2. مواصفات التطبيق الأول: تطبيق العملاء والطلاب (`Clients App`)

- **المعرّفات المستهدفة:**
  - Android `applicationId`: `com.infinox.academy.clients`
  - iOS `Bundle Identifier`: `com.infinox.academy.clients`
- **ترويسات API الإلزامية:**
  - `X-Portal-Type: CLIENTS`
  - `X-Client-Platform: flutter`
  - `Accept-Language: ar | en`
- **نقاط الدخول والربط:**
  - تسجيل دخول قياسي مع 2FA (`POST /api/v1/auth/portals/clients/login` و`2fa/verify`).
  - تسجيل ذاتي مسموح (`POST /api/v1/auth/portals/clients/register`) وتحقق البريد واستعادة كلمة المرور.
  - **تدفق الدخول الموحّد FXBackOffice SSO:**
    1. استدعاء `POST /api/v1/fxbo/sso/initiate` مع `returnTo` آمن وحفظ `state` و`nonce` مؤقتًا داخل `flutter_secure_storage`.
    2. فتح رابط التفويض داخل متصفح النظام الآمن فقط (**Android Custom Tabs** / **iOS `SFSafariViewController`** — يُحظر استخدام `WebView` مدمج لكلمات مرور خارجية).
    3. استقبال Deep Link الموثّق (App Links / Universal Links)، ومطابقة `state`، ثم إرسال `code + state + nonce` إلى `POST /api/v1/fxbo/sso/callback` مع الترويسة `X-Client-Platform: flutter`.
    4. **دعم جاهز فعليًا في الـ Backend:** عند إرسال `X-Client-Platform: mobile|flutter` يعيد الخادم استجابة JSON الكاملة المتضمنة `session` (`accessToken` + `refreshToken`) دون الاعتماد على HttpOnly cookies، ويُخزّنان فورًا داخل `flutter_secure_storage`.
- **الشاشات والوظائف المغطاة (مطابقة لبوابة الويب `clients/`):**
  1. لوحة النظرة العامة والتنبيهات (`GET /engagement/announcements`, `GET /kyc/me`, `GET /fxbo/me/status`).
  2. الكورسات، المستويات (`01–04`) والمسارات التعليمية الأربعة (`أساسيات السوق`, `فئات الأصول`, `استراتيجيات التداول`, `إدارة المخاطر`) مع فصل دلالي واضح بين المستوى والمسار.
  3. مشغّل الفيديو المحمي (HLS/DASH مشفّر قصير العمر + علامة مائية متحركة + Heartbeat + ملاحظات الدروس + أسئلة المحاضر `Q&A`).
  4. المكتبة الرقمية (`PDF` بروابط موقّعة قصيرة العمر وعلامة مائية).
  5. الاختبارات والتقييمات (بما فيها الأسئلة المقالية `ESSAY` وحالة `PENDING_MANUAL_REVIEW` بعد التسليم).
  6. الشهادات المعتمدة (مع تنزيل موقّع، خيار خصوصية الاسم، والتحقق العام عبر رمز QR / الرقم التسلسلي).
  7. الجلسات المباشرة (حجز ذري `CONFIRMED` / قائمة انتظار `WAITLISTED` وإصدار `join-token`).
  8. صفحة **التحقق وحساب التداول (`kyc-trading`)**: عرض الحالة وآخر تحديث والسبب المنقّى دون أي نموذج رفع مستندات هوية أو كلمات مرور تداول، مقارنة الفئات الأربع، مزامنة فورية `POST /kyc/me/sync`، وطلب فتح/ترقية حساب عبر FXBO مع معالجة Circuit Breaker بلطف.
  9. **حاسبات التداول التعليمية (`Pip Value / Margin / Spread Cost`)**: القيمة الافتراضية `save: false` (صفر حفظ تلقائي)، زر صريح **«حفظ العملية»** يرسل `save: true`، وقائمة المحفوظات مع الحذف (`DELETE /trading-tools/saved/:id`) وتنويه تعليمي دائم.
  10. **رؤى وأخبار السوق (`GET /trading-tools/insights`)** مع البحث والتصفية وتنويه عدم تقديم نصيحة استثمارية.
  11. **التقييمات والمراجعات** (`1–5` نجوم، دون تكرار، وإظهار حالة `PENDING / APPROVED / HIDDEN`).
  12. **تذاكر الدعم الفني** مع تحقق مرفقات صارم مطابق للخادم: حد أقصى **5 MiB** وصيغ **`PDF / PNG / JPG / WEBP`** فقط.
  13. **نقاط الولاء والشارات والمسابقات** (تحترم تفعيل/تعطيل الإدارة من `settings.isEnabled`).
  14. **أجهزة تشغيل الفيديو النشطة** (`GET /video-sessions/active` + إنهاء جلسة جهاز عبر `DELETE /video-sessions/:sessionId`).
  15. **الإعدادات والأمان**: الملف الشخصي، خصوصية الشهادة، تغيير كلمة المرور، إعداد/تفعيل/إيقاف **2FA TOTP**، تبديل اللغة والسمة (`DARK/LIGHT`)، وإبطال جميع جلسات بوابة `CLIENTS` (`POST /auth/portals/clients/logout-all`).

---

## 3. مواصفات التطبيق الثاني: تطبيق المحاضرين (`Instructors App`)

- **المعرّفات المستهدفة:**
  - Android `applicationId`: `com.infinox.academy.instructors`
  - iOS `Bundle Identifier`: `com.infinox.academy.instructors`
- **ترويسات API الإلزامية:**
  - `X-Portal-Type: INSTRUCTORS`
  - `X-Client-Platform: flutter`
  - `Accept-Language: ar | en`
- **سياسة الدخول الصارمة:**
  - **لا يوجد تسجيل ذاتي نهائيًا** (`allowSelfRegistration: false` في الخادم وغياب كامل لأي شاشة `register`).
  - الدخول مقتصر على حسابات المحاضرين المعتمدة والمنشأة من بوابة الإدارة فقط (`POST /api/v1/auth/portals/instructors/login`).
- **الشاشات والوظائف المغطاة (مطابقة لبوابة الويب `instructors/`):**
  1. لوحة النظرة العامة ومؤشرات الكورسات والجلسات والتصحيحات المعلّقة.
  2. إدارة الكورسات والموديولات والدروس المملوكة للمحاضر فقط (`Ownership Enforcement`): ربط الفيديو عبر `VideoAsset` مشفّر (صفر حقول روابط فيديو خام أو MP4)، وملفات PDF عبر مفاتيح تخزين داخلية بعلامة مائية، مع فصل المستوى (`01–04`) عن المسار التعليمي والمنصات (`MT4 / MT5 / IX App / IX Social`).
  3. **تصحيح الأسئلة المقالية (`PENDING_MANUAL_REVIEW`)** وإدخال الدرجة والملاحظة التعليمية (`POST /quizzes/attempts/:id/grade-essay`).
  4. **الجلسات المباشرة وكشف الحضور (`InstructorAttendanceLog`)**: استعراض الجلسات، تسجيل الحضور/الغياب/التأخير، وربط تسجيل `VideoAsset` مشفّر.
  5. **الرد على أسئلة الطلاب (`Q&A`)** عبر `GET /instructors/me/questions` و`PATCH /instructors/questions/:questionId/answer`.
  6. **التقييمات المعتمدة فقط (`APPROVED`)** عبر `GET /reviews/instructors/me` (دون إظهار المعلّقة أو المخفية).
  7. **تقارير الطلاب التقدمية:** نسب الإنجاز والحضور فقط — **حجب تام لبيانات KYC وكلمات المرور والمعلومات المالية**.
  8. **تذاكر الدعم الفني** (`5 MiB`, `PDF / PNG / JPG / WEBP` فقط).
  9. **الأمان و2FA وملخص العقد للقراءة فقط:** إدارة 2FA، إبطال جلسات بوابة `INSTRUCTORS` (`logout-all`)، وعرض `GET /instructors/me/contracts` للقراءة فقط.

---

## 4. عزل الجلسات والأمان على مستوى تطبيقات Flutter

| الضابط الأمني | آلية التطبيق المعتمدة |
| :--- | :--- |
| تخزين التوكنات | حصريًا عبر **`flutter_secure_storage`** (Android EncryptedSharedPreferences / Keystore وiOS Keychain). يُمنع تمامًا استخدام `SharedPreferences` أو الملفات النصية لتخزين أي توكن أو بيانات جلسة. |
| فصل Namespace المفاتيح | تطبيق العملاء يستخدم بادئة `infx_clients_*`؛ وتطبيق المحاضرين يستخدم بادئة `infx_instructors_*`. |
| تدوير التوكن (`401`) | **Single-Flight Refresh Lock** (باستخدام `Completer` / `Mutex` في Dio Interceptor) بحيث يرسل الطلبات المتزامنة الفاشلة بـ `401` طلب تجديد واحد فقط إلى `/auth/portals/:portal/refresh`، ثم يعيد تنفيذها أو يوجّه المستخدم للدخول عند كشف `Reuse` أو انتهاء الصلاحية. |
| تحليل الأخطاء | محلّل موحّد لصيغة **RFC 7807 Problem Details** (`code`, `title`, `detail`, `status`, `requestId`) مع معالجة صريحة لحالة **`429 Too Many Requests`** (عرض عداد انتظار مهذّب دون إعادة محاولة تلقائية عنيفة). |
| حقن الإعدادات والأسرار | تمرير جميع الإعدادات (`API_BASE_URL`, `PORTAL_TYPE`, `APP_LOCALE_DEFAULT`, `FXBO_SSO_ENABLED`) عبر **`--dart-define`** وقت البناء فقط. صفر أسرار أو روابط سيرفر مكتوبة داخل الكود المصدري. |
| التحقق من الروابط الخارجية | التحقق من `https://` والمضيفات المسموحة قبل فتح أي رابط خارجي (FXBO SSO أو مرفقات الدعم الموقّعة). |

---

## 5. الحماية الأصلية للفيديو والشاشة (Anti-Download & Anti-Capture)

1. **Android (Kotlin — `MainActivity.kt`):**
   - تفعيل `window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)` عبر `MethodChannel` فور الدخول إلى شاشة تشغيل الفيديو أو قارئ PDF المحمي (وتحريره فقط عند المغادرة إذا تطلب الأمر أو إبقاؤه مفعّلًا على كامل التطبيق لمزيد من الحماية).
   - يمنع لقطات الشاشة وتسجيل الشاشة البرمجي والظهور في معاينة التطبيقات الأخيرة (`Recents`).
2. **iOS (Swift — `AppDelegate.swift`):**
   - مراقبة `UIScreen.capturedDidChangeNotification` وفحص `UIScreen.main.isCaptured` لحظيًا لاكتشاف تسجيل الشاشة أو AirPlay/Mirroring.
   - عند الكشف: إيقاف مشغّل الفيديو فورًا، تغطية الشاشة بطبقة سوداء مع تنبيه أمني، وإرسال بلاغ حادث أمني إلى `POST /api/v1/video-security/incidents`.
   - تمويه/إخفاء المحتوى عند حدث `UIApplication.willResignActiveNotification` لحماية لقطة `App Switcher`.
3. **طبقة البث والعلامة المائية (مشتركة بين النظامين):**
   - تدفق **HLS/DASH مشفّر قصير العمر** فقط (يُرفض أي رابط يحتوي على `.mp4` عبر `VideoUrlGuard` قبل تمريره للمشغّل).
   - **علامة مائية ديناميكية متحركة** تنتقل عشوائيًا كل عدة ثوانٍ وتعرض: **الاسم الكامل للطالب + أول 8 أحرف من `Academy ID` + البريد الإلكتروني مموّهًا + وقت الخادم**.
   - إرسال نبضات **Heartbeat** دورية (`POST /api/v1/video-sessions/:sessionId/heartbeat`)، إيقاف التشغيل تلقائيًا عند فقدان التركيز أو الخلفية، وإنهاء الجلسة فورًا عند تجاوز `maxConcurrentVideoDevices` لفئة الحساب.
4. **شفافية القيد الفيزيائي:**
   - لا توجد تقنية برمجية على Android أو iOS أو الويب تستطيع منع التصوير بكاميرا خارجية موجّهة إلى الشاشة؛ ولذلك تعمل العلامة المائية الديناميكية المرتبطة بـ `VideoAccessSession` وسجل الحوادث كأداة **ردع وتتبع قانوني حاسمة**.

---

## 6. ثنائية اللغة، الاتجاه، والمظهر

- اللغة الافتراضية **العربية (`ar`, RTL)** مع دعم كامل للتبديل إلى **الإنجليزية (`en`, LTR)**.
- تطبيق `Directionality(textDirection: TextDirection.ltr)` على جميع: الأرقام، النسب، توقيت الجلسات، نتائج الحاسبات، `fxboClientId`، الأكواد التنظيمية، أرقام الشهادات التسلسلية، والبريد الإلكتروني.
- دعم **Dark Mode** (افتراضيًا بهوية INFINOX: `#000000 / #0A0A0A`، توهج نحاسي/برتقالي، أزرار `#F5C400` بنص أسود) و**Light Mode** عالي التباين ومتسق مع الويب عبر `infx_theme` وتحديث `PATCH /api/v1/users/me/theme` للمستخدم المسجّل فقط.

---

## 7. دليل عملي لبناء وتصدير Android APK للتجربة (وTestFlight لاحقًا)

> **تنبيه:** لا تُنفّذ هذه الأوامر إلا بعد اعتماد منصة الويب من العميل وتثبيت Flutter SDK وAndroid SDK على جهاز البناء/CI.

### أ) بناء APK تجريبي لتطبيق العملاء (`Clients App`)
```bash
cd apps/mobile
flutter pub get

flutter build apk --release \
  --flavor clients \
  -t lib/main_clients.dart \
  --dart-define=API_BASE_URL=https://staging-academy.infinox.com/api/v1 \
  --dart-define=PORTAL_TYPE=CLIENTS \
  --dart-define=APP_LOCALE_DEFAULT=ar \
  --dart-define=FXBO_SSO_ENABLED=true \
  --dart-define=FXBO_SSO_REDIRECT_SCHEME=infinoxacademy
```
الملف الناتج: `build/app/outputs/flutter-apk/app-clients-release.apk`.

### ب) بناء APK تجريبي لتطبيق المحاضرين (`Instructors App`)
```bash
cd apps/mobile

flutter build apk --release \
  --flavor instructors \
  -t lib/main_instructors.dart \
  --dart-define=API_BASE_URL=https://staging-academy.infinox.com/api/v1 \
  --dart-define=PORTAL_TYPE=INSTRUCTORS \
  --dart-define=APP_LOCALE_DEFAULT=ar \
  --dart-define=FXBO_SSO_ENABLED=false
```
الملف الناتج: `build/app/outputs/flutter-apk/app-instructors-release.apk`.

### ج) التوقيع (Signing) وDeep Links واختبار iOS
1. **التوقيع المؤقت للتجربة مقابل الإنتاج:**
   - للتجربة الداخلية فقط على Staging يمكن استخدام Debug/Upload Keystore منفصل ومخفٍ عن Git.
   - للإنتاج في Google Play يجب إنشاء **Upload Keystore** مستقل لكل تطبيق وتفعيل **Play App Signing** وحفظ بيانات التوقيع داخل Secret Manager / CI Vault فقط (ممنوع رفع `*.jks` أو `key.properties` إلى المستودع).
2. **Android App Links وiOS Universal Links:**
   - استضافة ملف `/.well-known/assetlinks.json` (بصمة SHA-256 لكل تطبيق) و`/.well-known/apple-app-site-association` على نطاق الأكاديمية الرسمي لقبول رابط عودة FXBackOffice SSO بأمان.
3. **اختبار iOS:**
   - يُبنى على macOS باستخدام Xcode (`flutter build ipa --release --flavor clients -t lib/main_clients.dart --dart-define=...`) ثم يُرفع للاختبار الداخلي عبر **Apple TestFlight** مع اختبار فعلي لكشف تسجيل الشاشة (`UIScreen.isCaptured`) على أجهزة iPhone حقيقية (لأن المحاكي لا يحاكي AirPlay/Capture بدقة كاملة).

---

## 8. مراحل التنفيذ الهيكلية لمرحلة الموبايل

| المرحلة | النطاق الأساسي | مخرج الاعتماد |
| :--- | :--- | :--- |
| **M1 — التأسيس والنواة** | إنشاء `packages/mobile_core` + Flavors (`clients` / `instructors`) + Secure Storage + Refresh Lock + Theme/i18n | إقلاع تطبيقَين فارغَين مع مصادقة معزولة وعرض RFC 7807 |
| **M2 — الحماية الأصلية والفيديو** | تفعيل `FLAG_SECURE` (Android) + `isCaptured` (iOS) + مشغّل HLS/DASH + العلامة المائية المتحركة + Heartbeat | اجتياز اختبارات حجب اللقطات والتسجيل وتجاوز حد الأجهزة على أجهزة حقيقية |
| **M3 — تطبيق العملاء (`Clients App`)** | الكورسات، المكتبة، الاختبارات/المقالي، الشهادات، الجلسات، FXBO SSO، الحاسبات (`save: false/true`)، الدعم (`5 MiB`)، الولاء، الأجهزة، الإعدادات | حزمة APK/IPA تجريبية كاملة على Staging |
| **M4 — تطبيق المحاضرين (`Instructors App`)** | لوحة المحاضر، الكورسات والموديولات، تصحيح المقالي، الحضور، Q&A، التقييمات المعتمدة، تقارير الطلاب، الدعم، الأمان/العقد | حزمة APK/IPA تجريبية منفصلة (صفر تسجيل ذاتي) |
| **M5 — الاختبارات وإصدار المتاجر** | اختبارات تكامل E2E، تدقيق MASVS، ربط App Links/Universal Links، توقيع الإنتاج، والرفع لـ Google Play وTestFlight/App Store | إطلاق إنتاجي معتمد |
