class RouteNames {
  RouteNames._();

  // Auth
  static const splash = '/splash';
  static const login = '/login';
  static const onboarding = '/onboarding';
  static const signup = '/signup';
  static const register = '/register';

  // Patient
  static const patientHome = '/patient/home';
  static const patientRecords = '/patient/records';
  static const patientServices = '/patient/services';
  static const patientAlerts = '/patient/alerts';
  static const patientProfile = '/patient/profile';

  // Clinician (doctor + nurse — gated by RBAC, not route)
  static const clinicianHome = '/clinician/home';
  static const clinicianPatients = '/clinician/patients';
  static const clinicianSchedule = '/clinician/schedule';
  static const clinicianServices = '/clinician/services';
  static const clinicianAlerts = '/clinician/alerts';
  static const clinicianProfile = '/clinician/profile';

  // Admin
  static const adminVerifications = '/admin/verifications';
  static const adminFacilities = '/admin/facilities';
  static const adminHealthTips = '/admin/health-tips';

  // Root-level sub-pages (full-screen, no bottom nav)
  static const serviceAmbulance = '/service/ambulance';
  static const serviceAmbulanceConfirmation = '/service/ambulance/confirmation';
  static const serviceAmbulanceTracking = '/service/ambulance/tracking';
  static const serviceTelemedicine = '/service/telemedicine';
  static const serviceHealthTips = '/service/health-tips';
  static const consent = '/consent';
  static const clinicianSettings = '/clinician-settings';
  static const userManual = '/user-manual';
  static const addPatient = '/add-patient';
  static const scheduleEntry = '/schedule-entry';
  static const verificationDetail = '/verification/:id';

  // New service screens
  static const serviceHospitals = '/service/hospitals';
  static const serviceLabBooking = '/service/lab-booking';
  static const servicePharmacy = '/service/pharmacy';

  // Admin extended
  static const adminDashboard = '/admin/dashboard';
  static const adminUsers = '/admin/users';
  static const adminAuditLog = '/admin/audit-log';
  static const adminRbac = '/admin/rbac';

  // Clinical workflows
  static const clinicalStartEncounter = '/clinical/start-encounter';

  // Booking
  static const booking = '/booking';
}