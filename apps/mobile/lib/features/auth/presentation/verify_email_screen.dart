import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/localization/app_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/infinox_brand_widgets.dart';
import '../data/auth_repository.dart';

class VerifyEmailScreen extends ConsumerStatefulWidget {
  const VerifyEmailScreen({super.key, this.initialToken});

  final String? initialToken;

  @override
  ConsumerState<VerifyEmailScreen> createState() => _VerifyEmailScreenState();
}

class _VerifyEmailScreenState extends ConsumerState<VerifyEmailScreen> {
  late final TextEditingController _tokenCtrl;
  bool _busy = false;
  bool _verified = false;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _tokenCtrl = TextEditingController(text: widget.initialToken ?? '');
  }

  @override
  void dispose() {
    _tokenCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(authRepositoryProvider).verifyEmail(_tokenCtrl.text);
      if (mounted) setState(() => _verified = true);
    } catch (err) {
      if (mounted) setState(() => _error = err);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(s.verifyEmail)),
      body: Padding(
        padding: const EdgeInsets.all(22),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (_error != null) ...[
              ProblemBanner(error: _error!),
              const SizedBox(height: 14),
            ],
            if (_verified) ...[
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: InfinoxColors.success.withOpacity(0.14),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: InfinoxColors.success.withOpacity(0.5)),
                ),
                child: Text(
                  s.t('تم تأكيد بريدك الإلكتروني بنجاح.', 'Your email address has been verified.'),
                  style: const TextStyle(color: Colors.white),
                ),
              ),
              const SizedBox(height: 16),
              ElevatedButton(onPressed: () => context.go('/home'), child: Text(s.navHome)),
            ] else ...[
              Directionality(
                textDirection: TextDirection.ltr,
                child: TextField(
                  controller: _tokenCtrl,
                  decoration: InputDecoration(labelText: s.t('رمز التأكيد', 'Verification Token')),
                ),
              ),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: _busy ? null : _submit,
                child: _busy
                    ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.black))
                    : Text(s.confirm),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
