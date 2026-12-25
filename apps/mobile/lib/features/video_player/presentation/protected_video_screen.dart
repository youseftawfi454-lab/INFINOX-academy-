import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:video_player/video_player.dart';

import '../../../core/localization/app_localizations.dart';
import '../../../core/network/problem_details.dart';
import '../../../core/security/device_id_service.dart';
import '../../../core/security/screen_protection_service.dart';
import '../../../core/security/video_url_guard.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/infinox_brand_widgets.dart';
import '../data/video_repository.dart';
import '../models/video_models.dart';
import 'dynamic_watermark_overlay.dart';

/// Encrypted HLS/DASH video player with:
/// - Real-time native Android FLAG_SECURE & iOS screen-capture detection
/// - Moving IgnorePointer dynamic watermark
/// - Zero download, zero PiP, zero Cast/AirPlay buttons
/// - Periodic heartbeat + unmount DELETE + concurrent-device eviction handling
/// - Focus-loss pause via WidgetsBindingObserver
class ProtectedVideoScreen extends ConsumerStatefulWidget {
  const ProtectedVideoScreen({
    super.key,
    required this.lessonId,
    this.title,
  });

  final String lessonId;
  final String? title;

  @override
  ConsumerState<ProtectedVideoScreen> createState() => _ProtectedVideoScreenState();
}

