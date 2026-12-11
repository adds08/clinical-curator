import 'package:clinical_curator_client/clinical_curator_client.dart' as api;
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:cc_data/database/isar_service.dart';
import 'package:cc_fhir_models/collections/health_tip_collection.dart';
import 'package:cc_fhir_models/collections/organization_collection.dart';

import '../providers/serverpod_provider.dart';

/// Read-through cache for admin-managed reference data (organizations and
/// health tips).
///
/// Every method fetches from the Serverpod backend and merges the rows into
/// the Hive boxes (DatabaseService.organizations / DatabaseService.healthTips);
/// seeded/local rows are updated in place and never deleted. On any error the
/// boxes are left untouched, so screens keep rendering the cached contents
/// (offline-first). Methods return true only when the server fetch AND the
/// local upsert completed.
class ReferenceDataSync {
  ReferenceDataSync._();

  /// healthTip.listAll/listByCategory default to 20 rows server-side;
  /// fetch a generous page so the cache holds the full content library.
  static const int _tipFetchLimit = 200;

  /// Resolves the app's Serverpod client, or null when it cannot be
  /// constructed (offline-only mode, mirrors ambulance_provider).
  static api.Client? resolveClient(WidgetRef ref) {
    try {
      return ref.read(serverpodClientProvider);
    } catch (_) {
      return null;
    }
  }

  /// organization.listAll() -> organizations box.
  static Future<bool> syncOrganizations(api.Client client) async {
    try {
      final orgs = await client.organization.listAll();
      await _upsertOrganizations(orgs);
      return true;
    } catch (_) {
      return false;
    }
  }

  /// organization.listHospitals() -> organizations box.
  static Future<bool> syncHospitals(api.Client client) async {
    try {
      final orgs = await client.organization.listHospitals();
      await _upsertOrganizations(orgs);
      return true;
    } catch (_) {
      return false;
    }
  }

  /// organization.listPharmacies() -> organizations box.
  static Future<bool> syncPharmacies(api.Client client) async {
    try {
      final orgs = await client.organization.listPharmacies();
      await _upsertOrganizations(orgs);
      return true;
    } catch (_) {
      return false;
    }
  }

  /// organization.search(query) -> organizations box. Merged server results
  /// let the screen's local filter keep working offline.
  static Future<bool> searchOrganizations(
      api.Client client, String query) async {
    try {
      final orgs = await client.organization.search(query);
      await _upsertOrganizations(orgs);
      return true;
    } catch (_) {
      return false;
    }
  }

  /// healthTip.listAll() (or listByCategory when [category] is given)
  /// -> healthTips box.
  static Future<bool> syncHealthTips(api.Client client,
      {String? category}) async {
    try {
      final tips = category != null
          ? await client.healthTip.listByCategory(category,
              limit: _tipFetchLimit)
          : await client.healthTip.listAll(limit: _tipFetchLimit);
      await _upsertHealthTips(tips);
      return true;
    } catch (_) {
      return false;
    }
  }

  /// Warms every reference cache (organizations + health tips).
  static Future<void> syncAll(api.Client client) async {
    await syncOrganizations(client);
    await syncHealthTips(client);
  }

  // ---------------------------------------------------------------------
  // Organizations
  // ---------------------------------------------------------------------

  /// Stable cache identity: server id first, then fhirId, then
  /// name+type (case-insensitive). Seeded rows (id == null, e.g.
  /// ReferenceSeed's five hospitals) are matched and updated in place.
  static OrganizationLocal? _matchOrganization(
      Iterable<OrganizationLocal> locals, api.Organization org) {
    if (org.id != null) {
      for (final local in locals) {
        if (local.id == org.id) return local;
      }
    }
    if (org.fhirId != null) {
      for (final local in locals) {
        if (local.fhirId == org.fhirId) return local;
      }
    }
    final name = org.name.trim().toLowerCase();
    for (final local in locals) {
      if (local.type == org.type &&
          local.name.trim().toLowerCase() == name) {
        return local;
      }
    }
    return null;
  }

  /// Server rows are authoritative for name/type/address/flags/createdAt.
  /// Nullable server fields only overwrite when present, so local-only
  /// data (e.g. a seeded fhirId or rating) is never clobbered.
  static void _applyOrganization(
      OrganizationLocal local, api.Organization org) {
    local.id = org.id ?? local.id;
    if (org.fhirId != null) local.fhirId = org.fhirId;
    local.name = org.name;
    local.type = org.type;
    local.address = org.address;
    if (org.phone != null) local.phone = org.phone;
    if (org.latitude != null) local.latitude = org.latitude;
    if (org.longitude != null) local.longitude = org.longitude;
    if (org.openHours != null) local.openHours = org.openHours;
    if (org.rating != null) local.rating = org.rating;
    local.hasEmergency = org.hasEmergency;
    local.isOpen24Hours = org.isOpen24Hours;
    if (org.departmentsJson != null) local.departmentsJson = org.departmentsJson;
    if (org.servicesJson != null) local.servicesJson = org.servicesJson;
    local.createdAt = org.createdAt;
    local.syncStatus = 0;
  }

  static Future<void> _upsertOrganizations(List<api.Organization> orgs) async {
    final box = DatabaseService.organizations;
    for (final org in orgs) {
      final existing = _matchOrganization(box.values, org);
      if (existing != null) {
        _applyOrganization(existing, org);
        await existing.save();
      } else {
        final local = OrganizationLocal();
        _applyOrganization(local, org);
        await box.add(local);
      }
    }
  }

  // ---------------------------------------------------------------------
  // Health tips
  // ---------------------------------------------------------------------

  /// Stable cache identity: server id first, then title+category for
  /// legacy rows that predate server ids.
  static HealthTipLocal? _matchHealthTip(
      Iterable<HealthTipLocal> locals, api.HealthTip tip) {
    if (tip.id != null) {
      for (final local in locals) {
        if (local.id == tip.id) return local;
      }
    }
    final title = tip.title.trim().toLowerCase();
    for (final local in locals) {
      if (local.category == tip.category &&
          local.title.trim().toLowerCase() == title) {
        return local;
      }
    }
    return null;
  }

  static void _applyHealthTip(HealthTipLocal local, api.HealthTip tip) {
    local.id = tip.id ?? local.id;
    local.title = tip.title;
    local.summary = tip.summary;
    local.content = tip.content;
    local.category = tip.category;
    if (tip.imageUrl != null) local.imageUrl = tip.imageUrl;
    local.author = tip.author;
    local.isActive = tip.isActive;
    local.publishedAt = tip.publishedAt;
    local.createdAt = tip.createdAt;
    local.syncStatus = 0;
  }

  static Future<void> _upsertHealthTips(List<api.HealthTip> tips) async {
    final box = DatabaseService.healthTips;
    for (final tip in tips) {
      final existing = _matchHealthTip(box.values, tip);
      if (existing != null) {
        _applyHealthTip(existing, tip);
        await existing.save();
      } else {
        final local = HealthTipLocal();
        _applyHealthTip(local, tip);
        await box.add(local);
      }
    }
  }
}