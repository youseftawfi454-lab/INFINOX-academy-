import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class LocaleNotifier extends Notifier<Locale> {
  @override
  Locale build() => const Locale('ar');

  void toggleLocale() {
    state = state.languageCode == 'ar' ? const Locale('en') : const Locale('ar');
  }

  void setLocaleCode(String code) {
    state = code == 'en' ? const Locale('en') : const Locale('ar');
  }
}

final localeProvider = NotifierProvider<LocaleNotifier, Locale>(
  LocaleNotifier.new,
);

/// Production AR/EN string dictionary with Arabic (RTL) default and English (LTR).
class AppStrings {
  const AppStrings(this.isAr);

  final bool isAr;

  static AppStrings of(BuildContext context) {
    final code = Localizations.localeOf(context).languageCode;
    return AppStrings(code != 'en');
  }

  String t(String ar, String en) => isAr ? ar : en;

  String get appTitle => t('أكاديمية INFINOX التعليمية', 'INFINOX Trading Academy');
  String get tagline => t('التداول ليس مناسب للجميع', 'Trading is not for everyone');
  String get taglineSub => t(
        'إنّه مخصّص لمن يحافظون على انضباطهم عند تصاعد المشاعر، وعلى تركيزهم عند تحرّك الأسواق بسرعة.',
        'It is built for those who stay disciplined when emotions run high and focused when markets move fast.',
      );

  // Navigation
  String get navHome => t('الرئيسية', 'Home');
  String get navCourses => t('الكورسات', 'Courses');
  String get navLibrary => t('المكتبة', 'Library');
  String get navLive => t('المباشر', 'Live');
  String get navProfile => t('حسابي', 'Profile');

  // Common
  String get retry => t('إعادة المحاولة', 'Retry');
  String get cancel => t('إلغاء', 'Cancel');
  String get confirm => t('تأكيد', 'Confirm');
  String get close => t('إغلاق', 'Close');
  String get save => t('حفظ', 'Save');
  String get delete => t('حذف', 'Delete');
  String get search => t('بحث...', 'Search...');
  String get loading => t('جاري التحميل...', 'Loading...');
  String get next => t('التالي', 'Next');
  String get startNow => t('ابدأ التعلم الآن', 'Start Learning');
  String get switchLang => isAr ? 'EN' : 'AR';
  String get back => t('رجوع', 'Back');

  // Errors & RFC 7807
  String get errorGeneric => t('تعذّر إتمام الطلب', 'Request Failed');
  String get errorNetwork => t('تحقق من اتصالك بالإنترنت وحاول مجددًا.', 'Check your internet connection and try again.');
  String get errorRateLimit => t('تم تجاوز الحد المسموح من الطلبات. يرجى الانتظار قليلًا.', 'Too many requests. Please wait before retrying.');
  String get errorConfigMissing => t('لم يتم ضبط API_BASE_URL عبر --dart-define.', 'API_BASE_URL is not configured via --dart-define.');

  // Auth
  String get login => t('تسجيل الدخول', 'Sign In');
  String get register => t('إنشاء حساب جديد', 'Create Account');
  String get logout => t('تسجيل الخروج', 'Sign Out');
  String get logoutAll => t('الخروج من جميع الأجهزة', 'Sign Out All Devices');
  String get email => t('البريد الإلكتروني', 'Email Address');
  String get password => t('كلمة المرور', 'Password');
  String get fullName => t('الاسم الكامل', 'Full Name');
  String get forgotPassword => t('نسيت كلمة المرور؟', 'Forgot Password?');
  String get resetPassword => t('إعادة تعيين كلمة المرور', 'Reset Password');
  String get verifyEmail => t('تأكيد البريد الإلكتروني', 'Verify Email');
  String get mfaTitle => t('المصادقة الثنائية (2FA)', 'Two-Factor Authentication');
  String get mfaCodeHint => t('أدخل الرمز المكوّن من 6 أرقام', 'Enter 6-digit TOTP code');
  String get mfaMandatory => t('المصادقة الثنائية إلزامية لهذا الدور قبل المتابعة.', 'Two-Factor Authentication is mandatory for this role.');
  String get mfaRecommended => t('نوصي بتفعيل المصادقة الثنائية لحماية حسابك.', 'We recommend enabling 2FA to protect your account.');
  String get fxboSsoButton => t('فتح أو ربط حساب عبر FXBackOffice', 'Open or Link Account via FXBackOffice');
  String get fxboSecurityNote => t(
        'لا تخزّن الأكاديمية كلمات مرور التداول أو مستندات KYC؛ تتم العملية عبر متصفح النظام الآمن وبنظام FXBackOffice الرسمي فقط.',
        'The academy never stores trading passwords or KYC documents; authentication happens via secure system browser inside official FXBackOffice.',
      );

