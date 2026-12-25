import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../features/auth/presentation/forgot_password_screen.dart';
import '../../features/auth/presentation/fxbo_callback_screen.dart';
import '../../features/auth/presentation/login_screen.dart';
import '../../features/auth/presentation/mfa_screen.dart';
import '../../features/auth/presentation/register_screen.dart';
import '../../features/auth/presentation/reset_password_screen.dart';
import '../../features/auth/presentation/verify_email_screen.dart';
import '../../features/certificates/presentation/certificates_screen.dart';
import '../../features/certificates/presentation/public_verify_screen.dart';
import '../../features/courses/presentation/course_detail_screen.dart';
import '../../features/courses/presentation/courses_list_screen.dart';
import '../../features/home/presentation/home_screen.dart';
import '../../features/library/presentation/library_screen.dart';
import '../../features/live_sessions/presentation/live_sessions_screen.dart';
import '../../features/notifications/presentation/notifications_screen.dart';
import '../../features/profile/presentation/active_devices_screen.dart';
import '../../features/profile/presentation/profile_screen.dart';
import '../../features/quizzes/presentation/quiz_screen.dart';
import '../../features/splash/presentation/onboarding_screen.dart';
import '../../features/splash/presentation/splash_screen.dart';
import '../../features/video_player/presentation/protected_video_screen.dart';
import '../widgets/main_scaffold.dart';

final appRouterProvider = Provider<GoRouter>((ref) {
  return GoRouter(
    initialLocation: '/splash',
    routes: [
      GoRoute(
        path: '/splash',
        builder: (_, __) => const SplashScreen(),
      ),
      GoRoute(
        path: '/onboarding',
        builder: (_, __) => const OnboardingScreen(),
      ),
      GoRoute(
        path: '/login',
        builder: (_, __) => const LoginScreen(),
      ),
      GoRoute(
        path: '/register',
        builder: (_, __) => const RegisterScreen(),
      ),
      GoRoute(
        path: '/forgot-password',
        builder: (_, __) => const ForgotPasswordScreen(),
      ),
      GoRoute(
        path: '/reset-password',
        builder: (_, state) => ResetPasswordScreen(
          initialToken: state.uri.queryParameters['token'],
        ),
      ),
      GoRoute(
        path: '/verify-email',
        builder: (_, state) => VerifyEmailScreen(
          initialToken: state.uri.queryParameters['token'],
        ),
      ),
      GoRoute(
        path: '/mfa',
        builder: (_, state) => MfaScreen(
          mode: state.uri.queryParameters['mode'] ?? 'manage',
        ),
      ),
      // Deep link for FXBackOffice SSO callback
      GoRoute(
        path: '/auth/fxbo/callback',
        builder: (_, state) => FxboCallbackScreen(
          code: state.uri.queryParameters['code'] ?? '',
          state: state.uri.queryParameters['state'] ?? '',
          nonce: state.uri.queryParameters['nonce'] ?? '',
        ),
      ),
      // Deep link for public certificate verification
      GoRoute(
        path: '/verify',
        builder: (_, __) => const PublicVerifyScreen(),
      ),
      GoRoute(
        path: '/verify/:code',
        builder: (_, state) => PublicVerifyScreen(
          initialCode: state.pathParameters['code'],
        ),
      ),
      // Standalone protected player & assessment routes
      GoRoute(
        path: '/video/:lessonId',
        builder: (_, state) => ProtectedVideoScreen(
          lessonId: state.pathParameters['lessonId'] ?? '',
          title: state.uri.queryParameters['title'],
        ),
      ),
      GoRoute(
        path: '/quizzes/:id',
        builder: (_, state) => QuizScreen(
          quizId: state.pathParameters['id'] ?? '',
        ),
      ),
      // Main tab shell with persistent bottom navigation
      ShellRoute(
        builder: (_, state, child) => MainScaffold(
          location: state.uri.path,
          child: child,
        ),
        routes: [
          GoRoute(
            path: '/home',
            builder: (_, __) => const HomeScreen(),
          ),
          GoRoute(
            path: '/courses',
            builder: (_, __) => const CoursesListScreen(),
          ),
          GoRoute(
            path: '/courses/:slug',
            builder: (_, state) => CourseDetailScreen(
              slug: state.pathParameters['slug'] ?? '',
            ),
          ),
          GoRoute(
            path: '/library',
            builder: (_, __) => const LibraryScreen(),
          ),
          GoRoute(
            path: '/live-sessions',
            builder: (_, __) => const LiveSessionsScreen(),
          ),
          GoRoute(
            path: '/live-sessions/:id',
            builder: (_, state) => LiveSessionsScreen(
              focusSessionId: state.pathParameters['id'],
            ),
          ),
          GoRoute(
            path: '/profile',
            builder: (_, __) => const ProfileScreen(),
          ),
          GoRoute(
            path: '/certificates',
            builder: (_, __) => const CertificatesScreen(),
          ),
          GoRoute(
            path: '/active-devices',
            builder: (_, __) => const ActiveDevicesScreen(),
          ),
          GoRoute(
            path: '/notifications',
            builder: (_, __) => const NotificationsScreen(),
          ),
        ],
      ),
    ],
    errorBuilder: (context, state) => Scaffold(
      appBar: AppBar(title: const Text('INFINOX')),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.link_off, size: 48, color: Color(0xFFFF6A00)),
              const SizedBox(height: 12),
              Text(
                state.uri.toString(),
                textAlign: TextAlign.center,
                textDirection: TextDirection.ltr,
                style: const TextStyle(color: Color(0xFFB8B8B8), fontSize: 12),
              ),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: () => context.go('/home'),
                child: const Text('Home'),
              ),
            ],
          ),
        ),
      ),
    ),
  );
});
