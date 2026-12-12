/// SharedPreferences keys for profile/settings toggles.
///
/// All profile preferences are device-local for now. Server-side
/// persistence (cross-device sync) is a follow-up that needs a
/// UserAccount model change on the Serverpod side.
class ProfilePrefsKeys {
  ProfilePrefsKeys._();

  static const hideProfileInfo = 'cc_profile_hide_info';
  static const notifyMessages = 'cc_profile_notify_messages';
  static const notifyAlerts = 'cc_profile_notify_alerts';
  static const notifyLabs = 'cc_profile_notify_labs';
  static const notifyVitalSigns = 'cc_profile_notify_vital_signs';
  static const notifyLabResults = 'cc_profile_notify_lab_results';
  static const notifyDailyEmails = 'cc_profile_notify_daily_emails';
  static const language = 'cc_profile_language';
  static const specialty = 'cc_profile_specialty';
}