  // Home
  String get continueLastLesson => t('متابعة آخر درس', 'Continue Last Lesson');
  String get featuredCourses => t('الكورسات المميزة', 'Featured Courses');
  String get upcomingLive => t('الجلسات المباشرة القادمة', 'Upcoming Live Sessions');
  String get aboutTitle => t('من نحن', 'About INFINOX');
  String get aboutBody => t(
        'منذ عام 2009، توفر INFINOX بيئة تداول وتعليم منضبطة تغطي أكثر من 900 أداة مالية ضمن أطر تنظيمية متعددة.',
        'Since 2009, INFINOX delivers disciplined trading infrastructure and education covering 900+ instruments under multi-jurisdiction oversight.',
      );
  String get licensesTitle => t('التراخيص والحوكمة التنظيمية', 'Regulatory Licenses');
  String get riskWarning => t(
        'تحذير المخاطر: التداول في العقود مقابل الفروقات والأسواق المالية ينطوي على مخاطر مرتفعة وقد يؤدي إلى خسارة رأس المال. المحتوى تعليمي فقط ولا يُعد نصيحة استثمارية.',
        'Risk Warning: Trading CFDs and financial instruments carries a high level of risk and may result in capital loss. Content is strictly educational and not investment advice.',
      );

  // Video Security
  String get screenCaptureBlockedTitle => t('تم إيقاف التشغيل لحماية المحتوى', 'Playback Paused — Capture Detected');
  String get screenCaptureBlockedDesc => t(
        'تم اكتشاف تسجيل الشاشة أو AirPlay/Mirroring. يُرجى إيقاف المشاركة للمتابعة.',
        'Screen recording or AirPlay mirroring was detected. Stop capturing to resume playback.',
      );
  String get sessionRevokedTitle => t('تم إنهاء جلسة المشاهدة', 'Playback Session Ended');
  String get sessionRevokedDesc => t(
        'تم إبطال هذه الجلسة بسبب انتهاء الصلاحية أو تجاوز حد الأجهزة المتزامنة المسموح به.',
        'This session was revoked due to expiration or reaching your concurrent device limit.',
      );
  String get manageDevices => t('إدارة الأجهزة النشطة', 'Manage Active Devices');
  String get noRawVideoPolicy => t(
        'يُبث المحتوى بتشفير HLS/DRM محمي بدون إتاحة التنزيل أو التصدير خارج التطبيق.',
        'Content streams exclusively via encrypted HLS/DRM with downloads and export disabled.',
      );

  // Courses / Library / Quizzes / Certs / Live
  String get allLevels => t('الكل', 'All');
  String get enrollNow => t('التسجيل في الدورة', 'Enroll Now');
  String get markComplete => t('تحديد كمكتمل', 'Mark Complete');
  String get lessonNotes => t('ملاحظاتي على الدرس', 'Lesson Notes');
  String get addNoteHint => t('اكتب ملاحظتك...', 'Write your note...');
  String get emptyCourses => t('لا توجد دورات مطابقة حاليًا.', 'No matching courses found.');
  String get emptyBooks => t('لا توجد كتب متاحة حاليًا.', 'No books available right now.');
  String get openProtectedBook => t('قراءة محمية', 'Open Protected Reader');
  String get watermarkPending => t('جاري تجهيز نسختك المحمية بالعلامة المائية...', 'Preparing your watermarked protected copy...');
  String get startQuiz => t('بدء الاختبار', 'Start Quiz');
  String get submitQuiz => t('تسليم الإجابات', 'Submit Answers');
  String get quizExitTitle => t('مغادرة الاختبار؟', 'Leave Quiz?');
  String get quizExitBody => t('سيبقى العدّاد الزمني مستمرًا على السيرفر.', 'The server countdown timer will keep running.');
  String get certificatesTitle => t('شهاداتي الرقمية', 'My Certificates');
  String get verifyTitle => t('التحقق من الشهادة', 'Certificate Verification');
  String get shareVerifyLink => t('مشاركة رابط التحقق', 'Share Verify Link');
  String get publicPrivacyFull => t('الاسم الكامل', 'Full Name');
  String get publicPrivacyInitial => t('الاسم الأول + الحرف الأول', 'First Name + Initial');
  String get tabUpcoming => t('القادمة', 'Upcoming');
  String get tabLiveNow => t('مباشر الآن', 'Live Now');
  String get tabEnded => t('المنتهية', 'Ended');
  String get bookSeat => t('احجز مقعدك', 'Book Seat');
  String get joinWaitlist => t('قائمة الانتظار', 'Join Waitlist');
  String get cancelBooking => t('إلغاء الحجز', 'Cancel Booking');
  String get joinStream => t('دخول البث المباشر', 'Join Live Stream');
  String get watchReplay => t('مشاهدة التسجيل المحمي', 'Watch Protected Replay');
  String get notificationsTitle => t('مركز الإشعارات', 'Notifications Center');
  String get noNotifications => t('لا توجد إشعارات جديدة حاليًا.', 'No new notifications.');
  String get activeDevicesTitle => t('الأجهزة النشطة لمشاهدة الفيديو', 'Active Video Devices');
  String get removeDevice => t('إخراج الجهاز', 'Revoke Device');
  String get fxboSync => t('مزامنة حالة FXBO', 'Sync FXBO Status');
}
