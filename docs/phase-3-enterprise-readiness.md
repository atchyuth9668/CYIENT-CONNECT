# Phase 3 — enterprise readiness
## Increment 1: safety baseline and diagnostics
Baseline: 1 January 2027. Development branch starts from the verified Phase 2 main release; no production schema, records, credentials or APK signing changes are included in this increment.

### Baseline procedure (read only)
- Collect security, performance and health advisor results privately; review RLS-enabled/no-policy findings against intentional closed-access design. Never add broad policies to clear an informational notice.
- Review extension compatibility and missing foreign-key indexes in staging. Keep unused indexes until representative workloads demonstrate that removal is appropriate.
- Verify administrator MFA enrollment and recovery with the account owner, and keep current sign-in available while enrollment is pending.
- Inventory API key dependencies and plan controlled migration before legacy retirement. Keep gateway security intact until a tested replacement is approved.
- Verify database and file-storage restoration on a dedicated staging environment; synthetic testing is not hosted production load testing. Live security findings and account-specific details are intentionally not published in this repository.

### Code delivered in this increment
- Correlation IDs and privacy-safe fixed-schema 5xx diagnostics for mobile workspace, admin directory, attendance export and web overview. No incoming request URLs, raw exceptions, tokens, payloads, school IDs or personal data in these new log events. Existing authorization/response contracts remain intact.
- A generic dashboard error fallback and a public runtime-only liveness endpoint. The endpoint does not expose database readiness, credentials, stack traces, deployment metadata or business data.
- Read-only smoke script for local/preview/production deployments: runtime liveness, unauthenticated rejection on workspace, admin and export endpoints, no-store headers and opaque request IDs. Run `CYIENT_SMOKE_URL=https://cyient-connect.vercel.app node scripts/phase3-smoke.mjs` only after deployment; for a locally running production build use the default localhost URL.
- Diagnostics are platform-runtime logs, not a dedicated crash-monitoring integration. No third-party personal information sharing configured.

### Release gates
1. Review and verify role/region isolation across every protected operation (including exports and storage); independent assessment before broad rollout.
2. Enroll admin MFA and verify recovery; configure leaked-password controls if the subscription supports them; review legacy keys and rotation strategy.
3. Test separate staging with realistic concurrent workload, restore database plus storage, document measured RPO/RTO. Continue synthetic local tests only until an approved staging environment is available.
4. Add privacy-reviewed mobile fatal error capture and organization-owned monitoring/alerts. Verify interrupted offline synchronization on physical devices, without writing synthetic records into production.
5. Verify build, regression, Android permanent-signature upgrade and rollback procedures. Preserve current release and data. Do not publish a new APK from this branch until all required native checks pass.

Official references:
- https://supabase.com/docs/guides/observability/advisors
- https://supabase.com/docs/guides/auth/password-security
- https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys

## Increment 2: mobile recovery and database contracts

- React workspace error boundary shows a recoverable, branded light/dark screen. Reopening remounts the workspace without clearing authentication, encrypted drafts or queued submissions. Unsaved in-memory edits may not survive a render failure. The boundary handles React render/lifecycle errors, not native process crashes, asynchronous errors or exceptions before the component tree mounts.
- The last recovery event is stored locally in encrypted SecureStore and is visible in Settings only when present. The fixed schema contains an opaque reference, event type and timestamp; no stack, error text, identity, request data or credentials. It is not sent to an external monitoring provider. Backend HTTP 5xx responses display a validated request reference when available, rather than raw response error detail.
- The additive report-preference foreign-key index script has been rehearsed twice and validated in the synthetic database. Production deployment of this single index was verified: valid/ready, row counts preserved, RLS unchanged and push scheduling retained. Existing indexes are not removed merely because the current workload has not used them.
- Database CI now checks all public ordinary/partitioned tables for RLS, private storage bucket configuration, deny-by-default internal table privileges, and service-worker RPC access, alongside existing cross-role and recovery tests.
- Supabase documents that pg_net is non-relocatable; moving its registered schema requires dropping/recreating the extension. Do not do so during live dispatch operation without a reviewed maintenance plan, drained requests, and a staging restore exercise.
- Native monitoring remains device-local until an organization-owned crash monitoring service and data-retention/privacy plan are approved. Full device/interruption testing, external monitoring, hosted staging and restoration remain follow-up gates.
- The production liveness workflow is scheduled every two hours on the default branch after rollout. It uses only the public health and anonymous denial probes, never signs in or mutates data. Failures surface in GitHub Actions; configure organization notifications independently. This is a limited periodic smoke check, not guaranteed SLA monitoring, synthetic logged-in acceptance or a crash analytics service.

