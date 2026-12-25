import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/localization/app_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/infinox_brand_widgets.dart';
import '../data/auth_repository.dart';
import 'auth_controller.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _emailCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  bool _submitting = false;
  bool _obscure = true;
  bool _fxboBusy = false;
  Object? _error;

  @override
  void dispose() {
    _emailCtrl.dispose();
    _passwordCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _submitting = true;
      _error = null;
    });

    try {
      final result = await ref.read(authControllerProvider.notifier).login(
            email: _emailCtrl.text,
            password: _passwordCtrl.text,
          );
      if (!mounted) return;
      if (result.mfaRequired) {
        context.push('/mfa?mode=verify');
      } else if (result.mfaSetupRequired) {
        context.go('/mfa?mode=setup-required');
      } else {
        context.go('/home');
      }
    } catch (err) {
      if (mounted) setState(() => _error = err);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _startFxboSso() async {
    setState(() {
      _fxboBusy = true;
      _error = null;
    });
    try {
      final localeCode = ref.read(localeProvider).languageCode;
      final url = await ref.read(authRepositoryProvider).initiateFxboSso(locale: localeCode);
      if (url.isNotEmpty) {
        await InfinoxFormatters.openSecureExternalUrl(url);
      }
    } catch (err) {
      if (mounted) setState(() => _error = err);
    } finally {
      if (mounted) setState(() => _fxboBusy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);

    return Scaffold(
      appBar: AppBar(
        title: const InfinoxWordmark(fontSize: 16),
        actions: [
          TextButton(
            onPressed: () => ref.read(localeProvider.notifier).toggleLocale(),
            child: LtrText(s.switchLang, style: const TextStyle(color: InfinoxColors.goldCta)),
          ),
        ],
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(22),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(s.login, style: Theme.of(context).textTheme.headlineMedium),
                const SizedBox(height: 6),
                Text(s.appTitle, style: const TextStyle(color: InfinoxColors.inkSecondary, fontSize: 13)),
                const SizedBox(height: 22),
                if (_error != null) ...[
                  ProblemBanner(error: _error!),
                  const SizedBox(height: 16),
                ],
                Directionality(
                  textDirection: TextDirection.ltr,
                  child: TextFormField(
                    controller: _emailCtrl,
                    keyboardType: TextInputType.emailAddress,
                    decoration: InputDecoration(
                      labelText: s.email,
                      prefixIcon: const Icon(Icons.email_outlined, size: 19),
                    ),
                    validator: (v) =>
                        (v == null || !v.contains('@')) ? s.email : null,
                  ),
                ),
                const SizedBox(height: 14),
                TextFormField(
                  controller: _passwordCtrl,
                  obscureText: _obscure,
                  decoration: InputDecoration(
                    labelText: s.password,
                    prefixIcon: const Icon(Icons.lock_outline, size: 19),
                    suffixIcon: IconButton(
                      onPressed: () => setState(() => _obscure = !_obscure),
                      icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined, size: 19),
                    ),
                  ),
                  validator: (v) => (v == null || v.length < 6) ? s.password : null,
                ),
                Align(
                  alignment: AlignmentDirectional.centerEnd,
                  child: TextButton(
                    onPressed: () => context.push('/forgot-password'),
                    child: Text(s.forgotPassword, style: const TextStyle(color: InfinoxColors.copperAmber, fontSize: 12)),
                  ),
                ),
                const SizedBox(height: 8),
                ElevatedButton(
                  onPressed: _submitting ? null : _submit,
                  child: _submitting
                      ? const SizedBox(
                          height: 20,
                          width: 20,
                          child: CircularProgressIndicator(strokeWidth: 2.2, color: Colors.black),
                        )
                      : Text(s.login),
                ),
                const SizedBox(height: 12),
                OutlinedButton.icon(
                  onPressed: _fxboBusy ? null : _startFxboSso,
                  style: OutlinedButton.styleFrom(
                    side: const BorderSide(color: InfinoxColors.copperCore),
                  ),
                  icon: _fxboBusy
                      ? const SizedBox(height: 16, width: 16, child: CircularProgressIndicator(strokeWidth: 2))
                      : const Icon(Icons.open_in_browser, color: InfinoxColors.goldCta, size: 19),
                  label: Text(
                    s.fxboSsoButton,
                    style: const TextStyle(color: InfinoxColors.goldCta, fontSize: 13),
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  s.fxboSecurityNote,
                  style: const TextStyle(color: InfinoxColors.inkMuted, fontSize: 11),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 20),
                TextButton(
                  onPressed: () => context.push('/register'),
                  child: Text(s.register, style: const TextStyle(color: Colors.white)),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
