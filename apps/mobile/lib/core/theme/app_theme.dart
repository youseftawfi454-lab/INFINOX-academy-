import 'package:flutter/material.dart';

/// INFINOX Trading Academy Design Tokens & Theme
/// Matte black canvases, glowing copper/orange accents, and gold primary CTAs.
class InfinoxColors {
  const InfinoxColors._();

  static const Color canvasBlack = Color(0xFF000000);
  static const Color canvasDeep = Color(0xFF0A0A0A);
  static const Color surfaceCard = Color(0xFF121212);
  static const Color surfaceElevated = Color(0xFF181818);
  static const Color borderDark = Color(0xFF262626);

  static const Color copperDeep = Color(0xFF7A2400);
  static const Color copperCore = Color(0xFFC44800);
  static const Color copperGlow = Color(0xFFFF6A00);
  static const Color copperAmber = Color(0xFFFF8F3F);

  static const Color goldCta = Color(0xFFF5C400);
  static const Color goldHover = Color(0xFFFFD426);
  static const Color inkOnGold = Color(0xFF000000);

  static const Color inkPrimary = Color(0xFFFFFFFF);
  static const Color inkSecondary = Color(0xFFB8B8B8);
  static const Color inkMuted = Color(0xFF7A7A7A);

  static const Color success = Color(0xFF22C55E);
  static const Color warning = Color(0xFFF59E0B);
  static const Color danger = Color(0xFFFF6A00);

  static const LinearGradient copperGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [copperDeep, copperCore, copperGlow],
  );
}

class InfinoxTheme {
  const InfinoxTheme._();

  static ThemeData buildDarkTheme({required String fontFamily}) {
    final base = ThemeData.dark(useMaterial3: true);
    final textTheme = base.textTheme.apply(
      fontFamily: fontFamily,
      bodyColor: InfinoxColors.inkPrimary,
      displayColor: InfinoxColors.inkPrimary,
    );

    return base.copyWith(
      scaffoldBackgroundColor: InfinoxColors.canvasBlack,
      canvasColor: InfinoxColors.canvasDeep,
      primaryColor: InfinoxColors.goldCta,
      colorScheme: const ColorScheme.dark(
        primary: InfinoxColors.goldCta,
        onPrimary: InfinoxColors.inkOnGold,
        secondary: InfinoxColors.copperGlow,
        onSecondary: InfinoxColors.inkPrimary,
        surface: InfinoxColors.surfaceCard,
        onSurface: InfinoxColors.inkPrimary,
        error: InfinoxColors.copperGlow,
        onError: InfinoxColors.inkPrimary,
      ),
      textTheme: textTheme.copyWith(
        headlineMedium: textTheme.headlineMedium?.copyWith(
          fontWeight: FontWeight.w700,
          letterSpacing: -0.3,
        ),
        titleLarge: textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700),
        titleMedium: textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600),
        bodyMedium: textTheme.bodyMedium?.copyWith(
          color: InfinoxColors.inkSecondary,
          height: 1.5,
        ),
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: InfinoxColors.canvasBlack,
        foregroundColor: InfinoxColors.inkPrimary,
        elevation: 0,
        centerTitle: false,
        surfaceTintColor: Colors.transparent,
      ),
      cardTheme: CardTheme(
        color: InfinoxColors.surfaceCard,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: const BorderSide(color: InfinoxColors.borderDark),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: InfinoxColors.canvasDeep,
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
        hintStyle: const TextStyle(color: InfinoxColors.inkMuted, fontSize: 13),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: InfinoxColors.borderDark),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: InfinoxColors.borderDark),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: InfinoxColors.goldCta, width: 1.3),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: InfinoxColors.copperGlow),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: InfinoxColors.goldCta,
          foregroundColor: InfinoxColors.inkOnGold,
          minimumSize: const Size(double.infinity, 48),
          elevation: 0,
          textStyle: TextStyle(
            fontFamily: fontFamily,
            fontSize: 14,
            fontWeight: FontWeight.w700,
          ),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(10),
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: InfinoxColors.inkPrimary,
          minimumSize: const Size(double.infinity, 48),
          side: const BorderSide(color: InfinoxColors.borderDark),
          textStyle: TextStyle(
            fontFamily: fontFamily,
            fontSize: 14,
            fontWeight: FontWeight.w600,
          ),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(10),
          ),
        ),
      ),
      bottomNavigationBarTheme: const BottomNavigationBarThemeData(
        backgroundColor: InfinoxColors.canvasDeep,
        selectedItemColor: InfinoxColors.goldCta,
        unselectedItemColor: InfinoxColors.inkMuted,
        type: BottomNavigationBarType.fixed,
        elevation: 0,
      ),
      dividerTheme: const DividerThemeData(
        color: InfinoxColors.borderDark,
        thickness: 1,
      ),
    );
  }
}
