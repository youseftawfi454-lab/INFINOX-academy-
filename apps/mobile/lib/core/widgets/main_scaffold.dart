import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../localization/app_localizations.dart';
import '../theme/app_theme.dart';

class MainScaffold extends StatelessWidget {
  const MainScaffold({
    super.key,
    required this.location,
    required this.child,
  });

  final String location;
  final Widget child;

  int _resolveIndex() {
    if (location.startsWith('/courses')) return 1;
    if (location.startsWith('/library')) return 2;
    if (location.startsWith('/live-sessions')) return 3;
    if (location.startsWith('/profile') ||
        location.startsWith('/active-devices') ||
        location.startsWith('/certificates') ||
        location.startsWith('/notifications')) {
      return 4;
    }
    return 0;
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final currentIndex = _resolveIndex();

    return Scaffold(
      backgroundColor: InfinoxColors.canvasBlack,
      body: child,
      bottomNavigationBar: Container(
        decoration: const BoxDecoration(
          border: Border(top: BorderSide(color: InfinoxColors.borderDark)),
        ),
        child: BottomNavigationBar(
          currentIndex: currentIndex,
          onTap: (index) {
            switch (index) {
              case 0:
                context.go('/home');
                break;
              case 1:
                context.go('/courses');
                break;
              case 2:
                context.go('/library');
                break;
              case 3:
                context.go('/live-sessions');
                break;
              case 4:
                context.go('/profile');
                break;
            }
          },
          items: [
            BottomNavigationBarItem(
              icon: const Icon(Icons.home_outlined),
              activeIcon: const Icon(Icons.home),
              label: s.navHome,
            ),
            BottomNavigationBarItem(
              icon: const Icon(Icons.school_outlined),
              activeIcon: const Icon(Icons.school),
              label: s.navCourses,
            ),
            BottomNavigationBarItem(
              icon: const Icon(Icons.menu_book_outlined),
              activeIcon: const Icon(Icons.menu_book),
              label: s.navLibrary,
            ),
            BottomNavigationBarItem(
              icon: const Icon(Icons.sensors_outlined),
              activeIcon: const Icon(Icons.sensors),
              label: s.navLive,
            ),
            BottomNavigationBarItem(
              icon: const Icon(Icons.person_outline),
              activeIcon: const Icon(Icons.person),
              label: s.navProfile,
            ),
          ],
        ),
      ),
    );
  }
}
