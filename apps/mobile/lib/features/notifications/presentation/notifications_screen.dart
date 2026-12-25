import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/localization/app_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/infinox_brand_widgets.dart';
import '../data/push_notification_adapter.dart';

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});

  IconData _iconForCategory(String category) {
    switch (category.toUpperCase()) {
      case 'LIVE':
        return Icons.sensors;
      case 'CERTIFICATE':
        return Icons.workspace_premium_outlined;
      case 'SECURITY':
        return Icons.shield_outlined;
      case 'FXBO':
        return Icons.sync_alt;
      default:
        return Icons.notifications_outlined;
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = AppStrings.of(context);
    final state = ref.watch(notificationsControllerProvider);
    final notifier = ref.read(notificationsControllerProvider.notifier);

    return Scaffold(
      appBar: AppBar(
        title: Text(s.notificationsTitle),
        actions: [
          if (state.unreadCount > 0)
            TextButton(
              onPressed: notifier.markAllRead,
              style: TextButton.styleFrom(foregroundColor: InfinoxColors.goldCta),
              child: Text(s.t('قراءة الكل', 'Mark All Read')),
            ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: InfinoxColors.surfaceCard,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: InfinoxColors.borderDark),
            ),
            child: Row(
              children: [
                Icon(
                  state.pushConfigured
                      ? Icons.notifications_active
                      : Icons.notifications_paused_outlined,
                  color: state.pushConfigured
                      ? InfinoxColors.success
                      : InfinoxColors.copperAmber,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        state.pushConfigured
                            ? s.t('الإشعارات الفورية مفعّلة', 'Push Notifications Active')
                            : s.t('جاهز للربط مع FCM / APNs',
                                'Ready for FCM / APNs Integration'),
                        style: const TextStyle(
                          color: Colors.white,
                          fontWeight: FontWeight.w700,
                          fontSize: 13,
                        ),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        s.t(
                          'تصل تنبيهات الجلسات المباشرة والشهادات والأمان عبر المحوّل الآمن دون تخزين أي مفاتيح داخل التطبيق.',
                          'Live session, certificate, and security alerts route through the push adapter with zero hardcoded keys.',
                        ),
                        style: const TextStyle(
                          color: InfinoxColors.inkSecondary,
                          fontSize: 11,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          if (state.items.isEmpty) ...[
            EmptyStateView(
              icon: Icons.notifications_none,
              title: s.noNotifications,
              subtitle: s.t(
                'ستظهر هنا تنبيهات مواعيد البث المباشر وإصدار الشهادات وتنبيهات أمان الحساب.',
                'Upcoming live reminders, newly issued certificates, and security alerts will appear here.',
              ),
            ),
          ] else ...[
            for (final item in state.items) ...[
              InkWell(
                borderRadius: BorderRadius.circular(14),
                onTap: () {
                  notifier.markRead(item.id);
                  final route = item.deepLinkRoute;
                  if (route != null && route.isNotEmpty) {
                    context.push(route);
                  }
                },
                child: Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: item.read
                        ? InfinoxColors.surfaceCard
                        : InfinoxColors.surfaceElevated,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(
                      color: item.read
                          ? InfinoxColors.borderDark
                          : InfinoxColors.copperGlow.withOpacity(0.55),
                    ),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        width: 38,
                        height: 38,
                        decoration: BoxDecoration(
                          color: InfinoxColors.copperDeep.withOpacity(0.32),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Icon(
                          _iconForCategory(item.category),
                          color: InfinoxColors.copperAmber,
                          size: 20,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    s.isAr ? item.titleAr : item.titleEn,
                                    style: const TextStyle(
                                      color: Colors.white,
                                      fontWeight: FontWeight.w700,
                                      fontSize: 13,
                                    ),
                                  ),
                                ),
                                if (!item.read)
                                  Container(
                                    width: 8,
                                    height: 8,
                                    decoration: const BoxDecoration(
                                      color: InfinoxColors.goldCta,
                                      shape: BoxShape.circle,
                                    ),
                                  ),
                              ],
                            ),
                            const SizedBox(height: 4),
                            Text(
                              s.isAr ? item.bodyAr : item.bodyEn,
                              style: const TextStyle(
                                color: InfinoxColors.inkSecondary,
                                fontSize: 12,
                              ),
                            ),
                            const SizedBox(height: 6),
                            LtrText(
                              InfinoxFormatters.formatDateShort(
                                item.createdAt.toIso8601String(),
                                isAr: s.isAr,
                              ),
                              style: const TextStyle(
                                color: InfinoxColors.inkMuted,
                                fontSize: 10,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 10),
            ],
          ],
        ],
      ),
    );
  }
}
