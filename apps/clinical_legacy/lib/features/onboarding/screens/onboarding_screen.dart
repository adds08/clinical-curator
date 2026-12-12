import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

import 'package:cc_core/router/route_names.dart';
import 'package:cc_core/theme/motion.dart';
import 'package:cc_core/widgets/brand/brand_mark.dart';
import 'package:cc_core/widgets/motion/fade_slide_in.dart';
import 'package:cc_fhir_models/models/user_role.dart';
import '../../../domain/providers/onboarding_provider.dart';
import '../../../domain/providers/role_provider.dart';
import '../data/doctor_onboarding_data.dart';
import '../data/patient_onboarding_data.dart';
import '../widgets/onboarding_dots.dart';
import '../widgets/onboarding_page.dart';

class OnboardingScreen extends ConsumerStatefulWidget {
  const OnboardingScreen({super.key});

  @override
  ConsumerState<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends ConsumerState<OnboardingScreen> {
  final _pageController = PageController();
  int _currentPage = 0;

  List<OnboardingPageData> get _pages {
    final role = ref.read(roleProvider);
    if (role.isPractitioner) {
      return doctorOnboardingPages;
    }
    return patientOnboardingPages;
  }

  String get _accountType {
    final role = ref.read(roleProvider);
    return role.isPractitioner ? 'practitioner' : 'patient';
  }

  bool get _isLastPage => _currentPage == _pages.length - 1;

  void _nextPage() {
    if (_isLastPage) {
      _complete();
    } else {
      _pageController.nextPage(
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeInOut,
      );
    }
  }

  void _complete() {
    ref.read(onboardingProvider.notifier).completeOnboarding(_accountType);
    final role = ref.read(roleProvider);
    final home = switch (role) {
      UserRole.patient => RouteNames.patientHome,
      UserRole.clinician => RouteNames.clinicianHome,
      UserRole.admin => RouteNames.adminVerifications,
    };
    context.go(home);
  }

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  void _prevPage() {
    if (_currentPage == 0) return;
    _pageController.previousPage(
      duration: const Duration(milliseconds: 300),
      curve: Curves.easeInOut,
    );
  }

  Widget _controls(int total, {required bool wide}) {
    final next = PrimaryButton(
      onPressed: _nextPage,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          AnimatedSwitcher(
            duration: AppMotion.fast,
            child: Text(
              _isLastPage ? 'Get Started' : 'Next',
              key: ValueKey(_isLastPage),
            ),
          ),
          const SizedBox(width: 8),
          Icon(_isLastPage ? LucideIcons.check : LucideIcons.arrowRight, size: 16),
        ],
      ),
    );
    final back = AnimatedOpacity(
      opacity: _currentPage == 0 ? 0 : 1,
      duration: AppMotion.fast,
      child: OutlineButton(
        onPressed: _currentPage == 0 ? null : _prevPage,
        child: const Text('Back'),
      ),
    );
    return Row(
      children: [
        OnboardingDots(count: total, activeIndex: _currentPage),
        const Spacer(),
        back,
        const SizedBox(width: 8),
        next,
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final pages = _pages;
    final colors = Theme.of(context).colorScheme;
    final wide = MediaQuery.sizeOf(context).width >= 900;

    final skip = GhostButton(onPressed: _complete, child: const Text('Skip'));
    final brand = const Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        BrandMark(size: 28),
        SizedBox(width: 10),
        BrandWordmark(fontSize: 15),
      ],
    );

    final pager = PageView.builder(
      controller: _pageController,
      itemCount: pages.length,
      onPageChanged: (index) => setState(() => _currentPage = index),
      itemBuilder: (_, index) => wide
          ? Align(
              alignment: Alignment.centerLeft,
              child: FadeSlideIn(
                key: ValueKey(index),
                child: OnboardingCopy(data: pages[index], index: index, total: pages.length),
              ),
            )
          : FadeSlideIn(
              key: ValueKey(index),
              child: OnboardingPage(data: pages[index], index: index, total: pages.length),
            ),
    );

    if (wide) {
      return Scaffold(
        child: Row(
          children: [
            Expanded(
              flex: 11,
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: OnboardingHero(icon: pages[_currentPage].icon),
              ),
            ),
            Expanded(
              flex: 10,
              child: SafeArea(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(56, 24, 48, 40),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(children: [brand, const Spacer(), skip]),
                      Expanded(child: pager),
                      Container(height: 1, color: colors.border),
                      const SizedBox(height: 20),
                      _controls(pages.length, wide: true),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      );
    }

    return Scaffold(
      child: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 8, 8),
              child: Row(children: [brand, const Spacer(), skip]),
            ),
            Expanded(child: pager),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
              child: _controls(pages.length, wide: false),
            ),
          ],
        ),
      ),
    );
  }
}
