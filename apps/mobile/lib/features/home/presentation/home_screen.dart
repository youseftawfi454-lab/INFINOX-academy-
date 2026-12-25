import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/localization/app_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/infinox_brand_widgets.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../courses/data/courses_repository.dart';
import '../../courses/models/course_models.dart';
import '../../live_sessions/data/live_repository.dart';
import '../../live_sessions/models/live_models.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  List<CourseItemModel> _courses = const [];
  List<LiveSessionModel> _live = const [];
  bool _loading = true;
  Object? _error;

  static const _licenses = [
    ('FCA / UK', 'INFINOX Capital Ltd', 'FRN 501057'),
    ('SCB / Bahamas', 'INFINOX Capital', 'SIA-F188'),
    ('FSC / Mauritius', 'INFINOX Limited', 'GB20025832'),
    ('VFSC / Vanuatu', 'INFINOX Capital Ltd', '17911'),
  ];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final results = await Future.wait([
        ref.read(coursesRepositoryProvider).listCourses(limit: 4),
        ref.read(liveRepositoryProvider).listSessions().catchError((_) => <LiveSessionModel>[]),
      ]);
      if (!mounted) return;
      setState(() {
        _courses = results[0] as List<CourseItemModel>;
        _live = results[1] as List<LiveSessionModel>;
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
    final auth = ref.watch(authControllerProvider);

    return Scaffold(
      appBar: AppBar(
        title: const InfinoxWordmark(fontSize: 16),
        actions: [
          IconButton(
            onPressed: () => context.push('/notifications'),
            icon: const Icon(Icons.notifications_outlined, size: 22),
          ),
          TextButton(
            onPressed: () => ref.read(localeProvider.notifier).toggleLocale(),
            child: LtrText(s.switchLang, style: const TextStyle(color: InfinoxColors.goldCta, fontWeight: FontWeight.w700)),
          ),
        ],
      ),
      body: RefreshIndicator(
        color: InfinoxColors.goldCta,
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // Hero Banner
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: InfinoxColors.copperCore.withOpacity(0.55)),
                gradient: const RadialGradient(
                  center: Alignment(0.75, -0.5),
                  radius: 1.4,
                  colors: [Color(0x66FF6A00), Color(0x337A2400), Color(0xFF101010)],
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const InfinoxGlowQMark(size: 62),
                      if (auth.user != null) TierChip(tierCode: auth.user!.accountTierCode),
                    ],
                  ),
                  const SizedBox(height: 14),
                  Text(
                    s.tagline,
                    style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w800),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    s.taglineSub,
                    style: const TextStyle(color: InfinoxColors.inkSecondary, fontSize: 12),
                  ),
                  const SizedBox(height: 16),
                  ElevatedButton(
                    onPressed: () => context.go('/courses'),
                    child: Text(s.continueLastLesson),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),

            // Brand Stats Strip
            Row(
              children: const [
                Expanded(child: _StatBox(value: '2009', label: 'EST.')),
                SizedBox(width: 8),
                Expanded(child: _StatBox(value: '900+', label: 'ASSETS')),
                SizedBox(width: 8),
                Expanded(child: _StatBox(value: '01-04', label: 'LEVELS')),
              ],
            ),
            const SizedBox(height: 20),

            if (_error != null) ...[
              ProblemBanner(error: _error!, onRetry: _load),
              const SizedBox(height: 14),
            ],

            // Featured Courses
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(s.featuredCourses, style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w700)),
                TextButton(
                  onPressed: () => context.go('/courses'),
                  child: Text(s.allLevels, style: const TextStyle(color: InfinoxColors.goldCta, fontSize: 12)),
                ),
              ],
            ),
            if (_loading)
              const SkeletonBox(height: 120)
            else
              for (final course in _courses.take(3))
                Card(
                  margin: const EdgeInsets.only(bottom: 10),
                  child: ListTile(
                    leading: Container(
                      width: 40,
                      height: 40,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(10),
                        color: InfinoxColors.copperDeep.withOpacity(0.35),
                      ),
                      child: LtrText(
                        course.levelCode,
                        style: const TextStyle(color: InfinoxColors.goldCta, fontWeight: FontWeight.w800),
                      ),
                    ),
                    title: Text(
                      s.isAr ? course.titleAr : course.titleEn,
                      style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w700),
                    ),
                    subtitle: Text(
                      s.isAr ? course.summaryAr : course.summaryEn,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(color: InfinoxColors.inkMuted, fontSize: 11),
                    ),
                    trailing: const Icon(Icons.chevron_right, color: InfinoxColors.goldCta),
                    onTap: () => context.push('/courses/${course.slug}'),
                  ),
                ),

            if (_live.isNotEmpty) ...[
              const SizedBox(height: 14),
              Text(s.upcomingLive, style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w700)),
              const SizedBox(height: 8),
              Card(
                child: ListTile(
                  leading: const Icon(Icons.sensors, color: InfinoxColors.copperGlow),
                  title: Text(
                    s.isAr ? _live.first.titleAr : _live.first.titleEn,
                    style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w700),
                  ),
                  subtitle: LtrText(
                    '${_live.first.bookedCount}/${_live.first.capacity}',
                    style: const TextStyle(color: InfinoxColors.inkMuted, fontSize: 11),
                  ),
                  onTap: () => context.go('/live-sessions'),
                ),
              ),
            ],

            const SizedBox(height: 20),
            Text(s.aboutTitle, style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w700)),
            const SizedBox(height: 6),
            Text(s.aboutBody, style: const TextStyle(color: InfinoxColors.inkSecondary, fontSize: 12)),
            const SizedBox(height: 16),

            // Four Official Regulatory Licenses
            Text(s.licensesTitle, style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w700)),
            const SizedBox(height: 8),
            GridView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: _licenses.length,
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 2,
                crossAxisSpacing: 8,
                mainAxisSpacing: 8,
                childAspectRatio: 1.9,
              ),
              itemBuilder: (_, idx) {
                final (reg, entity, code) = _licenses[idx];
                return Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: InfinoxColors.surfaceCard,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: InfinoxColors.borderDark),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      LtrText(reg, style: const TextStyle(color: InfinoxColors.copperAmber, fontSize: 10, fontWeight: FontWeight.w700)),
                      const SizedBox(height: 2),
                      LtrText(code, style: const TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700)),
                      Text(entity, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: InfinoxColors.inkMuted, fontSize: 9)),
                    ],
                  ),
                );
              },
            ),
            const SizedBox(height: 16),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: InfinoxColors.canvasDeep,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: InfinoxColors.borderDark),
              ),
              child: Text(
                s.riskWarning,
                style: const TextStyle(color: InfinoxColors.inkMuted, fontSize: 10, height: 1.5),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _StatBox extends StatelessWidget {
  const _StatBox({required this.value, required this.label});
  final String value;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 12),
      decoration: BoxDecoration(
        color: InfinoxColors.surfaceCard,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: InfinoxColors.borderDark),
      ),
      child: Column(
        children: [
          LtrText(value, style: const TextStyle(color: InfinoxColors.goldCta, fontSize: 17, fontWeight: FontWeight.w800)),
          const SizedBox(height: 2),
          LtrText(label, style: const TextStyle(color: InfinoxColors.inkMuted, fontSize: 10)),
        ],
      ),
    );
  }
}
