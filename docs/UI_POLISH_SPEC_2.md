# Clinical Curator — UI Polish, Pass 2 (addendum)

> **For: DeepSeek 4.1 Flash.** Section 0 of `docs/UI_POLISH_SPEC.md` still applies in full: its rules, its stop-and-ask list, and the Docker commands in §0.7.
> **This is UI only.** Never change callbacks, providers, validators, navigation targets or data.
> If a "Find" block below doesn't match the file exactly, **stop and ask**.

## Phases
Do the phases in order and make one commit for each. Do not add AI attribution.

| # | Commit message | What |
|---|---|---|
| A | `ui: branded splash` | gradient splash: native, web and Flutter, plus the font preload |
| B | `ui: page header and layout` | the shared `PageHeader` and `PageBody`, applied to the 4 clinician tabs and Services |
| C | `ui: sheet routes for forms` | Add Patient and Add Slot open as a side sheet on wide screens |
| D | `ui: section motion and cards` | the shared `SectionCard` and staggered sections on the 4 tabs |

After each phase, run the §0.7 check command. It must report 0 errors and 0 new warnings.

---

## Phase A: Branded splash

The visual on every platform is the same:
- **Background:** a blue-to-teal diagonal gradient (`#2563EB` → `#14B8A6`).
- **Mark:** a **white glyph with no tile**.
- **Wordmark:** in white.

### A.1 New asset `apps/clinical/assets/brand/splash_glyph.svg`
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
  <path d="M66 30 A25.5 25.5 0 1 0 66 66" fill="none" stroke="#FFFFFF" stroke-width="8" stroke-linecap="round"/>
  <path d="M34 48 H44 L49 38 L55 58 L60 48 H70" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