class _ProtectedVideoScreenState extends ConsumerState<ProtectedVideoScreen>
    with WidgetsBindingObserver {
  VideoPlayerController? _controller;
  PlaybackSession? _session;
  StreamSubscription<bool>? _captureSub;
  Timer? _heartbeatTimer;

  bool _loading = true;
  bool _captureBlocked = false;
  bool _sessionRevoked = false;
  bool _landscape = false;
  bool _showControls = true;
  Object? _error;
  String? _deviceFingerprint;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    unawaited(_initProtectionAndPlayback());
  }

  Future<void> _initProtectionAndPlayback() async {
    final screenGuard = ref.read(screenProtectionServiceProvider);
    await screenGuard.enableSecureMode();

    final initiallyCaptured = await screenGuard.isScreenCaptured();
    if (initiallyCaptured && mounted) {
      setState(() {
        _captureBlocked = true;
        _loading = false;
      });
      await _reportCaptureIncident();
    }

    _captureSub = screenGuard.captureStateChanges.listen((isCaptured) {
      if (!mounted) return;
      if (isCaptured) {
        _controller?.pause();
        setState(() => _captureBlocked = true);
        unawaited(_reportCaptureIncident());
      } else {
        setState(() => _captureBlocked = false);
      }
    });

    if (!initiallyCaptured) {
      await _startPlaybackSession();
    }
  }

  Future<void> _reportCaptureIncident() async {
    try {
      await ref.read(videoRepositoryProvider).reportSecurityIncident(
            incidentType: 'CAPTURE_DETECTED',
            accessSessionId: _session?.sessionId,
            clientNote: 'Native capture event triggered pause & privacy shield',
          );
    } catch (_) {
      // Security telemetry failure must never crash player protection
    }
  }

  Future<void> _startPlaybackSession() async {
    setState(() {
      _loading = true;
      _error = null;
      _sessionRevoked = false;
    });

    try {
      final deviceSvc = ref.read(deviceIdServiceProvider);
      final fp = await deviceSvc.getOrCreateFingerprint();
      _deviceFingerprint = fp;

      final session = await ref.read(videoRepositoryProvider).createPlaybackSession(
            lessonId: widget.lessonId,
            deviceFingerprint: fp,
            platform: deviceSvc.platformCode,
          );

      final validatedUrl = VideoUrlGuard.assertProtectedStreamUrl(session.manifestUrl);
      final ctrl = VideoPlayerController.networkUrl(
        Uri.parse(validatedUrl),
        formatHint: session.manifestType.toUpperCase() == 'DASH'
            ? VideoFormat.dash
            : VideoFormat.hls,
        videoPlayerOptions: VideoPlayerOptions(
          mixWithOthers: false,
          allowBackgroundPlayback: false,
        ),
      );

      await ctrl.initialize();
      ctrl.addListener(_onPlayerTick);

      if (!mounted) {
        await ctrl.dispose();
        return;
      }

      setState(() {
        _session = session;
        _controller = ctrl;
        _loading = false;
      });

      await ctrl.play();
      _startHeartbeatLoop();
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _error = err;
        _loading = false;
      });
    }
  }

  void _onPlayerTick() {
    if (mounted) setState(() {});
  }

  void _startHeartbeatLoop() {
    _heartbeatTimer?.cancel();
    _heartbeatTimer = Timer.periodic(const Duration(seconds: 25), (_) async {
      final s = _session;
      final fp = _deviceFingerprint;
      if (s == null || fp == null || _sessionRevoked) return;

      try {
        await ref.read(videoRepositoryProvider).heartbeat(
              sessionId: s.sessionId,
              sessionToken: s.sessionToken,
              deviceFingerprint: fp,
            );
      } on ProblemDetailsException catch (err) {
        if (err.status == 401 || err.status == 403 || err.status == 404 || err.status == 409) {
          await _handleRevokedSession();
        }
      }
    });
  }

  Future<void> _handleRevokedSession() async {
    _heartbeatTimer?.cancel();
    final ctrl = _controller;
    _controller = null;
    if (ctrl != null) {
      ctrl.removeListener(_onPlayerTick);
      await ctrl.pause();
      await ctrl.dispose();
    }
    if (!mounted) return;
    setState(() {
      _sessionRevoked = true;
      _session = null;
    });
  }

  Future<void> _toggleLandscape() async {
    setState(() => _landscape = !_landscape);
    if (_landscape) {
      await SystemChrome.setPreferredOrientations([
        DeviceOrientation.landscapeLeft,
        DeviceOrientation.landscapeRight,
      ]);
      await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    } else {
      await SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
      await SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.inactive ||
        state == AppLifecycleState.paused ||
        state == AppLifecycleState.detached) {
      _controller?.pause();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _heartbeatTimer?.cancel();
    _captureSub?.cancel();

    final sessionId = _session?.sessionId;
    if (sessionId != null) {
      unawaited(ref.read(videoRepositoryProvider).revokeSession(sessionId).catchError((_) {}));
    }

    final ctrl = _controller;
    if (ctrl != null) {
      ctrl.removeListener(_onPlayerTick);
      unawaited(ctrl.dispose());
    }

    unawaited(SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]));
    unawaited(SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge));
    unawaited(ref.read(screenProtectionServiceProvider).disableSecureMode());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final ctrl = _controller;

    return Scaffold(
      backgroundColor: Colors.black,
      appBar: _landscape
          ? null
          : AppBar(
              title: Text(
                widget.title ?? s.navCourses,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
              ),
              actions: [
                IconButton(
                  onPressed: _toggleLandscape,
                  icon: const Icon(Icons.screen_rotation, size: 20),
                ),
              ],
            ),
      body: SafeArea(
        child: _captureBlocked
            ? _buildCaptureShield(s)
            : _sessionRevoked
                ? _buildRevokedState(s)
                : _loading
                    ? const Center(child: CircularProgressIndicator(color: InfinoxColors.goldCta))
                    : _error != null
                        ? Padding(
                            padding: const EdgeInsets.all(20),
                            child: Center(
                              child: ProblemBanner(
                                error: _error!,
                                onRetry: _startPlaybackSession,
                              ),
                            ),
                          )
                        : Column(
                            children: [
                              Expanded(
                                flex: _landscape ? 1 : 0,
                                child: AspectRatio(
                                  aspectRatio: _landscape
                                      ? MediaQuery.of(context).size.aspectRatio
                                      : (ctrl?.value.aspectRatio ?? 16 / 9),
                                  child: GestureDetector(
                                    onTap: () => setState(() => _showControls = !_showControls),
                                    child: Stack(
                                      fit: StackFit.expand,
                                      children: [
                                        if (ctrl != null && ctrl.value.isInitialized)
                                          VideoPlayer(ctrl)
                                        else
                                          const ColoredBox(color: Colors.black),
                                        if (_session != null)
                                          DynamicWatermarkOverlay(config: _session!.watermark),
                                        if (_showControls && ctrl != null)
                                          _buildCustomControls(ctrl),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                              if (!_landscape)
                                Expanded(
                                  child: Padding(
                                    padding: const EdgeInsets.all(16),
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Container(
                                          padding: const EdgeInsets.all(12),
                                          decoration: BoxDecoration(
                                            color: InfinoxColors.surfaceCard,
                                            borderRadius: BorderRadius.circular(12),
                                            border: Border.all(color: InfinoxColors.borderDark),
                                          ),
                                          child: Row(
                                            children: [
                                              const Icon(
                                                Icons.verified_user_outlined,
                                                color: InfinoxColors.success,
                                                size: 18,
                                              ),
                                              const SizedBox(width: 10),
                                              Expanded(
                                                child: Text(
                                                  s.noRawVideoPolicy,
                                                  style: const TextStyle(
                                                    fontSize: 12,
                                                    color: InfinoxColors.inkSecondary,
                                                  ),
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                        if (_session != null) ...[
                                          const SizedBox(height: 12),
                                          LtrText(
                                            '${_session!.manifestType} • ${_session!.encryptionMode}',
                                            style: const TextStyle(
                                              fontSize: 11,
                                              color: InfinoxColors.copperAmber,
                                              fontWeight: FontWeight.w600,
                                            ),
                                          ),
                                        ],
                                      ],
                                    ),
                                  ),
                                ),
                            ],
                          ),
      ),
    );
  }

  Widget _buildCustomControls(VideoPlayerController ctrl) {
    final pos = ctrl.value.position;
    final dur = ctrl.value.duration;
    final progress = dur.inMilliseconds > 0 ? pos.inMilliseconds / dur.inMilliseconds : 0.0;

    return Container(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [
            Colors.black.withOpacity(0.45),
            Colors.transparent,
            Colors.black.withOpacity(0.75),
          ],
        ),
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.end,
        children: [
          Row(
            children: [
              IconButton(
                onPressed: () {
                  if (ctrl.value.isPlaying) {
                    unawaited(ctrl.pause());
                  } else {
                    unawaited(ctrl.play());
                  }
                },
                icon: Icon(
                  ctrl.value.isPlaying ? Icons.pause : Icons.play_arrow,
                  color: InfinoxColors.goldCta,
                  size: 30,
                ),
              ),
              LtrText(
                '${InfinoxFormatters.formatClock(pos)} / ${InfinoxFormatters.formatClock(dur)}',
                style: const TextStyle(color: Colors.white, fontSize: 11),
              ),
              const Spacer(),
              IconButton(
                onPressed: () => ctrl.setVolume(ctrl.value.volume > 0 ? 0.0 : 1.0),
                icon: Icon(
                  ctrl.value.volume > 0 ? Icons.volume_up : Icons.volume_off,
                  color: Colors.white,
                  size: 20,
                ),
              ),
              IconButton(
                onPressed: _toggleLandscape,
                icon: Icon(
                  _landscape ? Icons.fullscreen_exit : Icons.fullscreen,
                  color: Colors.white,
                  size: 22,
                ),
              ),
            ],
          ),
          SliderTheme(
            data: SliderTheme.of(context).copyWith(
              trackHeight: 2.5,
              thumbShape: const RoundSliderThumbShape(enabledThumbRadius: 6),
              activeTrackColor: InfinoxColors.goldCta,
              inactiveTrackColor: Colors.white24,
              thumbColor: InfinoxColors.goldCta,
            ),
            child: Slider(
              value: progress.clamp(0.0, 1.0),
              onChanged: (v) {
                final target = Duration(milliseconds: (dur.inMilliseconds * v).round());
                unawaited(ctrl.seekTo(target));
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildCaptureShield(AppStrings s) {
    return Container(
      color: Colors.black,
      padding: const EdgeInsets.all(28),
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.shield_outlined, color: InfinoxColors.copperGlow, size: 54),
            const SizedBox(height: 16),
            Text(
              s.screenCaptureBlockedTitle,
              textAlign: TextAlign.center,
              style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 8),
            Text(
              s.screenCaptureBlockedDesc,
              textAlign: TextAlign.center,
              style: const TextStyle(color: InfinoxColors.inkSecondary, fontSize: 13),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildRevokedState(AppStrings s) {
    return Padding(
      padding: const EdgeInsets.all(28),
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.devices_outlined, color: InfinoxColors.goldCta, size: 52),
            const SizedBox(height: 16),
            Text(
              s.sessionRevokedTitle,
              textAlign: TextAlign.center,
              style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 8),
            Text(
              s.sessionRevokedDesc,
              textAlign: TextAlign.center,
              style: const TextStyle(color: InfinoxColors.inkSecondary, fontSize: 13),
            ),
            const SizedBox(height: 22),
            ElevatedButton(
              onPressed: () => context.push('/active-devices'),
              child: Text(s.manageDevices),
            ),
          ],
        ),
      ),
    );
  }
}
