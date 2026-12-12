import 'package:cc_data/database/isar_service.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Returns whether a practitioner is verified, looked up by FHIR practitioner ID.
/// Fails closed: an unknown practitioner is treated as unverified, matching
/// the RBAC default-deny posture.
final practitionerVerifiedProvider =
    Provider.family<bool, String>((ref, practitionerRef) {
  final id = practitionerRef.replaceFirst('Practitioner/', '');
  final box = DatabaseService.userAccounts;
  for (final a in box.values) {
    if (a.fhirPractitionerId == id) {
      return a.isVerified;
    }
  }
  return false;
});
