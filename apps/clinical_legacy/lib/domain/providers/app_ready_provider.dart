import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Becomes true once startup (session restore + minimum splash time) is done.
/// The router keeps the user on /splash until this is true.
final appReadyProvider = StateProvider<bool>((ref) => false);
