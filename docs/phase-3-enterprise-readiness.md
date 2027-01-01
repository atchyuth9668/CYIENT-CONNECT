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
