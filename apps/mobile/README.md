# INFINOX Trading Academy — Mobile App (Flutter)

Single-codebase Flutter application for **Android** and **iOS** connected exclusively to the NestJS Backend API (`/api/v1`) using Feature-First Clean Architecture.

## Architecture Overview

```text
apps/mobile/
├── android/app/src/main/
│   ├── AndroidManifest.xml          # Cleartext disabled, backup disabled, App Links & FXBO scheme
│   └── kotlin/com/infinox/academy/
│       └── MainActivity.kt          # MethodChannel enforcing FLAG_SECURE anti-capture
├── ios/Runner/
│   ├── AppDelegate.swift            # Capture observer (UIScreen.capturedDidChangeNotification) & black privacy shield
│   ├── Info.plist                   # ATS enforced, AR default region, custom FXBO URL scheme
│   └── Runner.entitlements          # Associated Domains (Universal Links) template
├── lib/
│   ├── main.dart                    # ProviderScope, AR/EN localization, dark theme, GoRouter
│   ├── core/
│   │   ├── config/app_config.dart   # Strictly --dart-define driven config & HTTPS validation
│   │   ├── localization/            # Arabic RTL default + instant English LTR toggle
│   │   ├── network/                 # Dio client, SingleFlightRefreshLock, RFC 7807, SHA-256 TLS pinning
│   │   ├── routing/app_router.dart  # GoRouter shell & Deep Links
│   │   ├── security/                # ScreenProtectionService, VideoUrlGuard, DeviceIdService
│   │   ├── theme/app_theme.dart     # INFINOX #000000 / copper glow / #F5C400 gold tokens
│   │   ├── utils/formatters.dart    # LTR formatters & in-app browser launcher
│   │   └── widgets/                 # Brand marks, LtrText, ProblemBanner, Skeletons, MainScaffold
│   └── features/
│       ├── splash/                  # Animated splash & onboarding
│       ├── auth/                    # Login, Register, Forgot/Reset, Verify Email, 2FA TOTP, FXBO SSO callback
│       ├── home/                    # Hero glow Q, continue last lesson, featured courses, live sessions, licenses
│       ├── courses/                 # Catalog, level filters, course detail, curriculum, notes
│       ├── video_player/            # Encrypted HLS/DASH player, dynamic watermark, heartbeat & revoke handling
│       ├── library/                 # Watermarked protected PDF reader with FLAG_SECURE / privacy shield
│       ├── quizzes/                 # Timed quiz with server countdown & exit confirmation
│       ├── live_sessions/           # Upcoming / Live / Ended tabs, atomic booking & waitlist
│       ├── certificates/            # My certs with QR/share/privacy toggle + public /verify/:code lookup
│       ├── notifications/           # Vendor-agnostic FCM/APNs push adapter & notifications center
│       └── profile/                 # Account tier, FXBO sync/upgrade, active video devices, logout/logout-all
└── test/                            # Unit & widget tests
```

## Security Guarantees

- **Zero hardcoded secrets or API URLs**: All environment values come exclusively from `--dart-define`.
- **Secure token storage**: Rotating JWT access & refresh tokens are stored strictly in `flutter_secure_storage` (Android Keystore / iOS Keychain), never `SharedPreferences`.
- **Protected video streaming**: `VideoUrlGuard` rejects raw downloadable video URLs and download query parameters before player initialization. Playback uses signed, expiring HLS/DASH manifests only, paired with heartbeat TTL checks, concurrent device caps, and `DELETE /video-sessions/:id` on unmount.
- **Native anti-capture**:
  - Android: `MainActivity.kt` toggles `WindowManager.LayoutParams.FLAG_SECURE` via `MethodChannel("infinox.academy/screen_security")`.
  - iOS: `AppDelegate.swift` observes `UIScreen.capturedDidChangeNotification`, checks `UIScreen.main.isCaptured`, streams capture events via `EventChannel("infinox.academy/screen_capture_events")`, and displays a solid black privacy overlay during screen recording, AirPlay mirroring, or app-switcher transitions.
- **Dynamic watermark**: Floating, non-interactive (`IgnorePointer`), LTR-rendered student identity watermark (`fullName | academyId8 | maskedEmail | serverTimestamp`) moves periodically over protected video.
- **FXBackOffice adapter security**: Authentication runs in the system in-app browser with state/nonce verification. Trading passwords and KYC documents are never stored in the app.
- **TLS Certificate Pinning**: Optional SHA-256 certificate pin hook enabled by passing `--dart-define=TLS_CERT_SHA256_PIN=<hex>`.

