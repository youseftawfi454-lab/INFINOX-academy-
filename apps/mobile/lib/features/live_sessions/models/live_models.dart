enum LiveBookingAction { book, waitlist, cancel, joinLive, watchReplay, none }

class LiveSessionModel {
  const LiveSessionModel({
    required this.id,
    required this.titleAr,
    required this.titleEn,
    required this.descriptionAr,
    required this.descriptionEn,
    required this.startAt,
    required this.capacity,
    required this.bookedCount,
    required this.requiredTier,
    required this.status,
    this.myBookingStatus,
    this.recordingLessonId,
  });

  final String id;
  final String titleAr;
  final String titleEn;
  final String descriptionAr;
  final String descriptionEn;
  final DateTime startAt;
  final int capacity;
  final int bookedCount;
  final String requiredTier;
  final String status;
  final String? myBookingStatus;
  final String? recordingLessonId;

  int get seatsRemaining => (capacity - bookedCount).clamp(0, capacity);
  bool get isFull => seatsRemaining == 0;
  bool get isBooked =>
      myBookingStatus == 'CONFIRMED' || myBookingStatus == 'WAITLISTED';

  /// Pure deterministic state reducer for atomic booking / waitlist / live / replay actions.
  LiveBookingAction resolveAction() {
    if (status == 'LIVE' && myBookingStatus == 'CONFIRMED') {
      return LiveBookingAction.joinLive;
    }
    if (status == 'ENDED' && recordingLessonId != null && recordingLessonId!.isNotEmpty) {
      return LiveBookingAction.watchReplay;
    }
    if (status == 'SCHEDULED') {
      if (isBooked) return LiveBookingAction.cancel;
      return isFull ? LiveBookingAction.waitlist : LiveBookingAction.book;
    }
    return LiveBookingAction.none;
  }

  factory LiveSessionModel.fromJson(Map<String, dynamic> json) {
    return LiveSessionModel(
      id: json['id']?.toString() ?? '',
      titleAr: json['titleAr']?.toString() ?? '',
      titleEn: json['titleEn']?.toString() ?? '',
      descriptionAr: json['descriptionAr']?.toString() ?? '',
      descriptionEn: json['descriptionEn']?.toString() ?? '',
      startAt: DateTime.tryParse(json['startAt']?.toString() ?? '') ?? DateTime.now(),
      capacity: (json['capacity'] as num?)?.toInt() ?? 0,
      bookedCount: (json['bookedCount'] as num?)?.toInt() ?? 0,
      requiredTier: json['requiredTier']?.toString() ?? 'ACADEMY_FREE',
      status: json['status']?.toString() ?? 'SCHEDULED',
      myBookingStatus: json['myBookingStatus']?.toString(),
      recordingLessonId: json['recordingLessonId']?.toString(),
    );
  }
}
