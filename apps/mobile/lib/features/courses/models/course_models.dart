class CourseLevelModel {
  const CourseLevelModel({
    required this.id,
    required this.code,
    required this.titleAr,
    required this.titleEn,
  });

  final String id;
  final String code;
  final String titleAr;
  final String titleEn;

  factory CourseLevelModel.fromJson(Map<String, dynamic> json) {
    return CourseLevelModel(
      id: json['id']?.toString() ?? '',
      code: json['code']?.toString() ?? '01',
      titleAr: json['titleAr']?.toString() ?? '',
      titleEn: json['titleEn']?.toString() ?? '',
    );
  }
}

class CourseItemModel {
  const CourseItemModel({
    required this.id,
    required this.slug,
    required this.titleAr,
    required this.titleEn,
    required this.summaryAr,
    required this.summaryEn,
    required this.levelCode,
    required this.requiredTier,
    this.estimatedMinutes = 60,
    this.instructorName = '',
  });

  final String id;
  final String slug;
  final String titleAr;
  final String titleEn;
  final String summaryAr;
  final String summaryEn;
  final String levelCode;
  final String requiredTier;
  final int estimatedMinutes;
  final String instructorName;

  factory CourseItemModel.fromJson(Map<String, dynamic> json) {
    final level = json['level'] as Map<String, dynamic>?;
    final instructor = json['instructor'] as Map<String, dynamic>?;
    final instUser = instructor?['user'] as Map<String, dynamic>?;

    return CourseItemModel(
      id: json['id']?.toString() ?? '',
      slug: json['slug']?.toString() ?? '',
      titleAr: json['titleAr']?.toString() ?? '',
      titleEn: json['titleEn']?.toString() ?? '',
      summaryAr: json['summaryAr']?.toString() ?? '',
      summaryEn: json['summaryEn']?.toString() ?? '',
      levelCode: level?['code']?.toString() ?? '01',
      requiredTier: json['requiredTier']?.toString() ?? 'ACADEMY_FREE',
      estimatedMinutes: (json['estimatedMinutes'] as num?)?.toInt() ?? 60,
      instructorName: instUser?['fullName']?.toString() ?? '',
    );
  }
}

class LessonModel {
  const LessonModel({
    required this.id,
    required this.titleAr,
    required this.titleEn,
    required this.lessonType,
    this.hasProtectedVideo = false,
    this.completed = false,
    this.durationSeconds = 0,
  });

  final String id;
  final String titleAr;
  final String titleEn;
  final String lessonType;
  final bool hasProtectedVideo;
  final bool completed;
  final int durationSeconds;

  factory LessonModel.fromJson(Map<String, dynamic> json) {
    return LessonModel(
      id: json['id']?.toString() ?? '',
      titleAr: json['titleAr']?.toString() ?? '',
      titleEn: json['titleEn']?.toString() ?? '',
      lessonType: json['lessonType']?.toString() ?? 'ARTICLE',
      hasProtectedVideo: json['hasProtectedVideo'] == true,
      completed: json['completed'] == true,
      durationSeconds: (json['durationSeconds'] as num?)?.toInt() ?? 0,
    );
  }
}

class ModuleModel {
  const ModuleModel({
    required this.id,
    required this.sortOrder,
    required this.titleAr,
    required this.titleEn,
    required this.lessons,
  });

  final String id;
  final int sortOrder;
  final String titleAr;
  final String titleEn;
  final List<LessonModel> lessons;

  factory ModuleModel.fromJson(Map<String, dynamic> json) {
    final rawLessons = json['lessons'];
    return ModuleModel(
      id: json['id']?.toString() ?? '',
      sortOrder: (json['sortOrder'] as num?)?.toInt() ?? 1,
      titleAr: json['titleAr']?.toString() ?? '',
      titleEn: json['titleEn']?.toString() ?? '',
      lessons: rawLessons is List
          ? rawLessons
              .whereType<Map<String, dynamic>>()
              .map(LessonModel.fromJson)
              .toList()
          : const [],
    );
  }
}

class QuizRefModel {
  const QuizRefModel({
    required this.id,
    required this.titleAr,
    required this.titleEn,
    required this.durationMinutes,
    required this.passScorePercent,
  });

  final String id;
  final String titleAr;
  final String titleEn;
  final int durationMinutes;
  final int passScorePercent;

  factory QuizRefModel.fromJson(Map<String, dynamic> json) {
    return QuizRefModel(
      id: json['id']?.toString() ?? '',
      titleAr: json['titleAr']?.toString() ?? '',
      titleEn: json['titleEn']?.toString() ?? '',
      durationMinutes: (json['durationMinutes'] as num?)?.toInt() ?? 20,
      passScorePercent: (json['passScorePercent'] as num?)?.toInt() ?? 70,
    );
  }
}

class CourseDetailModel {
  const CourseDetailModel({
    required this.id,
    required this.slug,
    required this.titleAr,
    required this.titleEn,
    required this.descriptionAr,
    required this.descriptionEn,
    required this.requiredTier,
    required this.isEnrolled,
    required this.progressPercent,
    required this.modules,
    required this.quizzes,
  });

  final String id;
  final String slug;
  final String titleAr;
  final String titleEn;
  final String descriptionAr;
  final String descriptionEn;
  final String requiredTier;
  final bool isEnrolled;
  final double progressPercent;
  final List<ModuleModel> modules;
  final List<QuizRefModel> quizzes;

  factory CourseDetailModel.fromJson(Map<String, dynamic> json) {
    final rawMods = json['modules'];
    final rawQuizzes = json['quizzes'];
    return CourseDetailModel(
      id: json['id']?.toString() ?? '',
      slug: json['slug']?.toString() ?? '',
      titleAr: json['titleAr']?.toString() ?? '',
      titleEn: json['titleEn']?.toString() ?? '',
      descriptionAr: json['descriptionAr']?.toString() ?? '',
      descriptionEn: json['descriptionEn']?.toString() ?? '',
      requiredTier: json['requiredTier']?.toString() ?? 'ACADEMY_FREE',
      isEnrolled: json['isEnrolled'] == true,
      progressPercent: (json['progressPercent'] as num?)?.toDouble() ?? 0.0,
      modules: rawMods is List
          ? rawMods
              .whereType<Map<String, dynamic>>()
              .map(ModuleModel.fromJson)
              .toList()
          : const [],
      quizzes: rawQuizzes is List
          ? rawQuizzes
              .whereType<Map<String, dynamic>>()
              .map(QuizRefModel.fromJson)
              .toList()
          : const [],
    );
  }
}

class LessonNoteModel {
  const LessonNoteModel({
    required this.id,
    required this.lessonId,
    required this.body,
    required this.timestampSeconds,
    required this.createdAt,
  });

  final String id;
  final String lessonId;
  final String body;
  final int timestampSeconds;
  final String createdAt;

  factory LessonNoteModel.fromJson(Map<String, dynamic> json) {
    return LessonNoteModel(
      id: json['id']?.toString() ?? '',
      lessonId: json['lessonId']?.toString() ?? '',
      body: json['body']?.toString() ?? '',
      timestampSeconds: (json['timestampSeconds'] as num?)?.toInt() ?? 0,
      createdAt: json['createdAt']?.toString() ?? '',
    );
  }
}
