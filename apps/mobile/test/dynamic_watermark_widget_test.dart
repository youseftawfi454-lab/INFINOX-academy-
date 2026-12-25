import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:infinox_academy_mobile/features/video_player/models/video_models.dart';
import 'package:infinox_academy_mobile/features/video_player/presentation/dynamic_watermark_overlay.dart';

void main() {
  group('DynamicWatermarkOverlay', () {
    testWidgets('renders non-interactive LTR watermark text when enabled',
        (tester) async {
      const config = WatermarkConfig(
        enabled: true,
        displayText: 'INFX-90421844 | a***@infinox.test | 2026-12-23T12:00Z',
        opacity: 0.30,
        fontSize: 12,
        moveIntervalSeconds: 8,
        rotationDegrees: -18,
      );

      await tester.pumpWidget(
        const MaterialApp(
          home: Directionality(
            textDirection: TextDirection.rtl,
            child: Scaffold(
              body: SizedBox(
                width: 360,
                height: 220,
                child: DynamicWatermarkOverlay(config: config),
              ),
            ),
          ),
        ),
      );

      final textFinder = find.text(config.displayText);
      expect(textFinder, findsOneWidget);

      final ignorePointerFinder = find.ancestor(
        of: textFinder,
        matching: find.byType(IgnorePointer),
      );
      expect(ignorePointerFinder, findsWidgets);

      final ltrFinder = find.ancestor(
        of: textFinder,
        matching: find.byWidgetPredicate(
          (w) => w is Directionality && w.textDirection == TextDirection.ltr,
        ),
      );
      expect(ltrFinder, findsOneWidget);
    });

    testWidgets('hides watermark when disabled', (tester) async {
      const config = WatermarkConfig(
        enabled: false,
        displayText: 'SHOULD_NOT_APPEAR',
        opacity: 0.24,
        fontSize: 12,
        moveIntervalSeconds: 8,
        rotationDegrees: -18,
      );

      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: DynamicWatermarkOverlay(config: config),
          ),
        ),
      );

      expect(find.text('SHOULD_NOT_APPEAR'), findsNothing);
    });
  });
}
