# Clinical Curator — UI/UX Polish: Implementation Spec

> **Audience: an AI coding agent (DeepSeek 4.1 Flash) that implements this spec task by task.**
> Follow it literally. When the spec gives code, use that code. When the spec says "do not", do not.
> If something in the repo does not match what this spec describes, **stop and ask**. Do not improvise.

---

## 0. Read this first

### 0.1 Goal
Make the Flutter app `apps/clinical` feel calm, professional and pleasant to use:

- a real brand mark and splash screen (mobile and web)
- smooth page transitions
- a polished navigation shell
- small, tasteful animations

**This is UI/UX only.** Business logic, data, providers, repositories and API calls stay as they are.

### 0.2 Design principles (apply to every decision)
1. **Calm and clinical.** Use short durations (150–320 ms) and ease-out curves. Do not add bounce, elastic curves, confetti, particles or Lottie.
2. **One accent moment per screen at most.** Most motion should be barely noticed.
3. **Respect "reduce motion".** Every animation must check `AppMotion.reduced(context)` and skip itself or become instant.
4. **Prefer borders to shadows.** Cards are flat with a 1 px border.
5. **Never break existing behaviour.** Keep every existing callback, validator, provider call and route path.

### 0.3 Tech stack (already in place, do not change)
| Thing | Value |
|---|---|
| Monorepo | Melos workspace. Dart SDK `^3.11.0` |
| App | `apps/clinical` (Android, iOS, Web) |
| Shared UI package | `packages/core` (imported as `package:cc_core/...`) |
| UI library | **`shadcn_flutter` 0.0.52** (NOT Material, NOT `shadcn_ui`) |
| Routing | `go_router` ^17 (`apps/clinical/lib/core/router/app_router.dart`) |
| State | `flutter_riverpod` ^2.6 (`StateNotifier`, `StateProvider`, `Provider`) |
| Font | Plus Jakarta Sans via `google_fonts` (already wired in `AppTheme`) |
| Icons | `LucideIcons.*` (exported by shadcn_flutter) |

### 0.4 Hard rules
1. **Imports in new UI files.** Import `package:shadcn_flutter/shadcn_flutter.dart`, plus `package:flutter/services.dart` only if you need `HapticFeedback`, `SystemMouseCursors`, `LogicalKeyboardKey` or `SingleActivator`. **Never import `package:flutter/material.dart` in a new file**, because it clashes with shadcn names (`Theme`, `Card`, `Scaffold`, `TextField`…). The only exception is `transitions.dart` (§4.1), which imports `CupertinoPage` and `foundation` with `show`, exactly as written.
2. **Theme access.** Get colours with `Theme.of(context).colorScheme` (the shadcn Theme). Read `colors.primary`, `colors.foreground`, `colors.mutedForeground`, `colors.muted`, `colors.card`, `colors.border` and `colors.background`. For `colors.success`, `colors.warning` and `colors.destructive`, import `package:cc_core/theme/clinical_colors.dart`.
3. **Unverified shadcn APIs.** Only use shadcn widgets and parameters that already appear somewhere in this repo (`grep` first). The spec marks optional ones "(verify)". To check a constructor, read the package source inside the container (§0.7, "Reading package source"). If one doesn't compile, use the stated fallback; never invent a parameter.
4. **Add no packages** except: `flutter_animate`, `flutter_native_splash` (dev), `flutter_launcher_icons` (dev). Add them with `flutter pub add` **inside Docker** (§0.7) and never edit `pubspec.lock` by hand.
5. **Keep the public API of existing widgets.** You may add **optional** named parameters to existing widgets. Do not remove or rename any parameter, class or file.
6. **Do not touch** `packages/data`, `packages/fhir_models`, `packages/rbac`, `clinical_curator_server`, `clinical_curator_client` or `apps/admin`. Do not change any `*_provider.dart` except where this spec explicitly says so (§3.6).
7. **Do not refactor** code the spec does not mention. Do not reformat whole files. Do not "clean up" unrelated warnings.
8. **After every task**, run the **check command** from §0.7 (it runs `dart analyze` on `packages/core` and `apps/clinical` inside Docker). It must report **0 errors** and no new warnings. Do **not** run tests, builds, emulators or browsers unless the user asks.
9. **Commits.** Make one commit per phase, with the message `ui: <phase name>`. **Do not add any AI attribution** (no `Co-Authored-By`, no "Generated with…").
10. **Before starting**, the working tree must be clean. If `git status` shows modified files, stop and ask the user to commit or stash them.
11. **No Flutter or Dart on the host.** This machine has no Flutter SDK. **Every** `flutter …` or `dart …` command in this spec runs inside the Docker image, as described in §0.7. Never install Flutter on the host, and never try a bare `flutter` or `dart` command first.

