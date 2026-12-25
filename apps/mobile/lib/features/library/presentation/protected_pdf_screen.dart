import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:syncfusion_flutter_pdfviewer/pdfviewer.dart';

import '../../../core/localization/app_localizations.dart';
import '../../../core/security/screen_protection_service.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/infinox_brand_widgets.dart';
import '../data/library_repository.dart';
import '../models/book_models.dart';

/// In-app protected PDF reader enabling native FLAG_SECURE / iOS capture shield
/// and polling watermark worker readiness with zero export/download actions.
class ProtectedPdfScreen extends ConsumerStatefulWidget {
  const ProtectedPdfScreen({super.key, required this.book});

  final BookModel book;

  @override
  ConsumerState<ProtectedPdfScreen> createState() => _ProtectedPdfScreenState();
}

class _ProtectedPdfScreenState extends ConsumerState<ProtectedPdfScreen> {
  BookSignedAccessModel? _access;
  StreamSubscription<bool>? _captureSub;
  bool _captureBlocked = false;
  bool _loading = true;
  Object? _error;

  @override
  void initState() {
    super.initState();
    unawaited(_init());
  }

  Future<void> _init() async {
    final guard = ref.read(screenProtectionServiceProvider);
    await guard.enableSecureMode();
    _captureSub = guard.captureStateChanges.listen((captured) {
      if (mounted) setState(() => _captureBlocked = captured);
    });
    await _loadAccess();
  }

  Future<void> _loadAccess() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await ref.read(libraryRepositoryProvider).getBookAccess(widget.book.id);
      if (mounted) {
        setState(() {
          _access = res;
          _loading = false;
        });
      }
    } catch (err) {
      if (mounted) {
        setState(() {
          _error = err;
          _loading = false;
        });
      }
    }
  }

  @override
  void dispose() {
    _captureSub?.cancel();
    unawaited(ref.read(screenProtectionServiceProvider).disableSecureMode());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final access = _access;

    return Scaffold(
      appBar: AppBar(
        title: Text(
          s.isAr ? widget.book.titleAr : widget.book.titleEn,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
      ),
      body: _captureBlocked
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Text(
                  s.screenCaptureBlockedDesc,
                  textAlign: TextAlign.center,
                  style: const TextStyle(color: InfinoxColors.goldCta, fontSize: 14),
                ),
              ),
            )
          : _loading
              ? const Center(child: CircularProgressIndicator(color: InfinoxColors.goldCta))
              : _error != null
                  ? Padding(
                      padding: const EdgeInsets.all(20),
                      child: ProblemBanner(error: _error!, onRetry: _loadAccess),
                    )
                  : (access != null && !access.isReady)
                      ? Center(
                          child: Padding(
                            padding: const EdgeInsets.all(24),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const CircularProgressIndicator(color: InfinoxColors.goldCta),
                                const SizedBox(height: 16),
                                Text(
                                  s.watermarkPending,
                                  textAlign: TextAlign.center,
                                  style: const TextStyle(color: Colors.white),
                                ),
                                const SizedBox(height: 16),
                                OutlinedButton(
                                  onPressed: _loadAccess,
                                  child: Text(s.retry),
                                ),
                              ],
                            ),
                          ),
                        )
                      : SfPdfViewer.network(
                          access!.signedUrl,
                          canShowScrollHead: true,
                          canShowScrollStatus: true,
                          enableDoubleTapZooming: true,
                        ),
    );
  }
}
