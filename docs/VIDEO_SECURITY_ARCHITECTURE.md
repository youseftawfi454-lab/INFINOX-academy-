# معمارية حماية الفيديوهات ومنع التحميل نهائيًا (Video Security Architecture)

> **الأولوية:** قصوى (`P0 - Non-Negotiable`)  
> **الهدف الهندسي:** رفع تكلفة وتعقيد أي محاولة تنزيل أو تسريب أو مشاركة غير مصرح بها إلى أقصى حد عملي على الويب وAndroid وiOS، مع تتبّع وملاحقة فورية لأي تسريب عبر علامة مائية ديناميكية فريدة لكل جلسة طالب.  
> **ملاحظة أمنية صريحة:** في العالم الرقمي لا يوجد نظام يمنع التصوير بكاميرا خارجية بنسبة 100%، لذا تعتمد معمارية الأكاديمية على **دفاع متعدد الطبقات (Defense in Depth)**: التشفير والبث المتقطع (Zero-MP4) + DRM/AES-128 + ربط الجلسات والأجهزة + العلامة المائية الجنائية المتحركة + الحماية الأصلية على Android/iOS + الرصد الآلي.

---

## 1. السياسة الصارمة: حظر الروابط الخام وملفات MP4 (Zero Raw Video Policy)

1. **قاعدة البيانات (`PostgreSQL`):** لا تحتوي جداول الدروس أو الأصول على أعمدة `video_url` أو `mp4_url` أو `download_url`. تُخزّن فقط:
   - `provider_asset_id` (معرّف داخلي لدى مزوّد التشفير/البث).
   - `encryption_mode` (`AES_128_HLS` أو `MULTI_DRM`).
   - `duration_seconds`, `available_qualities`, `processing_status`.
2. **التخزين السحابي (Object Storage):**
   - الملف المصدر المرفوع من الإدارة يُوضع في Bucket **خاص ومعزول (`video-source-quarantine`)** بصلاحية قراءة حصرية لخدمة التحويل والتشفير (Worker / Video Provider).
   - بعد اكتمال التحويل والتشفير والتأكد من سلامة البث، تُحذف النسخة المصدر أو تُؤرشف في تخزين بارد غير قابل للوصول من أي API عام.
3. **واجهات البرمجة (`API`):**
   - ممنوع إرجاع أي رابط مباشر أو دائم لأي ملف فيديو.
   - تُرجَع فقط **Manifest URL مؤقت وموقّع** صالح لفتح الجلسة وتجديد المقاطع فقط، مع رؤوس `Cache-Control: no-store, no-cache, must-revalidate` و `X-Content-Type-Options: nosniff`.
4. **الواجهة (`Web & Mobile`):**
   - حظر وسم `<video src="...mp4">` وحظر أي زر أو قائمة تنزيل (`controlsList="nodownload noplaybackrate"`, `disablePictureInPicture`, تعطيل قائمة النقر الأيمن داخل نطاق المشغّل).
   - على الويب يُحقن البث المشفّر عبر مشغّل `HLS.js` / `Shaka Player` باستخدام `MediaSource Extensions (MSE)` مع مفاتيح جلسة داخلية فقط.

---

## 2. طبقة التشفير والبث المتقطع (HLS / DASH Encryption & Multi-DRM Ready)

```text
[Admin Uploads Source]
        │  (Presigned PUT to Quarantine Bucket)
        ▼
[Transcode & Packaging Pipeline (Worker + Video Provider Adapter)]
        ├── Adaptive Bitrate Ladder: 360p / 480p / 720p / 1080p (fMP4 / TS chunks, 4s segments)
        ├── Phase 1 (Baseline Production): AES-128 Encrypted HLS + CMAF DASH
        │      - Key URI points ONLY to our Auth-Gated Key Proxy (/api/v1/video-security/keys/:keyId)
        │      - Key rotation enabled per video asset (unique DEK stored encrypted via KMS)
        └── Phase 2 (Multi-DRM Ready Architecture via IVideoProviderPort):
               - Google Widevine (L1 Hardware Preferred / L3 Fallback) — Android & Chrome/Edge
               - Apple FairPlay Streaming (FPS) — iOS & Safari
               - Microsoft PlayReady — Edge/Windows
               - Same Lesson/Asset model supports switching encryption_mode per course or globally
```

### بوابة مفاتيح التشفير (Authenticated Key Proxy)
- لا تُستضاف مفاتيح التشفير داخل CDN عام إطلاقًا.
- كل طلب مفتاح يُرسل مع توكن جلسة مشاهدة قصير العمر (`playback_session_token`).
- الخادم يتحقق قبل إرجاع المفتاح الثنائي (`application/octet-stream`) من:
  1. صلاحية التوقيع وعدم انتهاء الوقت.
  2. عدم إلغاء الجلسة أو إيقاف حساب الطالب.
  3. تطابق تجزئة `(IP Prefix / User-Agent / Device ID)` مع الجلسة الأصلية.
  4. عدم تجاوز حد طلبات المفاتيح غير الطبيعي (منع أتمتة سحب المفاتيح).

