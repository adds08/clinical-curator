import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:serverpod_flutter/serverpod_flutter.dart';
import 'package:clinical_curator_client/clinical_curator_client.dart';

import 'package:cc_core/auth/auth_session.dart';
import 'package:cc_core/config/app_config.dart';

final serverpodClientProvider = Provider<Client>((ref) {
  final client = Client(AppConfig.serverpodUrl)
    ..connectivityMonitor = FlutterConnectivityMonitor();
  // Persist + auto-attach JWT sessions (emailIdp login tokens) so every
  // RPC is authenticated server-side.
  applyAuthSession(client);
  return client;
});