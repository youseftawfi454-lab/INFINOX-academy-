import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Unified native screen protection bridge for Android FLAG_SECURE and
/// iOS UIScreen.capturedDidChangeNotification + privacy overlay.
class ScreenProtectionService {
  ScreenProtectionService({
    MethodChannel? methodChannel,
    EventChannel? eventChannel,
  })  : _methodChannel =
            methodChannel ?? const MethodChannel('infinox.academy/screen_security'),
        _eventChannel =
            eventChannel ?? const EventChannel('infinox.academy/screen_capture_events');

  final MethodChannel _methodChannel;
  final EventChannel _eventChannel;
  Stream<bool>? _captureStream;

  Future<bool> enableSecureMode() async {
    try {
      final result = await _methodChannel.invokeMethod<bool>('enableSecureMode');
      return result ?? false;
    } on PlatformException {
      return false;
    } on MissingPluginException {
      return false;
    }
  }

  Future<bool> disableSecureMode() async {
    try {
      final result = await _methodChannel.invokeMethod<bool>('disableSecureMode');
      return result ?? false;
    } on PlatformException {
      return false;
    } on MissingPluginException {
      return false;
    }
  }

  Future<bool> isScreenCaptured() async {
    try {
      final result = await _methodChannel.invokeMethod<bool>('isScreenCaptured');
      return result ?? false;
    } on PlatformException {
      return false;
    } on MissingPluginException {
      return false;
    }
  }

  /// Emits `true` whenever iOS detects active screen recording, mirroring, or AirPlay.
  Stream<bool> get captureStateChanges {
    _captureStream ??= _eventChannel
        .receiveBroadcastStream()
        .map((event) => event == true)
        .handleError((_) {});
    return _captureStream!;
  }
}

final screenProtectionServiceProvider = Provider<ScreenProtectionService>((ref) {
  return ScreenProtectionService();
});
