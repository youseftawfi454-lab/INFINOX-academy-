import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:share_plus/share_plus.dart';

import '../../../core/config/app_config.dart';
import '../../../core/localization/app_localizations.dart';
import '../../../core/security/screen_protection_service.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/infinox_brand_widgets.dart';
import '../../auth/data/auth_repository.dart';
import '../../auth/presentation/auth_controller.dart';
import '../data/certificates_repository.dart';
import '../models/certificate_models.dart';

class CertificatesScreen extends ConsumerStatefulWidget {
  const CertificatesScreen({super.key});

  @override
  ConsumerState<CertificatesScreen> createState() => _CertificatesScreenState();
}

class _CertificatesScreenState extends ConsumerState<CertificatesScreen> {
  List<CertificateModel> _items = const [];
  bool _loading = true;
  bool _savingPrivacy = false;
  Object? _error;

  @override
  void initState() {
    super.initState();
    ref.read(screenProtectionServiceProvider).enableSecureMode();
    _load();
  }

  @override
  void dispose() {
    ref.read(screenProtectionServiceProvider).disableSecureMode();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list = await ref.read(certificatesRepositoryProvider).listMine();
      if (!mounted) return;
      setState(() {
        _items = list;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e;
        _loading = false;
      });
    }
  }

  Future<void> _updatePrivacy(String mode) async {
    setState(() {
      _savingPrivacy = true;
      _error = null;
    });
    try {
      await ref.read(authRepositoryProvider).updateCertificatePrivacy(mode);
      await ref.read(authControllerProvider.notifier).refreshUser();
      await _load();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _savingPrivacy = false);
    }
  }

  String _resolveVerifyUrl(CertificateModel cert) {
    if (cert.qrVerifyUrl.trim().isNotEmpty) {
      return cert.qrVerifyUrl.trim();
    }
    final webBase = AppConfig.webBaseUrl.trim();
    if (webBase.isNotEmpty) {
      final normalized =
          webBase.endsWith('/') ? webBase.substring(0, webBase.length - 1) : webBase;
      return '$normalized/verify/${cert.serialCode}';
    }
    return '${AppConfig.fxboCallbackScheme}://verify/${cert.serialCode}';
  }

  Future<void> _shareCertificate(CertificateModel cert, AppStrings s) async {
    final url = _resolveVerifyUrl(cert);
    final courseTitle = s.isAr ? cert.courseTitleAr : cert.courseTitleEn;
    await Share.share(
      s.isAr
          ? 'تحقق من شهادة أكاديمية INFINOX ($courseTitle)\nالرقم التسلسلي: ${cert.serialCode}\n$url'
          : 'Verify INFINOX Trading Academy certificate ($courseTitle)\nSerial: ${cert.serialCode}\n$url',
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final user = ref.watch(authControllerProvider).user;
    final currentMode = user?.certificateDisplayMode ?? 'FULL_NAME';

    return Scaffold(
      appBar: AppBar(
        title: Text(s.certificatesTitle),
        actions: [
          IconButton(
            tooltip: s.verifyTitle,
            onPressed: () => context.push('/verify'),
            icon: const Icon(Icons.verified_outlined, color: InfinoxColors.goldCta),
          ),
        ],
      ),
      body: RefreshIndicator(
        color: InfinoxColors.goldCta,
        backgroundColor: InfinoxColors.surfaceCard,
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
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
                      const Icon(Icons.privacy_tip_outlined,
                          size: 18, color: InfinoxColors.copperAmber),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          s.t('خصوصية الاسم في رابط التحقق العام',
                              'Public Verification Name Privacy'),
                          style: const TextStyle(
                            color: Colors.white,
                            fontWeight: FontWeight.w700,
                            fontSize: 13,
                          ),
                        ),
                      ),
                      if (_savingPrivacy)
                        const SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: InfinoxColors.goldCta,
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: _PrivacyOptionButton(
                          label: s.publicPrivacyFull,
                          selected: currentMode == 'FULL_NAME',
                          onTap: _savingPrivacy
                              ? null
                              : () => _updatePrivacy('FULL_NAME'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: _PrivacyOptionButton(
                          label: s.publicPrivacyInitial,
                          selected: currentMode == 'FIRST_NAME_INITIAL',
                          onTap: _savingPrivacy
                              ? null
                              : () => _updatePrivacy('FIRST_NAME_INITIAL'),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            if (_error != null) ...[
              ProblemBanner(error: _error!, onRetry: _load),
              const SizedBox(height: 14),
            ],
            if (_loading) ...[
              const SkeletonBox(height: 164),
              const SizedBox(height: 12),
              const SkeletonBox(height: 164),
            ] else if (_items.isEmpty) ...[
              EmptyStateView(
                icon: Icons.workspace_premium_outlined,
                title: s.t('لا توجد شهادات صادرة بعد', 'No certificates issued yet'),
                subtitle: s.t(
                  'أكمل الدورات واجتز الاختبارات النهائية للحصول على شهادات رقمية قابلة للتحقق.',
                  'Complete courses and pass final assessments to earn verifiable digital certificates.',
                ),
              ),
            ] else ...[
              for (final cert in _items) ...[
                _CertificateCard(
                  cert: cert,
                  verifyUrl: _resolveVerifyUrl(cert),
                  onShare: () => _shareCertificate(cert, s),
                  onVerify: () => context.push('/verify/${cert.serialCode}'),
                ),
                const SizedBox(height: 12),
              ],
            ],
          ],
        ),
      ),
    );
  }
}