## Environment Configuration (`--dart-define`)

Copy `.env.dart_define.example` and supply values at build/run time:

| Variable | Required | Description |
| --- | --- | --- |
| `API_BASE_URL` | Yes | Backend NestJS API base URL ending in `/api/v1` (HTTPS mandatory in production) |
| `WEB_BASE_URL` | Recommended | Public academy web base URL used for certificate share/QR verification links |
| `APP_ENV` | Yes | `development`, `staging`, or `production` |
| `FXBO_CALLBACK_SCHEME` | Optional | Custom scheme for FXBO callback (default: `infinoxacademy`) |
| `TLS_CERT_SHA256_PIN` | Production | Hex-encoded SHA-256 DER digest of the API TLS leaf certificate |
| `ALLOW_INSECURE_LOCAL_DEV` | Dev only | Set `true` only when testing against local HTTP |

## Local Run & Test Commands

```bash
cd apps/mobile
flutter pub get
flutter analyze
flutter test

# Run locally (Android emulator / iOS simulator)
flutter run \
  --dart-define=API_BASE_URL=http://10.0.2.2:4000/api/v1 \
  --dart-define=WEB_BASE_URL=http://10.0.2.2:3000 \
  --dart-define=APP_ENV=development \
  --dart-define=ALLOW_INSECURE_LOCAL_DEV=true
```

## Production Build Commands

### Android (App Bundle / APK)

```bash
flutter build appbundle --release \
  --dart-define=API_BASE_URL=https://api.academy.infinox.example/api/v1 \
  --dart-define=WEB_BASE_URL=https://academy.infinox.example \
  --dart-define=APP_ENV=production \
  --dart-define=FXBO_CALLBACK_SCHEME=infinoxacademy \
  --dart-define=TLS_CERT_SHA256_PIN=<YOUR_CERT_SHA256_HEX>
```

### iOS (IPA)

```bash
flutter build ipa --release \
  --dart-define=API_BASE_URL=https://api.academy.infinox.example/api/v1 \
  --dart-define=WEB_BASE_URL=https://academy.infinox.example \
  --dart-define=APP_ENV=production \
  --dart-define=FXBO_CALLBACK_SCHEME=infinoxacademy \
  --dart-define=TLS_CERT_SHA256_PIN=<YOUR_CERT_SHA256_HEX>
```

## Store Release Checklist (Google Play & App Store)

1. **Deep Links / App Links / Universal Links**
   - Supported paths: `/verify/:code`, `/courses/:slug`, `/live-sessions/:id`, `/auth/fxbo/callback`.
   - **Android**: Replace the placeholder host in `android/app/src/main/AndroidManifest.xml` with your production domain and publish `https://<your-domain>/.well-known/assetlinks.json` containing your Play App Signing SHA-256 fingerprint.
   - **iOS**: Replace the placeholder domain in `ios/Runner/Runner.entitlements` (`applinks:<your-domain>`) and publish `https://<your-domain>/.well-known/apple-app-site-association` with your Apple Team ID and Bundle ID.
2. **Code Signing**
   - Android: Configure `key.properties` outside git and sign release bundles with your upload keystore.
   - iOS: Configure Distribution Certificate and Provisioning Profile in Xcode with Associated Domains capability enabled.
3. **Network & TLS Pinning**
   - Verify `API_BASE_URL` uses HTTPS and set `TLS_CERT_SHA256_PIN` with a rotation plan before certificate renewal.
   - Ensure `ALLOW_INSECURE_LOCAL_DEV` is omitted (`false`) in all release builds.
4. **Push Notifications (Optional)**
   - Implement `PushNotificationAdapter` in `lib/features/notifications/data/push_notification_adapter.dart` using `firebase_messaging` / APNs once store project credentials are provisioned via secure CI secrets.
5. **Anti-Capture QA Verification**
   - Android: Verify screen recording / screenshots render black inside `ProtectedVideoScreen`, `ProtectedPdfScreen`, and `CertificatesScreen`.
   - iOS: Verify screen recording, AirPlay mirroring, and app-switcher snapshots display the black privacy shield and pause playback immediately.
6. **Store Metadata & Risk Disclosure**
   - Confirm financial risk warning and educational disclaimer match legal compliance requirements in AR and EN.
