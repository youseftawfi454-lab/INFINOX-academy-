import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../models/certificate_models.dart';

class CertificatesRepository {
  CertificatesRepository(this._api);

  final ApiClient _api;

  Future<List<CertificateModel>> listMine() async {
    final data = await _api.get<List<dynamic>>('/certificates/me');
    return data
        .whereType<Map<String, dynamic>>()
        .map(CertificateModel.fromJson)
        .toList();
  }

  Future<CertificateModel> verifyPublic(String serialCode) async {
    final normalized = serialCode.trim().toUpperCase();
    final data = await _api.get<Map<String, dynamic>>(
      '/certificates/verify/$normalized',
      skipAuthRefresh: true,
    );
    return CertificateModel.fromJson(data);
  }
}

final certificatesRepositoryProvider = Provider<CertificatesRepository>((ref) {
  return CertificatesRepository(ref.watch(apiClientProvider));
});
