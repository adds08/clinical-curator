// Screenshot harness configuration.
//
// Routes are derived from:
//   - apps/clinical/lib/core/router/app_router.dart (+ packages/core/lib/router/route_names.dart)
//   - apps/admin/lib/router.dart
//
// Credentials are the seeded demo accounts from
// clinical_curator_server/bin/seed.dart (run by the compose `seed` service
// with `--mode mock`): patients/practitioners use `password123`, the admin
// account uses `admin123`.
//
// To add a route: append its exact path string to the app's `routes`
// (authenticated) or `publicRoutes` (captured before sign-in) list.
// To add a viewport: append an entry to `viewports`.

export const viewports = [
  { name: '390x852', width: 390, height: 852 }, // phone
  { name: '768x1024', width: 768, height: 1024 }, // tablet
  { name: '1280x800', width: 1280, height: 800 }, // laptop
  { name: '1920x1080', width: 1920, height: 1080 }, // desktop
];

export const apps = [
  {
    name: 'clinical-patient',
    // Env var override, then default. Clinical web is served on :3000 by the
    // compose `web` service.
    baseUrlEnv: 'CLINICAL_BASE_URL',
    defaultBaseUrl: 'http://localhost:3000',
    login: { email: 'arjun@example.com', password: 'password123' },
    loginRoute: '/login',
    // Captured before sign-in (no session required).
    publicRoutes: ['/login', '/signup', '/register'],
    routes: [
      // Patient shell (bottom nav)
      '/patient/home',
      '/patient/records',
      '/patient/services',
      '/patient/alerts',
      '/patient/profile',
      // Full-screen sub-pages
      '/consent',
      '/user-manual',
      '/cardiovascular',
      // Service screens
      '/service/hospitals',
      '/service/lab-booking',
      '/service/pharmacy',
      '/service/insurance',
      '/service/health-tips',
      '/service/telemedicine',
      '/service/ambulance',
      // Booking flow (state-free entry points only)
      '/booking',
      '/booking/doctor-search',
      '/booking/my-appointments',
      '/booking/ai-triage',
      // Patient chart / detail using a seeded FHIR id
      '/patient-chart/patient-arjun',
      '/patient-detail/patient-arjun',
    ],
  },
  {
    name: 'clinical-clinician',
    baseUrlEnv: 'CLINICAL_BASE_URL',
    defaultBaseUrl: 'http://localhost:3000',
    login: { email: 'arpan@example.com', password: 'password123' },
    loginRoute: '/login',
    publicRoutes: [],
    routes: [
      // Clinician shell (bottom nav)
      '/clinician/home',
      '/clinician/patients',
      '/clinician/schedule',
      '/clinician/services',
      '/clinician/alerts',
      '/clinician/profile',
      // Full-screen sub-pages
      '/clinician-settings',
      '/add-patient',
      '/schedule-entry',
      // Clinical workflows
      '/clinical/encounters',
      '/clinical/start-encounter',
      // Shared chart view with a seeded FHIR id
      '/patient-chart/patient-arjun',
    ],
  },
  {
    name: 'admin',
    // Admin web is served on :3001 by the compose `admin-web` service.
    baseUrlEnv: 'ADMIN_BASE_URL',
    defaultBaseUrl: 'http://localhost:3001',
    login: { email: 'admin@example.com', password: 'admin123' },
    loginRoute: '/admin/login',
    publicRoutes: ['/admin/login'],
    // Paths from apps/admin/lib/router.dart via RouteNames.
    routes: [
      '/admin/dashboard',
      '/admin/verifications',
      '/admin/facilities',
      '/admin/health-tips',
      '/admin/users',
      '/admin/audit-log',
      '/admin/rbac',
    ],
  },
];