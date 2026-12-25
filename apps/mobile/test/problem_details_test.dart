import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:infinox_academy_mobile/core/network/problem_details.dart';

void main() {
  group('ProblemDetailsException', () {
    test('parses RFC 7807 payload with invalidParams and requestId', () {
      final req = RequestOptions(path: '/api/v1/auth/register');
      final response = Response<Map<String, dynamic>>(
        requestOptions: req,
        statusCode: 422,
        data: {
          'status': 422,
          'title': 'Validation Failed',
          'detail': 'One or more fields are invalid.',
          'code': 'VALIDATION_ERROR',
          'requestId': 'req-abc-123456',
          'invalidParams': [
            {'name': 'email', 'reason': 'Must be a valid email address'},
            {'name': 'password', 'reason': 'Minimum 10 characters required'},
          ],
        },
      );

      final parsed = ProblemDetailsException.fromDioException(
        DioException(
          requestOptions: req,
          response: response,
          type: DioExceptionType.badResponse,
        ),
      );

      expect(parsed.status, 422);
      expect(parsed.title, 'Validation Failed');
      expect(parsed.detail, 'One or more fields are invalid.');
      expect(parsed.code, 'VALIDATION_ERROR');
      expect(parsed.requestId, 'req-abc-123456');
      expect(parsed.invalidParams.length, 2);
      expect(parsed.invalidParams.first.name, 'email');
    });

    test('parses HTTP 429 rate limit with Retry-After header', () {
      final req = RequestOptions(path: '/api/v1/certificates/verify/INFX-1');
      final headers = Headers.fromMap({
        'retry-after': ['45'],
      });
      final response = Response<Map<String, dynamic>>(
        requestOptions: req,
        statusCode: 429,
        headers: headers,
        data: {
          'status': 429,
          'title': 'Too Many Requests',
          'detail': 'Rate limit exceeded for certificate lookup.',
          'code': 'RATE_LIMIT_EXCEEDED',
        },
      );

      final parsed = ProblemDetailsException.fromDioException(
        DioException(
          requestOptions: req,
          response: response,
          type: DioExceptionType.badResponse,
        ),
      );

      expect(parsed.isRateLimited, isTrue);
      expect(parsed.retryAfterSeconds, 45);
      expect(parsed.code, 'RATE_LIMIT_EXCEEDED');
    });

    test('provides safe defaults on network timeout', () {
      final req = RequestOptions(path: '/api/v1/courses');
      final parsed = ProblemDetailsException.fromDioException(
        DioException(
          requestOptions: req,
          type: DioExceptionType.connectionTimeout,
        ),
      );

      expect(parsed.status, 0);
      expect(parsed.title, 'Request Error');
      expect(parsed.detail.toLowerCase(), contains('timed out'));
    });
  });
}
