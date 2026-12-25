import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../models/course_models.dart';

class CoursesRepository {
  CoursesRepository(this._api);

  final ApiClient _api;

  Future<List<CourseLevelModel>> listLevels() async {
    final data = await _api.get<List<dynamic>>('/courses/levels');
    return data
        .whereType<Map<String, dynamic>>()
        .map(CourseLevelModel.fromJson)
        .toList();
  }

  Future<List<CourseItemModel>> listCourses({
    int page = 1,
    int limit = 15,
    String? search,
    String? levelCode,
  }) async {
    final data = await _api.get<Map<String, dynamic>>(
      '/courses',
      queryParameters: {
        'page': page,
        'limit': limit,
        if (search != null && search.trim().isNotEmpty) 'search': search.trim(),
        if (levelCode != null && levelCode.trim().isNotEmpty) 'levelCode': levelCode.trim(),
      },
    );
    final items = data['items'];
    if (items is List) {
      return items
          .whereType<Map<String, dynamic>>()
          .map(CourseItemModel.fromJson)
          .toList();
    }
    return const [];
  }

  Future<CourseDetailModel> getCourseDetail(String slug) async {
    final data = await _api.get<Map<String, dynamic>>('/courses/$slug');
    return CourseDetailModel.fromJson(data);
  }

  Future<void> enroll(String courseId) async {
    await _api.post<Map<String, dynamic>>('/courses/$courseId/enroll');
  }

  Future<void> markLessonComplete(String lessonId) async {
    await _api.post<Map<String, dynamic>>(
      '/courses/lessons/$lessonId/progress',
      data: {
        'watchedSeconds': 1,
        'lastPositionSeconds': 0,
        'completionPercent': 100,
      },
    );
  }

  Future<List<LessonNoteModel>> listNotes(String lessonId) async {
    final data = await _api.get<List<dynamic>>('/courses/lessons/$lessonId/notes');
    return data
        .whereType<Map<String, dynamic>>()
        .map(LessonNoteModel.fromJson)
        .toList();
  }

  Future<LessonNoteModel> addNote({
    required String lessonId,
    required String body,
    int timestampSeconds = 0,
  }) async {
    final data = await _api.post<Map<String, dynamic>>(
      '/courses/lessons/$lessonId/notes',
      data: {'body': body.trim(), 'timestampSeconds': timestampSeconds},
    );
    return LessonNoteModel.fromJson(data);
  }

  Future<void> deleteNote(String noteId) async {
    await _api.delete<Map<String, dynamic>>('/courses/notes/$noteId');
  }
}

final coursesRepositoryProvider = Provider<CoursesRepository>((ref) {
  return CoursesRepository(ref.watch(apiClientProvider));
});