```
Export the PNGs the same way you did in Phase 2 of the first spec. If you can't, stop and ask.

| Output | Size | Background |
|---|---|---|
| `assets/brand/splash_glyph.png` | 352×352 | transparent |
| `assets/brand/splash_glyph_android12.png` | 1152×1152, glyph 352×352 centred | transparent |

### A.2 Native splash config in `apps/clinical/pubspec.yaml`
Native splashes can't draw gradients, so they use solid brand blue. In the `flutter_native_splash:` block:
- Set every `color:` and `color_dark:` to `"#2563EB"`.
- Set every `image:` and `image_dark:` to `assets/brand/splash_glyph.png`.
- In `android_12`, use `splash_glyph_android12.png`.

Then run `dart run flutter_native_splash:create` inside Docker and commit the generated files.

### A.3 Web loader in `apps/clinical/web/index.html`
Make only these changes:
1. **Background.** Replace both `html, body` background rules (the light one and the dark-mode one) with this single rule:
   `html, body { margin: 0; height: 100%; background: linear-gradient(135deg, #2563EB 0%, #14B8A6 100%); }`
   Delete the `@media (prefers-color-scheme: dark)` line that sets the background.
2. **Theme colour.** Change both `<meta name="theme-color" …>` content values to `#2563EB`.
3. **Mark.** In the `<svg>` inside `#cc-splash`, delete the `<rect …>` element and the whole `<defs>…</defs>`. Keep both `<path class="cc-draw" …>` elements unchanged; they are already white.
4. **Loading bar.** In `.cc-bar`, change the background to `rgba(255,255,255,.25)`. In `.cc-bar::after`, change the background to `#FFFFFF`.
5. **Wordmark.** Add this directly after the `</svg>` and before `<div class="cc-bar">`:
   `<div class="cc-word"><b>Clinical</b> Curator</div>`
   Add this CSS:
   `#cc-splash .cc-word { margin-top: 18px; font: 500 22px/1.1 system-ui, -apple-system, "Segoe UI", sans-serif; color: rgba(255,255,255,.85); letter-spacing: -0.3px; opacity: 0; animation: cc-fade-in 300ms ease-out 600ms forwards; }`
   `#cc-splash .cc-word b { font-weight: 700; color: #FFFFFF; }`

### A.4 Flutter splash in `apps/clinical/lib/features/splash/splash_screen.dart`
In `build`, change only the outer wrapper and three child widgets. Keep every animation, the timer and `dispose` unchanged.
1. **Background.** Replace `ColoredBox(color: colors.background, child: …)` with:
```dart
DecoratedBox(
  decoration: const BoxDecoration(
    gradient: LinearGradient(
      begin: Alignment.topLeft,
      end: Alignment.bottomRight,
      colors: [BrandColors.blue, BrandColors.teal],
    ),
  ),
  child: …same child as before…,
)
```
   Add `import 'package:cc_core/constants/brand_colors.dart';`. Keep the `Scaffold(child: …)` wrapper.
2. **Mark.** `BrandMark(size: 88, pulseHighlight: …)` becomes `BrandMark(size: 88, showTile: false, pulseHighlight: …)`.
3. **Wordmark.** `const BrandWordmark(fontSize: 22)` becomes `const BrandWordmark(fontSize: 22, color: Color(0xFFFFFFFF))`.
4. **Spinner.** Wrap the `CircularProgressIndicator` so it is white:
   `IconTheme(data: const IconThemeData(color: Color(0xFFFFFFFF)), child: …)`.
   If it still shows blue, replace the spinner with a white `SizedBox.square(dimension: 18)` and leave it out. Don't invent new parameters.
5. If `colors` is now unused, delete that line.

### A.5 Load the font before the first frame: `apps/clinical/lib/main.dart`
Plus Jakarta Sans is fetched at runtime, so the splash wordmark renders in the fallback font. Directly after `WidgetsFlutterBinding.ensureInitialized();`, add:
```dart
  try {
    await GoogleFonts.pendingFonts([
      GoogleFonts.plusJakartaSans(fontWeight: FontWeight.w500),
      GoogleFonts.plusJakartaSans(fontWeight: FontWeight.w700),
    ]).timeout(const Duration(seconds: 3));
  } catch (_) {}
```
Add `import 'package:google_fonts/google_fonts.dart';`. If `FontWeight` isn't in scope, add `import 'package:flutter/widgets.dart' show FontWeight;`. If `google_fonts` isn't a dependency of `apps/clinical`, add it with `flutter pub add google_fonts` in Docker.

---

## Phase B: One page header and one page layout

At the moment every tab builds its own title row:
- the font sizes are 20 or 22;
- the padding is 16, 20 or 24;
- the buttons are 11 px or 14 px;
- the action button is `Button.primary` in one place and `PrimaryButton` in another.

Replace all of these with one pattern.

### B.1 New file `packages/core/lib/widgets/page_header.dart`
```dart
import 'package:shadcn_flutter/shadcn_flutter.dart';

import '../utils/responsive.dart';

/// Standard page padding for top-level tab pages.
EdgeInsets pagePadding(BuildContext context) =>
    windowSizeOf(context) == WindowSize.compact
        ? const EdgeInsets.fromLTRB(16, 16, 16, 24)
        : const EdgeInsets.fromLTRB(32, 28, 32, 32);

/// Centres page content with a max width. Wrap the scrollable's child with this.
class PageBody extends StatelessWidget {
  const PageBody({super.key, required this.child, this.maxWidth = 1200});
  final Widget child;
  final double maxWidth;

  @override
  Widget build(BuildContext context) => Align(
        alignment: Alignment.topCenter,
        child: ConstrainedBox(
          constraints: BoxConstraints(maxWidth: maxWidth),
          child: child,
        ),
      );
}

/// One action in a page header.
class PageAction {
  const PageAction({required this.label, required this.icon, required this.onPressed, this.primary = true});
  final String label;
  final IconData icon;
  final VoidCallback onPressed;
  final bool primary;
}

/// Standard top-level page header: title, optional subtitle/badge, actions on the right.
/// On compact widths actions collapse to icon-only buttons.
class PageHeader extends StatelessWidget {
  const PageHeader({
    super.key,
    required this.title,
    this.subtitle,
    this.badge,
    this.titleTrailing,
    this.actions = const [],
  });

  final String title;
  final String? subtitle;
  final Widget? badge;
  final Widget? titleTrailing;
  final List<PageAction> actions;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final compact = windowSizeOf(context) == WindowSize.compact;
    return Padding(
      padding: const EdgeInsets.only(bottom: 24),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  children: [
                    Flexible(
                      child: Text(
                        title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: compact ? 22 : 26,
                          fontWeight: FontWeight.w700,
                          letterSpacing: -0.5,
                          color: colors.foreground,
                        ),
                      ),
                    ),
                    if (badge != null) ...[const SizedBox(width: 10), badge!],
                    if (titleTrailing != null) ...[const SizedBox(width: 6), titleTrailing!],
                  ],
                ),
                if (subtitle != null) ...[
                  const SizedBox(height: 4),
                  Text(
                    subtitle!,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: 13.5, height: 1.4, color: colors.mutedForeground),
                  ),
                ],
              ],
            ),
          ),
          for (final a in actions) ...[
            const SizedBox(width: 8),
            _ActionButton(action: a, compact: compact),
          ],
        ],
      ),
    );
  }
}

class _ActionButton extends StatelessWidget {
  const _ActionButton({required this.action, required this.compact});
  final PageAction action;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final icon = Icon(action.icon, size: 16);
    if (compact) {
      return action.primary
          ? PrimaryButton(onPressed: action.onPressed, density: ButtonDensity.icon, child: icon)
          : OutlineButton(onPressed: action.onPressed, density: ButtonDensity.icon, child: icon);
    }
    final child = Row(
      mainAxisSize: MainAxisSize.min,
      children: [icon, const SizedBox(width: 8), Text(action.label)],
    );
    return action.primary
        ? PrimaryButton(onPressed: action.onPressed, child: child)
        : OutlineButton(onPressed: action.onPressed, child: child);
  }
}
```
If `ButtonDensity.icon` doesn't compile, delete the `density:` arguments. If `OutlineButton` doesn't compile, use `SecondaryButton`.

### B.2 Apply it
Each page gets the same three changes:
1. Its scroll padding becomes `pagePadding(context)`.
2. The scrollable's direct child is wrapped in `PageBody(child: …)`.
3. Its hand-made title block is replaced with a `PageHeader`.

Keep every `onPressed` target exactly as it is.

**`features/patient_management/screens/patient_management_screen.dart`**
- In `build`, change `padding: const EdgeInsets.fromLTRB(AppSpacing.xl, AppSpacing.xl, AppSpacing.xl, 0)` to `padding: pagePadding(context).copyWith(bottom: 0)`. Then wrap that `Container`'s `child: Column(` in `PageBody(child: Column(…))`.
- Replace the **body** of `_buildHeader` with:
```dart
    return PageHeader(
      title: 'Patients',
      subtitle: 'Intakes, assigned records and live updates.',
      badge: PrimaryBadge(child: Text('$patientCount', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700))),
      actions: [
        PageAction(label: 'New intake', icon: LucideIcons.userPlus, onPressed: () => context.push(RouteNames.addPatient)),
      ],
    );
```
- Delete the `const SizedBox(height: AppSpacing.xl)` that directly follows `_buildHeader(...)`, because `PageHeader` has its own bottom spacing.

**`features/doctor_schedule/screens/schedule_timesheet_screen.dart`**
- Change `padding: const EdgeInsets.all(AppSpacing.lg)` (on the `SingleChildScrollView` in `build`) to `padding: pagePadding(context)`. Wrap its child `Column` in `PageBody`.
- Replace the whole `// -- Compact header row --` `Row(...)` **and** the `const SizedBox(height: AppSpacing.md)` after it with:
```dart
              PageHeader(
                title: 'Schedule',
                subtitle: DateFormat('EEEE, MMM d, yyyy').format(DateTime.now()),
                titleTrailing: GestureDetector(
                  onTap: _showSlotInfo,
                  child: Icon(LucideIcons.info, size: 16, color: colors.mutedForeground),
                ),
                actions: [
                  PageAction(label: 'Add slot', icon: LucideIcons.plus, onPressed: () => context.push(RouteNames.scheduleEntry)),
                ],
              ),
```

**`features/shared/screens/services_hub_screen.dart`**
- Change `padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 20)` to `padding: pagePadding(context)`. Wrap the child `Column` in `PageBody`.
- Replace the `Text('Services', …)`, the `const Gap(4)`, the subtitle `Text(…)` and the `const Gap(28)` with:
  `const PageHeader(title: 'Services', subtitle: 'Browse available medical services'),`

**`features/doctor_dashboard/screens/doctor_dashboard_screen.dart`**
- Leave `_DashTopBar` and the greeting hero alone; the dashboard keeps its own top bar.
- Change only `padding: const EdgeInsets.all(20)` (on the `SingleChildScrollView` in the main `build`, around line 43) to `padding: pagePadding(context)`. Wrap that scroll view's child `Column` in `PageBody`.

Imports for each file: `package:cc_core/widgets/page_header.dart`, plus `package:go_router/go_router.dart` and `package:cc_core/router/route_names.dart` if they aren't already imported.

---

## Phase C: Forms open as a side sheet on web and tablet

Right now `/add-patient` and `/schedule-entry` take over the whole window, which looks like a bare page on desktop. The new behaviour:
- **Width ≥ 600:** the form slides in as a **560 px right-side sheet** over a dimmed backdrop. Clicking the backdrop closes it.
- **Below 600:** the form is shown full screen, as it is today.

The route paths and `context.push` / `context.pop` calls do not change, so no logic changes.

### C.1 `apps/clinical/lib/core/router/transitions.dart`
1. Add `sheet` to the enum:
```dart
  /// Forms: right-side sheet on wide screens, full-screen rise on phones.
  sheet,
```
2. At the top of `buildPage`, before the `iosNative` line, add:
```dart
  if (type == RouteTransition.sheet) return _SheetPage(key: state.pageKey, child: child);
```
3. At the end of the file, add:
```dart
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
```
On wide screens, the 25 % slide applies to the full-width route layer, so the 560 px sheet travels about 300 px. That is intended; don't change it.

### C.2 `app_router.dart`
Change `type: RouteTransition.modal` to `type: RouteTransition.sheet` **only** on these two routes:
- `'/add-patient'`
- `'/schedule-entry'`

Leave every other route alone.

### C.3 Make the forms fit the sheet
In `SubPageScaffold`, nothing changes; `maxContentWidth` already caps the width. Then:
- **`add_patient_screen.dart`:** if the body has outer horizontal padding larger than 24, set it to 24. Make sure the submit button is the **last** item and full width. Don't touch anything else.
- **`schedule_entry_screen.dart`:** apply the same rule.

---

## Phase D: Components and section motion on the tab pages

The goal is for the tab pages to feel built from components, not loose text.

### D.1 New file `packages/core/lib/widgets/section_card.dart`
```dart
import 'package:shadcn_flutter/shadcn_flutter.dart';

/// Titled bordered section used on dashboards/tabs. Optional trailing action (e.g. "View all").
class SectionCard extends StatelessWidget {
  const SectionCard({
    super.key,
    required this.title,
    required this.child,
    this.icon,
    this.badge,
    this.actionLabel,
    this.onAction,
    this.padding = const EdgeInsets.all(16),
  });

  final String title;
  final Widget child;
  final IconData? icon;
  final Widget? badge;
  final String? actionLabel;
  final VoidCallback? onAction;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Container(
      decoration: BoxDecoration(
        color: colors.card,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: colors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 8, 10),
            child: Row(
              children: [
                if (icon != null) ...[
                  Icon(icon, size: 16, color: colors.mutedForeground),
                  const SizedBox(width: 8),
                ],
                Text(title, style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: colors.foreground)),
                if (badge != null) ...[const SizedBox(width: 8), badge!],
                const Spacer(),
                if (actionLabel != null && onAction != null)
                  GhostButton(
                    onPressed: onAction,
                    child: Row(mainAxisSize: MainAxisSize.min, children: [
                      Text(actionLabel!, style: const TextStyle(fontSize: 13)),
                      const SizedBox(width: 4),
                      const Icon(LucideIcons.chevronRight, size: 14),
                    ]),
                  ),
              ],
            ),
          ),
          Container(height: 1, color: colors.border),
          Padding(padding: padding, child: child),
        ],
      ),
    );
  }
}
```

### D.2 Dashboard sections
In `doctor_dashboard_screen.dart`, find the **"Today's Schedule"** and **"OPD Patient Queue"** sections. Each one is a title row (text plus "LIVE" badge or "View All" link) followed by a content widget.

For each section, replace the title row and its content with one `SectionCard`:
- `title` is the same text;
- `badge` is the existing LIVE badge widget, if there is one;
- `actionLabel` / `onAction` are the existing "View All" text and its existing `onTap`;
- `child` is the existing content widget.

Keep any existing `FadeSlideIn(index: …)` wrapper around the section.

If the "No appointments today" / "No patients in OPD queue" text is the only content, replace it with:
- `EmptyState(icon: LucideIcons.calendarX, title: 'No appointments today')` for the schedule;
- `EmptyState(icon: LucideIcons.users, title: 'No patients in queue')` for the queue.

If `calendarX` doesn't exist, use `LucideIcons.calendar`.

### D.3 Staggered sections
In `patient_management_screen.dart`, `schedule_timesheet_screen.dart` and `services_hub_screen.dart`, wrap the top-level children of the main `Column` that follow the `PageHeader` in `FadeSlideIn(index: i, child: …)`, counting from i = 1. Cap the index at 8.

**Do not wrap:**
- items inside a `ListView.builder`;
- `Expanded` or `Flexible` widgets. If a child is `Expanded(child: X)`, wrap `X` instead.

### D.4 Hover lift on service tiles
In `services_hub_screen.dart`, every tile wrapped in `GestureDetector(onTap: …)` becomes `Pressable(onTap: …, child: …)`. Import it from `package:cc_core/widgets/motion/pressable.dart`.

---

## Report when done
For each phase, report:
- the commit hash and `git show --stat`;
- the last 3 lines of the check command;
- every fallback you used.

Only report what you actually did.
