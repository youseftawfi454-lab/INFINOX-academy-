import 'package:flutter_riverpod/flutter_riverpod.dart';

class NotificationItem {
  const NotificationItem({
    required this.id,
    required this.titleAr,
    required this.titleEn,
    required this.bodyAr,
    required this.bodyEn,
    required this.category,
    required this.createdAt,
    this.read = false,
    this.deepLinkRoute,
  });

  final String id;
  final String titleAr;
  final String titleEn;
  final String bodyAr;
  final String bodyEn;
  final String category;
  final DateTime createdAt;
  final bool read;
  final String? deepLinkRoute;

  NotificationItem copyWith({bool? read}) {
    return NotificationItem(
      id: id,
      titleAr: titleAr,
      titleEn: titleEn,
      bodyAr: bodyAr,
      bodyEn: bodyEn,
      category: category,
      createdAt: createdAt,
      read: read ?? this.read,
      deepLinkRoute: deepLinkRoute,
    );
  }
}

/// Vendor-agnostic push notification adapter ready for FCM (Android) and APNs (iOS).
/// No provider keys or credentials are hardcoded inside the mobile client.
abstract class PushNotificationAdapter {
  Future<bool> requestPermission();
  Future<String?> fetchDeviceToken();
  Future<void> unregisterDeviceToken();
  Stream<NotificationItem> get incomingMessages;
}

class UnconfiguredPushNotificationAdapter implements PushNotificationAdapter {
  @override
  Future<bool> requestPermission() async => false;

  @override
  Future<String?> fetchDeviceToken() async => null;

  @override
  Future<void> unregisterDeviceToken() async {}

  @override
  Stream<NotificationItem> get incomingMessages => const Stream.empty();
}

class NotificationsState {
  const NotificationsState({
    this.items = const [],
    this.permissionGranted = false,
    this.pushConfigured = false,
  });

  final List<NotificationItem> items;
  final bool permissionGranted;
  final bool pushConfigured;

  int get unreadCount => items.where((item) => !item.read).length;

  NotificationsState copyWith({
    List<NotificationItem>? items,
    bool? permissionGranted,
    bool? pushConfigured,
  }) {
    return NotificationsState(
      items: items ?? this.items,
      permissionGranted: permissionGranted ?? this.permissionGranted,
      pushConfigured: pushConfigured ?? this.pushConfigured,
    );
  }
}

class NotificationsController extends Notifier<NotificationsState> {
  @override
  NotificationsState build() => const NotificationsState();

  PushNotificationAdapter get _adapter => ref.read(pushNotificationAdapterProvider);

  Future<bool> enablePushNotifications() async {
    final granted = await _adapter.requestPermission();
    final token = granted ? await _adapter.fetchDeviceToken() : null;
    state = state.copyWith(
      permissionGranted: granted,
      pushConfigured: token != null && token.isNotEmpty,
    );
    return granted;
  }

  void receiveNotification(NotificationItem item) {
    state = state.copyWith(items: [item, ...state.items]);
  }

  void markRead(String id) {
    state = state.copyWith(
      items: state.items
          .map((item) => item.id == id ? item.copyWith(read: true) : item)
          .toList(),
    );
  }

  void markAllRead() {
    state = state.copyWith(
      items: state.items.map((item) => item.copyWith(read: true)).toList(),
    );
  }

  void clear() {
    state = state.copyWith(items: const []);
  }
}

final pushNotificationAdapterProvider = Provider<PushNotificationAdapter>((ref) {
  return UnconfiguredPushNotificationAdapter();
});

final notificationsControllerProvider =
    NotifierProvider<NotificationsController, NotificationsState>(
  NotificationsController.new,
);
