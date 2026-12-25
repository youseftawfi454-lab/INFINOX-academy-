import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../models/book_models.dart';

class LibraryRepository {
  LibraryRepository(this._api);

  final ApiClient _api;

  Future<List<BookModel>> listBooks({String? search}) async {
    final data = await _api.get<Map<String, dynamic>>(
      '/books',
      queryParameters: {
        'page': 1,
        'limit': 25,
        if (search != null && search.trim().isNotEmpty) 'search': search.trim(),
      },
    );
    final items = data['items'];
    if (items is List) {
      return items
          .whereType<Map<String, dynamic>>()
          .map(BookModel.fromJson)
          .toList();
    }
    return const [];
  }

  Future<BookSignedAccessModel> getBookAccess(String bookId) async {
    final data = await _api.get<Map<String, dynamic>>('/books/$bookId/access');
    return BookSignedAccessModel.fromJson(data);
  }
}

final libraryRepositoryProvider = Provider<LibraryRepository>((ref) {
  return LibraryRepository(ref.watch(apiClientProvider));
});
