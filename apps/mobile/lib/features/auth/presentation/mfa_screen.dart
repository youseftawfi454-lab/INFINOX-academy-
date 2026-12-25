import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../../../core/localization/app_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/infinox_brand_widgets.dart';
import '../data/auth_repository.dart';
import '../models/auth_models.dart';
import 'auth_controller.dart';

class MfaScreen extends ConsumerStatefulWidget {
  const MfaScreen({super.key, this.mode = 'manage'});

  final String mode;

  @override
  ConsumerState<MfaScreen> createState() => _MfaScreenState();
}

class _MfaScreenState extends ConsumerState<MfaScreen> {
  final _codeCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  MfaSetupData? _setupData;
  List<String> _recoveryCodes = const [];
  bool _busy = false;
  Object? _error;

  @override
  void dispose() {
    _codeCtrl.dispose();
    _passwordCtrl.dispose();
    super.dispose();
  }

  Future<void> _verifyLogin() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(authControllerProvider.notifier).verifyMfa(_codeCtrl.text);
      if (mounted) context.go('/home');
    } catch (err) {
      if (mounted) setState(() => _error = err);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _startSetup() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final data = await ref.read(authRepositoryProvider).setupMfa();
      if (mounted) setState(() => _setupData = data);
    } catch (err) {
      if (mounted) setState(() => _error = err);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _confirmEnable() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final codes = await ref.read(authRepositoryProvider).enableMfa(_codeCtrl.text);
      await ref.read(authControllerProvider.notifier).refreshUser();
      if (mounted) setState(() => _recoveryCodes = codes);
    } catch (err) {
      if (mounted) setState(() => _error = err);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _disableMfa() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(authRepositoryProvider).disableMfa(
            currentPassword: _passwordCtrl.text,
            code: _codeCtrl.text,
          );
      await ref.read(authControllerProvider.notifier).refreshUser();
      if (mounted) context.pop();
    } catch (err) {
      if (mounted) setState(() => _error = err);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final auth = ref.watch(authControllerProvider);
    final isVerify = widget.mode == 'verify';
    final isEnabled = auth.user?.mfaEnabled == true;

    return Scaffold(
      appBar: AppBar(title: Text(s.mfaTitle)),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(22),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (widget.mode == 'setup-required' || auth.mfaSetupRequired)
              Container(
                margin: const EdgeInsets.only(bottom: 14),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: InfinoxColors.copperDeep.withOpacity(0.35),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: InfinoxColors.copperGlow),
                ),
                child: Text(s.mfaMandatory, style: const TextStyle(color: InfinoxColors.goldCta, fontSize: 12)),
              ),
            if (_error != null) ...[
              ProblemBanner(error: _error!),
              const SizedBox(height: 14),
            ],
            if (isVerify) ...[
              Directionality(
                textDirection: TextDirection.ltr,
                child: TextField(
                  controller: _codeCtrl,
                  keyboardType: TextInputType.number,
                  maxLength: 8,
                  decoration: InputDecoration(labelText: s.mfaCodeHint),
                ),
              ),
              const SizedBox(height: 14),
              ElevatedButton(
                onPressed: _busy ? null : _verifyLogin,
                child: Text(s.confirm),
              ),
            ] else if (_recoveryCodes.isNotEmpty) ...[
              Text(
                s.t('احفظ رموز الاسترداد هذه في مكان آمن:', 'Save these recovery codes securely:'),
                style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: InfinoxColors.surfaceCard,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: InfinoxColors.borderDark),
                ),
                child: Wrap(
                  spacing: 10,
                  runSpacing: 8,
                  children: _recoveryCodes
                      .map((c) => LtrText(c, style: const TextStyle(color: InfinoxColors.goldCta, fontWeight: FontWeight.w700)))
                      .toList(),
                ),
              ),
              const SizedBox(height: 18),
              ElevatedButton(onPressed: () => context.go('/home'), child: Text(s.navHome)),
            ] else if (isEnabled) ...[
              TextField(
                controller: _passwordCtrl,
                obscureText: true,
                decoration: InputDecoration(labelText: s.password),
              ),
              const SizedBox(height: 12),
              Directionality(
                textDirection: TextDirection.ltr,
                child: TextField(
                  controller: _codeCtrl,
                  keyboardType: TextInputType.number,
                  decoration: InputDecoration(labelText: s.mfaCodeHint),
                ),
              ),
              const SizedBox(height: 16),
              OutlinedButton(
                onPressed: _busy ? null : _disableMfa,
                style: OutlinedButton.styleFrom(side: const BorderSide(color: InfinoxColors.copperGlow)),
                child: Text(s.t('تعطيل المصادقة الثنائية', 'Disable 2FA'), style: const TextStyle(color: InfinoxColors.copperAmber)),
              ),
            ] else if (_setupData != null) ...[
              Center(
                child: Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: QrImageView(
                    data: _setupData!.otpauthUrl,
                    size: 190,
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Center(
                child: LtrText(
                  _setupData!.secret,
                  style: const TextStyle(color: InfinoxColors.goldCta, fontSize: 12, fontWeight: FontWeight.w700),
                ),
              ),
              const SizedBox(height: 18),
              Directionality(
                textDirection: TextDirection.ltr,
                child: TextField(
                  controller: _codeCtrl,
                  keyboardType: TextInputType.number,
                  maxLength: 6,
                  decoration: InputDecoration(labelText: s.mfaCodeHint),
                ),
              ),
              const SizedBox(height: 12),
              ElevatedButton(
                onPressed: _busy ? null : _confirmEnable,
                child: Text(s.confirm),
              ),
            ] else ...[
              Text(s.mfaRecommended, style: const TextStyle(color: InfinoxColors.inkSecondary)),
              const SizedBox(height: 18),
              ElevatedButton(
                onPressed: _busy ? null : _startSetup,
                child: Text(s.t('بدء إعداد المصادقة الثنائية', 'Start 2FA Setup')),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
