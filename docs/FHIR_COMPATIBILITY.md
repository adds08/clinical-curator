# FHIR Compatibility Matrix

**Last verified:** 2026-12-05
**Target:** FHIR R4 4.0.1 (locked decision)
**Current level:** L0/L1 - local storage and RPC sync only, no HTTP FHIR API

This file records what the code actually does. A capability is only marked
implemented when a route, handler, migration, and test exist.

## Conformance levels

| Level | Capability | Required evidence | Current |
|---|---|---|---|
| L0 | No FHIR API | - | Superseded by L1 storage |
| L1 | FHIR-shaped storage/sync | Resource rows, IDs, timestamps, sync path, tests | Partial |
| L2 | REST CRUD | `/fhir/{type}` create/read/update/delete, Bundle/OperationOutcome, ETag/If-Match | Not implemented |
| L3 | Search and history | `_search`, `_history`, `_since`, `_include`, `_revinclude`, `_sort`, `_count`, paging | Not implemented |
| L4 | Validation and terminology | R4 StructureDefinitions, cardinality, bindings, `$validate`, `$validate-code`, `$expand` | Not implemented |
| L5 | SMART on FHIR | `/.well-known/smart-configuration`, OAuth2/OIDC, scopes, launch context, token validation | Not implemented |
| L6 | Bulk export and federation | `$export`, NDJSON, async status, instance-to-instance exchange, Provenance/AuditEvent | Not implemented |

## L1 details (current)

| Capability | State | Evidence |
|---|---|---|
| Resource identity | Yes | `fhir_resources.fhirId` + `resourceType`; RPC CRUD in `fhir_resource_endpoint.dart` |
| Resource JSON | Text, not JSONB | `fhir_resources.jsonData` is `text`; no GIN index |
| Versioning | Counter only | `syncVersion` increments on update; no `versionId` history rows |
| Last updated | Yes | `lastUpdated` column, used by `_since`-style RPC |
| Soft delete/tombstone | No | Deletes are hard deletes; no tombstone row for other clients |
| History | No | No `fhir_resource_history` table |
| Tenant/organization scope | No | No organization/facility columns on FHIR rows |
| Sync transport | Serverpod RPC | `fhirSync.since/push`, supported types: Patient, Practitioner, Observation, MedicationRequest, AllergyIntolerance, Immunization, Encounter, Condition, DiagnosticReport, Consent, Appointment |
| Sync conflict rule | Last-write-wins | Compares embedded `meta.lastUpdated`, then row `lastUpdated` |
| Deletes in sync | Client sends delete | Client calls `fhirResource.read` then `deleteById`; no server tombstone broadcast |
| CapabilityStatement | Removed | The unregistered `fhirInterop` endpoint was deleted rather than advertising unimplemented interactions |

## FHIR model package decision

- Current dependency: `fhir 0.12.1`, discontinued on pub.dev.
- Replacement candidate: `fhir_r4` (R4B, active at time of audit, 0.14.2).
- **R4B is not a silent substitute for R4 4.0.1.** The target remains strict
  R4 4.0.1. If `fhir_r4` cannot represent strict R4, the engine must use R4
  StructureDefinitions plus raw JSON handling, and the gap must be recorded
  here before any conformance claim is made.
- No replacement package has been adopted in code yet.

## Nepal profiles and extensions

Not implemented. No StructureDefinitions, LOINC/SNOMED CT/ICD-10/RxNorm/CVX
binding validation, or NMC/NHSS/EPI terminology services exist.

## What must land before a higher level is claimed

1. PostgreSQL JSONB column + GIN indexes + history/tombstone tables and a
   migration that backfills `fhir_resources`.
2. HTTP FHIR router with accurate CapabilityStatement and OperationOutcome.
3. Authn/authz/tenant/consent checks on every FHIR read and write.
4. Validation and terminology services.
5. SMART configuration and token validation.
6. Bulk export and an instance-to-instance exchange test.
