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

  /// Forms: right-side sheet on wide screens, full-screen rise on phones.
  sheet,
}

Page<void> buildPage(
  GoRouterState state,
  Widget child, {
  RouteTransition type = RouteTransition.push,
}) {
  if (type == RouteTransition.sheet) return _SheetPage(key: state.pageKey, child: child);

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
        case RouteTransition.sheet:
          return FadeTransition(opacity: curved, child: child);
      }
    },
  );
}

class _SheetPage extends Page<void> {
  const _SheetPage({super.key, required this.child});
  final Widget child;

  @override
  Route<void> createRoute(BuildContext context) => _SheetRoute(this);
}

class _SheetRoute extends PageRoute<void> {
  _SheetRoute(_SheetPage page) : super(settings: page);

  _SheetPage get _page => settings as _SheetPage;

  @override
  bool get opaque => false;
  @override
  bool get barrierDismissible => true;
  @override
  String? get barrierLabel => 'Close';
  @override
  Color? get barrierColor => const Color(0x660F172A);
  @override
  bool get maintainState => true;
  @override
  Duration get transitionDuration => AppMotion.slow;
  @override
  Duration get reverseTransitionDuration => AppMotion.base;

  @override
  Widget buildPage(BuildContext context, Animation<double> a, Animation<double> b) {
    final wide = MediaQuery.sizeOf(context).width >= 600;
    if (!wide) return _page.child;
    final colors = Theme.of(context).colorScheme;
    return Align(
      alignment: Alignment.centerRight,
      child: SizedBox(
        width: 560,
        height: double.infinity,
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: colors.background,
            border: Border(left: BorderSide(color: colors.border)),
            boxShadow: const [BoxShadow(color: Color(0x290F172A), blurRadius: 32, offset: Offset(-8, 0))],
          ),
          child: ClipRect(child: _page.child),
        ),
      ),
    );
  }

  @override
  Widget buildTransitions(BuildContext context, Animation<double> animation,
      Animation<double> secondaryAnimation, Widget child) {
    final curved = CurvedAnimation(parent: animation, curve: AppMotion.enter, reverseCurve: AppMotion.exit);
    if (AppMotion.reduced(context)) return FadeTransition(opacity: animation, child: child);
    final wide = MediaQuery.sizeOf(context).width >= 600;
    return SlideTransition(
      position: Tween<Offset>(
        begin: wide ? const Offset(0.25, 0) : const Offset(0, 0.06),
        end: Offset.zero,
      ).animate(curved),
      child: FadeTransition(opacity: curved, child: child),
    );
  }
}