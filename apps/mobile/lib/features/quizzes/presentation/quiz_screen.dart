import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/localization/app_localizations.dart';
import '../../../core/security/screen_protection_service.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/infinox_brand_widgets.dart';
import '../data/quiz_repository.dart';
import '../models/quiz_models.dart';

class QuizScreen extends ConsumerStatefulWidget {
  const QuizScreen({super.key, required this.quizId});

  final String quizId;

  @override
  ConsumerState<QuizScreen> createState() => _QuizScreenState();
}

class _QuizScreenState extends ConsumerState<QuizScreen> {
  QuizAttemptStartModel? _attempt;
  QuizResultModel? _result;
  final Map<String, List<String>> _answers = {};
  Timer? _timer;
  Duration _remaining = Duration.zero;
  bool _loading = false;
  bool _submitting = false;
  Object? _error;

  @override
  void initState() {
    super.initState();
    unawaited(ref.read(screenProtectionServiceProvider).enableSecureMode());
  }

  @override
  void dispose() {
    _timer?.cancel();
    unawaited(ref.read(screenProtectionServiceProvider).disableSecureMode());
    super.dispose();
  }

  Future<void> _startAttempt() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final attempt = await ref.read(quizRepositoryProvider).startQuiz(widget.quizId);
      if (!mounted) return;
      setState(() {
        _attempt = attempt;
        _remaining = attempt.deadlineAt.difference(DateTime.now());
        _loading = false;
      });
      _timer?.cancel();
      _timer = Timer.periodic(const Duration(seconds: 1), (_) {
        if (!mounted || _attempt == null || _result != null) return;
        final diff = _attempt!.deadlineAt.difference(DateTime.now());
        if (diff.isNegative) {
          _timer?.cancel();
          unawaited(_submit());
        } else {
          setState(() => _remaining = diff);
        }
      });
    } catch (err) {
      if (mounted) {
        setState(() {
          _error = err;
          _loading = false;
        });
      }
    }
  }

  Future<void> _submit() async {
    final attempt = _attempt;
    if (attempt == null || _submitting) return;
    _timer?.cancel();
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final res = await ref.read(quizRepositoryProvider).submitAttempt(
            attemptId: attempt.attemptId,
            answers: _answers,
          );
      if (mounted) {
        setState(() {
          _result = res;
          _submitting = false;
        });
      }
    } catch (err) {
      if (mounted) {
        setState(() {
          _error = err;
          _submitting = false;
        });
      }
    }
  }

  Future<bool> _confirmLeave() async {
    if (_attempt == null || _result != null) return true;
    final s = AppStrings.of(context);
    final res = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: InfinoxColors.surfaceCard,
        title: Text(s.quizExitTitle),
        content: Text(s.quizExitBody),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(s.cancel)),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: Text(s.confirm)),
        ],
      ),
    );
    return res == true;
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);

    return PopScope(
      canPop: _attempt == null || _result != null,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        final leave = await _confirmLeave();
        if (leave && context.mounted) context.pop();
      },
      child: Scaffold(
        appBar: AppBar(
          title: Text(s.t('الاختبار التقييمي', 'Assessment Quiz')),
          actions: [
            if (_attempt != null && _result == null)
              Padding(
                padding: const EdgeInsetsDirectional.only(end: 14),
                child: Center(
                  child: LtrText(
                    InfinoxFormatters.formatClock(_remaining),
                    style: const TextStyle(color: InfinoxColors.goldCta, fontWeight: FontWeight.w800),
                  ),
                ),
              ),
          ],
        ),
        body: Padding(
          padding: const EdgeInsets.all(16),
          child: _result != null
              ? _buildResult(s, _result!)
              : _attempt == null
                  ? Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (_error != null) ...[
                          ProblemBanner(error: _error!),
                          const SizedBox(height: 16),
                        ],
                        const Icon(Icons.quiz_outlined, size: 54, color: InfinoxColors.goldCta),
                        const SizedBox(height: 14),
                        ElevatedButton(
                          onPressed: _loading ? null : _startAttempt,
                          child: _loading
                              ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.black))
                              : Text(s.startQuiz),
                        ),
                      ],
                    )
                  : ListView(
                      children: [
                        if (_error != null) ...[
                          ProblemBanner(error: _error!),
                          const SizedBox(height: 12),
                        ],
                        for (final q in _attempt!.questions)
                          Card(
                            margin: const EdgeInsets.only(bottom: 12),
                            child: Padding(
                              padding: const EdgeInsets.all(14),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    s.isAr ? q.promptAr : q.promptEn,
                                    style: const TextStyle(color: Colors.white, fontSize: 14, fontWeight: FontWeight.w700),
                                  ),
                                  const SizedBox(height: 8),
                                  for (final opt in q.options)
                                    RadioListTile<String>(
                                      dense: true,
                                      contentPadding: EdgeInsets.zero,
                                      activeColor: InfinoxColors.goldCta,
                                      value: opt.id,
                                      groupValue: (_answers[q.id]?.isNotEmpty ?? false)
                                          ? _answers[q.id]!.first
                                          : null,
                                      title: Text(
                                        s.isAr ? opt.labelAr : opt.labelEn,
                                        style: const TextStyle(color: InfinoxColors.inkSecondary, fontSize: 13),
                                      ),
                                      onChanged: (val) {
                                        if (val == null) return;
                                        setState(() => _answers[q.id] = [val]);
                                      },
                                    ),
                                ],
                              ),
                            ),
                          ),
                        const SizedBox(height: 12),
                        ElevatedButton(
                          onPressed: _submitting ? null : _submit,
                          child: Text(s.submitQuiz),
                        ),
                      ],
                    ),
        ),
      ),
    );
  }

  Widget _buildResult(AppStrings s, QuizResultModel r) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            r.passed ? Icons.workspace_premium : Icons.refresh,
            size: 62,
            color: r.passed ? InfinoxColors.goldCta : InfinoxColors.copperGlow,
          ),
          const SizedBox(height: 12),
          LtrText(
            '${r.scorePercent.round()}%',
            style: const TextStyle(color: Colors.white, fontSize: 34, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 10),
          if (r.certificateSerialCode != null) ...[
            LtrText(
              r.certificateSerialCode!,
              style: const TextStyle(color: InfinoxColors.goldCta, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 16),
            ElevatedButton(
              onPressed: () => context.push('/verify/${r.certificateSerialCode}'),
              child: Text(s.verifyTitle),
            ),
          ],
          const SizedBox(height: 12),
          OutlinedButton(
            onPressed: () => context.pop(),
            child: Text(s.back),
          ),
        ],
      ),
    );
  }
}
