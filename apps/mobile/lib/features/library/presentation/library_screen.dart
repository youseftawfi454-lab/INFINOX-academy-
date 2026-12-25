import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/localization/app_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/infinox_brand_widgets.dart';
import '../data/library_repository.dart';
import '../models/book_models.dart';
import 'protected_pdf_screen.dart';

class LibraryScreen extends ConsumerStatefulWidget {
  const LibraryScreen({super.key});

  @override
  ConsumerState<LibraryScreen> createState() => _LibraryScreenState();
}

class _LibraryScreenState extends ConsumerState<LibraryScreen> {
  final _searchCtrl = TextEditingController();
  List<BookModel> _books = const [];
  bool _loading = true;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list = await ref.read(libraryRepositoryProvider).listBooks(search: _searchCtrl.text);
      if (mounted) {
        setState(() {
          _books = list;
          _loading = false;
        });
      }
    } catch (err) {
      if (mounted) {
        setState(() {
          _error = err;
          _loading = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(s.navLibrary)),
      body: RefreshIndicator(
        color: InfinoxColors.goldCta,
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            TextField(
              controller: _searchCtrl,
              onSubmitted: (_) => _load(),
              decoration: InputDecoration(
                hintText: s.search,
                prefixIcon: const Icon(Icons.search, size: 19),
              ),
            ),
            const SizedBox(height: 16),
            if (_error != null) ProblemBanner(error: _error!, onRetry: _load),
            if (_loading) ...const [
              SkeletonBox(height: 110),
              SizedBox(height: 10),
              SkeletonBox(height: 110),
            ] else if (_books.isEmpty && _error == null)
              EmptyStateView(icon: Icons.menu_book_outlined, title: s.emptyBooks)
            else
              for (final book in _books)
                Card(
                  margin: const EdgeInsets.only(bottom: 12),
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Icon(Icons.menu_book, color: InfinoxColors.copperAmber),
                            TierChip(tierCode: book.requiredTier),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(
                          s.isAr ? book.titleAr : book.titleEn,
                          style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w700),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          book.authorName,
                          style: const TextStyle(color: InfinoxColors.inkMuted, fontSize: 11),
                        ),
                        const SizedBox(height: 12),
                        ElevatedButton(
                          style: ElevatedButton.styleFrom(minimumSize: const Size(double.infinity, 42)),
                          onPressed: () {
                            Navigator.of(context).push(
                              MaterialPageRoute<void>(
                                builder: (_) => ProtectedPdfScreen(book: book),
                              ),
                            );
                          },
                          child: Text(s.openProtectedBook),
                        ),
                      ],
                    ),
                  ),
                ),
          ],
        ),
      ),
    );
  }
}
