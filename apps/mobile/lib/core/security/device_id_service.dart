import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:uuid/uuid.dart';

import '../network/secure_token_storage.dart';

/// Generates and stores a non-sensitive salted device fingerprint inside secure storage.
class DeviceIdService {
  DeviceIdService(this._storage);

  final TokenStorage _storage;
  static const String _key = 'infinox_device_fp';

  Future<String> getOrCreateFingerprint() async {
    final existing = await _storage.readValue(_key);
    if (existing != null && existing.length >= 16) {
      return existing;
    }
    final raw = '${const Uuid().v4()}:${Platform.operatingSystem}:${DateTime.now().microsecondsSinceEpoch}';
    final hashed = sha256.convert(utf8.encode(raw)).toString().substring(0, 32);
    await _storage.writeValue(_key, hashed);
    return hashed;
  }

  String get platformCode {
    if (Platform.isIOS) return 'IOS';
    return 'ANDROID';
  }
}

final deviceIdServiceProvider = Provider<DeviceIdService>((ref) {
  return DeviceIdService(ref.watch(tokenStorageProvider));
});
