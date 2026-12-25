import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/security/video_url_guard.dart';
import '../models/video_models.dart';

class VideoRepository {
  VideoRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<PlaybackSession> createPlaybackSession({
    required String lessonId,
    required String deviceFingerprint,
    required String platform,
  }) async {
    final data = await _apiClient.post<Map<String, dynamic>>(
      '/lessons/$lessonId/playback-session',
      data: {
        'deviceFingerprint': deviceFingerprint,
        'platform': platform,
      },
    );
    final session = PlaybackSession.fromJson(data);
    // Reject any raw downloadable video URL before initializing the player
    VideoUrlGuard.assertProtectedStreamUrl(session.manifestUrl);
    return session;
  }

  Future<void> heartbeat({
    required String sessionId,
    required String sessionToken,
    required String deviceFingerprint,
  }) async {
    await _apiClient.post<Map<String, dynamic>>(
      '/video-sessions/$sessionId/heartbeat',
      data: {
        'sessionToken': sessionToken,
        'deviceFingerprint': deviceFingerprint,
      },
    );
  }

  Future<void> revokeSession(String sessionId) async {
    await _apiClient.delete<Map<String, dynamic>>('/video-sessions/$sessionId');
  }

  Future<List<ActiveVideoSession>> listActiveSessions() async {
    final data = await _apiClient.get<List<dynamic>>('/video-sessions/active');
    return data
        .whereType<Map<String, dynamic>>()
        .map(ActiveVideoSession.fromJson)
        .toList();
  }

  Future<void> reportSecurityIncident({
    required String incidentType,
    String? accessSessionId,
    String? clientNote,
  }) async {
    await _apiClient.post<Map<String, dynamic>>(
      '/video-security/incidents',
      data: {
        'incidentType': incidentType,
        if (accessSessionId != null) 'accessSessionId': accessSessionId,
        if (clientNote != null) 'clientNote': clientNote,
      },
    );
  }
}

final videoRepositoryProvider = Provider<VideoRepository>((ref) {
  return VideoRepository(ref.watch(apiClientProvider));
});
