import 'package:cc_core/theme/motion.dart';
import 'package:flutter/cupertino.dart' show CupertinoPage;
import 'package:flutter/foundation.dart' show TargetPlatform, defaultTargetPlatform, kIsWeb;
import 'package:go_router/go_router.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

enum RouteTransition {
  /// Detail pages: slight slide from the right + fade.
  push,

  /// Task flows (booking, ambulance, encounters): slight rise from bottom + fade.
  modal,

  /// Top-level swaps (splash, login, shells): fade + tiny scale.
  fade,
}

Page<void> buildPage(
  GoRouterState state,
  Widget child, {
  RouteTransition type = RouteTransition.push,
}) {
  final iosNative = !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;
  if (iosNative && type == RouteTransition.push) {
    // Keeps the native iOS swipe-back gesture.
    return CupertinoPage<void>(key: state.pageKey, child: child);
  }
  return CustomTransitionPage<void>(
    key: state.pageKey,
    child: child,
    transitionDuration:
        type == RouteTransition.modal ? const Duration(milliseconds: 260) : AppMotion.base,
    reverseTransitionDuration: AppMotion.base,
    transitionsBuilder: (context, animation, secondaryAnimation, child) {
      if (AppMotion.reduced(context)) {
        return FadeTransition(opacity: animation, child: child);
      }
      final curved = CurvedAnimation(
        parent: animation,
        curve: AppMotion.enter,
        reverseCurve: AppMotion.exit,
      );
      switch (type) {
        case RouteTransition.push:
          return FadeTransition(
            opacity: curved,
            child: SlideTransition(
              position: Tween<Offset>(begin: const Offset(0.04, 0), end: Offset.zero)
                  .animate(curved),
              child: child,
            ),
          );
        case RouteTransition.modal:
          return FadeTransition(
            opacity: curved,
            child: SlideTransition(
              position: Tween<Offset>(begin: const Offset(0, 0.06), end: Offset.zero)
                  .animate(curved),
              child: child,
            ),
          );
        case RouteTransition.fade:
          return FadeTransition(
            opacity: curved,
            child: ScaleTransition(
              scale: Tween<double>(begin: 0.98, end: 1).animate(curved),
              child: child,
            ),
          );
      }
    },
  );
}
