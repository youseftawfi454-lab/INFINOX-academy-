class MobileUser {
  const MobileUser({
    required this.id,
    required this.academyId,
    required this.email,
    required this.fullName,
    required this.roleCode,
    required this.accountTierCode,
    required this.mfaEnabled,
    required this.emailVerified,
    this.preferredLocale = 'ar',
    this.certificateDisplayMode = 'FULL_NAME',
    this.fxboClientId,
  });

  final String id;
  final String academyId;
  final String email;
  final String fullName;
  final String roleCode;
  final String accountTierCode;
  final bool mfaEnabled;
  final bool emailVerified;
  final String preferredLocale;
  final String certificateDisplayMode;
  final String? fxboClientId;

  bool get isStaff =>
      roleCode == 'SUPER_ADMIN' ||
      roleCode == 'ACADEMY_MANAGER' ||
      roleCode == 'CONTENT_EDITOR' ||
      roleCode == 'INSTRUCTOR' ||
      roleCode == 'SUPPORT_AGENT';

  factory MobileUser.fromJson(Map<String, dynamic> json) {
    final tier = json['accountTier'];
    final tierCode = json['accountTierCode']?.toString() ??
        (tier is Map<String, dynamic> ? tier['code']?.toString() : null) ??
        'ACADEMY_FREE';
    final role = json['role'];
    final roleCode = json['roleCode']?.toString() ??
        (role is Map<String, dynamic> ? role['code']?.toString() : null) ??
        'STUDENT';

    return MobileUser(
      id: json['id']?.toString() ?? '',
      academyId: json['academyId']?.toString() ?? '',
      email: json['email']?.toString() ?? '',
      fullName: json['fullName']?.toString() ?? '',
      roleCode: roleCode,
      accountTierCode: tierCode,
      mfaEnabled: json['mfaEnabled'] == true,
      emailVerified: json['emailVerified'] != false,
      preferredLocale: json['preferredLocale']?.toString() ?? 'ar',
      certificateDisplayMode: json['certificateDisplayMode']?.toString() ?? 'FULL_NAME',
      fxboClientId: json['fxboClientId']?.toString(),
    );
  }
}

class AuthSessionPayload {
  const AuthSessionPayload({
    this.user,
    this.accessToken,
    this.refreshToken,
    this.mfaRequired = false,
    this.mfaChallengeToken,
    this.mfaSetupRequired = false,
    this.recommendMfa = false,
  });

  final MobileUser? user;
  final String? accessToken;
  final String? refreshToken;
  final bool mfaRequired;
  final String? mfaChallengeToken;
  final bool mfaSetupRequired;
  final bool recommendMfa;

  factory AuthSessionPayload.fromJson(Map<String, dynamic> json) {
    final userJson = json['user'];
    return AuthSessionPayload(
      user: userJson is Map<String, dynamic> ? MobileUser.fromJson(userJson) : null,
      accessToken: json['accessToken']?.toString(),
      refreshToken: json['refreshToken']?.toString(),
      mfaRequired: json['mfaRequired'] == true,
      mfaChallengeToken: json['mfaChallengeToken']?.toString(),
      mfaSetupRequired: json['mfaSetupRequired'] == true,
      recommendMfa: json['recommendMfa'] == true,
    );
  }
}

class FxboStatus {
  const FxboStatus({
    required this.linked,
    required this.accountTierCode,
    this.fxboClientId,
    this.lastSyncedAt,
  });

  final bool linked;
  final String accountTierCode;
  final String? fxboClientId;
  final String? lastSyncedAt;

  factory FxboStatus.fromJson(Map<String, dynamic> json) {
    return FxboStatus(
      linked: json['linked'] == true,
      accountTierCode: json['accountTierCode']?.toString() ?? 'ACADEMY_FREE',
      fxboClientId: json['fxboClientId']?.toString(),
      lastSyncedAt: json['lastSyncedAt']?.toString(),
    );
  }
}

class MfaSetupData {
  const MfaSetupData({required this.secret, required this.otpauthUrl});
  final String secret;
  final String otpauthUrl;

  factory MfaSetupData.fromJson(Map<String, dynamic> json) {
    return MfaSetupData(
      secret: json['secret']?.toString() ?? '',
      otpauthUrl: json['otpauthUrl']?.toString() ?? '',
    );
  }
}
