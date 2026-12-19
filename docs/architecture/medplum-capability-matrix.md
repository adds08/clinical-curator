# Medplum 5.2.19 capability matrix — F04 live probe (2026-12-16)

Pinned server verified: `medplum/medplum-server:5.2.19`, run from an isolated disposable Compose project (`cctest-*`, minimal `postgres` + `redis` + `medplum-server`, synthetic env). Existing local `clinical-curator` stack and volumes were untouched; the run cleaned up its containers, volumes and images (`cleanup.ok: true`). Full sanitized report: `designs/f04-auth-matrix.json` (29/29 assertions pass; probe script `tooling/f04-auth-matrix.mjs`).

This report records version, operation, policy requirements and sanitized assertions. It intentionally contains no access tokens, pre-authorized codes, passwords or JWT values.

## Version and environment

- Medplum server image: `medplum/medplum-server:5.2.19` (package `@medplum/core` 5.2.19 used for managed sign-in).
- Stack: isolated Compose project with Postgres 16, Redis/Valkey 8, synthetic super-admin credentials; `/healthcheck` ok.
- Three synthetic projects created: **F04 Synthetic Hospital A**, **F04 Synthetic Hospital B**, **F04 Synthetic PHR**, each with a public PKCE `ClientApplication` and an invited project-admin membership.

## Operations, actors and policy requirements

| Operation | Actor / token | Policy requirements observed | Sanitized result |
|---|---|---|---|
| `POST /oauth2/token` `client_credentials` | Super-admin client pair from env | Super-admin bootstrap credentials; never used for clinical FHIR access | HTTP 200, Bearer, expires 3600s |
| `POST /fhir/R4/Project/$init` | Super-admin bearer token | Super-admin project; `$init` creates default policies/client | 3 projects created (`Project/$init`) |
| `POST /admin/projects/{id}/client` | Super-admin bearer token | Super-admin admin endpoint | 3 public PKCE clients created |
| `POST /admin/projects/{id}/invite` | Super-admin token (admins); project admin token (patient) | Invite creates `ProjectMembership` + profile; `upsert`, `sendEmail:false`; patient invite binds explicit `membership.profile` + `membership.accessPolicy` | Admin memberships (admin=true) and patient membership created; patient profile/policy references match |
| Managed sign-in (email/password + PKCE via `MedplumClient.startLogin`/`processCode`, `/auth/login` → `/auth/profile` → `/oauth2/token`) | Project `ClientApplication` + invited user | Active membership; client belongs to project; password matches; wrong password rejected | 3/3 project admins signed in (Practitioner profiles); wrong password rejected |
| `GET /fhir/R4/.well-known/smart-configuration` | Anonymous | Public well-known endpoint | HTTP 200; required scopes present; capabilities include `launch-standalone`, `context-ehr-patient`, `permission-patient` |
| `POST /auth/preauthorize` | Project-admin bearer token + `X-Medplum-On-Behalf-Of: ProjectMembership/<patient membership>` | Caller must be project admin (or super-admin project); target membership must be same project and have a `Patient/` profile; `ClientApplication` must belong to same project; requested SMART scopes must be allowed (admin login had no held SMART scopes so subset check passed) | HTTP 200, `preAuthorizedCode` + `expiresAt` issued |
| `POST /oauth2/token` `grant_type=urn:ietf:params:oauth:grant-type:pre-authorized_code` | Public client id + single-use pre-authorized code | Login `authMethod=pre-authorized`, not granted/expired/revoked; client ref matches login | HTTP 200: access token + ID token; granted scope `openid fhirUser launch/patient patient/*.rs` |
| Reuse same pre-authorized code | Same client | Single-use: granted login revoked on reuse | HTTP 400 |
| Patient FHIR reads | Patient access token | Patient SMART scope `patient/*.rs` intersected with membership `AccessPolicy` (Patient/Observation read/search); patient context from membership profile | Intended Patient HTTP 200 (identifier `urn:f04:synthetic\|patient-asha`); other synthetic Patient HTTP 404; Patient search returned only intended patient; `ProjectMembership` read HTTP 403 |
| Hospital isolation | Hospital A vs Hospital B admin tokens | Tenant/project boundary | Hospital A patient created; Hospital B read HTTP 404 and search empty |
| Effective membership inspection | Project-admin token | Project admin can read `ProjectMembership` in own project | Patient membership profile = intended `Patient/<id>`, accessPolicy matches created policy, project matches, `inactive:false`, `admin:false`; admin membership `admin:true`, project matches |