class _PrivacyOptionButton extends StatelessWidget {
  const _PrivacyOptionButton({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(10),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
        decoration: BoxDecoration(
          color: selected
              ? InfinoxColors.goldCta.withOpacity(0.14)
              : InfinoxColors.canvasDeep,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(
            color: selected ? InfinoxColors.goldCta : InfinoxColors.borderDark,
          ),
        ),
        child: Text(
          label,
          textAlign: TextAlign.center,
          style: TextStyle(
            color: selected ? InfinoxColors.goldCta : InfinoxColors.inkSecondary,
            fontSize: 12,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
    );
  }
}

class _CertificateCard extends StatelessWidget {
  const _CertificateCard({
    required this.cert,
    required this.verifyUrl,
    required this.onShare,
    required this.onVerify,
  });

  final CertificateModel cert;
  final String verifyUrl;
  final VoidCallback onShare;
  final VoidCallback onVerify;

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final statusColor = cert.isValid ? InfinoxColors.success : InfinoxColors.danger;

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: InfinoxColors.surfaceCard,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: cert.isValid
              ? InfinoxColors.copperCore.withOpacity(0.6)
              : InfinoxColors.danger.withOpacity(0.5),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding:
                              const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(
                            color: statusColor.withOpacity(0.15),
                            borderRadius: BorderRadius.circular(6),
                            border: Border.all(color: statusColor.withOpacity(0.5)),
                          ),
                          child: Text(
                            cert.isValid
                                ? s.t('صالحة وموثّقة', 'VALID')
                                : s.t('ملغاة', 'REVOKED'),
                            style: TextStyle(
                              color: statusColor,
                              fontSize: 10,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(
                      s.isAr ? cert.courseTitleAr : cert.courseTitleEn,
                      style: const TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.w700,
                        fontSize: 15,
                      ),
                    ),
                    if (cert.holderName.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text(
                        cert.holderName,
                        style: const TextStyle(
                          color: InfinoxColors.inkSecondary,
                          fontSize: 12,
                        ),
                      ),
                    ],
                    const SizedBox(height: 6),
                    LtrText(
                      cert.serialCode,
                      style: const TextStyle(
                        color: InfinoxColors.goldCta,
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 0.6,
                      ),
                    ),
                    const SizedBox(height: 4),
                    LtrText(
                      InfinoxFormatters.formatDateShort(
                        cert.issuedAt,
                        isAr: s.isAr,
                      ),
                      style: const TextStyle(
                        color: InfinoxColors.inkMuted,
                        fontSize: 11,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Container(
                padding: const EdgeInsets.all(6),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: QrImageView(
                  data: verifyUrl,
                  version: QrVersions.auto,
                  size: 76,
                  backgroundColor: Colors.white,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          const Divider(height: 1),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: onVerify,
                  icon: const Icon(Icons.verified_outlined, size: 16),
                  label: Text(s.t('صفحة التحقق', 'Verify Page')),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: ElevatedButton.icon(
                  onPressed: onShare,
                  icon: const Icon(Icons.share_outlined, size: 16),
                  label: Text(s.shareVerifyLink),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
