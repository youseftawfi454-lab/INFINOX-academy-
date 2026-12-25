import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:infinox_academy_mobile/core/network/api_client.dart';

void main() {
  group('SingleFlightRefreshLock', () {
    test('coalesces concurrent 401 refreshes into a single execution', () async {
      final lock = SingleFlightRefreshLock();
      int invocations = 0;

      Future<bool> fakeRefresh() async {
        invocations++;
        await Future<void>.delayed(const Duration(milliseconds: 40));
        return true;
      }

      final results = await Future.wait([
        lock.execute(fakeRefresh),
        lock.execute(fakeRefresh),
        lock.execute(fakeRefresh),
        lock.execute(fakeRefresh),
      ]);

      expect(invocations, 1);
      expect(results, equals([true, true, true, true]));
    });

    test('releases lock after completion so a subsequent refresh runs', () async {
      final lock = SingleFlightRefreshLock();
      int invocations = 0;

      Future<bool> fakeRefresh() async {
        invocations++;
        return true;
      }

      final first = await lock.execute(fakeRefresh);
      final second = await lock.execute(fakeRefresh);

      expect(first, isTrue);
      expect(second, isTrue);
      expect(invocations, 2);
    });

    test('returns false when refresh operation throws and unlocks cleanly', () async {
      final lock = SingleFlightRefreshLock();
      int invocations = 0;

      final first = await Future.wait([
        lock.execute(() async {
          invocations++;
          await Future<void>.delayed(const Duration(milliseconds: 15));
          throw StateError('Refresh token revoked');
        }),
        lock.execute(() async {
          invocations++;
          return true;
        }),
      ]);

      expect(invocations, 1);
      expect(first, equals([false, false]));

      final recovered = await lock.execute(() async {
        invocations++;
        return true;
      });
      expect(recovered, isTrue);
      expect(invocations, 2);
    });
  });
}
