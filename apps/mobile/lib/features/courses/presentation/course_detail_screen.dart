import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/localization/app_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/infinox_brand_widgets.dart';
import '../data/courses_repository.dart';
import '../models/course_models.dart';

class CourseDetailScreen extends ConsumerStatefulWidget {
  const CourseDetailScreen({super.key, required this.slug});

  final String slug;

  @override
  ConsumerState<CourseDetailScreen> createState() => _CourseDetailScreenState();
}

class _CourseDetailScreenState extends ConsumerState<CourseDetailScreen> {
  CourseDetailModel? _course;
  final _noteCtrl = TextEditingController();
  bool _loading = true;
  bool _enrolling = false;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _noteCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final data = await ref.read(coursesRepositoryProvider).getCourseDetail(widget.slug);
      if (mounted) {
        setState(() {
          _course = data;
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

  Future<void> _enroll() async {
    final c = _course;
    if (c == null) return;
    setState(() => _enrolling = true);
    try {
      await ref.read(coursesRepositoryProvider).enroll(c.id);
      await _load();
    } catch (err) {
      if (mounted) setState(() => _error = err);
    } finally {
      if (mounted) setState(() => _enrolling = false);
    }
  }

  Future<void> _markComplete(String lessonId) async {
    try {
      await ref.read(coursesRepositoryProvider).markLessonComplete(lessonId);
      await _load();
    } catch (err) {
      if (mounted) setState(() => _error = err);
    }
  }

  Future<void> _openNotesSheet(LessonModel lesson) async {
    final s = AppStrings.of(context);
    final repo = ref.read(coursesRepositoryProvider);
    List<LessonNoteModel> notes = const [];
    try {
      notes = await repo.listNotes(lesson.id);
    } catch (_) {}

    if (!mounted) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: InfinoxColors.surfaceCard,
      builder: (ctx) {
        return StatefulBuilder(
          builder: (ctx, setSheetState) {
            return Padding(
              padding: EdgeInsets.only(
                left: 16,
                right: 16,
                top: 16,
                bottom: MediaQuery.of(ctx).viewInsets.bottom + 20,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    s.lessonNotes,
                    style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 10),
                  if (notes.isNotEmpty)
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxHeight: 200),
                      child: ListView.builder(
                        shrinkWrap: true,
                        itemCount: notes.length,
                        itemBuilder: (_, idx) {
                          final note = notes[idx];
                          return ListTile(
                            dense: true,
                            contentPadding: EdgeInsets.zero,
                            title: Text(note.body, style: const TextStyle(color: Colors.white, fontSize: 12)),
                            trailing: IconButton(
                              icon: const Icon(Icons.delete_outline, color: InfinoxColors.copperAmber, size: 18),
                              onPressed: () async {
                                await repo.deleteNote(note.id);
                                notes = notes.where((n) => n.id != note.id).toList();
                                setSheetState(() {});
                              },
                            ),
                          );
                        },
                      ),
                    ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _noteCtrl,
                          decoration: InputDecoration(hintText: s.addNoteHint),
                        ),
                      ),
                      const SizedBox(width: 8),
                      IconButton(
                        onPressed: () async {
                          final text = _noteCtrl.text.trim();
                          if (text.isEmpty) return;
                          final created = await repo.addNote(lessonId: lesson.id, body: text);
                          _noteCtrl.clear();
                          notes = [created, ...notes];
                          setSheetState(() {});
                        },
                        icon: const Icon(Icons.send, color: InfinoxColors.goldCta),
                      ),
                    ],
                  ),
                ],
              ),
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final c = _course;

    return Scaffold(
      appBar: AppBar(title: Text(c != null ? (s.isAr ? c.titleAr : c.titleEn) : s.navCourses)),
      body: _loading
          ? ListView(
              padding: const EdgeInsets.all(16),
              children: const [SkeletonBox(height: 140), SizedBox(height: 12), SkeletonBox(height: 220)],
            )
          : _error != null && c == null
              ? Padding(
                  padding: const EdgeInsets.all(16),
                  child: ProblemBanner(error: _error!, onRetry: _load),
                )
              : ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    if (_error != null) ...[
                      ProblemBanner(error: _error!),
                      const SizedBox(height: 12),
                    ],
                    if (c != null) ...[
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              TierChip(tierCode: c.requiredTier),
                              const SizedBox(height: 10),
                              Text(
                                s.isAr ? c.descriptionAr : c.descriptionEn,
                                style: const TextStyle(color: InfinoxColors.inkSecondary, fontSize: 13),
                              ),
                              const SizedBox(height: 14),
                              LinearProgressIndicator(
                                value: (c.progressPercent / 100.0).clamp(0.0, 1.0),
                                backgroundColor: InfinoxColors.borderDark,
                                color: InfinoxColors.goldCta,
                              ),
                              const SizedBox(height: 6),
                              LtrText(
                                '${c.progressPercent.round()}%',
                                style: const TextStyle(color: InfinoxColors.goldCta, fontWeight: FontWeight.w700, fontSize: 12),
                              ),
                              if (!c.isEnrolled) ...[
                                const SizedBox(height: 14),
                                ElevatedButton(
                                  onPressed: _enrolling ? null : _enroll,
                                  child: Text(s.enrollNow),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 14),
                      for (final mod in c.modules)
                        Card(
                          margin: const EdgeInsets.only(bottom: 12),
                          child: ExpansionTile(
                            initiallyExpanded: true,
                            title: Text(
                              '0${mod.sortOrder}  ${s.isAr ? mod.titleAr : mod.titleEn}',
                              style: const TextStyle(color: Colors.white, fontSize: 14, fontWeight: FontWeight.w700),
                            ),
                            children: [
                              for (final lesson in mod.lessons)
                                ListTile(
                                  leading: Icon(
                                    lesson.completed
                                        ? Icons.check_circle
                                        : (lesson.hasProtectedVideo
                                            ? Icons.play_circle_outline
                                            : Icons.article_outlined),
                                    color: lesson.completed
                                        ? InfinoxColors.success
                                        : InfinoxColors.goldCta,
                                  ),
                                  title: Text(
                                    s.isAr ? lesson.titleAr : lesson.titleEn,
                                    style: const TextStyle(color: Colors.white, fontSize: 13),
                                  ),
                                  trailing: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      if (c.isEnrolled)
                                        IconButton(
                                          icon: const Icon(Icons.note_add_outlined, size: 18, color: InfinoxColors.inkSecondary),
                                          onPressed: () => _openNotesSheet(lesson),
                                        ),
                                      if (c.isEnrolled && !lesson.completed)
                                        IconButton(
                                          icon: const Icon(Icons.done, size: 18, color: InfinoxColors.goldCta),
                                          onPressed: () => _markComplete(lesson.id),
                                        ),
                                    ],
                                  ),
                                  onTap: lesson.hasProtectedVideo
                                      ? () => context.push(
                                            '/video/${lesson.id}?title=${Uri.encodeComponent(s.isAr ? lesson.titleAr : lesson.titleEn)}',
                                          )
                                      : null,
                                ),
                            ],
                          ),
                        ),
                      if (c.quizzes.isNotEmpty) ...[
                        const SizedBox(height: 8),
                        for (final q in c.quizzes)
                          Card(
                            margin: const EdgeInsets.only(bottom: 10),
                            child: ListTile(
                              leading: const Icon(Icons.quiz_outlined, color: InfinoxColors.copperAmber),
                              title: Text(
                                s.isAr ? q.titleAr : q.titleEn,
                                style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700),
                              ),
                              subtitle: LtrText(
                                '${q.durationMinutes} min • ${q.passScorePercent}%',
                                style: const TextStyle(color: InfinoxColors.inkMuted, fontSize: 11),
                              ),
                              trailing: ElevatedButton(
                                style: ElevatedButton.styleFrom(
                                  minimumSize: const Size(92, 36),
                                  padding: const EdgeInsets.symmetric(horizontal: 12),
                                ),
                                onPressed: () => context.push('/quizzes/${q.id}'),
                                child: Text(s.startQuiz, style: const TextStyle(fontSize: 12)),
                              ),
                            ),
                          ),
                      ],
                    ],
                  ],
                ),
    );
  }
}