## Proof obtained profile belongs to intended patient

- `preauthorize` was called for `ProjectMembership` of synthetic patient **Asha Synthetic** only; membership search verified profile `Patient/<Asha id>` and accessPolicy `AccessPolicy/<F04 policy id>` in the PHR project before token issuance.
- Issued ID token profile claim matches `Patient/<Asha id>` (`idTokenProfileMatchesIntendedPatient: true`).
- Patient token `GET /fhir/R4/Patient/<Asha id>` → 200 with identifier `patient-asha` and name `Asha Synthetic`.
- Same token `GET /fhir/R4/Patient/<Bina id>` → 404; `GET /fhir/R4/Patient` → only Asha (1 result); `GET /fhir/R4/ProjectMembership/<id>` → 403.
- Effective membership read by the PHR project admin confirms profile → Asha, policy → F04 synthetic patient read policy, inactive false, admin false.

## SMART discovery detail

- Endpoint: `/fhir/R4/.well-known/smart-configuration` (HTTP 200; `issuer`, `authorization_endpoint`, `token_endpoint` present).
- `scopes_supported`: `patient/*.rs user/*.cruds openid fhirUser launch launch/patient offline_access online_access` — required scopes `openid`, `fhirUser`, `launch/patient`, `patient/*.rs` all present.
- `grant_types_supported`: `client_credentials authorization_code refresh_token urn:ietf:params:oauth:grant-type:token-exchange` — **pre-authorized code grant is NOT advertised** though the token endpoint accepts it.
- `capabilities`: includes `authorize-post`, `permission-v1/v2`, `client-public`, `context-ehr-patient`, `context-ehr-encounter`, `context-standalone-patient`, `launch-ehr`, `launch-standalone`, `permission-offline`, `permission-patient`, `permission-user`, `sso-openid-connect`.
- `code_challenge_methods_supported`: `["S256"]`.

## Gaps recorded for F07 (not relied on before resolution)

1. **`smart-discovery-preauthorized-grant-not-advertised` (medium)** — server accepts `urn:ietf:params:oauth:grant-type:pre-authorized_code`, but discovery omits it from `grant_types_supported`. Clients must not derive the grant type from discovery alone. Resolution needed before production patient preauthorization (F07 probe on a supported upgrade and/or explicit dependency decision).
2. **`smart-scopes-use-rs-shorthand` (low)** — discovery advertises `patient/*.rs` (Medplum v2 shorthand) instead of `patient/*.read`; parser accepts `read`/`write` aliases, but SMART client config (X02/F07) must use advertised scopes or verify compatibility.
3. **`preauthorize-requires-admin-on-behalf-header` (info)** — preauthorization is a staff/admin back-office operation (`X-Medplum-On-Behalf-Of`), not patient self-service. Patient self-sign-in must use authorization-code + PKCE or a governed staff workflow (I02/I06); never expose preauthorize to an LLM or patient-driven unauthenticated flow.

## Notes for subsequent work

- Pre-authorized code redemption returns both access and ID tokens; the token becomes unusable after a reuse attempt because reuse revokes the granted login (single-use semantics). Tests must consume the token before exercising reuse.
- Patient FHIR search responses in this probe did not include a bundle `total` (Medplum returned resources only); assertions use returned resource IDs/counts.
- Managed sign-in with a single membership completes without `/auth/profile` membership selection (`memberships=0` in SDK response); the multi-membership path remains to be exercised in I01/I02 role selection tests.
- The F04 probe used the `@medplum/core` SDK from `medplum/setup` for PKCE login; the same server routes are reachable by the app SDK and platform proxy.
