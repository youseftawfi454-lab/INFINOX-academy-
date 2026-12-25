import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../models/live_models.dart';

class LiveRepository {
  LiveRepository(this._api);

  final ApiClient _api;

  Future<List<LiveSessionModel>> listSessions() async {
    final data = await _api.get<List<dynamic>>('/live-sessions');
    return data
        .whereType<Map<String, dynamic>>()
        .map(LiveSessionModel.fromJson)
        .toList();
  }

  Future<String> bookSeat(String sessionId) async {
    final data = await _api.post<Map<String, dynamic>>('/live-sessions/$sessionId/book');
    return data['status']?.toString() ?? 'CONFIRMED';
  }

  Future<void> cancelBooking(String sessionId) async {
    await _api.delete<Map<String, dynamic>>('/live-sessions/$sessionId/book');
  }

  Future<String> getJoinUrl(String sessionId) async {
    final data = await _api.post<Map<String, dynamic>>('/live-sessions/$sessionId/join-token');
    return data['joinUrl']?.toString() ?? '';
  }
}

final liveRepositoryProvider = Provider<LiveRepository>((ref) {
  return LiveRepository(ref.watch(apiClientProvider));
});