### 0.5 Stop-and-ask conditions
Stop and ask the user (don't guess) if:
- a file or symbol this spec names does not exist or looks substantially different;
- `dart analyze` shows an error you can't fix within the spec's rules;
- Docker isn't running, or the image in §0.7 can't be pulled;
- the PNG export in §2.2 fails inside the container;
- a change would require editing a provider, repository or model.

### 0.6 Phase order (do them in order; each is one commit)
| # | Phase | Main files |
|---|---|---|
| 1 | Tokens and colour cleanup | `packages/core/lib/constants/*`, `theme/app_theme.dart`, `widgets/health_ui.dart`, `utils/responsive.dart` |
| 2 | Brand assets and native/web splash config | `apps/clinical/assets/brand/*`, `pubspec.yaml`, `web/index.html`, `web/manifest.json` |
| 3 | Motion foundation and in-app splash and bootstrap | `packages/core/lib/theme/motion.dart`, `packages/core/lib/widgets/brand/*`, `packages/core/lib/widgets/motion/*`, `features/splash/*`, `app.dart`, `app_router.dart` |
| 4 | Page transitions | `core/router/transitions.dart`, `app_router.dart` |
| 5 | Navigation shell | `features/shared/widgets/app_scaffold.dart` and new nav widgets |
| 6 | Shared page polish | `packages/core/lib/widgets/sub_page_scaffold.dart`, `empty_state.dart`, `app_toast.dart` |
| 7 | Screen polish | login, onboarding, patient home, doctor dashboard, patient management, booking |

### 0.7 Running commands: Docker only
The project builds inside `ghcr.io/cirruslabs/flutter:stable`, the same image `apps/clinical/Dockerfile` uses. It is Ubuntu-based and includes the Flutter SDK and the Android SDK. Run every Flutter/Dart command as a **one-off container**:
- **Mount:** the repo root is bind-mounted at `/workspace`, and a named volume `cc-pub-cache` holds the pub cache, so packages download once.
- **Edits:** files the container writes (`pubspec.yaml`, `pubspec.lock`, generated Android/iOS files, PNGs) land straight in the repo on the host.

**Always run these from the repository root.**

**Base command, PowerShell:**
```powershell
docker run --rm -v "${PWD}:/workspace" -v cc-pub-cache:/root/.pub-cache -w /workspace/apps/clinical ghcr.io/cirruslabs/flutter:stable <COMMAND>
```

**Base command, Git Bash.** `MSYS_NO_PATHCONV=1` and `pwd -W` are required on Windows Git Bash, or the paths get mangled.
```bash
MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd -W):/workspace" -v cc-pub-cache:/root/.pub-cache -w /workspace/apps/clinical ghcr.io/cirruslabs/flutter:stable <COMMAND>
```

To run in another folder, change `-w`. For example, use `-w /workspace/packages/core` for core.

To run several commands, use `sh -c "cmd1 && cmd2"` as `<COMMAND>`.

**Check command** (run after every task; this is the only verification you run). Use the base command, with `<COMMAND>` set to:
```
sh -c "cd /workspace/packages/core && flutter pub get && dart analyze . && cd /workspace/apps/clinical && flutter pub get && dart analyze ."
```
Read the output. Any line starting with `error` means the task is not done.

**Adding a package:** `<COMMAND>` = `flutter pub add flutter_animate` (with `-w` set to the package folder).

**Reading package source** (to check a shadcn constructor). `<COMMAND>` = `sh -c "flutter pub get >/dev/null && grep -rn 'class TextField ' -A60 /root/.pub-cache/hosted/pub.dev/shadcn_flutter-0.0.52/lib"`. Replace `TextField` with the class you need.

**Do not:**
- run `flutter run`, `flutter build`, `flutter test`, `docker compose up` or `docker build` (the user does that, see the final checklist);
- add a Dockerfile, change `apps/clinical/Dockerfile`, or change `docker-compose.yaml`;
- commit `.dart_tool/` or anything under `build/`.

Running `pub get` in the container rewrites `.dart_tool/package_config.json` with container paths (`/workspace`, `/root/.pub-cache`). That's expected; it is already that way in this repo.

---

## Phase 1: Tokens and colour cleanup

### 1.1 `packages/core/lib/constants/app_colors.dart`
Change **only these values** (keep every constant name):

| Constant | Old | New | Reason |
|---|---|---|---|
| `secondaryContainer` | `0xFFDEE8DF` | `0xFFE0F2FE` | remove the leftover green-grey |
| `error` | `0xFFB3402F` | `0xFFDC2626` | clean clinical red |
| `errorContainer` | `0xFFF8DCD4` | `0xFFFEE2E2` | |
| `onErrorContainer` | `0xFF4A1F18` | `0xFF7F1D1D` | |
| `success` | `0xFF0EA5E9` | `0xFF16A34A` | success was blue, which is wrong |
| `successContainer` | `0xFFE3ECE4` | `0xFFF0FDF4` | |
| `warningContainer` | `0xFFF8EBD7` | `0xFFFEF3C7` | |
| `surfaceContainerLow` | `0xFFF6F1E8` | `0xFFF1F5F9` | remove the warm beige |
| `surfaceContainerHigh` | `0xFFE9E1D4` | `0xFFE2E8F0` | |
| `surfaceContainerHighest` | `0xFFE0D6C6` | `0xFFCBD5E1` | |
| `outline` | `0xFF9B8F83` | `0xFF94A3B8` | |
| `critical` | `0xFFB3402F` | `0xFFDC2626` | |
| `stable` | `0xFF0EA5E9` | `0xFF16A34A` | |

### 1.2 New file `packages/core/lib/constants/brand_colors.dart`
```dart
import 'dart:ui';

/// Brand colours. Single source of truth for logo, splash and icons.
class BrandColors {
  BrandColors._();

  static const Color blue = Color(0xFF2563EB);
  static const Color teal = Color(0xFF14B8A6);
  static const Color canvasLight = Color(0xFFF8FAFC);
  static const Color canvasDark = Color(0xFF0B1220);
}
```

### 1.3 `packages/core/lib/widgets/health_ui.dart`: `HealthPalette`
Change only:
- `teal` → `Color(0xFF14B8A6)`
- `mint` → `Color(0xFF10B981)`
- `coral` → `Color(0xFFDC2626)`

Change nothing else in this step.

### 1.4 `packages/core/lib/theme/app_theme.dart`
- `light()`: `chart2: const Color(0xFF0EA5E9)` → `chart2: const Color(0xFF14B8A6)`.
- `dark()`: `destructive: const Color(0xFFF87171)` stays the same.
- Nothing else changes. `radius: 0.5` stays.

### 1.5 `packages/core/lib/constants/app_radius.dart`
Replace the getters as follows. Keep the `double` constants unchanged.
```dart
  static BorderRadius get cardRadius => BorderRadius.circular(lg);   // 16 (was 24)
  static BorderRadius get bentoRadius => BorderRadius.circular(lg);  // 16 (was 20)
  static BorderRadius get buttonRadius => BorderRadius.circular(md); // 12
  static BorderRadius get chipRadius => BorderRadius.circular(sm);   // 8
  static BorderRadius get inputRadius => BorderRadius.circular(md);  // 12
  static BorderRadius get iconRadius => BorderRadius.circular(md);   // 12 (was 16)
  static BorderRadius get sheetRadius => const BorderRadius.vertical(
        top: Radius.circular(20),
      );
```

### 1.6 `packages/core/lib/utils/responsive.dart`
**Add** the following above `class Responsive`, and keep the existing `Responsive` class unchanged:
```dart
/// Layout breakpoints used by the app shell.
/// compact  < 600   → bottom navigation
/// medium   600–1023 → collapsed icon rail
/// expanded >= 1024  → full sidebar
class Breakpoints {
  Breakpoints._();
  static const double compact = 600;
  static const double expanded = 1024;
}

enum WindowSize { compact, medium, expanded }

WindowSize windowSizeOf(BuildContext context) {
  final w = MediaQuery.sizeOf(context).width;
  if (w < Breakpoints.compact) return WindowSize.compact;
  if (w < Breakpoints.expanded) return WindowSize.medium;
  return WindowSize.expanded;
}
```

**Done when:** `dart analyze` in `packages/core` and `apps/clinical` reports 0 errors. Commit `ui: tokens and colour cleanup`.

---

## Phase 2: Brand assets, native splash, web shell

### 2.1 Create the SVG sources (copy exactly)
Create folder `apps/clinical/assets/brand/`.

**`logo_mark.svg`** (the rounded tile, used for the splash and in-app logo reference):
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2563EB"/>
      <stop offset="1" stop-color="#14B8A6"/>
    </linearGradient>
  </defs>
  <rect width="96" height="96" rx="24" fill="url(#g)"/>
  <path d="M66 30 A25.5 25.5 0 1 0 66 66" fill="none" stroke="#FFFFFF" stroke-width="8" stroke-linecap="round"/>
  <path d="M34 48 H44 L49 38 L55 58 L60 48 H70" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
```

**`app_icon_full.svg`** is the same as `logo_mark.svg`, except that the `<rect>` has `rx="0"` (a square; the OS applies its own rounding).

**`app_icon_background.svg`**:
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2563EB"/>
      <stop offset="1" stop-color="#14B8A6"/>
    </linearGradient>
  </defs>
  <rect width="96" height="96" fill="url(#g)"/>
</svg>
```

**`app_icon_foreground.svg`** (glyph only, scaled 0.8 to sit inside the Android adaptive-icon safe zone):
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
  <g transform="translate(48 48) scale(0.8) translate(-48 -48)">
    <path d="M66 30 A25.5 25.5 0 1 0 66 66" fill="none" stroke="#FFFFFF" stroke-width="8" stroke-linecap="round"/>
    <path d="M34 48 H44 L49 38 L55 58 L60 48 H70" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>
```

**`splash_logo_android12.svg`** is the mark (352 px) centred on a transparent 1152 px canvas. Android 12+ shows the splash icon inside a circle, so it needs this padding.
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1152 1152">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2563EB"/>
      <stop offset="1" stop-color="#14B8A6"/>
    </linearGradient>
  </defs>
  <g transform="translate(400 400) scale(3.6666667)">
    <rect width="96" height="96" rx="24" fill="url(#g)"/>
    <path d="M66 30 A25.5 25.5 0 1 0 66 66" fill="none" stroke="#FFFFFF" stroke-width="8" stroke-linecap="round"/>
    <path d="M34 48 H44 L49 38 L55 58 L60 48 H70" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>
```

### 2.2 Export the PNGs (inside Docker)
Use `rsvg-convert` **inside the container**. It isn't in the image by default, so the command installs it first.

Use the §0.7 base command with `-w /workspace`, and `<COMMAND>` set to the following (one line):
```
sh -c "apt-get update -qq && apt-get install -y -qq librsvg2-bin >/dev/null && B=apps/clinical/assets/brand && W=apps/clinical/web && rsvg-convert -w 352 -h 352 $B/logo_mark.svg -o $B/splash_logo.png && rsvg-convert -w 1152 -h 1152 $B/splash_logo_android12.svg -o $B/splash_logo_android12.png && rsvg-convert -w 1024 -h 1024 $B/app_icon_full.svg -o $B/app_icon.png && rsvg-convert -w 1024 -h 1024 $B/app_icon_background.svg -o $B/app_icon_background.png && rsvg-convert -w 1024 -h 1024 $B/app_icon_foreground.svg -o $B/app_icon_foreground.png && rsvg-convert -w 32 -h 32 $B/logo_mark.svg -o $W/favicon.png && rsvg-convert -w 192 -h 192 $B/logo_mark.svg -o $W/icons/Icon-192.png && rsvg-convert -w 512 -h 512 $B/logo_mark.svg -o $W/icons/Icon-512.png && rsvg-convert -w 192 -h 192 $B/app_icon_full.svg -o $W/icons/Icon-maskable-192.png && rsvg-convert -w 512 -h 512 $B/app_icon_full.svg -o $W/icons/Icon-maskable-512.png && ls -la $B $W/icons"
```
- **PowerShell:** wrap the whole `sh -c "…"` argument in **single quotes** instead (`sh -c '…'`), so PowerShell does not expand `$B` and `$W`.
- **Git Bash:** keep the double quotes, but escape every `$` as `\$`.

If the command fails, stop and ask the user (§0.5).

What it produces:

| Output file | Source | Size (px) | Notes |
|---|---|---|---|
| `apps/clinical/assets/brand/splash_logo.png` | `logo_mark.svg` | 352×352 | |
| `apps/clinical/assets/brand/splash_logo_android12.png` | `splash_logo_android12.svg` | 1152×1152 | transparent padding around the mark |
| `apps/clinical/assets/brand/app_icon.png` | `app_icon_full.svg` | 1024×1024 | |
| `apps/clinical/assets/brand/app_icon_background.png` | `app_icon_background.svg` | 1024×1024 | |
| `apps/clinical/assets/brand/app_icon_foreground.png` | `app_icon_foreground.svg` | 1024×1024 | transparent background |
| `apps/clinical/web/favicon.png` | `logo_mark.svg` | 32×32 | overwrite |
| `apps/clinical/web/icons/Icon-192.png` | `logo_mark.svg` | 192×192 | overwrite |
| `apps/clinical/web/icons/Icon-512.png` | `logo_mark.svg` | 512×512 | overwrite |
| `apps/clinical/web/icons/Icon-maskable-192.png` | `app_icon_full.svg` | 192×192 | overwrite |
| `apps/clinical/web/icons/Icon-maskable-512.png` | `app_icon_full.svg` | 512×512 | overwrite |

### 2.3 `apps/clinical/pubspec.yaml`
1. Using the §0.7 base command (`-w /workspace/apps/clinical`), run:
   `<COMMAND>` = `sh -c "flutter pub add flutter_animate && flutter pub add dev:flutter_native_splash dev:flutter_launcher_icons"`
2. Under `flutter: assets:` add the line `- assets/brand/`.
3. Append these top-level blocks at the end of the file:
```yaml
flutter_native_splash:
  color: "#F8FAFC"
  color_dark: "#0B1220"
  image: assets/brand/splash_logo.png
  image_dark: assets/brand/splash_logo.png
  android_12:
    image: assets/brand/splash_logo_android12.png
    image_dark: assets/brand/splash_logo_android12.png
    color: "#F8FAFC"
    color_dark: "#0B1220"
  web: false
  ios: true
  android: true

flutter_launcher_icons:
  android: true
  ios: true
  image_path: assets/brand/app_icon.png
  remove_alpha_ios: true
  adaptive_icon_background: assets/brand/app_icon_background.png
  adaptive_icon_foreground: assets/brand/app_icon_foreground.png
  web:
    generate: false
```
4. Using the §0.7 base command (`-w /workspace/apps/clinical`), run:
   `<COMMAND>` = `sh -c "flutter pub get && dart run flutter_native_splash:create && dart run flutter_launcher_icons"`

   This edits files under `android/` and `ios/`. Editing iOS files in Linux is fine; nothing is compiled. Commit the generated files.

Also add `flutter_animate` to **`packages/core`**, because the core motion widgets use it. Use the §0.7 base command with `-w /workspace/packages/core` and `<COMMAND>` = `flutter pub add flutter_animate`.

### 2.4 App name on Android
In `apps/clinical/android/app/src/main/AndroidManifest.xml`, set `android:label="Clinical Curator"`. Change only that attribute.

### 2.5 `apps/clinical/web/manifest.json`
Change only these keys:
```json
"name": "Clinical Curator",
"short_name": "Curator",
"background_color": "#F8FAFC",
"theme_color": "#2563EB",
"description": "Clinical Curator: patient records, bookings and care, in one place.",
```

### 2.6 `apps/clinical/web/index.html`: branded loader
Replace the whole file with the following. Keep `$FLUTTER_BASE_HREF` and `flutter_bootstrap.js` exactly as they are.
```html
<!DOCTYPE html>
<html>
<head>
  <base href="$FLUTTER_BASE_HREF">
  <meta charset="UTF-8">
  <meta content="IE=Edge" http-equiv="X-UA-Compatible">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="Clinical Curator: patient records, bookings and care, in one place.">
  <meta name="theme-color" content="#F8FAFC" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#0B1220" media="(prefers-color-scheme: dark)">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="default">
  <meta name="apple-mobile-web-app-title" content="Clinical Curator">
  <link rel="apple-touch-icon" href="icons/Icon-192.png">
  <link rel="icon" type="image/png" href="favicon.png"/>
  <title>Clinical Curator</title>
  <link rel="manifest" href="manifest.json">
  <style>
    html, body { margin: 0; height: 100%; background: #F8FAFC; }
    @media (prefers-color-scheme: dark) { html, body { background: #0B1220; } }
    #cc-splash {
      position: fixed; inset: 0; z-index: 9999;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      background: inherit; transition: opacity 250ms ease-out;
    }
    #cc-splash.cc-hide { opacity: 0; pointer-events: none; }
    #cc-splash svg { width: 88px; height: 88px; }
    #cc-splash .cc-draw {
      stroke-dasharray: 1; stroke-dashoffset: 1;
      animation: cc-draw 700ms cubic-bezier(.33, 1, .68, 1) forwards;
    }
    #cc-splash .cc-pulse { animation-delay: 300ms; }
    @keyframes cc-draw { to { stroke-dashoffset: 0; } }
    #cc-splash .cc-bar {
      margin-top: 28px; width: 120px; height: 2px; border-radius: 2px; overflow: hidden;
      background: rgba(100, 116, 139, .18); opacity: 0;
      animation: cc-fade-in 300ms ease-out 900ms forwards;
    }
    #cc-splash .cc-bar::after {
      content: ""; display: block; width: 40%; height: 100%; background: #2563EB;
      animation: cc-slide 1100ms ease-in-out infinite;
    }
    @keyframes cc-fade-in { to { opacity: 1; } }
    @keyframes cc-slide { from { transform: translateX(-100%); } to { transform: translateX(250%); } }
    @media (prefers-reduced-motion: reduce) {
      #cc-splash .cc-draw { animation: none; stroke-dashoffset: 0; }
      #cc-splash .cc-bar::after { animation: none; }
    }
  </style>
</head>
<body>
  <div id="cc-splash" aria-label="Loading Clinical Curator" role="progressbar">
    <svg viewBox="0 0 96 96" aria-hidden="true">
      <defs>
        <linearGradient id="ccg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#2563EB"/>
          <stop offset="1" stop-color="#14B8A6"/>
        </linearGradient>
      </defs>
      <rect width="96" height="96" rx="24" fill="url(#ccg)"/>
      <path class="cc-draw" pathLength="1" d="M66 30 A25.5 25.5 0 1 0 66 66" fill="none" stroke="#FFFFFF" stroke-width="8" stroke-linecap="round"/>
      <path class="cc-draw cc-pulse" pathLength="1" d="M34 48 H44 L49 38 L55 58 L60 48 H70" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
    <div class="cc-bar"></div>
  </div>
  <script>
    window.addEventListener('flutter-first-frame', function () {
      var el = document.getElementById('cc-splash');
      if (!el) return;
      el.classList.add('cc-hide');
      setTimeout(function () { el.remove(); }, 300);
    });
  </script>
  <script src="flutter_bootstrap.js" async></script>
</body>
</html>
```

**Done when:** the files exist, both generators ran without error, and `dart analyze` is clean. Commit `ui: brand assets and splash config`.

---

## Phase 3: Motion foundation, brand widgets, in-app splash, bootstrap

### 3.1 New file `packages/core/lib/theme/motion.dart`
```dart
import 'package:flutter/widgets.dart';

/// Motion tokens. Every animation in the app uses these.
class AppMotion {
  AppMotion._();

  static const Duration fast = Duration(milliseconds: 150);
  static const Duration base = Duration(milliseconds: 220);
  static const Duration slow = Duration(milliseconds: 320);
  static const Duration stagger = Duration(milliseconds: 40);

  static const Curve enter = Curves.easeOutCubic;
  static const Curve exit = Curves.easeInCubic;
  static const Curve standard = Curves.easeInOutCubic;

  /// True when the OS asks to reduce motion. Animations must then skip or be instant.
  static bool reduced(BuildContext context) =>
      MediaQuery.maybeDisableAnimationsOf(context) ?? false;
}
```

### 3.2 New file `packages/core/lib/widgets/brand/brand_mark.dart`
```dart
import 'dart:math' as math;
import 'dart:ui' show PathMetric;

import 'package:shadcn_flutter/shadcn_flutter.dart';

import '../../constants/brand_colors.dart';

/// The Clinical Curator logo.
/// [showTile] true  → gradient rounded tile with white glyph (default).
/// [showTile] false → glyph only, painted in [glyphColor] (for dark/blue panels).
/// [pulseHighlight] 0..1 draws a soft glow travelling along the pulse line (splash only).
class BrandMark extends StatelessWidget {
  const BrandMark({
    super.key,
    this.size = 40,
    this.showTile = true,
    this.glyphColor = const Color(0xFFFFFFFF),
    this.pulseHighlight,
  });

  final double size;
  final bool showTile;
  final Color glyphColor;
  final double? pulseHighlight;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: 'Clinical Curator',
      image: true,
      child: SizedBox.square(
        dimension: size,
        child: CustomPaint(
          painter: _BrandMarkPainter(
            showTile: showTile,
            glyphColor: glyphColor,
            pulseHighlight: pulseHighlight,
          ),
        ),
      ),
    );
  }
}

class _BrandMarkPainter extends CustomPainter {
  _BrandMarkPainter({
    required this.showTile,
    required this.glyphColor,
    required this.pulseHighlight,
  });

  final bool showTile;
  final Color glyphColor;
  final double? pulseHighlight;

  @override
  void paint(Canvas canvas, Size size) {
    final s = size.width / 96.0;
    final rect = Offset.zero & size;

    if (showTile) {
      final tile = Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [BrandColors.blue, BrandColors.teal],
        ).createShader(rect);
      canvas.drawRRect(
        RRect.fromRectAndRadius(rect, Radius.circular(24 * s)),
        tile,
      );
    }

    final arcPaint = Paint()
      ..color = glyphColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = 8 * s
      ..strokeCap = StrokeCap.round;
    canvas.drawArc(
      Rect.fromCircle(center: Offset(48 * s, 48 * s), radius: 25.5 * s),
      -math.pi / 4,
      -3 * math.pi / 2,
      false,
      arcPaint,
    );

    final pulse = Path()
      ..moveTo(34 * s, 48 * s)
      ..lineTo(44 * s, 48 * s)
      ..lineTo(49 * s, 38 * s)
      ..lineTo(55 * s, 58 * s)
      ..lineTo(60 * s, 48 * s)
      ..lineTo(70 * s, 48 * s);
    final pulsePaint = Paint()
      ..color = glyphColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = 5 * s
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    canvas.drawPath(pulse, pulsePaint);

    final h = pulseHighlight;
    if (h != null && h > 0 && h < 1) {
      final PathMetric metric = pulse.computeMetrics().first;
      final len = metric.length;
      final seg = len * 0.3;
      final end = (len + seg) * h;
      final start = end - seg;
      final glow = metric.extractPath(
        start.clamp(0.0, len),
        end.clamp(0.0, len),
      );
      canvas.drawPath(
        glow,
        Paint()
          ..color = glyphColor.withValues(alpha: 0.9)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 7 * s
          ..strokeCap = StrokeCap.round
          ..maskFilter = MaskFilter.blur(BlurStyle.normal, 3 * s),
      );
    }
  }

  @override
  bool shouldRepaint(_BrandMarkPainter old) =>
      old.showTile != showTile ||
      old.glyphColor != glyphColor ||
      old.pulseHighlight != pulseHighlight;
}

/// "Clinical Curator" wordmark. "Curator" is lighter and muted.
class BrandWordmark extends StatelessWidget {
  const BrandWordmark({super.key, this.fontSize = 18, this.color});

  final double fontSize;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final main = color ?? colors.foreground;
    return Text.rich(
      TextSpan(
        children: [
          TextSpan(
            text: 'Clinical ',
            style: TextStyle(fontWeight: FontWeight.w700, color: main),
          ),
          TextSpan(
            text: 'Curator',
            style: TextStyle(
              fontWeight: FontWeight.w500,
              color: color != null ? main.withValues(alpha: 0.75) : colors.mutedForeground,
            ),
          ),
        ],
      ),
      style: TextStyle(fontSize: fontSize, letterSpacing: -0.3, height: 1.1),
      maxLines: 1,
      softWrap: false,
      overflow: TextOverflow.clip,
    );
  }
}
```
If `PathMetric` or `MaskFilter` fail to resolve, change the `dart:ui` import to `import 'dart:ui';` (no `show`).

### 3.3 New folder `packages/core/lib/widgets/motion/`

**`fade_slide_in.dart`**
```dart
import 'package:flutter_animate/flutter_animate.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

import '../../theme/motion.dart';

/// Entrance animation: fade + 12px rise. Use [index] for stagger (capped at 8).
/// Use ONLY on non-lazy children (Column sections, the first cards on a page).
/// Do NOT wrap every item of a long ListView.builder.
class FadeSlideIn extends StatelessWidget {
  const FadeSlideIn({super.key, required this.child, this.index = 0, this.offsetY = 12});

  final Widget child;
  final int index;
  final double offsetY;

  @override
  Widget build(BuildContext context) {
    if (AppMotion.reduced(context)) return child;
    final i = index.clamp(0, 8);
    return child
        .animate(delay: AppMotion.stagger * i)
        .fadeIn(duration: AppMotion.slow, curve: AppMotion.enter)
        .moveY(begin: offsetY, end: 0, duration: AppMotion.slow, curve: AppMotion.enter);
  }
}
```

**`pressable.dart`**
```dart
import 'package:flutter/services.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

import '../../theme/motion.dart';

/// Press feedback: scales to [pressedScale] while held, shows a click cursor on web.
class Pressable extends StatefulWidget {
  const Pressable({super.key, required this.child, this.onTap, this.pressedScale = 0.98});

  final Widget child;
  final VoidCallback? onTap;
  final double pressedScale;

  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> {
  bool _down = false;

  void _set(bool v) {
    if (_down != v) setState(() => _down = v);
  }

  @override
  Widget build(BuildContext context) {
    if (widget.onTap == null) return widget.child;
    final reduced = AppMotion.reduced(context);
    return MouseRegion(
      cursor: SystemMouseCursors.click,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: (_) => _set(true),
        onTapUp: (_) => _set(false),
        onTapCancel: () => _set(false),
        onTap: widget.onTap,
        child: AnimatedScale(
          scale: (_down && !reduced) ? widget.pressedScale : 1.0,
          duration: AppMotion.fast,
          curve: AppMotion.enter,
          child: widget.child,
        ),
      ),
    );
  }
}
```

**`animated_count.dart`**
```dart
import 'package:shadcn_flutter/shadcn_flutter.dart';

import '../../theme/motion.dart';

/// Number that counts up to [value]. Uses tabular figures so digits don't jitter.
class AnimatedCount extends StatelessWidget {
  const AnimatedCount({
    super.key,
    required this.value,
    this.decimals = 0,
    this.prefix = '',
    this.suffix = '',
    this.style,
  });

  final num value;
  final int decimals;
  final String prefix;
  final String suffix;
  final TextStyle? style;

  @override
  Widget build(BuildContext context) {
    final s = (style ?? const TextStyle()).copyWith(
      fontFeatures: const [FontFeature.tabularFigures()],
    );
    String fmt(double v) => '$prefix${v.toStringAsFixed(decimals)}$suffix';
    if (AppMotion.reduced(context)) return Text(fmt(value.toDouble()), style: s);
    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0, end: value.toDouble()),
      duration: const Duration(milliseconds: 700),
      curve: AppMotion.enter,
      builder: (context, v, _) => Text(fmt(v), style: s),
    );
  }
}
```

**`success_check.dart`**
```dart
import 'dart:math' as math;

import 'package:shadcn_flutter/shadcn_flutter.dart';

import '../../theme/clinical_colors.dart';

/// Calm success animation: circle draws, then a check mark draws. ~700ms, plays once.
class SuccessCheck extends StatefulWidget {
  const SuccessCheck({super.key, this.size = 72, this.color});

  final double size;
  final Color? color;

  @override
  State<SuccessCheck> createState() => _SuccessCheckState();
}

class _SuccessCheckState extends State<SuccessCheck> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 700),
  );
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    final reduced = MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    if (reduced) {
      _c.value = 1;
    } else {
      _c.forward();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final color = widget.color ?? Theme.of(context).colorScheme.success;
    return SizedBox.square(
      dimension: widget.size,
      child: AnimatedBuilder(
        animation: _c,
        builder: (context, _) => CustomPaint(
          painter: _CheckPainter(Curves.easeOutCubic.transform(_c.value), color),
        ),
      ),
    );
  }
}

class _CheckPainter extends CustomPainter {
  _CheckPainter(this.p, this.color);
  final double p;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final stroke = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = w * 0.06
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    canvas.drawCircle(
      Offset(w / 2, w / 2),
      w * 0.46,
      Paint()..color = color.withValues(alpha: 0.10),
    );

    final circleT = (p / 0.55).clamp(0.0, 1.0);
    canvas.drawArc(
      Rect.fromCircle(center: Offset(w / 2, w / 2), radius: w * 0.40),
      -math.pi / 2,
      2 * math.pi * circleT,
      false,
      stroke,
    );

    final checkT = ((p - 0.45) / 0.55).clamp(0.0, 1.0);
    if (checkT > 0) {
      final path = Path()
        ..moveTo(w * 0.30, w * 0.52)
        ..lineTo(w * 0.44, w * 0.66)
        ..lineTo(w * 0.71, w * 0.38);
      final metric = path.computeMetrics().first;
      canvas.drawPath(metric.extractPath(0, metric.length * checkT), stroke);
    }
  }

  @override
  bool shouldRepaint(_CheckPainter old) => old.p != p || old.color != color;
}
```

**`shell_fade.dart`** (used by the app shell when switching tabs; it does **not** change keys, so tab state is preserved):
```dart
import 'package:shadcn_flutter/shadcn_flutter.dart';

import '../../theme/motion.dart';

/// Fades its child in whenever [index] changes. Keeps the same child element
/// (no key change), so IndexedStack/StatefulShellRoute state is preserved.
class ShellFade extends StatefulWidget {
  const ShellFade({super.key, required this.index, required this.child});

  final int index;
  final Widget child;

  @override
  State<ShellFade> createState() => _ShellFadeState();
}

class _ShellFadeState extends State<ShellFade> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: AppMotion.base,
    value: 1,
  );
  late final Animation<double> _opacity = Tween<double>(begin: 0.35, end: 1)
      .animate(CurvedAnimation(parent: _c, curve: AppMotion.enter));

  @override
  void didUpdateWidget(ShellFade oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.index != widget.index && !AppMotion.reduced(context)) {
      _c.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) =>
      FadeTransition(opacity: _opacity, child: widget.child);
}
```

**`motion.dart`** (a barrel in the same folder):
```dart
export 'animated_count.dart';
export 'fade_slide_in.dart';
export 'pressable.dart';
export 'shell_fade.dart';
export 'success_check.dart';
```

### 3.4 Upgrade existing widgets in `packages/core/lib/widgets/health_ui.dart`
1. **`HealthCard`.** If `onTap != null`, return `Pressable(onTap: onTap, child: card)` instead of the current `GestureDetector(...)`. Add `import 'motion/pressable.dart';`.
2. **`HealthRing`.** Animate the value on first paint. Replace the `CustomPaint(...)` in `build` with:
```dart
      child: TweenAnimationBuilder<double>(
        tween: Tween<double>(begin: 0, end: value.clamp(0, 1).toDouble()),
        duration: const Duration(milliseconds: 700),
        curve: Curves.easeOutCubic,
        builder: (context, v, inner) => CustomPaint(
          painter: _RingPainter(
            value: v,
            strokeWidth: strokeWidth,
            color: color,
            trackColor: trackColor ?? Colors.white.withValues(alpha: 0.22),
          ),
          child: inner,
        ),
        child: Center(child: child),
      ),
```
3. **`HealthQuickAction`.** If it uses a `GestureDetector` with `onTap`, wrap the same child in `Pressable(onTap: onTap, child: …)` instead. Keep everything else.

### 3.5 Splash route name
In `packages/core/lib/router/route_names.dart`, add `static const splash = '/splash';` next to `login`.

### 3.6 New provider `apps/clinical/lib/domain/providers/app_ready_provider.dart`
```dart
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Becomes true once startup (session restore + minimum splash time) is done.
/// The router keeps the user on /splash until this is true.
final appReadyProvider = StateProvider<bool>((ref) => false);
```

### 3.7 New screen `apps/clinical/lib/features/splash/splash_screen.dart`
The native splash (and the web loader) shows the **complete** mark centred at 88 px. This screen starts from the same picture, so there is no jump. Then it plays:
1. one gentle "heartbeat" scale (1.0 → 1.05 → 1.0) with a glow travelling along the pulse;
2. the mark lifts 8 px while the wordmark fades and rises in.

If startup takes longer than 1.6 s, a small spinner appears.
```dart
import 'dart:async';

import 'package:cc_core/theme/motion.dart';
import 'package:cc_core/widgets/brand/brand_mark.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1100),
  );

  late final Animation<double> _beat = TweenSequence<double>([
    TweenSequenceItem(tween: Tween(begin: 1.0, end: 1.05), weight: 1),
    TweenSequenceItem(tween: Tween(begin: 1.05, end: 1.0), weight: 1),
  ]).animate(CurvedAnimation(parent: _c, curve: const Interval(0.0, 0.45, curve: Curves.easeInOut)));

  late final Animation<double> _glow =
      CurvedAnimation(parent: _c, curve: const Interval(0.05, 0.60, curve: Curves.easeInOut));

  late final Animation<double> _lift = Tween<double>(begin: 0, end: -8)
      .animate(CurvedAnimation(parent: _c, curve: const Interval(0.45, 0.85, curve: Curves.easeOutCubic)));

  late final Animation<double> _word =
      CurvedAnimation(parent: _c, curve: const Interval(0.50, 1.0, curve: Curves.easeOutCubic));

  Timer? _slowTimer;
  bool _showSpinner = false;
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (AppMotion.reduced(context)) {
      _c.value = 1;
    } else {
      _c.forward();
    }
    _slowTimer = Timer(const Duration(milliseconds: 1600), () {
      if (mounted) setState(() => _showSpinner = true);
    });
  }

  @override
  void dispose() {
    _slowTimer?.cancel();
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return ColoredBox(
      color: colors.background,
      child: Center(
        child: AnimatedBuilder(
          animation: _c,
          builder: (context, _) {
            final g = _glow.value;
            return Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Transform.translate(
                  offset: Offset(0, _lift.value),
                  child: Transform.scale(
                    scale: _beat.value,
                    child: BrandMark(size: 88, pulseHighlight: (g > 0 && g < 1) ? g : null),
                  ),
                ),
                const SizedBox(height: 20),
                Opacity(
                  opacity: _word.value,
                  child: Transform.translate(
                    offset: Offset(0, 8 * (1 - _word.value)),
                    child: const BrandWordmark(fontSize: 22),
                  ),
                ),
                const SizedBox(height: 28),
                SizedBox(
                  height: 18,
                  child: AnimatedOpacity(
                    opacity: _showSpinner ? 1 : 0,
                    duration: AppMotion.base,
                    child: const SizedBox.square(
                      dimension: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    ),
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}
```
Note: the wordmark sits **below** the mark, so the mark is no longer exactly centred once the column lays out. That's acceptable: the mark moves at most ~25 px while the lift animates. Do **not** try to "fix" it with complex math.

If `CircularProgressIndicator(strokeWidth: 2)` doesn't compile, use `const CircularProgressIndicator()` (both forms are already used in this repo).

### 3.8 Bootstrap: `apps/clinical/lib/app.dart`
Replace `_bootstrap()` with the following. The logic is identical, but it now enforces a minimum splash time, always marks the app ready (even on error), and keeps `_checkVerification()` last.
```dart
  Future<void> _bootstrap() async {
    if (!mounted) return;
    final minSplash = Future<void>.delayed(const Duration(milliseconds: 1100));
    try {
      // Restore the previous session and the user's explicit role choice
      // before the router makes its first redirect decision.
      await ref.read(roleProvider.notifier).loadSavedRole();
      await ref.read(authProvider.notifier).checkAuthStatus();
      if (!mounted) return;
      final user = ref.read(authProvider).user;
      if (user != null) {
        await ref
            .read(roleProvider.notifier)
            .applyUserDefault(isPractitioner: user.isPractitioner);
      }
    } finally {
      await minSplash;
      if (mounted) ref.read(appReadyProvider.notifier).state = true;
    }
    _checkVerification();
  }
```
Add `import 'domain/providers/app_ready_provider.dart';`. Change nothing else in `app.dart`.

### 3.9 Router: `apps/clinical/lib/core/router/app_router.dart`
1. Add the imports `import '../../domain/providers/app_ready_provider.dart';` and `import '../../features/splash/splash_screen.dart';`.
2. `initialLocation: RouteNames.login` → `initialLocation: RouteNames.splash`.
3. At the **top** of the `redirect` callback, before the existing first line, insert:
```dart
      final ready = ref.read(appReadyProvider);
      final path = state.matchedLocation;
      if (!ready) {
        return path == RouteNames.splash ? null : RouteNames.splash;
      }
      if (path == RouteNames.splash) {
        if (!authState.isAuthenticated) return RouteNames.login;
        final u = authState.user;
        final type = (u != null && u.activeRole.isPractitioner) ? 'practitioner' : 'patient';
        if (ref.read(onboardingProvider.notifier).shouldShowOnboarding(type)) {
          return RouteNames.onboarding;
        }
        return _homeForRole(role);
      }
```
   Leave the rest of the existing redirect body unchanged below it.
4. Add the route as the **first** entry in `routes:`:
```dart
      GoRoute(path: RouteNames.splash, builder: (_, _) => const SplashScreen()),
```
   (Phase 4 converts it to a fade page.)
5. In `_RouterRefreshNotifier`, add `ref.listen(appReadyProvider, (_, _) => notifyListeners());`.
6. **Do NOT** change `ref.watch(authProvider)` or `ref.watch(roleProvider)` at the top of the provider, even though they recreate the router. That is existing behaviour and out of scope.

**Done when:** the §0.7 check command is clean. Commit `ui: motion foundation and splash`. Cold-start behaviour (splash → login or home, no login flash) is checked by the user later, from the final checklist; do not run the app yourself.

---

## Phase 4: Page transitions

Today every route uses `builder:`. Because the app uses `ShadcnApp` (not MaterialApp), go_router shows pages with **no transition at all**. We add one small helper.

### 4.1 New file `apps/clinical/lib/core/router/transitions.dart`
```dart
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
```
If iOS throws a localization or theme assertion from `CupertinoPage` at runtime, remove the `iosNative` branch (use the custom transition everywhere) and tell the user.

### 4.2 Convert the routes in `app_router.dart`
The pattern is purely mechanical: `builder: (_, state) => X` becomes `pageBuilder: (_, state) => buildPage(state, X, type: …)`.

For routes that used `(_, _)`, rename the second parameter to `state`.

For routes whose builder has a block body (`builder: (_, state) { final id = …; return X(...); }`), keep the body and change only the return: `pageBuilder: (_, state) { final id = …; return buildPage(state, X(...)); }`.

Example:
```dart
// before
GoRoute(parentNavigatorKey: _rootNavigatorKey, path: '/consent', builder: (_, _) => const ConsentManagementScreen()),
// after
GoRoute(parentNavigatorKey: _rootNavigatorKey, path: '/consent', pageBuilder: (_, state) => buildPage(state, const ConsentManagementScreen())),
```
Choose the `type` by path:

| Type | Paths |
|---|---|
| `RouteTransition.fade` | `RouteNames.splash`, `RouteNames.login`, `RouteNames.signup`, `RouteNames.register`, `RouteNames.onboarding` |
| `RouteTransition.modal` | `/service/ambulance`, `/booking`, `/booking/ai-triage`, `/clinical/start-encounter`, `/add-patient`, `/schedule-entry`, `/clinical/add-condition/:encounterId` |
| `RouteTransition.push` (default; omit `type`) | every other `GoRoute` |

**Shells.** For both `StatefulShellRoute.indexedStack(...)`, replace
`builder: (_, _, navigationShell) => AppScaffold(navigationShell: navigationShell),`
with
`pageBuilder: (_, state, navigationShell) => buildPage(state, AppScaffold(navigationShell: navigationShell), type: RouteTransition.fade),`.

**Inner tab routes** (the `GoRoute`s inside `StatefulShellBranch`) **stay as `builder:`**. Tab switching is animated by `ShellFade` in Phase 5.

Add `import 'transitions.dart';`.

Also remove the custom `PageRouteBuilder` fade in `apps/clinical/lib/features/ambulance/screens/ambulance_request_form_screen.dart:51-56` **only if** it navigates to a GoRouter route that is now animated. If it pushes a non-GoRouter widget, leave it.

**Done when:** `dart analyze` is clean. Commit `ui: page transitions`.

---

## Phase 5: Navigation shell

Rewrite the **navigation chrome** in `apps/clinical/lib/features/shared/widgets/app_scaffold.dart`. **Keep** `_ActiveAmbulanceCard` and `_UnverifiedBanner` as they are (only their placement changes). Keep `_items(role)` and its icons/labels, but add a `short` label.

### 5.1 New provider `apps/clinical/lib/domain/providers/sidebar_provider.dart`
```dart
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

class SidebarCollapsedNotifier extends StateNotifier<bool> {
  SidebarCollapsedNotifier() : super(false) {
    _load();
  }

  static const _key = 'nav_sidebar_collapsed';

  Future<void> _load() async {
    final prefs = await SharedPreferences.getInstance();
    state = prefs.getBool(_key) ?? false;
  }

  Future<void> toggle() async {
    state = !state;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_key, state);
  }
}

final sidebarCollapsedProvider =
    StateNotifierProvider<SidebarCollapsedNotifier, bool>((ref) => SidebarCollapsedNotifier());
```

### 5.2 New file `apps/clinical/lib/features/shared/widgets/app_side_nav.dart`
```dart
import 'package:cc_core/theme/motion.dart';
import 'package:cc_core/widgets/brand/brand_mark.dart';
import 'package:flutter/services.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

class NavEntry {
  const NavEntry({required this.icon, required this.label, required this.short});
  final IconData icon;
  final String label;
  final String short;
}

/// Sidebar (240px) or collapsed rail (72px) with a sliding active indicator.
class AppSideNav extends StatelessWidget {
  const AppSideNav({
    super.key,
    required this.entries,
    required this.selectedIndex,
    required this.onSelect,
    required this.collapsed,
    this.onToggleCollapsed,
    this.onSearch,
  });

  final List<NavEntry> entries;
  final int selectedIndex;
  final ValueChanged<int> onSelect;
  final bool collapsed;
  final VoidCallback? onToggleCollapsed;
  final VoidCallback? onSearch;

  static const double _itemHeight = 40;
  static const double _gap = 4;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return AnimatedContainer(
      duration: AppMotion.base,
      curve: AppMotion.standard,
      width: collapsed ? 72 : 240,
      decoration: BoxDecoration(
        color: colors.card,
        border: Border(right: BorderSide(color: colors.border)),
      ),
      child: ClipRect(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: EdgeInsets.fromLTRB(collapsed ? 20 : 18, 20, 12, 16),
              child: Row(
                children: [
                  const BrandMark(size: 32),
                  if (!collapsed) ...[
                    const SizedBox(width: 10),
                    const Expanded(child: BrandWordmark(fontSize: 15)),
                  ],
                ],
              ),
            ),
            if (onSearch != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                child: _SearchButton(collapsed: collapsed, onTap: onSearch!),
              ),
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: Stack(
                  children: [
                    AnimatedPositioned(
                      duration: AppMotion.base,
                      curve: AppMotion.standard,
                      top: selectedIndex * (_itemHeight + _gap),
                      left: 0,
                      right: 0,
                      height: _itemHeight,
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          color: colors.primary.withValues(alpha: 0.10),
                          borderRadius: BorderRadius.circular(10),
                        ),
                      ),
                    ),
                    Column(
                      children: [
                        for (var i = 0; i < entries.length; i++)
                          Padding(
                            padding: const EdgeInsets.only(bottom: _gap),
                            child: _SideNavTile(
                              entry: entries[i],
                              selected: i == selectedIndex,
                              collapsed: collapsed,
                              onTap: () => onSelect(i),
                            ),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
            if (onToggleCollapsed != null)
              Padding(
                padding: const EdgeInsets.all(12),
                child: _SideNavTile(
                  entry: NavEntry(
                    icon: collapsed ? LucideIcons.panelLeftOpen : LucideIcons.panelLeftClose,
                    label: 'Collapse',
                    short: 'Collapse',
                  ),
                  selected: false,
                  collapsed: collapsed,
                  onTap: onToggleCollapsed!,
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _SideNavTile extends StatefulWidget {
  const _SideNavTile({
    required this.entry,
    required this.selected,
    required this.collapsed,
    required this.onTap,
  });

  final NavEntry entry;
  final bool selected;
  final bool collapsed;
  final VoidCallback onTap;

  @override
  State<_SideNavTile> createState() => _SideNavTileState();
}

class _SideNavTileState extends State<_SideNavTile> {
  bool _hover = false;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final fg = widget.selected
        ? colors.primary
        : (_hover ? colors.foreground : colors.mutedForeground);
    return Semantics(
      button: true,
      selected: widget.selected,
      label: widget.entry.label,
      child: MouseRegion(
        cursor: SystemMouseCursors.click,
        onEnter: (_) => setState(() => _hover = true),
        onExit: (_) => setState(() => _hover = false),
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: widget.onTap,
          child: AnimatedContainer(
            duration: AppMotion.fast,
            height: AppSideNav._itemHeight,
            padding: const EdgeInsets.symmetric(horizontal: 12),
            decoration: BoxDecoration(
              color: (_hover && !widget.selected) ? colors.muted : const Color(0x00000000),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Row(
              mainAxisAlignment:
                  widget.collapsed ? MainAxisAlignment.center : MainAxisAlignment.start,
              children: [
                Icon(widget.entry.icon, size: 18, color: fg),
                if (!widget.collapsed) ...[
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      widget.entry.label,
                      maxLines: 1,
                      softWrap: false,
                      overflow: TextOverflow.clip,
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: widget.selected ? FontWeight.w600 : FontWeight.w500,
                        color: fg,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _SearchButton extends StatelessWidget {
  const _SearchButton({required this.collapsed, required this.onTap});
  final bool collapsed;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return MouseRegion(
      cursor: SystemMouseCursors.click,
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          height: 36,
          padding: const EdgeInsets.symmetric(horizontal: 10),
          decoration: BoxDecoration(
            color: colors.muted,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: colors.border),
          ),
          child: Row(
            mainAxisAlignment: collapsed ? MainAxisAlignment.center : MainAxisAlignment.start,
            children: [
              Icon(LucideIcons.search, size: 16, color: colors.mutedForeground),
              if (!collapsed) ...[
                const SizedBox(width: 8),
                Expanded(
                  child: Text('Search…',
                      maxLines: 1,
                      softWrap: false,
                      overflow: TextOverflow.clip,
                      style: TextStyle(fontSize: 13, color: colors.mutedForeground)),
                ),
                Text('Ctrl K', style: TextStyle(fontSize: 11, color: colors.mutedForeground)),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
```
If `LucideIcons.panelLeftOpen` / `panelLeftClose` don't exist, use `LucideIcons.chevronsRight` / `LucideIcons.chevronsLeft`.

### 5.3 New file `apps/clinical/lib/features/shared/widgets/app_bottom_nav.dart`
```dart
import 'package:cc_core/theme/motion.dart';
import 'package:flutter/services.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

import 'app_side_nav.dart' show NavEntry;

class AppBottomNav extends StatelessWidget {
  const AppBottomNav({
    super.key,
    required this.entries,
    required this.selectedIndex,
    required this.onSelect,
  });

  final List<NavEntry> entries;
  final int selectedIndex;
  final ValueChanged<int> onSelect;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Container(
      decoration: BoxDecoration(
        color: colors.card,
        border: Border(top: BorderSide(color: colors.border)),
      ),
      child: SafeArea(
        top: false,
        child: SizedBox(
          height: 64,
          child: Row(
            children: [
              for (var i = 0; i < entries.length; i++)
                Expanded(
                  child: _BottomNavItem(
                    entry: entries[i],
                    selected: i == selectedIndex,
                    onTap: () {
                      HapticFeedback.selectionClick();
                      onSelect(i);
                    },
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _BottomNavItem extends StatelessWidget {
  const _BottomNavItem({required this.entry, required this.selected, required this.onTap});
  final NavEntry entry;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final fg = selected ? colors.primary : colors.mutedForeground;
    return Semantics(
      button: true,
      selected: selected,
      label: entry.label,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            AnimatedContainer(
              duration: AppMotion.base,
              curve: AppMotion.enter,
              width: selected ? 52 : 36,
              height: 30,
              decoration: BoxDecoration(
                color: selected ? colors.primary.withValues(alpha: 0.12) : const Color(0x00000000),
                borderRadius: BorderRadius.circular(15),
              ),
              child: Icon(entry.icon, size: 20, color: fg),
            ),
            const SizedBox(height: 4),
            Text(
              entry.short,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 11,
                fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
                color: fg,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
```

### 5.4 New file `apps/clinical/lib/features/shared/widgets/command_palette.dart`
This is a keyboard-first quick jump (Ctrl/Cmd+K) on medium and expanded layouts. It uses `showDialog` and `Card`, both already used in this repo.
```dart
import 'package:cc_core/theme/motion.dart';
import 'package:flutter/services.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

class PaletteAction {
  const PaletteAction({required this.icon, required this.label, required this.run, this.group = 'Go to'});
  final IconData icon;
  final String label;
  final String group;
  final VoidCallback run;
}

Future<void> showCommandPalette(BuildContext context, List<PaletteAction> actions) {
  return showDialog<void>(
    context: context,
    builder: (ctx) => _CommandPalette(actions: actions),
  );
}

/// Wrap the desktop shell with this to open the palette on Ctrl+K / Cmd+K.
class CommandPaletteShortcut extends StatelessWidget {
  const CommandPaletteShortcut({super.key, required this.onOpen, required this.child});
  final VoidCallback onOpen;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return CallbackShortcuts(
      bindings: {
        const SingleActivator(LogicalKeyboardKey.keyK, control: true): onOpen,
        const SingleActivator(LogicalKeyboardKey.keyK, meta: true): onOpen,
      },
      child: Focus(autofocus: true, child: child),
    );
  }
}

class _CommandPalette extends StatefulWidget {
  const _CommandPalette({required this.actions});
  final List<PaletteAction> actions;

  @override
  State<_CommandPalette> createState() => _CommandPaletteState();
}

class _CommandPaletteState extends State<_CommandPalette> {
  final _query = TextEditingController();
  int _highlight = 0;

  @override
  void initState() {
    super.initState();
    _query.addListener(() => setState(() => _highlight = 0));
  }

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  List<PaletteAction> get _filtered {
    final q = _query.text.trim().toLowerCase();
    if (q.isEmpty) return widget.actions;
    return widget.actions.where((a) => a.label.toLowerCase().contains(q)).toList();
  }

  void _run(PaletteAction a) {
    Navigator.of(context).pop();
    a.run();
  }

  KeyEventResult _onKey(FocusNode node, KeyEvent e) {
    if (e is! KeyDownEvent && e is! KeyRepeatEvent) return KeyEventResult.ignored;
    final items = _filtered;
    if (e.logicalKey == LogicalKeyboardKey.arrowDown) {
      setState(() => _highlight = items.isEmpty ? 0 : (_highlight + 1) % items.length);
      return KeyEventResult.handled;
    }
    if (e.logicalKey == LogicalKeyboardKey.arrowUp) {
      setState(() => _highlight =
          items.isEmpty ? 0 : (_highlight - 1 + items.length) % items.length);
      return KeyEventResult.handled;
    }
    if (e.logicalKey == LogicalKeyboardKey.enter && items.isNotEmpty) {
      _run(items[_highlight.clamp(0, items.length - 1)]);
      return KeyEventResult.handled;
    }
    return KeyEventResult.ignored;
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final items = _filtered;
    return Align(
      alignment: const Alignment(0, -0.5),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 560, maxHeight: 440),
        child: Focus(
          onKeyEvent: _onKey,
          child: Card(
            padding: const EdgeInsets.all(8),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                TextField(
                  controller: _query,
                  autofocus: true,
                  placeholder: const Text('Type a page or action…'),
                ),
                const SizedBox(height: 8),
                Flexible(
                  child: items.isEmpty
                      ? Padding(
                          padding: const EdgeInsets.all(24),
                          child: Text('No matches',
                              textAlign: TextAlign.center,
                              style: TextStyle(color: colors.mutedForeground)),
                        )
                      : ListView.builder(
                          shrinkWrap: true,
                          itemCount: items.length,
                          itemBuilder: (context, i) {
                            final a = items[i];
                            final active = i == _highlight;
                            return MouseRegion(
                              cursor: SystemMouseCursors.click,
                              onEnter: (_) => setState(() => _highlight = i),
                              child: GestureDetector(
                                onTap: () => _run(a),
                                child: AnimatedContainer(
                                  duration: AppMotion.fast,
                                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                                  decoration: BoxDecoration(
                                    color: active ? colors.muted : const Color(0x00000000),
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: Row(
                                    children: [
                                      Icon(a.icon, size: 16, color: colors.mutedForeground),
                                      const SizedBox(width: 12),
                                      Expanded(child: Text(a.label, style: const TextStyle(fontSize: 14))),
                                      Text(a.group,
                                          style: TextStyle(fontSize: 11, color: colors.mutedForeground)),
                                    ],
                                  ),
                                ),
                              ),
                            );
                          },
                        ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
```
If `TextField(autofocus: true)` doesn't compile, remove `autofocus`, create a `FocusNode`, pass it as `focusNode:` (verify), and call `requestFocus()` in a post-frame callback in `initState`. If neither works, drop autofocus.

### 5.5 Rewrite `AppScaffold` (same file, same class name, same constructor)
1. Change `_NavItem` to carry `short`. For **every** item, set `short` equal to `label`, **except** the clinician "Dashboard", which gets `short: 'Home'`. Map `_NavItem` to `NavEntry(icon: selectedIcon, label: label, short: short)`.
2. Delete `const _kDesktopBreak = 768.0;`, and import `package:cc_core/utils/responsive.dart`.
3. Replace `build`, `_buildMobile`, `_buildBottomNav` and `_buildDesktop` with the following logic:

```dart
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final role = ref.watch(roleProvider);
    final entries = _items(role)
        .map((i) => NavEntry(icon: i.selectedIcon, label: i.label, short: i.short))
        .toList();
    final idx = navigationShell.currentIndex;
    final size = windowSizeOf(context);
    final user = ref.watch(authProvider).user;
    final showUnverified = user != null && user.isPractitioner && !user.isVerified;
    final activeAmbulance = ref.watch(activeAmbulanceRequestProvider);
    final offline = ref.watch(connectivityProvider).maybeWhen(
          data: (r) => r.contains(ConnectivityResult.none),
          orElse: () => false,
        );
    final body = ShellFade(index: idx, child: navigationShell);

    void select(int i) => navigationShell.goBranch(i, initialLocation: i == idx);

    final banners = <Widget>[
      if (offline) const _OfflineBanner(),
      if (showUnverified) const _UnverifiedBanner(),
    ];

    if (size == WindowSize.compact) {
      return Scaffold(
        headers: banners,
        footers: [
          if (activeAmbulance != null) _ActiveAmbulanceCard(request: activeAmbulance),
          AppBottomNav(entries: entries, selectedIndex: idx, onSelect: select),
        ],
        child: body,
      );
    }

    final canToggle = size == WindowSize.expanded;
    final collapsed = !canToggle || ref.watch(sidebarCollapsedProvider);
    void openPalette() => showCommandPalette(context, _paletteActions(context, role, entries, select));

    return CommandPaletteShortcut(
      onOpen: openPalette,
      child: Scaffold(
        child: Row(
          children: [
            AppSideNav(
              entries: entries,
              selectedIndex: idx,
              onSelect: select,
              collapsed: collapsed,
              onToggleCollapsed:
                  canToggle ? () => ref.read(sidebarCollapsedProvider.notifier).toggle() : null,
              onSearch: openPalette,
            ),
            Expanded(
              child: Column(
                children: [
                  ...banners,
                  Expanded(child: body),
                  if (activeAmbulance != null)
                    Align(
                      alignment: Alignment.centerRight,
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 420),
                        child: _ActiveAmbulanceCard(request: activeAmbulance),
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  List<PaletteAction> _paletteActions(
    BuildContext context,
    UserRole role,
    List<NavEntry> entries,
    void Function(int) select,
  ) {
    final nav = [
      for (var i = 0; i < entries.length; i++)
        PaletteAction(icon: entries[i].icon, label: entries[i].label, run: () => select(i)),
    ];
    PaletteAction push(IconData icon, String label, String path) =>
        PaletteAction(icon: icon, label: label, group: 'Action', run: () => context.push(path));
    final extra = switch (role) {
      UserRole.patient => [
          push(LucideIcons.calendarPlus, 'Book appointment', '/booking'),
          push(LucideIcons.calendarCheck, 'My appointments', '/booking/my-appointments'),
          push(LucideIcons.siren, 'Request ambulance', '/service/ambulance'),
          push(LucideIcons.video, 'Telemedicine', '/service/telemedicine'),
          push(LucideIcons.hospital, 'Hospitals', '/service/hospitals'),
          push(LucideIcons.flaskConical, 'Lab booking', '/service/lab-booking'),
          push(LucideIcons.pill, 'Pharmacy', '/service/pharmacy'),
          push(LucideIcons.shieldCheck, 'Consent', '/consent'),
          push(LucideIcons.bookOpen, 'User manual', RouteNames.userManual),
        ],
      UserRole.clinician => [
          push(LucideIcons.userPlus, 'Add patient', '/add-patient'),
          push(LucideIcons.stethoscope, 'Start encounter', '/clinical/start-encounter'),
          push(LucideIcons.clipboardList, 'Encounters', '/clinical/encounters'),
          push(LucideIcons.calendarPlus, 'New schedule entry', '/schedule-entry'),
          push(LucideIcons.settings, 'Clinician settings', '/clinician-settings'),
          push(LucideIcons.bookOpen, 'User manual', RouteNames.userManual),
        ],
      UserRole.admin => <PaletteAction>[],
    };
    return [...nav, ...extra];
  }
```
Required imports: `package:connectivity_plus/connectivity_plus.dart`, `../../../domain/providers/connectivity_provider.dart`, `../../../domain/providers/sidebar_provider.dart`, `package:cc_core/widgets/motion/shell_fade.dart`, `app_side_nav.dart`, `app_bottom_nav.dart`, `command_palette.dart`.

If any `LucideIcons.*` name above doesn't exist, swap it for a similar existing one; `grep` the repo for icons already in use.

4. Add `_OfflineBanner` next to `_UnverifiedBanner`. Copy `_UnverifiedBanner`'s structure exactly, with these differences:
   - icon `LucideIcons.wifiOff`;
   - text `'You are offline. Changes will sync when you reconnect.'`;
   - colours based on `colors.mutedForeground`, with background `colors.muted`.
5. **Banner entrance.** Wrap each banner's `Container` in `FadeSlideIn(offsetY: -8, child: …)`.

**Done when:** `dart analyze` is clean; the bottom nav shows below 600 px, a 72 px rail between 600 and 1023 px, and a 240 px collapsible sidebar from 1024 px; Ctrl+K opens the palette on wide layouts; tab state is preserved when switching tabs. Commit `ui: navigation shell`.

---

## Phase 6: Shared page polish

### 6.1 `packages/core/lib/widgets/sub_page_scaffold.dart` (used by 35 screens, which is the biggest lever)
Add two **optional** parameters, `this.subtitle` (`String?`) and `this.maxContentWidth = 1200` (`double`). Then:
- **Under the title**, when `subtitle != null`, show it at fontSize 12.5 in `colors.mutedForeground`. Put the title and subtitle in a `Column(crossAxisAlignment: start, mainAxisSize: min)`.
- **Below the `AppBar`** in `headers`, add a 1 px hairline: `Container(height: 1, color: colors.border)`.
- **Wrap `child`** as `Align(alignment: Alignment.topCenter, child: ConstrainedBox(constraints: BoxConstraints(maxWidth: maxContentWidth), child: child))`.
- **Change the back icon** to `LucideIcons.arrowLeft` with size 20.

Do not change anything else; every existing call site must still compile untouched.

### 6.2 New file `packages/core/lib/widgets/empty_state.dart`
```dart
import 'package:shadcn_flutter/shadcn_flutter.dart';

import 'motion/fade_slide_in.dart';

class EmptyState extends StatelessWidget {
  const EmptyState({
    super.key,
    required this.icon,
    required this.title,
    this.message,
    this.actionLabel,
    this.onAction,
  });

  final IconData icon;
  final String title;
  final String? message;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: FadeSlideIn(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 64,
                height: 64,
                decoration: BoxDecoration(
                  color: colors.primary.withValues(alpha: 0.08),
                  shape: BoxShape.circle,
                ),
                child: Icon(icon, size: 28, color: colors.primary),
              ),
              const SizedBox(height: 16),
              Text(title,
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: colors.foreground)),
              if (message != null) ...[
                const SizedBox(height: 6),
                ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 360),
                  child: Text(message!,
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 14, height: 1.4, color: colors.mutedForeground)),
                ),
              ],
              if (actionLabel != null && onAction != null) ...[
                const SizedBox(height: 20),
                PrimaryButton(onPressed: onAction, child: Text(actionLabel!)),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
```
**Apply it.** Run `grep -rn "Text('No " apps/clinical/lib/features`. For each hit that is the **only** content shown when a list is empty, replace that `Text` (and its wrapping `Center`/`Padding`, if any) with an `EmptyState`, using a relevant Lucide icon and the same text as the `title`. Don't touch hits that are inline labels inside a row or card.

### 6.3 New file `packages/core/lib/widgets/app_toast.dart`
```dart
import 'package:shadcn_flutter/shadcn_flutter.dart';

import '../theme/clinical_colors.dart';
import '../utils/responsive.dart';

/// Consistent toasts. Use for NEW code and for any toast in files you already touch.
/// Do NOT mass-migrate the existing showToast calls.
class AppToast {
  AppToast._();

  static void success(BuildContext context, String message) =>
      _show(context, message, LucideIcons.circleCheck, Theme.of(context).colorScheme.success);

  static void error(BuildContext context, String message) =>
      _show(context, message, LucideIcons.circleAlert, Theme.of(context).colorScheme.destructive);

  static void info(BuildContext context, String message) =>
      _show(context, message, LucideIcons.info, Theme.of(context).colorScheme.primary);

  static void _show(BuildContext context, String message, IconData icon, Color color) {
    final wide = MediaQuery.sizeOf(context).width >= Breakpoints.compact;
    showToast(
      context: context,
      location: wide ? ToastLocation.bottomRight : ToastLocation.bottomCenter,
      builder: (ctx, overlay) => SurfaceCard(
        child: Basic(
          leading: Icon(icon, size: 18, color: color),
          title: Text(message),
        ),
      ),
    );
  }
}
```
If `ToastLocation.bottomCenter` doesn't exist, use `ToastLocation.bottomRight` for both.

**Done when:** `dart analyze` is clean. Commit `ui: shared page polish`.

---

## Phase 7: Screen polish (in this order)

**Rules for this phase:**
- **Read the whole file before editing it.**
- Change only layout, styling and animation: never callbacks, controllers, validators, providers or navigation targets.
- If a file is larger than 800 lines, make the minimum edits listed and nothing more.

### 7.1 Login: `features/auth/screens/login_screen.dart`
1. **Logo.** At line ~186–194 (`_BrandPanel`) and line ~396–404 (`_NarrowLayout`) there is a `Container` with a white translucent background containing `Icon(LucideIcons.heartPulse, color: Colors.white, …)`. **Keep the Container**, and replace only the `Icon(...)` child with `BrandMark(size: <icon size + 6>, showTile: false)`. Use 32 for the 26 icon and 28 for the 22 icon. Import `package:cc_core/widgets/brand/brand_mark.dart`.
2. **Entrance.** In `_LoginCard.build`, wrap the top-level children of its main `Column` in `FadeSlideIn(index: i, child: …)`, where `i` is 0, 1, 2… in order. Wrap at most 8; any after the 8th get index 8.
3. **Password visibility toggle (verify).** If shadcn `TextField` accepts a `trailing:` widget parameter (check that it compiles), add a ghost icon button that toggles `obscureText` using a local `bool _obscure = true` in the State class. The `LoginCard` is stateless and receives controllers, so add the bool to `_LoginScreenState` and pass it down with a callback. If `trailing:` doesn't compile, skip this step.
4. Nothing else.

### 7.2 Onboarding: `features/onboarding/screens/onboarding_screen.dart`
1. **Content.** Wrap each page's content (in the `PageView.builder` `itemBuilder`) in `FadeSlideIn(child: …)` with `key: ValueKey(index)`, so it animates when the page appears.
2. **CTA.** Make the bottom `PrimaryButton` change its label with `AnimatedSwitcher(duration: AppMotion.fast, child: Text(isLast ? 'Get started' : 'Next', key: ValueKey(isLast)))`. Use the label logic that already exists; don't invent new labels if the screen uses different ones.
3. **Dots.** `OnboardingDots` is already animated. Leave it.

### 7.3 Patient home: `features/patient_home/screens/patient_home_screen.dart`
1. **Sections.** Find the main scrollable `Column`/`ListView` children list (the page sections). Wrap each top-level section in `FadeSlideIn(index: i, child: …)`, capped at index 8.
2. **Stat numbers.** Where a stat card shows a number as `Text('$someInt')` or `Text(someInt.toString())`, replace it with `AnimatedCount(value: someInt, style: <same style>)`. Only do this for plain integers and doubles. Skip strings like "120/80".
3. **Greeting.** If the header has a greeting, make it time-aware: "Good morning" before 12:00, "Good afternoon" before 17:00, otherwise "Good evening". Use `DateTime.now().hour`. Only do this if a greeting text already exists.

### 7.4 Doctor dashboard: `features/doctor_dashboard/screens/doctor_dashboard_screen.dart`
Apply the same 1 and 2 as §7.3. Nothing else.

### 7.5 Patient management: `features/patient_management/screens/patient_management_screen.dart`
1. **Hover.** For each patient row/card widget with an `onTap`, if it uses `GestureDetector`, change it to `Pressable(onTap: …, child: …)`.
2. **Empty state.** If there is an empty-state `Text` for "no patients", replace it with `EmptyState(icon: LucideIcons.users, title: 'No patients yet', message: <existing text or 'Add your first patient to get started.'>, actionLabel: 'Add patient', onAction: () => context.push('/add-patient'))`, but only if the screen doesn't already show an add button in the same view.

### 7.6 Booking flow
1. **New widget** `packages/core/lib/widgets/step_header.dart`:
```dart
import 'package:shadcn_flutter/shadcn_flutter.dart';

import '../theme/motion.dart';

/// Thin progress steps for multi-screen flows. [current] is 0-based.
class StepHeader extends StatelessWidget {
  const StepHeader({super.key, required this.steps, required this.current});

  final List<String> steps;
  final int current;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
      child: Row(
        children: [
          for (var i = 0; i < steps.length; i++) ...[
            if (i > 0) const SizedBox(width: 8),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  AnimatedContainer(
                    duration: AppMotion.base,
                    curve: AppMotion.enter,
                    height: 4,
                    decoration: BoxDecoration(
                      color: i <= current ? colors.primary : colors.border,
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    steps[i],
                    style: TextStyle(
                      fontSize: 11.5,
                      fontWeight: i == current ? FontWeight.w600 : FontWeight.w500,
                      color: i <= current ? colors.foreground : colors.mutedForeground,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}
```
2. **Placement.** Insert `const StepHeader(steps: ['Doctor', 'Time', 'Confirm'], current: N)` as the **first child** of the main body `Column`/`ListView` in these screens:

   | Screen | `current` |
   |---|---|
   | `booking/screens/doctor_search_screen.dart` | 0 |
   | `booking/screens/doctor_profile_screen.dart` | 0 |
   | `booking/screens/slot_picker_screen.dart` | 1 |
   | `booking/screens/booking_confirmation_screen.dart` | 2 |
3. **Success screen.** In `booking/screens/booking_success_screen.dart`, replace the main success icon (the large check/party icon at the top) with `const SuccessCheck(size: 88)`. Wrap the texts and buttons below it in `FadeSlideIn(index: i)`, starting at i = 4 so they appear after the check draws.
4. **Slot selection** (`slot_picker_screen.dart`). If a selected slot is shown by changing a container's colour, change that `Container` to an `AnimatedContainer(duration: AppMotion.fast, …)` with the same properties. Nothing else.

### 7.7 Every other screen
**No bespoke work.** They inherit the transitions, `SubPageScaffold` polish, tokens and toasts automatically.

**Done when:** `dart analyze` is clean. Commit `ui: screen polish`.

---

## Out of scope (do NOT do)
- Admin app (`apps/admin`), server, data layer, RBAC, models.
- Deep-link preservation through the splash redirect (existing behaviour loses it too).
- Changing how the router provider watches auth/role.
- Migrating the existing 56 `showToast` calls.
- Lottie, Rive, particles, confetti, parallax, custom illustration sets.
- New features, new routes (other than `/splash`), new screens (other than `SplashScreen`).

---

## Final checklist for the user (manual, after all phases)
The agent must **not** run these; it should list them for the user.

How to get a running build. Everything happens in Docker; there's no Flutter on the laptop.
- **Web:** `docker compose up -d --build web`, then open http://localhost:3000. The `web` service depends on `server`, so `.env` must be set up as described in `docker-compose.yaml`.
- **Android:** build a debug APK with the §0.7 base command, `<COMMAND>` = `flutter build apk --debug --dart-define=ENV=mock`. Install `apps/clinical/build/app/outputs/flutter-apk/app-debug.apk` on a phone, or with `adb install` if `adb` is on the host.
- **iOS:** can't be built in Docker; it needs a Mac with Xcode. Skip it, or have someone with a Mac run it.

Checks:
1. Cold start on Android 12+, older Android, iOS and Chrome, in both light and dark: the native/web splash hands over to the Flutter splash without a visible jump, and the login screen never flashes for a logged-in user.
2. Widths 400, 800 and 1280 px: bottom nav, rail and sidebar respectively; collapsing the sidebar persists after reload.
3. Turn on the OS "reduce motion" setting: animations become instant or plain fades.
4. Switch tabs, then come back: scroll position and state are preserved.
5. Ctrl/Cmd+K works on web desktop; arrow keys and Enter navigate.
6. Turn off the network: the offline banner slides in; turn it back on and the banner disappears.
