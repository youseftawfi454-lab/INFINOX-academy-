import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/localization/app_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/infinox_brand_widgets.dart';
import '../data/courses_repository.dart';
import '../models/course_models.dart';

class CoursesListScreen extends ConsumerStatefulWidget {
  const CoursesListScreen({super.key});

  @override
  ConsumerState<CoursesListScreen> createState() => _CoursesListScreenState();
}

class _CoursesListScreenState extends ConsumerState<CoursesListScreen> {
  final _searchCtrl = TextEditingController();
  List<CourseLevelModel> _levels = const [];
  List<CourseItemModel> _courses = const [];
  String? _selectedLevel;
  bool _loading = true;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final repo = ref.read(coursesRepositoryProvider);
      final levels = await repo.listLevels().catchError((_) => <CourseLevelModel>[]);
      final courses = await repo.listCourses(
        search: _searchCtrl.text,
        levelCode: _selectedLevel,
      );
      if (!mounted) return;
      setState(() {
        _levels = levels;
        _courses = courses;
        _loading = false;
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

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(s.navCourses)),
      body: RefreshIndicator(
        color: InfinoxColors.goldCta,
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            TextField(
              controller: _searchCtrl,
              onSubmitted: (_) => _load(),
              decoration: InputDecoration(
                hintText: s.search,
                prefixIcon: const Icon(Icons.search, size: 19),
                suffixIcon: IconButton(
                  onPressed: _load,
                  icon: const Icon(Icons.arrow_forward, size: 18),
                ),
              ),
            ),
            const SizedBox(height: 12),
            SizedBox(
              height: 36,
              child: ListView(
                scrollDirection: Axis.horizontal,
                children: [
                  _LevelChip(
                    label: s.allLevels,
                    selected: _selectedLevel == null,
                    onTap: () {
                      setState(() => _selectedLevel = null);
                      _load();
                    },
                  ),
                  for (final lvl in _levels)
                    _LevelChip(
                      label: '${lvl.code} ${s.isAr ? lvl.titleAr : lvl.titleEn}',
                      selected: _selectedLevel == lvl.code,
                      onTap: () {
                        setState(() => _selectedLevel = lvl.code);
                        _load();
                      },
                    ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            if (_error != null) ProblemBanner(error: _error!, onRetry: _load),
            if (_loading) ...const [
              SkeletonBox(height: 118),
              SizedBox(height: 12),
              SkeletonBox(height: 118),
              SizedBox(height: 12),
              SkeletonBox(height: 118),
            ] else if (_courses.isEmpty && _error == null)
              EmptyStateView(icon: Icons.school_outlined, title: s.emptyCourses)
            else
              for (final course in _courses)
                Card(
                  margin: const EdgeInsets.only(bottom: 12),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(14),
                    onTap: () => context.push('/courses/${course.slug}'),
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              LtrText(
                                course.levelCode,
                                style: const TextStyle(
                                  color: InfinoxColors.copperAmber,
                                  fontWeight: FontWeight.w800,
                                  fontSize: 13,
                                ),
                              ),
                              TierChip(tierCode: course.requiredTier),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Text(
                            s.isAr ? course.titleAr : course.titleEn,
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 15,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(height: 5),
                          Text(
                            s.isAr ? course.summaryAr : course.summaryEn,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(color: InfinoxColors.inkSecondary, fontSize: 12),
                          ),
                          const SizedBox(height: 10),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                course.instructorName,
                                style: const TextStyle(color: InfinoxColors.inkMuted, fontSize: 11),
                              ),
                              LtrText(
                                '${course.estimatedMinutes} min',
                                style: const TextStyle(color: InfinoxColors.goldCta, fontSize: 11, fontWeight: FontWeight.w600),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
          ],
        ),
      ),
    );
  }
}

class _LevelChip extends StatelessWidget {
  const _LevelChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsetsDirectional.only(end: 8),
      child: ChoiceChip(
        label: Text(label, style: const TextStyle(fontSize: 11)),
        selected: selected,
        selectedColor: InfinoxColors.goldCta,
        labelStyle: TextStyle(
          color: selected ? Colors.black : InfinoxColors.inkSecondary,
          fontWeight: FontWeight.w600,
        ),
        backgroundColor: InfinoxColors.surfaceCard,
        side: BorderSide(
          color: selected ? InfinoxColors.goldCta : InfinoxColors.borderDark,
        ),
        onSelected: (_) => onTap(),
      ),
    );
  }
}
