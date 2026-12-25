import 'package:dio/dio.dart';

class InvalidParam {
  const InvalidParam({required this.name, required this.reason});

  final String name;
  final String reason;

  factory InvalidParam.fromJson(Map<String, dynamic> json) {
    return InvalidParam(
      name: json['name']?.toString() ?? 'field',
      reason: json['reason']?.toString() ?? '',
    );
  }
}

/// Structured RFC 7807 Problem Details exception returned by NestJS /api/v1.
class ProblemDetailsException implements Exception {
  const ProblemDetailsException({
    required this.status,
    required this.title,
    required this.detail,
    this.code,
    this.requestId,
    this.retryAfterSeconds,
    this.invalidParams = const [],
  });

  final int status;
  final String title;
  final String detail;
  final String? code;
  final String? requestId;
  final int? retryAfterSeconds;
  final List<InvalidParam> invalidParams;

  bool get isRateLimited => status == 429;
  bool get isUnauthorized => status == 401;
  bool get isForbidden => status == 403;
  bool get isConflict => status == 409;

  factory ProblemDetailsException.fromDioException(DioException err) {
    final response = err.response;
    final status = response?.statusCode ?? 0;
    final retryHeader = response?.headers.value('retry-after');
    final retrySeconds = retryHeader != null ? int.tryParse(retryHeader) : null;

    final data = response?.data;
    if (data is Map<String, dynamic>) {
      final rawParams = data['invalidParams'];
      final params = rawParams is List
          ? rawParams
              .whereType<Map<String, dynamic>>()
              .map(InvalidParam.fromJson)
              .toList()
          : const <InvalidParam>[];

      return ProblemDetailsException(
        status: (data['status'] is int) ? data['status'] as int : status,
        title: data['title']?.toString() ?? _defaultTitleForStatus(status),
        detail: data['detail']?.toString() ??
            data['message']?.toString() ??
            _defaultDetailForDioType(err.type),
        code: data['code']?.toString(),
        requestId: data['requestId']?.toString(),
        retryAfterSeconds: retrySeconds,
        invalidParams: params,
      );
    }

    return ProblemDetailsException(
      status: status,
      title: _defaultTitleForStatus(status),
      detail: _defaultDetailForDioType(err.type),
      retryAfterSeconds: retrySeconds,
    );
  }

  static String _defaultTitleForStatus(int status) {
    if (status == 429) return 'Too Many Requests';
    if (status == 401) return 'Unauthorized';
    if (status == 403) return 'Access Denied';
    if (status == 404) return 'Not Found';
    if (status == 409) return 'Conflict';
    if (status >= 500) return 'Server Error';
    return 'Request Error';
  }

  static String _defaultDetailForDioType(DioExceptionType type) {
    switch (type) {
      case DioExceptionType.connectionTimeout:
      case DioExceptionType.receiveTimeout:
      case DioExceptionType.sendTimeout:
        return 'Connection timed out. Please retry.';
      case DioExceptionType.connectionError:
        return 'Network unavailable. Check your internet connection.';
      default:
        return 'Unable to complete the request right now.';
    }
  }

  @override
  String toString() => 'ProblemDetailsException($status, $code): $detail';
}
