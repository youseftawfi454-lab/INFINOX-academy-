class QuizOptionModel {
  const QuizOptionModel({
    required this.id,
    required this.labelAr,
    required this.labelEn,
  });

  final String id;
  final String labelAr;
  final String labelEn;

  factory QuizOptionModel.fromJson(Map<String, dynamic> json) {
    return QuizOptionModel(
      id: json['id']?.toString() ?? '',
      labelAr: json['labelAr']?.toString() ?? '',
      labelEn: json['labelEn']?.toString() ?? '',
    );
  }
}

class QuizQuestionModel {
  const QuizQuestionModel({
    required this.id,
    required this.questionType,
    required this.promptAr,
    required this.promptEn,
    required this.options,
  });

  final String id;
  final String questionType;
  final String promptAr;
  final String promptEn;
  final List<QuizOptionModel> options;

  factory QuizQuestionModel.fromJson(Map<String, dynamic> json) {
    final raw = json['options'];
    return QuizQuestionModel(
      id: json['id']?.toString() ?? '',
      questionType: json['questionType']?.toString() ?? 'SINGLE_CHOICE',
      promptAr: json['promptAr']?.toString() ?? '',
      promptEn: json['promptEn']?.toString() ?? '',
      options: raw is List
          ? raw.whereType<Map<String, dynamic>>().map(QuizOptionModel.fromJson).toList()
          : const [],
    );
  }
}

class QuizAttemptStartModel {
  const QuizAttemptStartModel({
    required this.attemptId,
    required this.deadlineAt,
    required this.passScorePercent,
    required this.questions,
  });

  final String attemptId;
  final DateTime deadlineAt;
  final int passScorePercent;
  final List<QuizQuestionModel> questions;

  factory QuizAttemptStartModel.fromJson(Map<String, dynamic> json) {
    final raw = json['questions'];
    return QuizAttemptStartModel(
      attemptId: json['attemptId']?.toString() ?? '',
      deadlineAt: DateTime.tryParse(json['deadlineAt']?.toString() ?? '') ??
          DateTime.now().add(const Duration(minutes: 15)),
      passScorePercent: (json['passScorePercent'] as num?)?.toInt() ?? 70,
      questions: raw is List
          ? raw.whereType<Map<String, dynamic>>().map(QuizQuestionModel.fromJson).toList()
          : const [],
    );
  }
}

class QuizResultModel {
  const QuizResultModel({
    required this.scorePercent,
    required this.passed,
    this.certificateSerialCode,
  });

  final double scorePercent;
  final bool passed;
  final String? certificateSerialCode;

  factory QuizResultModel.fromJson(Map<String, dynamic> json) {
    final cert = json['certificate'] as Map<String, dynamic>?;
    return QuizResultModel(
      scorePercent: (json['scorePercent'] as num?)?.toDouble() ?? 0.0,
      passed: json['passed'] == true,
      certificateSerialCode: cert?['serialCode']?.toString(),
    );
  }
}