## Increment 3 — candidate verification and isolated staging

- Staging: CYIENT Connect Staging, Mumbai (ap-south-1), distinct from production. Organization Free plan, $0 quoted at project creation. Baseline applied in the DB smoke test's dependency order, including attendance analytics and the report preference index. No production data, credentials, push dispatch schedules or email dispatch secrets copied. Both projects report the same 30 public table names, all with RLS enabled; this is not a complete column/policy schema diff.
- Hosted synthetic fixture: 100 schools, 250 trainers, 100 classes, 5,000 students, 2,000 sessions, 100,000 attendance marks. Two rollback-only synthetic auth identities tested teacher access to 50 students/20 sessions and administrator access to all 5,000 students and a school profile containing 20 sessions. No actual sign-in accounts were created for the test. Four parallel read-only connector requests ran indexed attendance counts: database execution times 0.725–1.383 ms; connector wall time ~15.1 s. This tests specific database queries, not full concurrent authenticated web/mobile behavior or production capacity.
- Local HTTP isolation smoke: 80 requests, eight concurrent, 60 unique protected request IDs; all statuses, response bodies and cache-control assertions passed. Local p50 48 ms, p95 476 ms, max 499 ms (illustrative single-run metrics, not a hosted SLA). Script strictly limits target to loopback.
- Candidate Android 2.9.2 (versionCode 14) is built only on the Phase 3 branch until a release decision; native smoke installs published 2.9.1 then performs an in-place upgrade and checks login and password recovery. Signing, package identifier and FCM settings unchanged. Never publish unless the signature and emulator checks pass.
- Synthetic storage recovery test separately restores metadata and object bytes and verifies the checksum, with corruption/missing-object negative tests. It does not use actual Supabase Storage or provide a production backup.
- See enterprise recovery and monitoring setup below. Do not treat this increment as an independent penetration test or organization-wide go-live acceptance.

### Backup and recovery checklist
1. Keep production and staging credentials separate. Use an encrypted organization-controlled off-site backup destination, outside this repository and outside the app. Record the source/target project references, UTC snapshot window, schema version, operator, checksums, retention and access controls.
2. For production Free plan, use the official Supabase CLI backup guide with a direct or supported session-pooler connection, export roles, schema and data in separate dumps. Store separately any custom Auth/Storage triggers and policies, migration history and application config. Never store privileged connection strings, Vault secrets, or signing keys in GitHub artifacts. Do not copy real student/user records to the synthetic staging project.
3. Storage bytes require separate backup via the Storage API (database dumps save object metadata, not the bytes). Inventory private buckets and object keys, download through approved server-side credentials into encrypted storage, compute size/SHA-256, and verify every object against the manifest. No public buckets or signed URL logs.
4. Rehearse first using only synthetic fixture data in an isolated target. Restore using official CLI instructions, recreate required policies/roles and verify privilege and RLS checks, compare row counts, object hashes, foreign keys and representative workflows. Restore private object bytes with access controls; never restore directly into production during rehearsal. Disable scheduled notification/report jobs in rehearsal.
5. Record RPO (age of recovered records), RTO (time from restore start to validated service), missing objects, failure/retry behavior and sign-off. The local test does not establish actual production RPO/RTO. A verified real backup and hosted file restore remain release requirements.
6. Use the prior signed APK and prior deployment as a rollback reference; Android cannot normally downgrade in place. To roll back native behavior, build a forward version using the same signing key and tested prior code, with a higher versionCode. Never overwrite a published release.

Official backup guide: https://supabase.com/docs/guides/platform/backups

### MFA enrollment (no lockout)
1. Sign into the current website, keep this session open, navigate to Settings → Two-step verification → Set up authenticator.
2. Scan the private QR in your authenticator app, enter its six-digit code on the website and verify. Never send QR, setup key or one-time code to support/chat.
3. Check Enabled and test a second login in a private browser without closing the existing session. Verify recovery with an organization-controlled administrator/recovery procedure before enforcing MFA.
4. Check verified factor counts with privileged read-only aggregate monitoring. Do not require MFA globally until administration, Android and recovery paths have been verified.

