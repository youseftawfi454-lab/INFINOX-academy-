import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/localization/app_localizations.dart';
import '../../../core/network/problem_details.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/infinox_brand_widgets.dart';
import '../data/live_repository.dart';
import '../models/live_models.dart';

class LiveSessionsScreen extends ConsumerStatefulWidget {
  const LiveSessionsScreen({super.key, this.focusSessionId});

  final String? focusSessionId;

  @override
  ConsumerState<LiveSessionsScreen> createState() => _LiveSessionsScreenState();
}

class _LiveSessionsScreenState extends ConsumerState<LiveSessionsScreen>
    with SingleTickerProviderStateMixin {
  late final TabController _tabs;
  List<LiveSessionModel> _sessions = const [];
  bool _loading = true;
  String? _busyId;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _tabs = TabController(length: 3, vsync: this);
    _load();
  }

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list = await ref.read(liveRepositoryProvider).listSessions();
      if (mounted) {
        setState(() {
          _sessions = list;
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

  Future<void> _book(LiveSessionModel session) async {
    setState(() {
      _busyId = session.id;
      _error = null;
    });
    try {
      await ref.read(liveRepositoryProvider).bookSeat(session.id);
      await _load();
    } on ProblemDetailsException catch (err) {
      if (mounted) setState(() => _error = err);
      await _load();
    } finally {
      if (mounted) setState(() => _busyId = null);
    }
  }

  Future<void> _cancel(LiveSessionModel session) async {
    setState(() {
      _busyId = session.id;
      _error = null;
    });
    try {
      await ref.read(liveRepositoryProvider).cancelBooking(session.id);
      await _load();
    } catch (err) {
      if (mounted) setState(() => _error = err);
    } finally {
      if (mounted) setState(() => _busyId = null);
    }
  }

  Future<void> _join(LiveSessionModel session) async {
    setState(() {
      _busyId = session.id;
      _error = null;
    });
    try {
      final url = await ref.read(liveRepositoryProvider).getJoinUrl(session.id);
      if (url.isNotEmpty) {
        await InfinoxFormatters.openSecureExternalUrl(url);
      }
    } catch (err) {
      if (mounted) setState(() => _error = err);
    } finally {
      if (mounted) setState(() => _busyId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final upcoming = _sessions.where((e) => e.status == 'SCHEDULED').toList();
    final liveNow = _sessions.where((e) => e.status == 'LIVE').toList();
    final ended = _sessions.where((e) => e.status == 'ENDED').toList();

    return Scaffold(
      appBar: AppBar(
        title: Text(s.navLive),
        bottom: TabBar(
          controller: _tabs,
          indicatorColor: InfinoxColors.goldCta,
          labelColor: InfinoxColors.goldCta,
          unselectedLabelColor: InfinoxColors.inkMuted,
          tabs: [
            Tab(text: s.tabUpcoming),
            Tab(text: s.tabLiveNow),
            Tab(text: s.tabEnded),
          ],
        ),
      ),
      body: _loading
          ? ListView(
              padding: const EdgeInsets.all(16),
              children: const [SkeletonBox(height: 130), SizedBox(height: 10), SkeletonBox(height: 130)],
            )
          : TabBarView(
              controller: _tabs,
              children: [
                _buildList(s, upcoming),
                _buildList(s, liveNow),
                _buildList(s, ended),
              ],
            ),
    );
  }

  Widget _buildList(AppStrings s, List<LiveSessionModel> list) {
    return RefreshIndicator(
      color: InfinoxColors.goldCta,
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (_error != null) ...[
            ProblemBanner(error: _error!, onRetry: _load),
            const SizedBox(height: 12),
          ],
          if (list.isEmpty)
            EmptyStateView(icon: Icons.sensors_off, title: s.t('لا توجد جلسات في هذا القسم.', 'No sessions in this tab.'))
          else
            for (final item in list) _buildCard(s, item),
        ],
      ),
    );
  }

  Widget _buildCard(AppStrings s, LiveSessionModel item) {
    final action = item.resolveAction();
    final isBusy = _busyId == item.id;
    final highlighted = widget.focusSessionId == item.id;

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: BorderSide(
          color: highlighted ? InfinoxColors.goldCta : InfinoxColors.borderDark,
          width: highlighted ? 1.5 : 1,
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                TierChip(tierCode: item.requiredTier),
                LtrText(
                  '${item.seatsRemaining} / ${item.capacity}',
                  style: const TextStyle(color: InfinoxColors.goldCta, fontSize: 12, fontWeight: FontWeight.w700),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Text(
              s.isAr ? item.titleAr : item.titleEn,
              style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 4),
            Text(
              s.isAr ? item.descriptionAr : item.descriptionEn,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(color: InfinoxColors.inkSecondary, fontSize: 12),
            ),
            const SizedBox(height: 8),
            LtrText(
              InfinoxFormatters.formatCountdown(item.startAt),
              style: const TextStyle(color: InfinoxColors.copperAmber, fontSize: 11, fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 12),
            if (action == LiveBookingAction.book)
              ElevatedButton(onPressed: isBusy ? null : () => _book(item), child: Text(s.bookSeat)),
            if (action == LiveBookingAction.waitlist)
              OutlinedButton(onPressed: isBusy ? null : () => _book(item), child: Text(s.joinWaitlist)),
            if (action == LiveBookingAction.cancel)
              OutlinedButton(
                onPressed: isBusy ? null : () => _cancel(item),
                style: OutlinedButton.styleFrom(side: const BorderSide(color: InfinoxColors.copperGlow)),
                child: Text(s.cancelBooking, style: const TextStyle(color: InfinoxColors.copperAmber)),
              ),
            if (action == LiveBookingAction.joinLive)
              ElevatedButton(onPressed: isBusy ? null : () => _join(item), child: Text(s.joinStream)),
            if (action == LiveBookingAction.watchReplay)
              ElevatedButton(
                onPressed: () => context.push(
                  '/video/${item.recordingLessonId}?title=${Uri.encodeComponent(s.isAr ? item.titleAr : item.titleEn)}',
                ),
                child: Text(s.watchReplay),
              ),
          ],
        ),
      ),
    );
  }
}
