# CYIENT Connect enterprise rollout

## v2.6.0 (UI and navigation)
- Shared CyAILS teal brand, existing approved icons and organization assets.
- Role-specific collapsible web navigation and an executive dashboard that prioritizes KPIs, attendance exceptions and review queues.
- Searchable paginated school and trainer directories with contextual management, unified school/trainer/student record pages, and private staff account editing using existing authorized database RPCs.
- Existing trainer replacement, history, archive, purge and reports remain available. No migration or live data changes in this release.
- Mobile route history, role-checked app links and encrypted session-draft checkpointing on background transition. Background checkpointing is not a complete offline synchronization engine.
- Android version 2.6.0, version code 8; use existing permanent signing and existing release mechanism. Do not publish until the signing and upgrade verification workflow passes.
- HTTP security headers; leave the administrator login accessible until MFA enrollment. Never require MFA or rotate passwords without a supported enrollment/recovery process.

## Verification
Run web type checks, regression suite, isolated database smoke test, web production build, mobile type checks and regression suite. Android CI must verify signature, package metadata and upgrade from 2.5.0 without uninstalling. The optional `CYIENT_SCALE=1 npm run test:db` benchmark seeds 100 schools, 250 trainers, 50,000 students and one million robotics attendance marks into an isolated in-memory PGlite fixture. Observed initial seed/analyze: 43.3 seconds; single school/trainer/student profile requests: 376/319/8 ms. These are local single-process measurements, not hosted performance or concurrency results. A synthetic local smoke test is not a production load test. Physical-device testing and independent security assessment are separate acceptance gates.

## Future operational and enterprise gates
- Expo/EAS project and organization credentials: configure push token registration, authenticated scoped dispatch, consent, revocation and test device delivery. No production push until credentials and delivery tests exist.
- Google Play Console and Apple Developer accounts: managed distribution, privacy disclosures, store review, physical iOS acceptance. Keep existing GitHub APK distribution until approved.
- Implement durable idempotent offline session and issue outboxes with explicit conflict handling, attachment upload recovery, session isolation and retry tests. Preserve records if a user reconnects or switches accounts.
- Extend current approvals, inventory, curriculum, CSV import, scheduled reports and issue triage with centralized workflow, monthly scorecards, audits, maintenance reminders, announcements, escalation and annual skill reporting; verify each role separately.
- Configure crash monitoring with PII scrubbing and organization-owned credentials. Do not send student or staff personal data in monitoring payloads.
- Obtain a distinct staging project before testing hosted database/storage restoration or migrations. Use synthetic local fixtures only until then. Repeat the local benchmark on dedicated hosted staging and test concurrent representative requests; do not seed production.
- Review MFA enrollment, leaked-password protection, unique temporary credentials, audit trails, export privacy and role isolation. Independent penetration testing remains required before broad rollout.
- Maintain deployment/rollback runbooks, signed APK release metadata and staged acceptance testing. The current pilot is not a certified commercial release.