---

## 3. الروابط المؤقتة الموقّعة وربط البصمة (Signed Expiring URLs & Context Binding)

كل رابط Manifest / Segment / Key مُصدر يتبع الصيغة الموقّعة التالية (HMAC-SHA256 أو CloudFront/CDN Signed Cookie & URL):

| المعلمة | الوصف | الغرض الأمني |
| :--- | :--- | :--- |
| `exp` | وقت الانتهاء (`now + 120s` للـ Manifest، و`now + 15m` متجدد للمقاطع أثناء نبضات `heartbeat`) | يمنع مشاركة الرابط بعد دقائق |
| `sid` | معرّف جلسة التشغيل الفريد (`playback_session_id`) | يتيح إبطال الرابط فورًا من لوحة الإدارة أو عند تجاوز حد الأجهزة |
| `uid_h` | `HMAC-SHA256(user_id, server_secret)` | ربط المستخدم دون كشف هويته في الـ URL |
| `ctx` | `HMAC-SHA256(ip_prefix + "|" + normalized_ua + "|" + device_id_hash + "|" + asset_id, server_secret)` | إذا نُسخ الرابط إلى متصفح أو جهاز أو شبكة أخرى مختلفة كليًا، يُرفض بـ `403 Forbidden` فورًا ويُسجّل `security_incident` |
| `sig` | التوقيع النهائي على كامل المسار والمعلمات | يمنع التلاعب بأي معلمة (مثل تمديد `exp`) |

> **مرونة الشبكات المتنقلة (Mobile IP Roaming):** في تطبيق الهاتف قد يتغير عنوان IP بين برج اتصالات وآخر، لذا يعتمد `ctx` في الهاتف بشكل أساسي على **توقيع الجهاز (`Device Keypair / Secure Enclave`) + مطابقة الدولة/نطاق الـ ASN أو تسامح مضبوط** مع منع تغيير الـ `device_id` أو استخدام نفس `sid` من عنوانين مختلفين في نفس الوقت.

---

## 4. إدارة الأجهزة المتزامنة (Concurrent Device Limiting)

1. **تسجيل الجهاز (`Device Binding`):**
   - يُعطى كل جهاز بصمة مشفّرة (`device_fingerprint_hash`) ونوع منصة (`WEB`, `ANDROID`, `IOS`) واسم ودي (`Chrome على Windows`, `iPhone 15`).
   - يُقيّد عدد **الأجهزة المسجّلة** وعدد **الجلسات المتزامنة الفعلية** وفق مصفوفة `account_tiers` (`ACADEMY_FREE: 1 متزامن`, `DEMO_TRADER: 2`, `LIVE_CLIENT: 2`, `VIP_CLIENT: 3`).
2. **الأقفال الذرّية في Redis (Atomic Lease):**
   - مفتاح Redis: `video:leases:{userId}` (Sorted Set بالـ `score = expiresAtTimestamp`، مدة الـ Lease `75 ثانية`).
   - عند طلب تشغيل درس جديد:
     - يتم تنفيذ **Lua Script ذرّي** يقوم بـ: حذف الـ leases المنتهية -> التحقق من عدد الجلسات النشطة لغير نفس الجهاز -> إذا كان العدد `< maxConcurrentDevices` يُضاف/يُجدّد الـ lease؛ وإلا يُرفض الطلب بكود `VIDEO_DEVICE_LIMIT_EXCEEDED (409)` مع إرجاع قائمة الأجهزة النشطة لتمكين الطالب من إنهاء جلسة سابقة إن رغب.
3. **نبضات الحياة (`Heartbeat`):**
   - يرسل المشغّل `POST /api/v1/video-security/heartbeat` كل `30 ثانية`.
   - إذا انتهت صلاحية الجلسة أو ألغاها المشرف/الطالب، يتلقى المشغّل `SESSION_REVOKED` فيتوقف فورًا ويُفرّغ مخزن المقاطع المؤقت (`MediaSource / player buffer reset`).

---

## 5. العلامة المائية الديناميكية المتحركة (Forensic Dynamic Watermark)

- **طبقة عرض إلزامية** فوق مساحة الفيديو بالكامل (`pointer-events: none; user-select: none;`) في الويب وFlutter مع حماية ضد الإزالة (في الويب: `MutationObserver` يراقب حذف العنصر أو تغيير `opacity: 0` أو `display: none` أو `visibility: hidden`؛ عند اكتشاف عبث يُوقف التشغيل فورًا ويُسجّل الحادث `TAMPER_DETECTED`).
- **محتوى العلامة المائية:**
  - الاسم الكامل المختصر أو رمز الطالب (`ST-XXXX` — قابل للتهيئة)
  - البريد الإلكتروني مُقنّعًا أو كاملًا (افتراضيًا كامل للردع الجنائي أو حسب سياسة الخصوصية)
  - رقم/تجزئة الهاتف أو معرّف العميل في FXBO (مثال: `FXBO: #48192` إن وُجد)
  - معرّف الجلسة المختصر (`SID: 9f3a...`) + الطابع الزمني المتجدد كل دقيقة (`YYYY-MM-DD HH:mm UTC`)
