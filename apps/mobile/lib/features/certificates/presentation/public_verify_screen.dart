import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../../../core/config/app_config.dart';
import '../../../core/localization/app_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/infinox_brand_widgets.dart';
import '../data/certificates_repository.dart';
import '../models/certificate_models.dart';

class PublicVerifyScreen extends ConsumerStatefulWidget {
  const PublicVerifyScreen({super.key, this.initialCode});

  final String? initialCode;

  @override
  ConsumerState<PublicVerifyScreen> createState() => _PublicVerifyScreenState();
}

class _PublicVerifyScreenState extends ConsumerState<PublicVerifyScreen> {
  final TextEditingController _codeController = TextEditingController();
  CertificateModel? _result;
  bool _loading = false;
  Object? _error;

  @override
  void initState() {
    super.initState();
    final initial = widget.initialCode?.trim() ?? '';
    if (initial.isNotEmpty) {
      _codeController.text = initial.toUpperCase();
      WidgetsBinding.instance.addPostFrameCallback((_) => _verify(initial));
    }
  }

  @override
  void dispose() {
    _codeController.dispose();
    super.dispose();
  }

  Future<void> _verify(String rawCode) async {
    final normalized = rawCode.trim().toUpperCase();
    if (normalized.isEmpty) return;

    setState(() {
      _loading = true;
      _error = null;
      _result = null;
    });

    try {
      final cert =
          await ref.read(certificatesRepositoryProvider).verifyPublic(normalized);
      if (!mounted) return;
      setState(() {
        _result = cert;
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

  String _qrData(CertificateModel cert) {
    if (cert.qrVerifyUrl.trim().isNotEmpty) return cert.qrVerifyUrl.trim();
    final webBase = AppConfig.webBaseUrl.trim();
    if (webBase.isNotEmpty) {
      final normalized =
          webBase.endsWith('/') ? webBase.substring(0, webBase.length - 1) : webBase;
      return '$normalized/verify/${cert.serialCode}';
    }
    return '${AppConfig.fxboCallbackScheme}://verify/${cert.serialCode}';
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);

    return Scaffold(
      appBar: AppBar(title: Text(s.verifyTitle)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: InfinoxColors.surfaceCard,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: InfinoxColors.borderDark),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  s.t(
                    'أدخل الرقم التسلسلي للشهادة للتحقق الفوري من صحتها',
                    'Enter the certificate serial code to verify authenticity',
                  ),
                  style: const TextStyle(
                    color: InfinoxColors.inkSecondary,
                    fontSize: 13,
                  ),
                ),
                const SizedBox(height: 12),
                Directionality(
                  textDirection: TextDirection.ltr,
                  child: TextField(
                    controller: _codeController,
                    textCapitalization: TextCapitalization.characters,
                    autocorrect: false,
                    enableSuggestions: false,
                    onSubmitted: _verify,
                    decoration: InputDecoration(
                      hintText: 'INFX-2026-XXXXXX',
                      prefixIcon: const Icon(Icons.qr_code_scanner,
                          color: InfinoxColors.copperAmber),
                      suffixIcon: IconButton(
                        onPressed: () {
                          _codeController.clear();
                          setState(() {
                            _result = null;
                            _error = null;
                          });
                        },
                        icon: const Icon(Icons.clear, size: 18),
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                ElevatedButton(
                  onPressed: _loading ? null : () => _verify(_codeController.text),
                  child: _loading
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: InfinoxColors.inkOnGold,
                          ),
                        )
                      : Text(s.t('تحقق الآن', 'Verify Certificate')),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          if (_error != null) ...[
            ProblemBanner(
              error: _error!,
              onRetry: () => _verify(_codeController.text),
            ),
          ],
          if (_loading) ...[
            const SkeletonBox(height: 220),
          ],
          if (_result != null) ...[
            _VerificationResultCard(
              cert: _result!,
              qrData: _qrData(_result!),
            ),
          ],
        ],
      ),
    );
  }
}

class _VerificationResultCard extends StatelessWidget {
  const _VerificationResultCard({
    required this.cert,
    required this.qrData,
  });

  final CertificateModel cert;
  final String qrData;

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final isValid = cert.isValid;
    final badgeColor = isValid ? InfinoxColors.success : InfinoxColors.danger;

    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: InfinoxColors.surfaceCard,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: badgeColor.withOpacity(0.65), width: 1.2),
      ),
      child: Column(
        children: [
          Container(
            width: 54,
            height: 54,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: badgeColor.withOpacity(0.14),
            ),
            child: Icon(
              isValid ? Icons.verified : Icons.block,
              color: badgeColor,
              size: 30,
            ),
          ),
          const SizedBox(height: 10),
          Text(
            isValid
                ? s.t('شهادة موثّقة وصالحة', 'Verified & Valid Certificate')
                : s.t('شهادة ملغاة', 'Certificate Revoked'),
            style: TextStyle(
              color: badgeColor,
              fontWeight: FontWeight.w800,
              fontSize: 16,
            ),
          ),
          const SizedBox(height: 14),
          const Divider(height: 1),
          const SizedBox(height: 14),
          _DetailRow(
            label: s.t('الدورة التدريبية', 'Course'),
            value: s.isAr ? cert.courseTitleAr : cert.courseTitleEn,
          ),
          if (cert.holderName.isNotEmpty) ...[
            const SizedBox(height: 10),
            _DetailRow(
              label: s.t('حامل الشهادة', 'Recipient'),
              value: cert.holderName,
            ),
          ],
          const SizedBox(height: 10),
          _DetailRow(
            label: s.t('الرقم التسلسلي', 'Serial Code'),
            value: cert.serialCode,
            forceLtr: true,
            highlight: true,
          ),
          const SizedBox(height: 10),
          _DetailRow(
            label: s.t('تاريخ الإصدار', 'Issued At'),
            value: InfinoxFormatters.formatDateShort(cert.issuedAt, isAr: s.isAr),
            forceLtr: true,
          ),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(12),
            ),
            child: QrImageView(
              data: qrData,
              version: QrVersions.auto,
              size: 112,
              backgroundColor: Colors.white,
            ),
          ),
        ],
      ),
    );
  }
}

class _DetailRow extends StatelessWidget {
  const _DetailRow({
    required this.label,
    required this.value,
    this.forceLtr = false,
    this.highlight = false,
  });

  final String label;
  final String value;
  final bool forceLtr;
  final bool highlight;

  @override
  Widget build(BuildContext context) {
    final style = TextStyle(
      color: highlight ? InfinoxColors.goldCta : Colors.white,
      fontWeight: highlight ? FontWeight.w700 : FontWeight.w600,
      fontSize: 13,
    );

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(
          width: 118,
          child: Text(
            label,
            style: const TextStyle(color: InfinoxColors.inkMuted, fontSize: 12),
          ),
        ),
        Expanded(
          child: forceLtr ? LtrText(value, style: style) : Text(value, style: style),
        ),
      ],
    );
  }
}
