class BookModel {
  const BookModel({
    required this.id,
    required this.titleAr,
    required this.titleEn,
    required this.descriptionAr,
    required this.descriptionEn,
    required this.authorName,
    required this.requiredTier,
    required this.watermarkEnabled,
    this.pageCount,
  });

  final String id;
  final String titleAr;
  final String titleEn;
  final String descriptionAr;
  final String descriptionEn;
  final String authorName;
  final String requiredTier;
  final bool watermarkEnabled;
  final int? pageCount;

  factory BookModel.fromJson(Map<String, dynamic> json) {
    return BookModel(
      id: json['id']?.toString() ?? '',
      titleAr: json['titleAr']?.toString() ?? '',
      titleEn: json['titleEn']?.toString() ?? '',
      descriptionAr: json['descriptionAr']?.toString() ?? '',
      descriptionEn: json['descriptionEn']?.toString() ?? '',
      authorName: json['authorName']?.toString() ?? '',
      requiredTier: json['requiredTier']?.toString() ?? 'ACADEMY_FREE',
      watermarkEnabled: json['watermarkEnabled'] != false,
      pageCount: (json['pageCount'] as num?)?.toInt(),
    );
  }
}

class BookSignedAccessModel {
  const BookSignedAccessModel({
    required this.signedUrl,
    required this.watermarkStatus,
    this.watermarkText,
  });

  final String signedUrl;
  final String watermarkStatus;
  final String? watermarkText;

  bool get isReady => watermarkStatus == 'READY' && signedUrl.isNotEmpty;

  factory BookSignedAccessModel.fromJson(Map<String, dynamic> json) {
    final wm = json['watermark'] as Map<String, dynamic>?;
    return BookSignedAccessModel(
      signedUrl: json['signedUrl']?.toString() ?? '',
      watermarkStatus: wm?['status']?.toString() ?? 'READY',
      watermarkText: wm?['text']?.toString(),
    );
  }
}