- **الحركة والعشوائية:**
  - تنتقل العلامة المائية **بسلاسة عشوائية** كل `8–12 ثانية` إلى موضع جديد داخل إطار الفيديو مع تغيير طفيف بالزاوية والشفافية (`0.22 – 0.35`)، مما يجعل قصّها أو طمسها بالفيديو مستحيلًا عمليًا دون إتلاف المحتوى.
- **مكافئ ملء الشاشة (Fullscreen):** في الويب يُفعّل وضع Fullscreen على **الحاوية الأب** التي تضم المشغّل + طبقة العلامة المائية معًا وليس على عنصر `<video>` وحده، حتى تبقى العلامة المائية ظاهرة دائمًا في وضع ملء الشاشة.

---

## 6. الحماية الأصلية في تطبيق الهاتف (Flutter: Android & iOS)

| المنصة | الآلية التقنية المعتمدة | السلوك عند اكتشاف المخالفة |
| :--- | :--- | :--- |
| **Android** | تفعيل `WindowManager.LayoutParams.FLAG_SECURE` على `Activity` أثناء فتح شاشة الفيديو والكتب المحمية (عبر MethodChannel أصلي في `MainActivity.kt`) | تظهر لقطة الشاشة أو تسجيل الشاشة أو معاينة التطبيقات الحديثة **باللون الأسود التام**؛ ويُمنع الإرسال للشاشات غير الآمنة. |
| **iOS** | 1. مراقبة `UIScreen.main.isCaptured` وإشعار `UIScreen.capturedDidChangeNotification` عبر MethodChannel.<br>2. مراقبة `UIScreen.didConnectNotification` لاكتشاف AirPlay/Screen Mirroring.<br>3. دعم **FairPlay Streaming** للحماية على مستوى النواة (OS-level Blackout) في المرحلة الإنتاجية المتقدمة. | إيقاف التشغيل فورًا (`pause()` + تفريغ الإطار) وعرض شاشة تحجب الفيديو بالكامل برسالة واضحة بالعربية/الإنجليزية: *"تم إيقاف الفيديو مؤقتًا لحماية المحتوى بسبب تفعيل تسجيل أو مشاركة الشاشة."* + تسجيل حدث `IOS_SCREEN_CAPTURE_DETECTED` في الخادم. |
| **الويب (Web)** | إخفاء عناصر التنزيل + تعطيل قائمة السياق/اختصارات `Ctrl+S`/`Ctrl+Shift+I` داخل المشغّل + `MutationObserver` لحماية العلامة المائية + كشف `visibilitychange`/فقدان التركيز (تعتيم اختياري عند فتح أدوات المطور كإشارة رصد إضافية دون الاعتماد عليه وحده). | إيقاف مؤقت وتعتيم + تسجيل `TAMPER_DETECTED` عند إزالة العلامة المائية أو تكرار كسر السياق. |
| **سلامة الجهاز (Mobile Integrity)** | التحقق الاختياري عند التشغيل عبر **Play Integrity API (Android)** و **App Attest (iOS)** + رصد أجهزة Root/Jailbreak (سياسة قابلة للضبط: `WARN` أو `BLOCK`). | رفض إصدار مفتاح التشغيل عالي الدقة على الأجهزة المخترقة أو المحاكيات غير الموثوقة. |

---

## 7. جدول الاستجابة التلقائية للحوادث الأمنية

| الحادث (`Incident Type`) | الخطورة | الاستجابة الفورية | الإجراء التصعيدي |
| :--- | :---: | :--- | :--- |
| `DEVICE_LIMIT_EXCEEDED` | LOW | رفض بدء الجلسة `409` + عرض الأجهزة النشطة | تسجيل إحصائي فقط |
| `SIGNED_URL_CONTEXT_MISMATCH` | HIGH | رفض الطلب `403` + إبطال `playback_session_id` | بعد 3 مرات/24 ساعة: تجميد مشاهدة 6 ساعات + تنبيه `/admin/video-security` |
| `KEY_SCRAPING_ANOMALY` | CRITICAL | إيقاف مفاتيح المستخدم فورًا + إلغاء الجلسة | تجميد مشاهدة 24 ساعة + فتح حادث حرج للمراجعة اليدوية |
| `IOS_SCREEN_CAPTURE_DETECTED` | MEDIUM | حجب الشاشة وإيقاف التشغيل فورًا حتى انتهاء التسجيل | بعد 3 مرات/24 ساعة: إنذار رسمي + إشعار الإدارة |
| `WATERMARK_TAMPER_DETECTED` | HIGH | إيقاف التشغيل فورًا وإبطال الـ `sid` | بعد مرتين/24 ساعة: تصفير الأجهزة وحظر مؤقت |
| `UNAUTHORIZED_ASSET_ACCESS` | CRITICAL | رفض `403` وإدراج الحدث في `audit_logs` | تنبيه فوري للمشرف الأعلى (احتمال محاولة IDOR) |
