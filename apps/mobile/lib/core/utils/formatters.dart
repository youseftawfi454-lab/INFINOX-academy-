import 'package:intl/intl.dart';
import 'package:url_launcher/url_launcher.dart';

class InfinoxFormatters {
  const InfinoxFormatters._();

  static String formatClock(Duration duration) {
    final total = duration.inSeconds.clamp(0, 86400 * 10);
    final hrs = total ~/ 3600;
    final mins = (total % 3600) ~/ 60;
    final secs = total % 60;
    final mm = mins.toString().padLeft(2, '0');
    final ss = secs.toString().padLeft(2, '0');
    if (hrs > 0) {
      return '${hrs.toString().padLeft(2, '0')}:$mm:$ss';
    }
    return '$mm:$ss';
  }

  static String formatDateShort(String iso, {required bool isAr}) {
    final dt = DateTime.tryParse(iso)?.toLocal();
    if (dt == null) return iso;
    return DateFormat('yyyy-MM-dd HH:mm', isAr ? 'ar' : 'en').format(dt);
  }

  static String formatCountdown(DateTime target) {
    final diff = target.difference(DateTime.now());
    if (diff.isNegative) return '00:00:00';
    final d = diff.inDays;
    final h = diff.inHours % 24;
    final m = diff.inMinutes % 60;
    final s = diff.inSeconds % 60;
    if (d > 0) {
      return '${d}d ${h.toString().padLeft(2, '0')}h ${m.toString().padLeft(2, '0')}m';
    }
    return '${h.toString().padLeft(2, '0')}:${m.toString().padLeft(2, '0')}:${s.toString().padLeft(2, '0')}';
  }

  static String maskEmail(String email) {
    final parts = email.split('@');
    if (parts.length != 2 || parts[0].isEmpty) return '***';
    return '${parts[0][0]}***@${parts[1]}';
  }

  static Future<bool> openSecureExternalUrl(String rawUrl) async {
    final uri = Uri.tryParse(rawUrl.trim());
    if (uri == null) return false;
    if (uri.scheme != 'https' && uri.scheme != 'http') return false;
    return launchUrl(uri, mode: LaunchMode.inAppBrowserView);
  }
}
