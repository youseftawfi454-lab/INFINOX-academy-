import 'dart:async';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:dio/dio.dart';
import 'package:dio/io.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../config/app_config.dart';
import 'problem_details.dart';
import 'secure_token_storage.dart';

/// Single-Flight Refresh Lock ensuring concurrent 401 responses trigger
/// strictly one rotating refresh token call and prevent race-condition logouts.
class SingleFlightRefreshLock {
  Future<bool>? _inFlight;

  Future<bool> execute(Future<bool> Function() refreshOperation) {
    final existing = _inFlight;
    if (existing != null) {
      return existing;
    }

    final completer = Completer<bool>();
    _inFlight = completer.future;

    refreshOperation().then(
      (ok) {
        if (!completer.isCompleted) completer.complete(ok);
      },
      onError: (_) {
        if (!completer.isCompleted) completer.complete(false);
      },
    ).whenComplete(() {
      _inFlight = null;
    });

    return completer.future;
  }
}

class ApiClient {
  ApiClient({
    required this.tokenStorage,
    required String baseUrl,
    String? tlsPinSha256,
    void Function()? onSessionExpired,
    Dio? customDio,
    Dio? customRefreshDio,
  })  : _onSessionExpired = onSessionExpired,
        _refreshLock = SingleFlightRefreshLock() {
    final options = BaseOptions(
      baseUrl: baseUrl,
      connectTimeout: const Duration(seconds: 15),
      receiveTimeout: const Duration(seconds: 25),
      sendTimeout: const Duration(seconds: 20),
      headers: const {
        'Content-Type': 'application/json',
        'Accept': 'application/json, application/problem+json',
        // Tells NestJS AuthController to return rotating refresh token in JSON
        'X-Client-Platform': 'flutter',
      },
    );

    dio = customDio ?? Dio(options);
    _refreshDio = customRefreshDio ?? Dio(options);

    if (tlsPinSha256 != null && tlsPinSha256.trim().isNotEmpty) {
      _applyCertificatePin(dio, tlsPinSha256.trim());
      _applyCertificatePin(_refreshDio, tlsPinSha256.trim());
    }

    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await tokenStorage.readAccessToken();
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          handler.next(options);
        },
        onError: (err, handler) async {
          final status = err.response?.statusCode;
          final alreadyRetried = err.requestOptions.extra['__retried'] == true;
          final skipRefresh = err.requestOptions.extra['skipAuthRefresh'] == true;

          if (status == 401 && !alreadyRetried && !skipRefresh) {
            final refreshed = await _refreshLock.execute(_performRefresh);
            if (refreshed) {
              final nextToken = await tokenStorage.readAccessToken();
              final retryOpts = err.requestOptions;
              retryOpts.extra['__retried'] = true;
              if (nextToken != null && nextToken.isNotEmpty) {
                retryOpts.headers['Authorization'] = 'Bearer $nextToken';
              }
              try {
                final retryResponse = await dio.fetch<dynamic>(retryOpts);
                handler.resolve(retryResponse);
                return;
              } on DioException catch (retryErr) {
                handler.reject(retryErr);
                return;
              }
            } else {
              await tokenStorage.clearTokens();
              _onSessionExpired?.call();
            }
          }
          handler.next(err);
        },
      ),
    );
  }

  final TokenStorage tokenStorage;
  final void Function()? _onSessionExpired;
  final SingleFlightRefreshLock _refreshLock;
  late final Dio dio;
  late final Dio _refreshDio;

  Future<bool> _performRefresh() async {
    final currentRefresh = await tokenStorage.readRefreshToken();
    if (currentRefresh == null || currentRefresh.isEmpty) {
      return false;
    }

    try {
      final response = await _refreshDio.post<Map<String, dynamic>>(
        '/auth/refresh',
        data: {
          'refreshToken': currentRefresh,
          'clientMode': 'mobile',
        },
      );
      final data = response.data;
      if (data == null) return false;

      final nextAccess = data['accessToken']?.toString();
      final nextRefresh = data['refreshToken']?.toString();
      if (nextAccess == null || nextRefresh == null || nextAccess.isEmpty || nextRefresh.isEmpty) {
        return false;
      }

      await tokenStorage.saveTokens(
        accessToken: nextAccess,
        refreshToken: nextRefresh,
      );
      return true;
    } on DioException {
      return false;
    }
  }

  void _applyCertificatePin(Dio client, String expectedSha256Hex) {
    final normalizedExpected = expectedSha256Hex.replaceAll(':', '').toLowerCase();
    client.httpClientAdapter = IOHttpClientAdapter(
      createHttpClient: () {
        final httpClient = HttpClient();
        httpClient.badCertificateCallback = (cert, host, port) => false;
        return httpClient;
      },
      validateCertificate: (cert, host, port) {
        if (cert == null) return false;
        final digest = sha256.convert(cert.der).toString().toLowerCase();
        return digest == normalizedExpected;
      },
    );
  }

  Future<T> get<T>(
    String path, {
    Map<String, dynamic>? queryParameters,
    bool skipAuthRefresh = false,
  }) async {
    try {
      final res = await dio.get<T>(
        path,
        queryParameters: queryParameters,
        options: Options(extra: {'skipAuthRefresh': skipAuthRefresh}),
      );
      return res.data as T;
    } on DioException catch (e) {
      throw ProblemDetailsException.fromDioException(e);
    }
  }

  Future<T> post<T>(
    String path, {
    Object? data,
    bool skipAuthRefresh = false,
  }) async {
    try {
      final res = await dio.post<T>(
        path,
        data: data,
        options: Options(extra: {'skipAuthRefresh': skipAuthRefresh}),
      );
      return res.data as T;
    } on DioException catch (e) {
      throw ProblemDetailsException.fromDioException(e);
    }
  }

  Future<T> patch<T>(
    String path, {
    Object? data,
  }) async {
    try {
      final res = await dio.patch<T>(path, data: data);
      return res.data as T;
    } on DioException catch (e) {
      throw ProblemDetailsException.fromDioException(e);
    }
  }

  Future<T> delete<T>(String path) async {
    try {
      final res = await dio.delete<T>(path);
      return res.data as T;
    } on DioException catch (e) {
      throw ProblemDetailsException.fromDioException(e);
    }
  }
}

final sessionExpiredSignalProvider = StateProvider<int>((ref) => 0);

final apiClientProvider = Provider<ApiClient>((ref) {
  final storage = ref.watch(tokenStorageProvider);
  final baseUrl = AppConfig.hasValidApiUrl ? AppConfig.apiBaseUrl : 'https://unconfigured.invalid/api/v1';

  return ApiClient(
    tokenStorage: storage,
    baseUrl: baseUrl,
    tlsPinSha256: AppConfig.tlsCertSha256Pin,
    onSessionExpired: () {
      ref.read(sessionExpiredSignalProvider.notifier).state++;
    },
  );
});
