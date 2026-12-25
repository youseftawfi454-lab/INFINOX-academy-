import 'package:flutter_test/flutter_test.dart';
import 'package:infinox_academy_mobile/features/live_sessions/models/live_models.dart';

void main() {
  LiveSessionModel buildSession({
    required String status,
    int capacity = 50,
    int bookedCount = 20,
    String? myBookingStatus,
    String? recordingLessonId,
  }) {
    return LiveSessionModel(
      id: 'sess-1',
      titleAr: 'تحليل الأسواق الأسبوعي',
      titleEn: 'Weekly Market Analysis',
      descriptionAr: 'جلسة تفاعلية',
      descriptionEn: 'Interactive session',
      startAt: DateTime(2026, 12, 30, 18, 0),
      capacity: capacity,
      bookedCount: bookedCount,
      requiredTier: 'ACADEMY_FREE',
      status: status,
      myBookingStatus: myBookingStatus,
      recordingLessonId: recordingLessonId,
    );
  }

  group('LiveSessionModel.resolveAction', () {
    test('returns book when scheduled and seats remain', () {
      final session = buildSession(status: 'SCHEDULED', capacity: 50, bookedCount: 49);
      expect(session.seatsRemaining, 1);
      expect(session.isFull, isFalse);
      expect(session.resolveAction(), LiveBookingAction.book);
    });

    test('returns waitlist when scheduled and full', () {
      final session = buildSession(status: 'SCHEDULED', capacity: 50, bookedCount: 50);
      expect(session.seatsRemaining, 0);
      expect(session.isFull, isTrue);
      expect(session.resolveAction(), LiveBookingAction.waitlist);
    });

    test('returns cancel when user already confirmed or waitlisted on scheduled session', () {
      expect(
        buildSession(status: 'SCHEDULED', myBookingStatus: 'CONFIRMED').resolveAction(),
        LiveBookingAction.cancel,
      );
      expect(
        buildSession(status: 'SCHEDULED', myBookingStatus: 'WAITLISTED').resolveAction(),
        LiveBookingAction.cancel,
      );
    });

    test('returns joinLive when session is LIVE and booking is CONFIRMED', () {
      final confirmed = buildSession(status: 'LIVE', myBookingStatus: 'CONFIRMED');
      final waitlisted = buildSession(status: 'LIVE', myBookingStatus: 'WAITLISTED');
      expect(confirmed.resolveAction(), LiveBookingAction.joinLive);
      expect(waitlisted.resolveAction(), LiveBookingAction.none);
    });

    test('returns watchReplay when ENDED with protected recordingLessonId', () {
      final withReplay = buildSession(status: 'ENDED', recordingLessonId: 'lesson-99');
      final withoutReplay = buildSession(status: 'ENDED');
      expect(withReplay.resolveAction(), LiveBookingAction.watchReplay);
      expect(withoutReplay.resolveAction(), LiveBookingAction.none);
    });
  });
}
