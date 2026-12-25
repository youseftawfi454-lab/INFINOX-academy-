class CertificateModel {
  const CertificateModel({
    required this.id,
    required this.serialCode,
    required this.courseTitleAr,
    required this.courseTitleEn,
    required this.issuedAt,
    required this.status,
    this.holderName = '',
    this.displayMode = 'FULL_NAME',
    this.qrVerifyUrl = '',
  });

  final String id;
  final String serialCode;
  final String courseTitleAr;
  final String courseTitleEn;
  final String issuedAt;
  final String status;
  final String holderName;
  final String displayMode;
  final String qrVerifyUrl;

  bool get isValid => status.toUpperCase() != 'REVOKED';

  factory CertificateModel.fromJson(Map<String, dynamic> json) {
    final course = json['course'] as Map<String, dynamic>?;
    final revokedAt = json['revokedAt'];
    return CertificateModel(
      id: json['id']?.toString() ?? '',
      serialCode: json['serialCode']?.toString() ?? '',
      courseTitleAr: json['courseTitleAr']?.toString() ?? course?['titleAr']?.toString() ?? '',
      courseTitleEn: json['courseTitleEn']?.toString() ?? course?['titleEn']?.toString() ?? '',
      issuedAt: json['issuedAt']?.toString() ?? '',
      status: json['status']?.toString() ?? (revokedAt != null ? 'REVOKED' : 'VALID'),
      holderName: json['holderName']?.toString() ?? '',
      displayMode: json['displayMode']?.toString() ?? 'FULL_NAME',
      qrVerifyUrl: json['qrVerifyUrl']?.toString() ?? '',
    );
  }
}