### Optional Sentry integration — activation gated
Sentry is not installed or active in this candidate. The privacy allowlist in `mobile/monitoringPrivacy.ts` is tested, SDK-independent groundwork. It drops identity, request data, breadcrumbs, stack traces, custom fields and untrusted exception text, keeping only bounded release/environment, provider event ID, platform and fixed error classification. Stripping stack traces reduces diagnostic detail; review a safe allowlisted native-frame schema later. This helper is not a native crash SDK and JS beforeSend is not evidence that native fatal payloads are scrubbed.
1. Create an organization-owned Sentry project for React Native, separate staging and production projects. Approve retention/access, geographic processing and student privacy requirements first.
2. On a dedicated branch use the current official Expo installation guide to install the supported `@sentry/react-native` package, pin resolved dependencies and add the Expo/Metro integration. Keep release and distribution identifiers consistent with Android signing and Expo OTA runtime. Do not use an unverified package or change Android signing.
3. Configure only staging DSN at first; the DSN identifies the destination, not a privileged API credential. Store source-map upload token exclusively as a scoped CI secret (never EXPO_PUBLIC, Git, APK, or logs). Disable session replay, screenshots, view hierarchy, tracing/profiling, default PII and network breadcrumbs. Connect the tested allowlist to the JS beforeSend callback. Review native event handling and server-side data scrubbing; no native production reporting until actual fatal event payloads pass review.
4. Build a staging-only APK, trigger a deliberate test crash using synthetic records, reopen the app and verify the received native event, release/dist, no personal fields, expected symbolication and alert. Ensure queue and drafts are preserved. Document any remaining native crash-data limitations, then approve production destination and test controlled delivery.
5. Official SDK documentation: https://docs.sentry.io/platforms/react-native/guides/expo/ ; filtering: https://docs.sentry.io/platforms/react-native/configuration/filtering/ ; source maps: https://docs.sentry.io/platforms/react-native/guides/expo/sourcemaps/uploading/expo/

## Increment 4 — further acceptance evidence (1 January 2027)
- Owner confirmed the second private/incognito sign-in using the enrolled authenticator succeeded. The verified-factor enforcement remains as previously deployed; no additional administrative lockout policy was imposed. Recovery exercise remains separate.
- Executed the opt-in local synthetic benchmark with `CYIENT_SCALE=1 npm run test:db`. Passed all database assertions and exact scale targets: 100 schools, 250 trainers, 50,000 students, 1,000,000 attendance marks, and 20,000 sessions. Single-run measured representative profile queries: school 395 ms, trainer 408 ms, student 35 ms; seed and analyze 42,813 ms. Local PGlite timings are not a hosted concurrent-user SLA. The distinct hosted staging currently has 100 schools, 250 trainers, 5,000 students, 2,000 sessions and 100,000 attendance marks, all synthetic.
- Staging Sentry ingestion accepted a fixed synthetic event (HTTP 200), independently observed in the staging issue dashboard. Native SDK build and emulator validation are separate gates tracked on the monitoring branch; no production monitoring activation or new public APK claimed.
- Owner confirmed an encrypted production-backup drive is not ready. The new offline integrity verifier checks the entire PC backup manifest and per-object hashes without network or credentials. Keep production backup and actual disaster recovery pending until the operator performs and verifies the backup and an isolated recovery, not merely a checksum check.
- Full-scale synthetic recovery rehearsal (optional `CYIENT_SCALE=1 CYIENT_SCALE_RESTORE=1 npm run test:db`): 159,795,071-byte compressed local archive captured in 19,685 ms; loaded into a fresh PGlite instance and validated in 13,182 ms. Recovered exact synthetic counts, RLS on all public tables, denied truncation, denied pre-MFA administrator profile access, and verified post-MFA school profile with 200 sessions. An initial test session missing the MFA claim was denied as expected; the corrected rerun explicitly asserts both states. These are local synthetic measurements, not production recovery time/point objectives or a hosted Supabase restore.
- Sentry alert-history view independently showed one triggered high-priority alert and the owner confirmed receipt of the Sentry email. Android native crash receipt remains separate.
