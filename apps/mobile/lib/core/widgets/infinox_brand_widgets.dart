import 'package:flutter/material.dart';

import '../localization/app_localizations.dart';
import '../network/problem_details.dart';
import '../theme/app_theme.dart';

/// Forces LTR rendering for regulatory license codes, serial numbers, emails, and numeric metrics.
class LtrText extends StatelessWidget {
  const LtrText(
    this.text, {
    super.key,
    this.style,
    this.maxLines,
    this.overflow,
    this.textAlign,
  });

  final String text;
  final TextStyle? style;
  final int? maxLines;
  final TextOverflow? overflow;
  final TextAlign? textAlign;

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.ltr,
      child: Text(
        text,
        style: style,
        maxLines: maxLines,
        overflow: overflow,
        textAlign: textAlign,
      ),
    );
  }
}

class InfinoxWordmark extends StatelessWidget {
  const InfinoxWordmark({super.key, this.fontSize = 18});

  final double fontSize;

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.ltr,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            'INFIN',
            style: TextStyle(
              color: Colors.white,
              fontSize: fontSize,
              fontWeight: FontWeight.w800,
              letterSpacing: 1.8,
            ),
          ),
          Text(
            'Q',
            style: TextStyle(
              color: InfinoxColors.copperGlow,
              fontSize: fontSize + 1,
              fontWeight: FontWeight.w900,
              letterSpacing: 1.2,
            ),
          ),
          Text(
            'X',
            style: TextStyle(
              color: Colors.white,
              fontSize: fontSize,
              fontWeight: FontWeight.w800,
              letterSpacing: 1.8,
            ),
          ),
        ],
      ),
    );
  }
}

/// Sculptural glowing copper Q mark honoring MediaQuery.disableAnimations.
class InfinoxGlowQMark extends StatefulWidget {
  const InfinoxGlowQMark({super.key, this.size = 110});

  final double size;

  @override
  State<InfinoxGlowQMark> createState() => _InfinoxGlowQMarkState();
}

