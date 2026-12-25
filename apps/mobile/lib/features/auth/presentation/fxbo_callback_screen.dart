import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/localization/app_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/infinox_brand_widgets.dart';
import '../data/auth_repository.dart';
import 'auth_controller.dart';

class FxboCallbackScreen extends ConsumerStatefulWidget {
  const FxboCallbackScreen({
    super.key,
    required this.code,
    required this.state,
    required this.nonce,
  });

  final String code;
  final String state;
  final String nonce;

  @override
  ConsumerState<FxboCallbackScreen> createState() => _FxboCallbackScreenState();
}

class _FxboCallbackScreenState extends ConsumerState<FxboCallbackScreen> {
  Object? _error;

  @override
  void initState() {
    super.initState();
    unawaited(_complete());
  }

  Future<void> _complete() async {
    try {
      final session = await ref.read(authRepositoryProvider).completeFxboCallback(
            code: widget.code,
            state: widget.state,
            nonce: widget.nonce,
          );
      if (session.user != null) {
        ref.read(authControllerProvider.notifier).applySessionUser(session.user!);
      }
      if (mounted) context.go('/home');
    } catch (err) {
      if (mounted) setState(() => _error = err);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    return Scaffold(
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: Center(
          child: _error != null
              ? Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    ProblemBanner(error: _error!),
                    const SizedBox(height: 16),
                    ElevatedButton(
                      onPressed: () => context.go('/login'),
                      child: Text(s.login),
                    ),
                  ],
                )
              : Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const CircularProgressIndicator(color: InfinoxColors.goldCta),
                    const SizedBox(height: 16),
                    Text(
                      s.t('جاري التحقق من ربط FXBackOffice...', 'Verifying FXBackOffice SSO callback...'),
                      style: const TextStyle(color: InfinoxColors.inkSecondary),
                    ),
                  ],
                ),
        ),
      ),
    );
  }
}
