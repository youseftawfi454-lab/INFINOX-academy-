import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/config/app_config.dart';
import 'core/localization/app_localizations.dart';
import 'core/routing/app_router.dart';
import 'core/theme/app_theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();

  // Fail-fast guard ensures API_BASE_URL is supplied via --dart-define in production
  if (AppConfig.isProduction) {
    AppConfig.assertConfigured();
  }

  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.light,
      systemNavigationBarColor: InfinoxColors.canvasDeep,
      systemNavigationBarIconBrightness: Brightness.light,
    ),
  );

  runApp(
    const ProviderScope(
      child: InfinoxAcademyApp(),
    ),
  );
}

class InfinoxAcademyApp extends ConsumerWidget {
  const InfinoxAcademyApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final locale = ref.watch(localeProvider);
    final router = ref.watch(appRouterProvider);
    final isAr = locale.languageCode != 'en';

    return MaterialApp.router(
      debugShowCheckedModeBanner: false,
      title: isAr ? 'أكاديمية INFINOX التعليمية' : 'INFINOX Trading Academy',
      locale: locale,
      supportedLocales: const [
        Locale('ar'),
        Locale('en'),
      ],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      themeMode: ThemeMode.dark,
      darkTheme: InfinoxTheme.buildDarkTheme(
        fontFamily: isAr ? 'Cairo' : 'Inter',
      ),
      routerConfig: router,
      builder: (context, child) {
        return Directionality(
          textDirection: isAr ? TextDirection.rtl : TextDirection.ltr,
          child: child ?? const SizedBox.shrink(),
        );
      },
    );
  }
}
