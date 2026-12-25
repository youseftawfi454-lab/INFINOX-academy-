import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/localization/app_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/infinox_brand_widgets.dart';

class OnboardingScreen extends ConsumerWidget {
  const OnboardingScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = AppStrings.of(context);

    return Scaffold(
      backgroundColor: InfinoxColors.canvasBlack,
      body: Stack(
        fit: StackFit.expand,
        children: [
          Container(
            decoration: const BoxDecoration(
              gradient: RadialGradient(
                center: Alignment(0, -0.32),
                radius: 0.92,
                colors: [
                  Color(0x77FF6A00),
                  Color(0x447A2400),
                  Color(0xFF000000),
                ],
                stops: [0.0, 0.45, 1.0],
              ),
            ),
          ),
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const InfinoxWordmark(fontSize: 17),
                      OutlinedButton.icon(
                        onPressed: () => ref.read(localeProvider.notifier).toggleLocale(),
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size(64, 36),
                          padding: const EdgeInsets.symmetric(horizontal: 10),
                        ),
                        icon: const Icon(Icons.language, size: 15),
                        label: LtrText(s.switchLang, style: const TextStyle(fontSize: 12)),
                      ),
                    ],
                  ),
                  const Spacer(),
                  const Center(child: InfinoxGlowQMark(size: 168)),
                  const Spacer(),
                  Text(
                    s.tagline,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 28,
                      fontWeight: FontWeight.w800,
                      height: 1.25,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    s.taglineSub,
                    style: const TextStyle(
                      color: InfinoxColors.inkSecondary,
                      fontSize: 14,
                      height: 1.55,
                    ),
                  ),
                  const SizedBox(height: 28),
                  ElevatedButton(
                    onPressed: () => context.push('/login'),
                    child: Text(s.startNow),
                  ),
                  const SizedBox(height: 10),
                  OutlinedButton(
                    onPressed: () => context.go('/home'),
                    child: Text(s.navHome),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
