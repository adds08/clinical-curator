import 'package:clinical_curator_client/clinical_curator_client.dart' as api;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hive_ce/hive.dart';

import 'package:cc_data/database/isar_service.dart';
import 'package:cc_fhir_models/collections/pharmacy_order_collection.dart';

import 'serverpod_provider.dart';

class PharmacyOrderState {
  final List<PharmacyOrderLocal> orders;
  final bool isLoading;
  final bool isSaving;

  /// True when the visible list came from the local mirror after a failed
  /// server fetch (read-through cache fallback).
  final bool usedCache;
  final String? errorMessage;

  const PharmacyOrderState({
    this.orders = const [],
    this.isLoading = false,
    this.isSaving = false,
    this.usedCache = false,
    this.errorMessage,
  });

  PharmacyOrderState copyWith({
    List<PharmacyOrderLocal>? orders,
    bool? isLoading,
    bool? isSaving,
    bool? usedCache,
    String? errorMessage,
    bool clearError = false,
  }) {
    return PharmacyOrderState(
      orders: orders ?? this.orders,
      isLoading: isLoading ?? this.isLoading,
      isSaving: isSaving ?? this.isSaving,
      usedCache: usedCache ?? this.usedCache,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

/// Server-first pharmacy orders with a Hive mirror (`pharmacy_orders` box).
///
/// Reads go to `pharmacy.listOrders` and upsert into the box (syncStatus=0);
/// on failure the cached rows are shown instead. Writes go to
/// `pharmacy.createOrder`; a failed write keeps the row queued locally
/// (syncStatus=1) so [retryPending] can push it later.
class PharmacyOrderNotifier extends StateNotifier<PharmacyOrderState> {
  final api.Client? _client;

  PharmacyOrderNotifier(this._client) : super(const PharmacyOrderState());

  /// Loads orders for [patientRef]: server first, cache fallback, error only
  /// when both are empty.
  Future<void> loadOrders(String patientRef) async {
    if (patientRef.isEmpty) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'No patient identity on this device — sign in again.',
      );
      return;
    }
    state = state.copyWith(isLoading: true, clearError: true);

    final box = DatabaseService.pharmacyOrders;
    final cached = _localFor(box, patientRef);

    if (_client == null) {
      state = state.copyWith(
        isLoading: false,
        orders: cached,
        usedCache: true,
        errorMessage: cached.isEmpty
            ? 'Offline — no cached orders on this device.'
            : null,
      );
      return;
    }

    try {
      final remote = await _client.pharmacy.listOrders(patientRef);
      await _upsertAll(box, remote);
      state = state.copyWith(
        isLoading: false,
        orders: _localFor(box, patientRef),
        usedCache: false,
      );
    } catch (_) {
      state = state.copyWith(
        isLoading: false,
        orders: cached,
        usedCache: cached.isNotEmpty,
        errorMessage: cached.isEmpty
            ? 'Could not load pharmacy orders. Check your connection and retry.'
            : null,
      );
    }
  }

  /// Creates an order on the server and mirrors it locally (syncStatus=0).
  /// On failure the row is kept queued locally (syncStatus=1) and this
  /// returns false so the UI can offer a retry.
  Future<bool> createOrder({
    required String patientRef,
    required String pharmacyName,
    required String itemsJson,
    required double totalPrice,
    String? deliveryAddress,
    String? notes,
  }) async {
    if (patientRef.isEmpty) {
      state = state.copyWith(
        errorMessage: 'No patient identity on this device — sign in again.',
      );
      return false;
    }
    state = state.copyWith(isSaving: true, clearError: true);

    final box = DatabaseService.pharmacyOrders;
    final now = DateTime.now();
    final local = PharmacyOrderLocal()
      ..patientRef = patientRef
      ..pharmacyName = pharmacyName
      ..itemsJson = itemsJson
      ..status = 'pending'
      ..totalPrice = totalPrice
      ..deliveryAddress = deliveryAddress
      ..notes = notes
      ..createdAt = now
      ..syncStatus = 1;

    try {
      if (_client == null) throw StateError('Server unavailable');
      final created = await _client.pharmacy.createOrder(
        api.PharmacyOrder(
          patientRef: patientRef,
          pharmacyName: pharmacyName,
          itemsJson: itemsJson,
          status: 'pending',
          totalPrice: totalPrice,
          deliveryAddress: deliveryAddress,
          notes: notes,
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
            'Order saved on this device and queued — retry when connected.',
      );
      return false;
    }
  }

  /// Pushes every locally queued row (syncStatus=1, no server id) for
  /// [patientRef] to the server. Returns the number of rows now synced.
  Future<int> retryPending(String patientRef) async {
    if (_client == null || patientRef.isEmpty) return 0;
    final box = DatabaseService.pharmacyOrders;
    var synced = 0;
    for (final order in List<PharmacyOrderLocal>.from(box.values)) {
      if (order.patientRef != patientRef ||
          order.syncStatus != 1 ||
          order.id != null) {
        continue;
      }
      try {
        final created = await _client.pharmacy.createOrder(
          api.PharmacyOrder(
            patientRef: order.patientRef,
            pharmacyName: order.pharmacyName,
            itemsJson: order.itemsJson,
            status: order.status,
            totalPrice: order.totalPrice,
            deliveryAddress: order.deliveryAddress,
            notes: order.notes,
            createdAt: order.createdAt,
          ),
        );
        order
          ..id = created.id
          ..syncStatus = 0;
        await order.save();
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
    final box = DatabaseService.pharmacyOrders;
    final order = box.get(hiveKey);
    if (order == null) return false;

    order
      ..status = newStatus
      ..updatedAt = DateTime.now();

    var serverOk = false;
    if (order.id != null && _client != null) {
      try {
        await _client.pharmacy.updateStatus(order.id!, newStatus);
        serverOk = true;
      } catch (_) {
        // Queue the status change for the next sync.
      }
    }
    order.syncStatus = serverOk ? 0 : 1;
    await order.save();
    _emit(box, order.patientRef);
    return serverOk;
  }

  List<PharmacyOrderLocal> _localFor(
      Box<PharmacyOrderLocal> box, String patientRef) {
    final results = box.values
        .where((o) => o.patientRef == patientRef)
        .toList()
      ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
    return results;
  }

  Future<void> _upsertAll(
      Box<PharmacyOrderLocal> box, List<api.PharmacyOrder> remote) async {
    for (final r in remote) {
      PharmacyOrderLocal? existing;
      if (r.id != null) {
        for (final l in box.values) {
          if (l.id == r.id) {
            existing = l;
            break;
          }
        }
      }
      final row = existing ?? PharmacyOrderLocal();
      row
        ..id = r.id
        ..patientRef = r.patientRef
        ..pharmacyName = r.pharmacyName
        ..itemsJson = r.itemsJson
        ..status = r.status
        ..totalPrice = r.totalPrice
        ..deliveryAddress = r.deliveryAddress
        ..notes = r.notes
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

  void _emit(Box<PharmacyOrderLocal> box, String patientRef) {
    state = state.copyWith(
      orders: _localFor(box, patientRef),
      usedCache: false,
      clearError: true,
    );
  }
}

final pharmacyOrderProvider =
    StateNotifierProvider<PharmacyOrderNotifier, PharmacyOrderState>((ref) {
  api.Client? client;
  try {
    client = ref.watch(serverpodClientProvider);
  } catch (_) {
    // Serverpod not available — run in offline-only mode.
  }
  return PharmacyOrderNotifier(client);
});