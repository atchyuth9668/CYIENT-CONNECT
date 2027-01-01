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
