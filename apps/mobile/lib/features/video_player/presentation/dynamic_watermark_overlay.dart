import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';

import '../models/video_models.dart';

/// Non-interactive floating dynamic watermark displaying full name,
/// academyId8, masked email, and server timestamp over encrypted video.
class DynamicWatermarkOverlay extends StatefulWidget {
  const DynamicWatermarkOverlay({
    super.key,
    required this.config,
  });

  final WatermarkConfig config;

  @override
  State<DynamicWatermarkOverlay> createState() => _DynamicWatermarkOverlayState();
}

class _DynamicWatermarkOverlayState extends State<DynamicWatermarkOverlay> {
  final Random _random = Random();
  Timer? _moveTimer;
  Alignment _alignment = Alignment.center;

  @override
  void initState() {
    super.initState();
    _pickNextAlignment();
    _startTimer();
  }

  @override
  void didUpdateWidget(covariant DynamicWatermarkOverlay oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.config.moveIntervalSeconds != widget.config.moveIntervalSeconds) {
      _moveTimer?.cancel();
      _startTimer();
    }
  }

  void _startTimer() {
    if (!widget.config.enabled) return;
    _moveTimer = Timer.periodic(
      Duration(seconds: widget.config.moveIntervalSeconds),
      (_) {
        if (!mounted) return;
        setState(_pickNextAlignment);
      },
    );
  }

  void _pickNextAlignment() {
    final x = -0.82 + (_random.nextDouble() * 1.64);
    final y = -0.76 + (_random.nextDouble() * 1.52);
    _alignment = Alignment(x, y);
  }

  @override
  void dispose() {
    _moveTimer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!widget.config.enabled || widget.config.displayText.trim().isEmpty) {
      return const SizedBox.shrink();
    }

    final angleRad = widget.config.rotationDegrees * (pi / 180.0);

    return IgnorePointer(
      child: RepaintBoundary(
        child: AnimatedAlign(
          duration: const Duration(milliseconds: 650),
          curve: Curves.easeInOut,
          alignment: _alignment,
          child: Transform.rotate(
            angle: angleRad,
            child: Opacity(
              opacity: widget.config.opacity,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: Colors.black.withOpacity(0.18),
                  borderRadius: BorderRadius.circular(4),
                ),
                child: Directionality(
                  textDirection: TextDirection.ltr,
                  child: Text(
                    widget.config.displayText,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: Colors.white,
                      fontSize: widget.config.fontSize,
                      fontWeight: FontWeight.w600,
                      letterSpacing: 0.4,
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
