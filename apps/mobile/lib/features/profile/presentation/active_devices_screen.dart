import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/localization/app_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/infinox_brand_widgets.dart';
import '../../video_player/data/video_repository.dart';
import '../../video_player/models/video_models.dart';

class ActiveDevicesScreen extends ConsumerStatefulWidget {
  const ActiveDevicesScreen({super.key});

  @override
  ConsumerState<ActiveDevicesScreen> createState() => _ActiveDevicesScreenState();
}

class _ActiveDevicesScreenState extends ConsumerState<ActiveDevicesScreen> {
  List<ActiveVideoSession> _sessions = const [];
  bool _loading = true;
  String? _revokingId;
  Object? _error;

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
      final list = await ref.read(videoRepositoryProvider).listActiveSessions();
      if (!mounted) return;
      setState(() {
        _sessions = list;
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

  Future<void> _confirmRevoke(ActiveVideoSession session) async {
    final s = AppStrings.of(context);
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: InfinoxColors.surfaceElevated,
        title: Text(
          s.t('إنهاء جلسة الجهاز؟', 'Revoke Device Session?'),
          style: const TextStyle(color: Colors.white, fontSize: 16),
        ),
        content: Text(
          s.t(
            'سيتم إيقاف بث الفيديو فورًا على هذا الجهاز لتحرير حد الأجهزة المتزامنة.',
            'Video playback on this device will terminate immediately to free your concurrent device slot.',
          ),
          style: const TextStyle(color: InfinoxColors.inkSecondary, fontSize: 13),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: Text(s.cancel),
          ),
          ElevatedButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            style: ElevatedButton.styleFrom(
              minimumSize: const Size(110, 40),
            ),
            child: Text(s.removeDevice),
          ),
        ],
      ),
    );

    if (confirmed != true) return;

    setState(() {
      _revokingId = session.id;
      _error = null;
    });
    try {
      await ref.read(videoRepositoryProvider).revokeSession(session.id);
      if (!mounted) return;
      setState(() {
        _sessions = _sessions.where((item) => item.id != session.id).toList();
        _revokingId = null;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e;
        _revokingId = null;
      });
    }
  }

  IconData _platformIcon(String platform) {
    final upper = platform.toUpperCase();
    if (upper.contains('IOS') || upper.contains('IPHONE') || upper.contains('IPAD')) {
      return Icons.phone_iphone;
    }
    if (upper.contains('ANDROID')) return Icons.phone_android;
    if (upper.contains('WEB')) return Icons.laptop_mac;
    return Icons.devices_other;
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);

    return Scaffold(
      appBar: AppBar(title: Text(s.activeDevicesTitle)),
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
                color: InfinoxColors.copperDeep.withOpacity(0.22),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: InfinoxColors.copperCore.withOpacity(0.5)),
              ),
              child: Row(
                children: [
                  const Icon(Icons.security, color: InfinoxColors.copperAmber, size: 20),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      s.t(
                        'لحماية محتوى الأكاديمية، يُسمح بعدد محدد من جلسات الفيديو المتزامنة. يمكنك إخراج أي جهاز نشط في أي وقت.',
                        'To protect course streams, concurrent video sessions are capped. You can revoke any active session anytime.',
                      ),
                      style: const TextStyle(
                        color: InfinoxColors.inkSecondary,
                        fontSize: 12,
                      ),
                    ),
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
              const SkeletonBox(height: 86),
              const SizedBox(height: 10),
              const SkeletonBox(height: 86),
            ] else if (_sessions.isEmpty) ...[
              EmptyStateView(
                icon: Icons.devices_outlined,
                title: s.t('لا توجد جلسات فيديو نشطة حاليًا', 'No active video sessions'),
                subtitle: s.t(
                  'ستظهر هنا الأجهزة التي تشاهد فيديو محميًا في الوقت الحالي.',
                  'Devices currently streaming protected lessons will appear here.',
                ),
              ),
            ] else ...[
              for (final session in _sessions) ...[
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: InfinoxColors.surfaceCard,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: InfinoxColors.borderDark),
                  ),
                  child: Row(
                    children: [
                      Container(
                        width: 42,
                        height: 42,
                        decoration: BoxDecoration(
                          color: InfinoxColors.surfaceElevated,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: InfinoxColors.borderDark),
                        ),
                        child: Icon(
                          _platformIcon(session.platform),
                          color: InfinoxColors.copperAmber,
                          size: 20,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            LtrText(
                              session.platform,
                              style: const TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.w700,
                                fontSize: 13,
                              ),
                            ),
                            if (session.videoTitle != null &&
                                session.videoTitle!.isNotEmpty) ...[
                              const SizedBox(height: 3),
                              Text(
                                session.videoTitle!,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  color: InfinoxColors.inkSecondary,
                                  fontSize: 12,
                                ),
                              ),
                            ],
                            const SizedBox(height: 4),
                            LtrText(
                              'Last ping: ${InfinoxFormatters.formatDateShort(session.lastHeartbeatAt, isAr: s.isAr)}',
                              style: const TextStyle(
                                color: InfinoxColors.inkMuted,
                                fontSize: 10,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      _revokingId == session.id
                          ? const SizedBox(
                              width: 20,
                              height: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: InfinoxColors.copperGlow,
                              ),
                            )
                          : IconButton(
                              tooltip: s.removeDevice,
                              onPressed: () => _confirmRevoke(session),
                              icon: const Icon(
                                Icons.logout,
                                color: InfinoxColors.copperGlow,
                                size: 20,
                              ),
                            ),
                    ],
                  ),
                ),
                const SizedBox(height: 10),
              ],
            ],
          ],
        ),
      ),
    );
  }
}