class _InfinoxGlowQMarkState extends State<InfinoxGlowQMark>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 7),
    )..repeat(reverse: true);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduceMotion = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    final core = _buildStaticMark(widget.size);

    if (reduceMotion) return core;

    return AnimatedBuilder(
      animation: _controller,
      builder: (_, child) {
        final tilt = (_controller.value - 0.5) * 0.14;
        final scale = 0.96 + (_controller.value * 0.06);
        return Transform(
          alignment: Alignment.center,
          transform: Matrix4.identity()
            ..setEntry(3, 2, 0.0018)
            ..rotateY(tilt)
            ..scale(scale),
          child: child,
        );
      },
      child: core,
    );
  }

  Widget _buildStaticMark(double s) {
    return Container(
      width: s,
      height: s,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        gradient: const RadialGradient(
          colors: [
            Color(0x88FF6A00),
            Color(0x44C44800),
            Color(0x227A2400),
            Colors.transparent,
          ],
          stops: [0.0, 0.42, 0.72, 1.0],
        ),
        boxShadow: [
          BoxShadow(
            color: InfinoxColors.copperGlow.withOpacity(0.32),
            blurRadius: s * 0.42,
            spreadRadius: s * 0.05,
          ),
        ],
      ),
      alignment: Alignment.center,
      child: Container(
        width: s * 0.66,
        height: s * 0.66,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          border: Border.all(
            color: InfinoxColors.copperGlow,
            width: s * 0.095,
          ),
          gradient: const RadialGradient(
            colors: [
              Color(0x44F5C400),
              Color(0x22C44800),
              Color(0xEE000000),
            ],
          ),
        ),
        alignment: Alignment.center,
        child: Transform.translate(
          offset: Offset(s * 0.14, s * 0.18),
          child: Transform.rotate(
            angle: 0.72,
            child: Container(
              width: s * 0.16,
              height: s * 0.28,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(s * 0.04),
                gradient: InfinoxColors.copperGradient,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class ProblemBanner extends StatelessWidget {
  const ProblemBanner({
    super.key,
    required this.error,
    this.onRetry,
  });

  final Object error;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final isProblem = error is ProblemDetailsException;
    final p = isProblem ? error as ProblemDetailsException : null;

    final title = (p?.isRateLimited ?? false) ? s.errorRateLimit : (p?.title ?? s.errorGeneric);
    final detail = p?.detail ?? error.toString();

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFF1A0D06),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: InfinoxColors.copperGlow.withOpacity(0.55)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(
                (p?.isRateLimited ?? false) ? Icons.schedule : Icons.error_outline,
                color: (p?.isRateLimited ?? false)
                    ? InfinoxColors.goldCta
                    : InfinoxColors.copperAmber,
                size: 18,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  title,
                  style: const TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w700,
                    fontSize: 13,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            detail,
            style: const TextStyle(color: InfinoxColors.inkSecondary, fontSize: 12),
          ),
          if (p?.retryAfterSeconds != null) ...[
            const SizedBox(height: 6),
            LtrText(
              'Retry-After: ${p!.retryAfterSeconds}s',
              style: const TextStyle(
                color: InfinoxColors.goldCta,
                fontSize: 11,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
          if (p?.requestId != null || p?.code != null) ...[
            const SizedBox(height: 6),
            LtrText(
              '${p?.code ?? ''} ${p?.requestId != null ? '• ref:${p!.requestId!.substring(0, p.requestId!.length.clamp(0, 10))}' : ''}',
              style: const TextStyle(color: InfinoxColors.inkMuted, fontSize: 10),
            ),
          ],
          if (onRetry != null) ...[
            const SizedBox(height: 10),
            Align(
              alignment: AlignmentDirectional.centerEnd,
              child: TextButton(
                onPressed: onRetry,
                style: TextButton.styleFrom(
                  foregroundColor: InfinoxColors.goldCta,
                ),
                child: Text(s.retry),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class EmptyStateView extends StatelessWidget {
  const EmptyStateView({
    super.key,
    required this.icon,
    required this.title,
    this.subtitle,
  });

  final IconData icon;
  final String title;
  final String? subtitle;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 56,
              height: 56,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: InfinoxColors.copperDeep.withOpacity(0.28),
                border: Border.all(color: InfinoxColors.copperCore.withOpacity(0.6)),
              ),
              child: Icon(icon, color: InfinoxColors.copperAmber, size: 26),
            ),
            const SizedBox(height: 14),
            Text(
              title,
              textAlign: TextAlign.center,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 15,
                fontWeight: FontWeight.w700,
              ),
            ),
            if (subtitle != null) ...[
              const SizedBox(height: 6),
              Text(
                subtitle!,
                textAlign: TextAlign.center,
                style: const TextStyle(color: InfinoxColors.inkSecondary, fontSize: 12),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class SkeletonBox extends StatefulWidget {
  const SkeletonBox({super.key, this.height = 96, this.radius = 12});

  final double height;
  final double radius;

  @override
  State<SkeletonBox> createState() => _SkeletonBoxState();
}

class _SkeletonBoxState extends State<SkeletonBox> with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1100),
    )..repeat(reverse: true);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _controller,
      builder: (_, __) {
        final alpha = 0.08 + (_controller.value * 0.08);
        return Container(
          height: widget.height,
          width: double.infinity,
          decoration: BoxDecoration(
            color: Colors.white.withOpacity(alpha),
            borderRadius: BorderRadius.circular(widget.radius),
            border: Border.all(color: InfinoxColors.borderDark),
          ),
        );
      },
    );
  }
}

class TierChip extends StatelessWidget {
  const TierChip({super.key, required this.tierCode});

  final String tierCode;

  @override
  Widget build(BuildContext context) {
    final isVip = tierCode == 'VIP_CLIENT';
    final isLive = tierCode == 'LIVE_CLIENT';
    final color = isVip
        ? InfinoxColors.goldCta
        : isLive
            ? InfinoxColors.copperAmber
            : InfinoxColors.inkSecondary;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: color.withOpacity(0.14),
        borderRadius: BorderRadius.circular(6),
        border: Border.all(color: color.withOpacity(0.45)),
      ),
      child: LtrText(
        tierCode.replaceAll('_', ' '),
        style: TextStyle(
          color: color,
          fontSize: 10,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}
