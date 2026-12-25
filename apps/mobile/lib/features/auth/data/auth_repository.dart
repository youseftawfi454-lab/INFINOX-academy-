import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/secure_token_storage.dart';
import '../models/auth_models.dart';

class AuthRepository {
  AuthRepository(this._api, this._storage);

  final ApiClient _api;
  final TokenStorage _storage;

  Future<MobileUser?> restoreSession() async {
    final token = await _storage.readAccessToken();
    final refresh = await _storage.readRefreshToken();
    if ((token == null || token.isEmpty) && (refresh == null || refresh.isEmpty)) {
      return null;
    }
    try {
      final data = await _api.get<Map<String, dynamic>>('/auth/me');
      return MobileUser.fromJson(data);
    } catch (_) {
      return null;
    }
  }

  Future<AuthSessionPayload> login({
    required String email,
    required String password,
    String? deviceLabel,
  }) async {
    final data = await _api.post<Map<String, dynamic>>(
      '/auth/login',
      data: {
        'email': email.trim(),
        'password': password,
        'clientMode': 'mobile',
        if (deviceLabel != null) 'deviceLabel': deviceLabel,
      },
      skipAuthRefresh: true,
    );
    final payload = AuthSessionPayload.fromJson(data);
    if (payload.accessToken != null && payload.refreshToken != null) {
      await _storage.saveTokens(
        accessToken: payload.accessToken!,
        refreshToken: payload.refreshToken!,
      );
    }
    return payload;
  }

  Future<AuthSessionPayload> register({
    required String fullName,
    required String email,
    required String password,
    required String preferredLocale,
  }) async {
    final data = await _api.post<Map<String, dynamic>>(
      '/auth/register',
      data: {
        'fullName': fullName.trim(),
        'email': email.trim(),
        'password': password,
        'preferredLocale': preferredLocale,
        'clientMode': 'mobile',
      },
      skipAuthRefresh: true,
    );
    final payload = AuthSessionPayload.fromJson(data);
    if (payload.accessToken != null && payload.refreshToken != null) {
      await _storage.saveTokens(
        accessToken: payload.accessToken!,
        refreshToken: payload.refreshToken!,
      );
    }
    return payload;
  }

  Future<AuthSessionPayload> verifyMfaLogin({
    required String challengeToken,
    required String code,
  }) async {
    final data = await _api.post<Map<String, dynamic>>(
      '/auth/2fa/verify',
      data: {
        'mfaChallengeToken': challengeToken,
        'code': code.trim(),
        'clientMode': 'mobile',
      },
      skipAuthRefresh: true,
    );
    final payload = AuthSessionPayload.fromJson(data);
    if (payload.accessToken != null && payload.refreshToken != null) {
      await _storage.saveTokens(
        accessToken: payload.accessToken!,
        refreshToken: payload.refreshToken!,
      );
    }
    return payload;
  }

  Future<void> forgotPassword(String email) async {
    await _api.post<Map<String, dynamic>>(
      '/auth/forgot-password',
      data: {'email': email.trim()},
      skipAuthRefresh: true,
    );
  }

  Future<void> resetPassword({required String token, required String newPassword}) async {
    await _api.post<Map<String, dynamic>>(
      '/auth/reset-password',
      data: {'token': token.trim(), 'newPassword': newPassword},
      skipAuthRefresh: true,
    );
  }

  Future<void> verifyEmail(String token) async {
    await _api.post<Map<String, dynamic>>(
      '/auth/verify-email',
      data: {'token': token.trim()},
      skipAuthRefresh: true,
    );
  }

  Future<MfaSetupData> setupMfa() async {
    final data = await _api.post<Map<String, dynamic>>('/auth/2fa/setup');
    return MfaSetupData.fromJson(data);
  }

  Future<List<String>> enableMfa(String code) async {
    final data = await _api.post<Map<String, dynamic>>(
      '/auth/2fa/enable',
      data: {'code': code.trim()},
    );
    final raw = data['recoveryCodes'];
    if (raw is List) return raw.map((e) => e.toString()).toList();
    return const [];
  }

  Future<void> disableMfa({required String currentPassword, required String code}) async {
    await _api.post<Map<String, dynamic>>(
      '/auth/2fa/disable',
      data: {'currentPassword': currentPassword, 'code': code.trim()},
    );
  }

  Future<String> initiateFxboSso({required String locale}) async {
    final data = await _api.post<Map<String, dynamic>>(
      '/fxbo/sso/initiate',
      data: {'locale': locale},
      skipAuthRefresh: true,
    );
    final state = data['state']?.toString() ?? '';
    final nonce = data['nonce']?.toString() ?? '';
    if (state.isNotEmpty) await _storage.writeValue('fxbo_state', state);
    if (nonce.isNotEmpty) await _storage.writeValue('fxbo_nonce', nonce);
    return data['authorizationUrl']?.toString() ?? '';
  }

  Future<AuthSessionPayload> completeFxboCallback({
    required String code,
    required String state,
    required String nonce,
  }) async {
    final expectedState = await _storage.readValue('fxbo_state');
    if (expectedState != null && expectedState.isNotEmpty && expectedState != state) {
      throw StateError('FXBO SSO state mismatch rejected for security.');
    }
    final data = await _api.post<Map<String, dynamic>>(
      '/fxbo/sso/callback',
      data: {
        'code': code,
        'state': state,
        'nonce': nonce,
        'clientMode': 'mobile',
      },
      skipAuthRefresh: true,
    );
    await _storage.deleteValue('fxbo_state');
    await _storage.deleteValue('fxbo_nonce');
    final payload = AuthSessionPayload.fromJson(data);
    if (payload.accessToken != null && payload.refreshToken != null) {
      await _storage.saveTokens(
        accessToken: payload.accessToken!,
        refreshToken: payload.refreshToken!,
      );
    }
    return payload;
  }

  Future<FxboStatus> getFxboStatus() async {
    final data = await _api.get<Map<String, dynamic>>('/fxbo/me/status');
    return FxboStatus.fromJson(data);
  }

  Future<void> updateCertificatePrivacy(String displayMode) async {
    await _api.patch<Map<String, dynamic>>(
      '/users/me',
      data: {'certificateDisplayMode': displayMode},
    );
  }

  Future<void> logout() async {
    try {
      await _api.post<Map<String, dynamic>>('/auth/logout', skipAuthRefresh: true);
    } finally {
      await _storage.clearTokens();
    }
  }

  Future<void> logoutAll() async {
    try {
      await _api.post<Map<String, dynamic>>('/auth/logout-all');
    } finally {
      await _storage.clearTokens();
    }
  }
}

final authRepositoryProvider = Provider<AuthRepository>((ref) {
  return AuthRepository(
    ref.watch(apiClientProvider),
    ref.watch(tokenStorageProvider),
  );
});
