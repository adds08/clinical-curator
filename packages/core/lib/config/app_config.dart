import 'package:flutter_dotenv/flutter_dotenv.dart';

/// Runtime configuration with an explicit precedence order:
///
/// 1. `--dart-define=KEY=value` (compile-time, highest priority)
/// 2. `.env` loaded through [flutter_dotenv] (only when the asset exists)
/// 3. hard-coded development defaults
///
/// `.env` is no longer bundled as a Flutter asset, so a clean checkout without
/// the gitignored file still builds. Pass values with `--dart-define` for any
/// non-local deployment, e.g.:
///
/// ```sh
/// flutter run --dart-define=ENV=dev \
///   --dart-define=SERVERPOD_URL=http://localhost:8080/
/// ```
///
/// All getters are safe to call before `dotenv.load()`.
class AppConfig {
  AppConfig._();

  static const _defineEnv = String.fromEnvironment('ENV');
  static const _defineServerpodUrl = String.fromEnvironment('SERVERPOD_URL');
  static const _defineServerpodHost = String.fromEnvironment('SERVERPOD_HOST');
  static const _defineServerpodPort = String.fromEnvironment('SERVERPOD_PORT');
  static const _defineGoogleClientId =
      String.fromEnvironment('GOOGLE_CLIENT_ID');
  static const _defineKhaltiPublicKey =
      String.fromEnvironment('KHALTI_PUBLIC_KEY');
  static const _defineEsewaPublicKey =
      String.fromEnvironment('ESEWA_PUBLIC_KEY');

  static String _dotenv(String key) {
    try {
      final value = dotenv.env[key];
      if (value != null && value.trim().isNotEmpty) return value.trim();
    } catch (_) {
      // dotenv not initialised - fall through.
    }
    return '';
  }

  static String _firstNonEmpty(List<String> candidates, String fallback) {
    for (final candidate in candidates) {
      if (candidate.trim().isNotEmpty) return candidate.trim();
    }
    return fallback;
  }

  /// ENV is one of {mock, dev, staging, prod}. `--dart-define` wins over
  /// `.env`, which wins over `dev`.
  static String get env => _firstNonEmpty(
        [_defineEnv, _dotenv('ENV')],
        'dev',
      );

  /// Serverpod base URL. Always ends with a trailing slash (Serverpod
  /// `Client(...)` requires it).
  static String get serverpodUrl {
    final url = _firstNonEmpty(
      [_defineServerpodUrl, _dotenv('SERVERPOD_URL')],
      _defaultServerpodUrl,
    );
    return url.endsWith('/') ? url : '$url/';
  }

  static String get serverpodHost => _firstNonEmpty(
        [_defineServerpodHost, _dotenv('SERVERPOD_HOST')],
        'localhost',
      );

  static int get serverpodPort {
    final value = _firstNonEmpty(
      [_defineServerpodPort, _dotenv('SERVERPOD_PORT')],
      '8080',
    );
    return int.tryParse(value) ?? 8080;
  }

  static String get googleClientId => _firstNonEmpty(
        [_defineGoogleClientId, _dotenv('GOOGLE_CLIENT_ID')],
        '',
      );

  static String get khaltiPublicKey => _firstNonEmpty(
        [_defineKhaltiPublicKey, _dotenv('KHALTI_PUBLIC_KEY')],
        '',
      );

  static String get esewaPublicKey => _firstNonEmpty(
        [_defineEsewaPublicKey, _dotenv('ESEWA_PUBLIC_KEY')],
        '',
      );

  static bool get isDev => env == 'dev' || env == 'mock';
  static bool get isStaging => env == 'staging';
  static bool get isProd => env == 'prod';

  static String get _defaultServerpodUrl {
    return switch (env) {
      'staging' => 'https://api-staging.clinicalcurator.com/',
      'prod' => 'https://api.clinicalcurator.com/',
      _ => 'http://localhost:8080/',
    };
  }
}
