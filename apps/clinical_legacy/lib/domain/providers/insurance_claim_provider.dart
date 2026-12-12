import 'package:clinical_curator_client/clinical_curator_client.dart' as api;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hive_ce/hive.dart';

import 'package:cc_data/database/isar_service.dart';
import 'package:cc_fhir_models/collections/insurance_claim_collection.dart';

import 'serverpod_provider.dart';

class InsuranceClaimState {
  final List<InsuranceClaimLocal> claims;
  final bool isLoading;
  final bool isSaving;

  /// True when the visible list came from the local mirror after a failed
  /// server fetch (read-through cache fallback).
  final bool usedCache;
  final String? errorMessage;

  const InsuranceClaimState({
    this.claims = const [],
    this.isLoading = false,
    this.isSaving = false,
    this.usedCache = false,
    this.errorMessage,
  });

  InsuranceClaimState copyWith({
    List<InsuranceClaimLocal>? claims,
    bool? isLoading,
    bool? isSaving,
    bool? usedCache,
    String? errorMessage,
    bool clearError = false,
  }) {
    return InsuranceClaimState(
      claims: claims ?? this.claims,
      isLoading: isLoading ?? this.isLoading,
      isSaving: isSaving ?? this.isSaving,
      usedCache: usedCache ?? this.usedCache,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

/// Server-first insurance claims with a Hive mirror (`insurance_claims`
/// box).
///
/// Reads go to `insurance.listClaims` and upsert into the box
/// (syncStatus=0); on failure the cached rows are shown instead. Writes go
/// to `insurance.submitClaim`; a failed write keeps the row queued locally
/// (syncStatus=1) so [retryPending] can push it later.
class InsuranceClaimNotifier extends StateNotifier<InsuranceClaimState> {
  final api.Client? _client;

  InsuranceClaimNotifier(this._client) : super(const InsuranceClaimState());

  /// Loads claims for [patientRef]: server first, cache fallback, error only
  /// when both are empty.
  Future<void> loadClaims(String patientRef) async {
    if (patientRef.isEmpty) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'No patient identity on this device — sign in again.',
      );
      return;
    }
    state = state.copyWith(isLoading: true, clearError: true);

    final box = DatabaseService.insuranceClaims;
    final cached = _localFor(box, patientRef);

    if (_client == null) {
      state = state.copyWith(
        isLoading: false,
        claims: cached,
        usedCache: true,
        errorMessage: cached.isEmpty
            ? 'Offline — no cached claims on this device.'
            : null,
      );
      return;
    }

    try {
      final remote = await _client.insurance.listClaims(patientRef);
      await _upsertAll(box, remote);
      state = state.copyWith(
        isLoading: false,
        claims: _localFor(box, patientRef),
        usedCache: false,
      );
    } catch (_) {
      state = state.copyWith(
        isLoading: false,
        claims: cached,
        usedCache: cached.isNotEmpty,
        errorMessage: cached.isEmpty
            ? 'Could not load insurance claims. Check your connection and retry.'
            : null,
      );
    }
  }

  /// Submits a claim on the server and mirrors it locally (syncStatus=0).
  /// On failure the row is kept queued locally (syncStatus=1) and this
  /// returns false so the UI can offer a retry.
  Future<bool> submitClaim({
    required String patientRef,
    required String claimType,
    required String provider,
    required String policyNumber,
    required double amount,
    String? description,
    String? documentsJson,
  }) async {
    if (patientRef.isEmpty) {
      state = state.copyWith(
        errorMessage: 'No patient identity on this device — sign in again.',
      );
      return false;
    }
    state = state.copyWith(isSaving: true, clearError: true);

    final box = DatabaseService.insuranceClaims;
    final now = DateTime.now();
    final local = InsuranceClaimLocal()
      ..patientRef = patientRef
      ..claimType = claimType
      ..provider = provider
      ..policyNumber = policyNumber
      ..amount = amount
      ..status = 'submitted'
      ..description = description
      ..documentsJson = documentsJson
      ..createdAt = now
      ..syncStatus = 1;

    try {
      if (_client == null) throw StateError('Server unavailable');
      final created = await _client.insurance.submitClaim(
        api.InsuranceClaim(
          patientRef: patientRef,
          claimType: claimType,
          provider: provider,
          policyNumber: policyNumber,
          amount: amount,
          status: 'submitted',
          description: description,
          documentsJson: documentsJson,
          createdAt: now,
        ),
      );
      local
        ..id = created.id
        ..syncStatus = 0;
      await box.add(local);
      _emit(box, patientRef);
      state = state.copyWith(isSaving: false);
      return true;
    } catch (_) {
      await box.add(local);
      _emit(box, patientRef);
      state = state.copyWith(
        isSaving: false,
        errorMessage:
            'Claim saved on this device and queued — retry when connected.',
      );
      return false;
    }
  }

  /// Pushes every locally queued row (syncStatus=1, no server id) for
  /// [patientRef] to the server. Returns the number of rows now synced.
  Future<int> retryPending(String patientRef) async {
    if (_client == null || patientRef.isEmpty) return 0;
    final box = DatabaseService.insuranceClaims;
    var synced = 0;
    for (final claim in List<InsuranceClaimLocal>.from(box.values)) {
      if (claim.patientRef != patientRef ||
          claim.syncStatus != 1 ||
          claim.id != null) {
        continue;
      }
      try {
        final created = await _client.insurance.submitClaim(
          api.InsuranceClaim(
            patientRef: claim.patientRef,
            claimType: claim.claimType,
            provider: claim.provider,
            policyNumber: claim.policyNumber,
            amount: claim.amount,
            status: claim.status,
            description: claim.description,
            documentsJson: claim.documentsJson,
            createdAt: claim.createdAt,
          ),
        );
        claim
          ..id = created.id
          ..syncStatus = 0;
        await claim.save();
        synced++;
      } catch (_) {
        // Stays queued for the next retry.
      }
    }
    if (synced > 0) _emit(box, patientRef);
    return synced;
  }

  /// Applies [newStatus] locally and pushes it to the server when the row
  /// has a server id. Returns true only when the server confirmed the
  /// change; false means the change is queued locally (syncStatus=1).
  Future<bool> updateStatus(int hiveKey, String newStatus) async {
    final box = DatabaseService.insuranceClaims;
    final claim = box.get(hiveKey);
    if (claim == null) return false;

    claim
      ..status = newStatus
      ..updatedAt = DateTime.now();

    var serverOk = false;
    if (claim.id != null && _client != null) {
      try {
        await _client.insurance.updateStatus(claim.id!, newStatus);
        serverOk = true;
      } catch (_) {
        // Queue the status change for the next sync.
      }
    }
    claim.syncStatus = serverOk ? 0 : 1;
    await claim.save();
    _emit(box, claim.patientRef);
    return serverOk;
  }

  List<InsuranceClaimLocal> _localFor(
      Box<InsuranceClaimLocal> box, String patientRef) {
    final results = box.values
        .where((c) => c.patientRef == patientRef)
        .toList()
      ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
    return results;
  }

  Future<void> _upsertAll(
      Box<InsuranceClaimLocal> box, List<api.InsuranceClaim> remote) async {
    for (final r in remote) {
      InsuranceClaimLocal? existing;
      if (r.id != null) {
        for (final l in box.values) {
          if (l.id == r.id) {
            existing = l;
            break;
          }
        }
      }
      final row = existing ?? InsuranceClaimLocal();
      row
        ..id = r.id
        ..patientRef = r.patientRef
        ..claimType = r.claimType
        ..provider = r.provider
        ..policyNumber = r.policyNumber
        ..amount = r.amount
        ..status = r.status
        ..description = r.description
        ..documentsJson = r.documentsJson
        ..createdAt = r.createdAt
        ..updatedAt = r.updatedAt
        ..syncStatus = 0;
      if (row.isInBox) {
        await row.save();
      } else {
        await box.add(row);
      }
    }
  }

  void _emit(Box<InsuranceClaimLocal> box, String patientRef) {
    state = state.copyWith(
      claims: _localFor(box, patientRef),
      usedCache: false,
      clearError: true,
    );
  }
}

final insuranceClaimProvider =
    StateNotifierProvider<InsuranceClaimNotifier, InsuranceClaimState>(
        (ref) {
  api.Client? client;
  try {
    client = ref.watch(serverpodClientProvider);
  } catch (_) {
    // Serverpod not available — run in offline-only mode.
  }
  return InsuranceClaimNotifier(client);
});