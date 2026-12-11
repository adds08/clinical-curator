import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:serverpod_flutter/serverpod_flutter.dart';
import 'package:clinical_curator_client/clinical_curator_client.dart';

import 'package:cc_core/auth/auth_session.dart';
import 'package:cc_core/config/app_config.dart';

/// Shared Serverpod client for the admin app. Reads the backend URL from
/// `AppConfig.serverpodUrl` (sourced from the repo-root `.env`) so the
/// admin app always hits the same Serverpod instance as the clinical app.
///
/// JWT session management is wired via [applyAuthSession]: admin login
/// tokens are persisted in secure storage and attached to every RPC, which
/// the server now requires for all `admin.*` / `rbac.*` / `audit.*` calls.
final serverpodClientProvider = Provider<Client>((ref) {
  final client = Client(AppConfig.serverpodUrl)
    ..connectivityMonitor = FlutterConnectivityMonitor();
  applyAuthSession(client);
  return client;
});