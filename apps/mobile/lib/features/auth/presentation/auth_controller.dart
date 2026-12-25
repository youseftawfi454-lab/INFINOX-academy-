import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../data/auth_repository.dart';
import '../models/auth_models.dart';

class AuthState {
  const AuthState({
    this.user,
    this.hydrated = false,
    this.mfaChallengeToken,
    this.mfaSetupRequired = false,
    this.recommendMfa = false,
  });

  final MobileUser? user;
  final bool hydrated;
  final String? mfaChallengeToken;
  final bool mfaSetupRequired;
  final bool recommendMfa;

  bool get isAuthenticated => user != null;

  AuthState copyWith({
    MobileUser? user,
    bool clearUser = false,
    bool? hydrated,
    String? mfaChallengeToken,
    bool clearChallenge = false,
    bool? mfaSetupRequired,
    bool? recommendMfa,
  }) {
    return AuthState(
      user: clearUser ? null : (user ?? this.user),
      hydrated: hydrated ?? this.hydrated,
      mfaChallengeToken: clearChallenge ? null : (mfaChallengeToken ?? this.mfaChallengeToken),
      mfaSetupRequired: mfaSetupRequired ?? this.mfaSetupRequired,
      recommendMfa: recommendMfa ?? this.recommendMfa,
    );
  }
}

class AuthController extends Notifier<AuthState> {
  @override
  AuthState build() {
    ref.listen<int>(sessionExpiredSignalProvider, (prev, next) {
      if (next > (prev ?? 0)) {
        state = state.copyWith(clearUser: true, clearChallenge: true, hydrated: true);
      }
    });
    return const AuthState();
  }

  AuthRepository get _repo => ref.read(authRepositoryProvider);

  Future<void> hydrate() async {
    final user = await _repo.restoreSession();
    state = state.copyWith(user: user, clearUser: user == null, hydrated: true);
  }

  Future<AuthSessionPayload> login({required String email, required String password}) async {
    final payload = await _repo.login(email: email, password: password, deviceLabel: 'INFINOX Mobile');
    if (payload.mfaRequired) {
      state = state.copyWith(mfaChallengeToken: payload.mfaChallengeToken);
    } else if (payload.user != null) {
      state = state.copyWith(
        user: payload.user,
        clearChallenge: true,
        mfaSetupRequired: payload.mfaSetupRequired,
        recommendMfa: payload.recommendMfa,
        hydrated: true,
      );
    }
    return payload;
  }

  Future<AuthSessionPayload> register({
    required String fullName,
    required String email,
    required String password,
    required String locale,
  }) async {
    final payload = await _repo.register(
      fullName: fullName,
      email: email,
      password: password,
      preferredLocale: locale,
    );
    if (payload.user != null) {
      state = state.copyWith(
        user: payload.user,
        clearChallenge: true,
        hydrated: true,
      );
    }
    return payload;
  }

  Future<void> verifyMfa(String code) async {
    final challenge = state.mfaChallengeToken;
    if (challenge == null || challenge.isEmpty) {
      throw StateError('No active MFA challenge found.');
    }
    final payload = await _repo.verifyMfaLogin(challengeToken: challenge, code: code);
    if (payload.user != null) {
      state = state.copyWith(
        user: payload.user,
        clearChallenge: true,
        mfaSetupRequired: payload.mfaSetupRequired,
        recommendMfa: payload.recommendMfa,
        hydrated: true,
      );
    }
  }

  void applySessionUser(MobileUser user) {
    state = state.copyWith(user: user, clearChallenge: true, hydrated: true);
  }

  Future<void> refreshUser() async {
    final user = await _repo.restoreSession();
    if (user != null) {
      state = state.copyWith(user: user, hydrated: true);
    }
  }

  Future<void> logout() async {
    await _repo.logout();
    state = state.copyWith(clearUser: true, clearChallenge: true, mfaSetupRequired: false);
  }

  Future<void> logoutAll() async {
    await _repo.logoutAll();
    state = state.copyWith(clearUser: true, clearChallenge: true, mfaSetupRequired: false);
  }
}

final authControllerProvider = NotifierProvider<AuthController, AuthState>(
  AuthController.new,
);
