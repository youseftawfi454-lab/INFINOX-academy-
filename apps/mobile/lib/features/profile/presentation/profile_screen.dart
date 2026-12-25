import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/localization/app_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/infinox_brand_widgets.dart';
import '../../auth/data/auth_repository.dart';
import '../../auth/models/auth_models.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../notifications/data/push_notification_adapter.dart';

class ProfileScreen extends ConsumerStatefulWidget {
  const ProfileScreen({super.key});

  @override
  ConsumerState<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends ConsumerState<ProfileScreen> {
  FxboStatus? _fxboStatus;
  bool _syncingFxbo = false;
  bool _openingFxbo = false;
  bool _loggingOut = false;
  Object? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (ref.read(authControllerProvider).isAuthenticated) {
        _syncFxbo(silent: true);
      }
    });
  }

  Future<void> _syncFxbo({bool silent = false}) async {
    if (!silent) {
      setState(() {
        _syncingFxbo = true;
        _error = null;
      });
    }
    try {
      final status = await ref.read(authRepositoryProvider).getFxboStatus();
      await ref.read(authControllerProvider.notifier).refreshUser();
      if (!mounted) return;
      setState(() {
        _fxboStatus = status;
        _syncingFxbo = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _syncingFxbo = false;
        if (!silent) _error = e;
      });
    }
  }

  Future<void> _openFxboSso() async {
    final locale = ref.read(localeProvider).languageCode;
    setState(() {
      _openingFxbo = true;
      _error = null;
    });
    try {
      final authUrl =
          await ref.read(authRepositoryProvider).initiateFxboSso(locale: locale);
      if (authUrl.isEmpty) {
        throw StateError('FXBO authorization URL was empty.');
      }
      await InfinoxFormatters.openSecureExternalUrl(authUrl);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _openingFxbo = false);
    }
  }

  Future<void> _logout({required bool allDevices}) async {
    setState(() {
      _loggingOut = true;
      _error = null;
    });
    try {
      final controller = ref.read(authControllerProvider.notifier);
      if (allDevices) {
        await controller.logoutAll();
      } else {
        await controller.logout();
      }
      if (!mounted) return;
      context.go('/login');
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e;
        _loggingOut = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final auth = ref.watch(authControllerProvider);
    final user = auth.user;
    final unread = ref.watch(notificationsControllerProvider).unreadCount;

    return Scaffold(
      appBar: AppBar(
        title: Text(s.navProfile),
        actions: [
          TextButton(
            onPressed: () => ref.read(localeProvider.notifier).toggleLocale(),
            style: TextButton.styleFrom(foregroundColor: InfinoxColors.goldCta),
            child: LtrText(
              s.switchLang,
              style: const TextStyle(fontWeight: FontWeight.w800),
            ),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (_error != null) ...[
            ProblemBanner(error: _error!),
            const SizedBox(height: 14),
          ],
          if (user == null) ...[
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: InfinoxColors.surfaceCard,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: InfinoxColors.borderDark),
              ),
              child: Column(
                children: [
                  const InfinoxGlowQMark(size: 74),
                  const SizedBox(height: 14),
                  Text(
                    s.appTitle,
                    style: const TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.w800,
                      fontSize: 17,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    s.t(
                      'سجّل الدخول للوصول إلى الدورات المحمية، الشهادات، وحجز الجلسات المباشرة.',
                      'Sign in to access protected courses, certificates, and live session bookings.',
                    ),
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: InfinoxColors.inkSecondary,
                      fontSize: 12,
                    ),
                  ),
                  const SizedBox(height: 16),
                  ElevatedButton(
                    onPressed: () => context.push('/login'),
                    child: Text(s.login),
                  ),
                  const SizedBox(height: 10),
                  OutlinedButton(
                    onPressed: () => context.push('/register'),
                    child: Text(s.register),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            _MenuTile(
              icon: Icons.verified_outlined,
              title: s.verifyTitle,
              onTap: () => context.push('/verify'),
            ),
          ] else ...[
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: InfinoxColors.surfaceCard,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: InfinoxColors.copperCore.withOpacity(0.5)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      CircleAvatar(
                        radius: 26,
                        backgroundColor: InfinoxColors.copperDeep,
                        child: Text(
                          user.fullName.isNotEmpty
                              ? user.fullName[0].toUpperCase()
                              : 'I',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 20,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              user.fullName,
                              style: const TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.w800,
                                fontSize: 16,
                              ),
                            ),
                            const SizedBox(height: 3),
                            LtrText(
                              user.email,
                              style: const TextStyle(
                                color: InfinoxColors.inkSecondary,
                                fontSize: 12,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      TierChip(
                        tierCode: _fxboStatus?.accountTierCode ?? user.accountTierCode,
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          color: InfinoxColors.surfaceElevated,
                          borderRadius: BorderRadius.circular(6),
                          border: Border.all(color: InfinoxColors.borderDark),
                        ),
                        child: LtrText(
                          'ID: ${user.academyId}',
                          style: const TextStyle(
                            color: InfinoxColors.inkSecondary,
                            fontSize: 10,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          color: (user.mfaEnabled
                                  ? InfinoxColors.success
                                  : InfinoxColors.warning)
                              .withOpacity(0.14),
                          borderRadius: BorderRadius.circular(6),
                        ),
                        child: Text(
                          user.mfaEnabled
                              ? s.t('2FA مفعّلة', '2FA Enabled')
                              : s.t('2FA غير مفعّلة', '2FA Off'),
                          style: TextStyle(
                            color: user.mfaEnabled
                                ? InfinoxColors.success
                                : InfinoxColors.warning,
                            fontSize: 10,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: InfinoxColors.surfaceCard,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: InfinoxColors.borderDark),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.sync_alt, color: InfinoxColors.copperAmber, size: 18),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          s.t('حساب التداول FXBackOffice', 'FXBackOffice Account Link'),
                          style: const TextStyle(
                            color: Colors.white,
                            fontWeight: FontWeight.w700,
                            fontSize: 13,
                          ),
                        ),
                      ),
                      if (_fxboStatus?.linked == true ||
                          (user.fxboClientId != null && user.fxboClientId!.isNotEmpty))
                        Text(
                          s.t('مرتبط', 'Linked'),
                          style: const TextStyle(
                            color: InfinoxColors.success,
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    s.fxboSecurityNote,
                    style: const TextStyle(
                      color: InfinoxColors.inkMuted,
                      fontSize: 11,
                    ),
                  ),
                  if ((_fxboStatus?.fxboClientId ?? user.fxboClientId)?.isNotEmpty == true) ...[
                    const SizedBox(height: 6),
                    LtrText(
                      'FXBO Ref: ${_fxboStatus?.fxboClientId ?? user.fxboClientId}',
                      style: const TextStyle(
                        color: InfinoxColors.inkSecondary,
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: _syncingFxbo ? null : () => _syncFxbo(),
                          icon: _syncingFxbo
                              ? const SizedBox(
                                  width: 14,
                                  height: 14,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: InfinoxColors.goldCta,
                                  ),
                                )
                              : const Icon(Icons.refresh, size: 16),
                          label: Text(s.fxboSync),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: ElevatedButton.icon(
                          onPressed: _openingFxbo ? null : _openFxboSso,
                          icon: const Icon(Icons.open_in_browser, size: 16),
                          label: Text(
                            s.t('فتح / ترقية', 'Open / Upgrade'),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            _MenuTile(
              icon: Icons.workspace_premium_outlined,
              title: s.certificatesTitle,
              onTap: () => context.push('/certificates'),
            ),
            const SizedBox(height: 8),
            _MenuTile(
              icon: Icons.verified_outlined,
              title: s.verifyTitle,
              onTap: () => context.push('/verify'),
            ),
            const SizedBox(height: 8),
            _MenuTile(
              icon: Icons.devices_outlined,
              title: s.activeDevicesTitle,
              onTap: () => context.push('/active-devices'),
            ),
            const SizedBox(height: 8),
            _MenuTile(
              icon: Icons.security_outlined,
              title: s.mfaTitle,
              onTap: () => context.push('/mfa?mode=manage'),
            ),
            const SizedBox(height: 8),
            _MenuTile(
              icon: Icons.notifications_outlined,
              title: s.notificationsTitle,
              trailingCount: unread > 0 ? unread : null,
              onTap: () => context.push('/notifications'),
            ),
            const SizedBox(height: 18),
            OutlinedButton.icon(
              onPressed: _loggingOut ? null : () => _logout(allDevices: false),
              icon: const Icon(Icons.logout, size: 18),
              label: Text(s.logout),
            ),
            const SizedBox(height: 8),
            TextButton.icon(
              onPressed: _loggingOut ? null : () => _logout(allDevices: true),
              style: TextButton.styleFrom(foregroundColor: InfinoxColors.copperGlow),
              icon: const Icon(Icons.phonelink_erase_outlined, size: 18),
              label: Text(s.logoutAll),
            ),
          ],
          const SizedBox(height: 20),
          Text(
            s.riskWarning,
            textAlign: TextAlign.center,
            style: const TextStyle(
              color: InfinoxColors.inkMuted,
              fontSize: 10,
              height: 1.5,
            ),
          ),
        ],
      ),
    );
  }
}

class _MenuTile extends StatelessWidget {
  const _MenuTile({
    required this.icon,
    required this.title,
    required this.onTap,
    this.trailingCount,
  });

  final IconData icon;
  final String title;
  final VoidCallback onTap;
  final int? trailingCount;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: InfinoxColors.surfaceCard,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: InfinoxColors.borderDark),
          ),
          child: Row(
            children: [
              Icon(icon, color: InfinoxColors.copperAmber, size: 20),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  title,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              if (trailingCount != null) ...[
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                  decoration: BoxDecoration(
                    color: InfinoxColors.goldCta,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: LtrText(
                    '$trailingCount',
                    style: const TextStyle(
                      color: InfinoxColors.inkOnGold,
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
                const SizedBox(width: 6),
              ],
              const Icon(Icons.chevron_right, color: InfinoxColors.inkMuted, size: 20),
            ],
          ),
        ),
      ),
    );
  }
}
