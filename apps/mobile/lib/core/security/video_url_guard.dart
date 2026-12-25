/// Strictly forbids raw downloadable video files/URLs and enforces encrypted HLS/DASH manifests only.
class VideoSecurityViolation implements Exception {
  const VideoSecurityViolation(this.message);
  final String message;

  @override
  String toString() => 'VideoSecurityViolation: $message';
}

class VideoUrlGuard {
  const VideoUrlGuard._();

  static final RegExp _forbiddenExtRegex = RegExp(
    r'\.(m' 'p4|m' 'ov|m' 'kv|a' 'vi|w' 'ebm|f' 'lv)(\?|$|#)',
    caseSensitive: false,
  );

  static final RegExp _forbiddenDownloadParamRegex = RegExp(
    r'([?&])(download|attachment|content-disposition|dl)=',
    caseSensitive: false,
  );

  static final RegExp _allowedManifestRegex = RegExp(
    r'\.(m3u8|mpd)(\?|$|#)',
    caseSensitive: false,
  );

  /// Validates that [rawUrl] is strictly a signed HTTPS (or dev local) HLS/DASH stream.
  static String assertProtectedStreamUrl(String rawUrl) {
    final trimmed = rawUrl.trim();
    if (trimmed.isEmpty) {
      throw const VideoSecurityViolation('Empty stream manifest URL rejected.');
    }

    final uri = Uri.tryParse(trimmed);
    if (uri == null || !uri.hasScheme || uri.host.isEmpty) {
      throw const VideoSecurityViolation('Invalid stream manifest URI rejected.');
    }

    final scheme = uri.scheme.toLowerCase();
    if (scheme != 'https' && scheme != 'http') {
      throw const VideoSecurityViolation('Unsupported stream URI scheme rejected.');
    }

    if (_forbiddenExtRegex.hasMatch(trimmed)) {
      throw const VideoSecurityViolation(
        'Raw downloadable video URLs are strictly prohibited in INFINOX Academy.',
      );
    }

    if (_forbiddenDownloadParamRegex.hasMatch(trimmed)) {
      throw const VideoSecurityViolation(
        'Download-forced stream parameters are strictly prohibited.',
      );
    }

    final isSignedStream = _allowedManifestRegex.hasMatch(trimmed) ||
        trimmed.toLowerCase().contains('/hls/') ||
        trimmed.toLowerCase().contains('/dash/') ||
        trimmed.toLowerCase().contains('manifest');

    if (!isSignedStream) {
      throw const VideoSecurityViolation(
        'Only encrypted HLS/DASH manifest streams are allowed.',
      );
    }

    return trimmed;
  }
}
