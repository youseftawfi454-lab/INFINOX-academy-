import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../models/quiz_models.dart';

class QuizRepository {
  QuizRepository(this._api);

  final ApiClient _api;

  Future<QuizAttemptStartModel> startQuiz(String quizId) async {
    final data = await _api.post<Map<String, dynamic>>('/quizzes/$quizId/start');
    return QuizAttemptStartModel.fromJson(data);
  }

  Future<QuizResultModel> submitAttempt({
    required String attemptId,
    required Map<String, List<String>> answers,
  }) async {
    final payload = answers.entries
        .map((e) => {'questionId': e.key, 'selectedOptionIds': e.value})
        .toList();
    final data = await _api.post<Map<String, dynamic>>(
      '/quizzes/attempts/$attemptId/submit',
      data: {'answers': payload},
    );
    return QuizResultModel.fromJson(data);
  }
}

final quizRepositoryProvider = Provider<QuizRepository>((ref) {
  return QuizRepository(ref.watch(apiClientProvider));
});
