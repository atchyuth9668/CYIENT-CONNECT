# CYIENT Connect release and pilot runbook

## Source and staging
Production: the existing CYIENT Connect Supabase/Vercel project. Never restore a test backup into production. Preview builds must use a separate Supabase project and matching Vercel staging deployment. Create staging with synthetic records, approved test emails and separate secret configuration. The database smoke test uses isolated PGlite fixture data and checkpoint/restore into another local database; this is not a hosted backup or restore of Auth/Storage.

### Hosted backup drill
1. Create/confirm a distinct empty staging project and record project IDs. Use Supabase's documented restore-to-new-project or CLI dump/restore workflow. Review plan/charges first.
2. Use encrypted backup in organization-controlled storage; database backups include storage metadata, not actual objects. Handle Auth metadata, secrets, bucket files and scheduled jobs separately. Disable live email, push and scheduled delivery in staging.
3. Restore only into staging, not the production reference. Prefer synthetic fixtures; use production backups only with explicit approved retention/access controls.
4. Confirm row counts, role isolation, sign-in, school assignment, storage paths and session records. Record RPO/RTO, rollback procedure, and sign-off.

## Prepare Android / iOS
1. Create an organization-owned Expo account. In the local cloned repo: cd mobile; npm ci; npx eas-cli login; npx eas-cli init; npx eas-cli build:configure. Let Expo link the project; retain the existing application identifiers.
2. Configure preview and production EAS environments in the dashboard with EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY (publishable or anon key only), EXPO_PUBLIC_API_URL (ends in /api/mobile/v1), EXPO_PUBLIC_EAS_PROJECT_ID. Preview must point to staging and its API. Never add server keys to mobile.
3. With the appropriate values loaded locally, run npm run release:check for preview; npm run release:check -- --production for production. Typecheck and bundle both platforms.
4. Android preview: npx eas-cli build --platform android --profile preview produces a signed internal APK after EAS signing setup. Retain the upload key securely. iOS preview: register physical devices with EAS, configure Apple signing, run npx eas-cli build --platform ios --profile preview.
5. After pilot approval, create organization Play Console and Apple Developer accounts, complete store privacy/data safety, testing, support and deletion disclosures, screenshot listings and credentials; npx eas-cli build --platform all --profile production. Android first upload may need Play Console; submit to internal testing first; iOS TestFlight before public approval.
6. Push: configure FCM/APNs through EAS and a real project UUID. Deploy push-dispatch only when PUSH_DISPATCH_SECRET and Expo enhanced-security EXPO_ACCESS_TOKEN are set server-side; store scheduler secrets in Vault. Use a server-only scheduled authenticated invocation. Verify actual provider receipts, opt-out, invalid token disable, lock-screen generic content, and logout. In-app reminders work independent of Expo.

## Pilot acceptance checklist
| Area | Required physical-device test |
|---|---|
| Authentication | Existing admin, temporary password, expiry, MFA challenge, logout, revoked scope |
| Attendance | On/off campus, inaccurate GPS, denied location, missed punch, duplicate retry, month-end regularization |
| Sessions | Roster changes, draft/relaunch, loss of connection, retry, completed session and duration |
| Issue evidence | Camera/photo/PDF permissions, max file size, interruption, mandatory resolution proof |
| Curriculum | Topic sequence, class-year filters, link real completed class session, cross-school denial |
| Inventory | QR download/scan, pasted code, archived item, unrelated school and invalid code denial |
| Oversight | Coordinator one school; regional manager assigned schools only; no personal student/GPS data; revocation immediate |
| Reports | Weekly/monthly snapshot, live vs period metrics, CSV, reminder dedupe |
| Notifications | Token registration, push receipt, opt-out, foreground/background, logout |
| Accessibility | Small Android, iPhone, screen readers, keyboard and touch targets |
| Reliability | Offline drafts, no false success, duplicate retry, battery/network |
| Recovery | Staging backup restore, database+storage integrity, rollback rehearsal |
Record device model, OS, role, pass/fail, owner, date, defect and retest. Use synthetic data in staging; no production readiness claim until pilot complete.

## Data semantics
Scheduled reports capture completed prior week and month session/attendance counts at generation time. Directory, stock, issue backlog and curriculum are point-in-time operational metrics, not reconstructed historic counts. Coordinator accounts are read-only and restricted to one assigned school; regional managers select explicit school assignments. No existing employee is automatically promoted.
