class WatermarkConfig {
  const WatermarkConfig({
    required this.enabled,
    required this.displayText,
    required this.opacity,
    required this.fontSize,
    required this.moveIntervalSeconds,
    required this.rotationDegrees,
  });

  final bool enabled;
  final String displayText;
  final double opacity;
  final double fontSize;
  final int moveIntervalSeconds;
  final double rotationDegrees;

  factory WatermarkConfig.fromJson(Map<String, dynamic> json) {
    final fullName = json['fullName']?.toString() ?? '';
    final academyId8 = json['academyId8']?.toString() ?? '';
    final maskedEmail = json['maskedEmail']?.toString() ?? '';
    final ts = json['serverTimestamp']?.toString() ?? '';
    final fallbackText = [fullName, academyId8, maskedEmail, ts]
        .where((part) => part.isNotEmpty)
        .join(' | ');

    return WatermarkConfig(
      enabled: json['enabled'] != false,
      displayText: json['displayText']?.toString() ?? fallbackText,
      opacity: ((json['opacity'] as num?)?.toDouble() ?? 0.24).clamp(0.08, 0.75),
      fontSize: ((json['fontSize'] as num?)?.toDouble() ?? 12.0).clamp(10.0, 22.0),
      moveIntervalSeconds: ((json['moveIntervalSeconds'] as num?)?.toInt() ?? 8).clamp(3, 60),
      rotationDegrees: (json['rotationDegrees'] as num?)?.toDouble() ?? -18.0,
    );
  }
}

class PlaybackSession {
  const PlaybackSession({
    required this.sessionId,
    required this.sessionToken,
    required this.expiresAt,
    required this.manifestUrl,
    required this.manifestType,
    required this.encryptionMode,
    required this.allowedQualities,
    required this.watermark,
  });

  final String sessionId;
  final String sessionToken;
  final DateTime expiresAt;
  final String manifestUrl;
  final String manifestType;
  final String encryptionMode;
  final List<String> allowedQualities;
  final WatermarkConfig watermark;

  factory PlaybackSession.fromJson(Map<String, dynamic> json) {
    final playback = (json['playback'] as Map<String, dynamic>?) ?? const {};
    final watermark = (json['watermark'] as Map<String, dynamic>?) ?? const {};
    final rawQualities = playback['allowedQualities'];

    return PlaybackSession(
      sessionId: json['sessionId']?.toString() ?? '',
      sessionToken: json['sessionToken']?.toString() ?? '',
      expiresAt: DateTime.tryParse(json['expiresAt']?.toString() ?? '') ??
          DateTime.now().add(const Duration(minutes: 5)),
      manifestUrl: playback['manifestUrl']?.toString() ?? '',
      manifestType: playback['manifestType']?.toString() ?? 'HLS',
      encryptionMode: playback['encryptionMode']?.toString() ?? 'HLS_AES_128',
      allowedQualities: rawQualities is List
          ? rawQualities.map((e) => e.toString()).toList()
          : const ['360p', '720p', '1080p'],
      watermark: WatermarkConfig.fromJson(watermark),
    );
  }
}

class ActiveVideoSession {
  const ActiveVideoSession({
    required this.id,
    required this.platform,
    required this.lastHeartbeatAt,
    required this.expiresAt,
    this.videoTitle,
  });

  final String id;
  final String platform;
  final String lastHeartbeatAt;
  final String expiresAt;
  final String? videoTitle;

  factory ActiveVideoSession.fromJson(Map<String, dynamic> json) {
    final asset = json['videoAsset'] as Map<String, dynamic>?;
    return ActiveVideoSession(
      id: json['id']?.toString() ?? '',
      platform: json['platform']?.toString() ?? 'MOBILE',
      lastHeartbeatAt: json['lastHeartbeatAt']?.toString() ?? '',
      expiresAt: json['expiresAt']?.toString() ?? '',
      videoTitle: asset?['title']?.toString(),
    );
  }
}
