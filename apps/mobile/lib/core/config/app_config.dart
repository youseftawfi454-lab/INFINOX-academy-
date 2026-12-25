/// Runtime configuration populated strictly via --dart-define flags.
/// Zero hardcoded secrets or server URLs inside source code.
class AppConfig {
  const AppConfig._();

  static const String apiBaseUrl = String.fromEnvironment('API_BASE_URL');
  static const String webBaseUrl = String.fromEnvironment('WEB_BASE_URL');
  static const String appEnv = String.fromEnvironment(
    'APP_ENV',
    defaultValue: 'development',
  );
  static const String fxboCallbackScheme = String.fromEnvironment(
    'FXBO_CALLBACK_SCHEME',
    defaultValue: 'infinoxacademy',
  );
  static const String tlsCertSha256Pin = String.fromEnvironment(
    'TLS_CERT_SHA256_PIN',
  );
  static const bool allowInsecureLocalDev = bool.fromEnvironment(
    'ALLOW_INSECURE_LOCAL_DEV',
    defaultValue: false,
  );

  static bool get isProduction => appEnv.toLowerCase() == 'production';
  static bool get hasValidApiUrl => apiBaseUrl.trim().isNotEmpty;
  static bool get isPinningEnabled => tlsCertSha256Pin.trim().isNotEmpty;

  static void assertConfigured() {
    if (!hasValidApiUrl) {
      throw StateError(
        'API_BASE_URL is missing. Pass --dart-define=API_BASE_URL=https://your-api/api/v1',
      );
    }
    final uri = Uri.tryParse(apiBaseUrl);
    if (uri == null || !uri.hasScheme || uri.host.isEmpty) {
      throw StateError('API_BASE_URL is not a valid absolute URL.');
    }
    if (isProduction && uri.scheme != 'https') {
      throw StateError('Production API_BASE_URL must use HTTPS.');
    }
    if (!allowInsecureLocalDev && uri.scheme != 'https') {
      throw StateError(
        'Non-HTTPS API_BASE_URL requires ALLOW_INSECURE_LOCAL_DEV=true in local dev only.',
      );
    }
  }
}
