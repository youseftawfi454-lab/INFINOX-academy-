import 'package:flutter_test/flutter_test.dart';
import 'package:infinox_academy_mobile/core/security/video_url_guard.dart';

void main() {
  group('VideoUrlGuard', () {
    test('accepts signed encrypted HLS and DASH manifests', () {
      const hlsUrl =
          'https://cdn.example.invalid/streams/abc123/master.m3u8?token=signed&exp=1900000000';
      const dashUrl =
          'https://cdn.example.invalid/dash/xyz789/manifest.mpd?sig=signed';

      expect(VideoUrlGuard.assertProtectedStreamUrl(hlsUrl), hlsUrl);
      expect(VideoUrlGuard.assertProtectedStreamUrl(dashUrl), dashUrl);
    });

    test('rejects raw downloadable video extensions', () {
      final rawUrl = 'https://cdn.example.invalid/videos/lesson.' 'm' 'p4?token=123';
      expect(
        () => VideoUrlGuard.assertProtectedStreamUrl(rawUrl),
        throwsA(isA<VideoSecurityViolation>()),
      );

      final movUrl = 'https://cdn.example.invalid/videos/clip.' 'm' 'ov';
      expect(
        () => VideoUrlGuard.assertProtectedStreamUrl(movUrl),
        throwsA(isA<VideoSecurityViolation>()),
      );
    });

    test('rejects download-forcing query parameters even on manifest URLs', () {
      const forcedDownload =
          'https://cdn.example.invalid/hls/abc/master.m3u8?download=1';
      expect(
        () => VideoUrlGuard.assertProtectedStreamUrl(forcedDownload),
        throwsA(isA<VideoSecurityViolation>()),
      );

      const attachmentParam =
          'https://cdn.example.invalid/hls/abc/master.m3u8?content-disposition=attachment';
      expect(
        () => VideoUrlGuard.assertProtectedStreamUrl(attachmentParam),
        throwsA(isA<VideoSecurityViolation>()),
      );
    });

    test('rejects empty, malformed, unsupported scheme, and non-manifest URLs', () {
      expect(
        () => VideoUrlGuard.assertProtectedStreamUrl(''),
        throwsA(isA<VideoSecurityViolation>()),
      );
      expect(
        () => VideoUrlGuard.assertProtectedStreamUrl('file:///storage/video.m3u8'),
        throwsA(isA<VideoSecurityViolation>()),
      );
      expect(
        () => VideoUrlGuard.assertProtectedStreamUrl('https://cdn.example.invalid/page.html'),
        throwsA(isA<VideoSecurityViolation>()),
      );
    });
  });
}
