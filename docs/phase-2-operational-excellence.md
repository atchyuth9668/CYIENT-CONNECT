# Phase 2 — operational excellence (increment 1)

## Delivered in this increment
- Administrator-only approval centre on web/mobile: pending leave, attendance corrections across all months, and final issue approvals. Server-side pagination, oldest first, exact counts, signed evidence links, confirmation and rejection reason validation. Existing authorization/decision actions and audit mechanisms are reused.
- Session recovery: debounce encrypted keystore checkpoints, persist the server-confirmed start, freeze the validated payload before attempting submission, retry with the same UUID and data, retain unconfirmed state, and allow navigation while a session is queued. Retry on foreground resume and explicit user request. No offline GPS punch or fabricated start time. Do not overwrite a draft from a previous school.
- Issue recovery: persist text before network upload and checkpoint each successfully uploaded file path, freeze request after uploads, retry the same idempotency key on an unconfirmed final submission. Local photos not yet uploaded must be selected again after leaving; this is not a fully offline attachment queue.
- Existing daily scheduled reports, low-stock notices and issue deadline reminders are already implemented. Read-only live database inspection confirmed the daily cron is active.

## Release and acceptance gates
- Type checks, regression suites and Android JS bundle export.
- Test denial for trainers/providers/oversight accounts; approve/reject synthetic requests across months; verify stale decision handling and signed proof access.
- Test loss of network before and after a session/issue commit, app background/kill/restart, account switch, and school reassignment on Android. Offline record creation still requires online authentication and an authorized server start; a cold start with no connection cannot authenticate. A rejected queued payload may require administrator support, not automatic approval or reassignment.
- No production data mutations or schema changes in this increment. Do not deploy from this branch until acceptance gates are met.

## Next increments
- Complete regional administrator permission model with region-scoped RLS and security-definer RPC review, future school inheritance, explicit super-admin scope. Existing regional managers remain read-only.
- Durable offline photo and multi-record outbox with conflict reconciliation, encrypted local file handling and tested recovery.
- Push credentials, consent and registration, dispatch scheduling, receipt handling and physical-device delivery. Expo project exists; Firebase/FCM and dispatch configuration must be verified before delivery.
- Monthly trainer scorecards, report delivery, service SLA metrics, announcement preferences and inventory maintenance workflows. Verify automation results without mutating real records.
- Phase 3: independent role-isolation/security tests, monitoring, hosted staging scale and backup restore, release/rollback drills.

## Increment 2
- Monthly trainer scorecards on both platforms with region/school filters, separate teaching hours, distinct student reach, marks, duty attendance and evidenced curriculum completion. Web CSV export.
- An explicit super-admin opt-in for regional managers to include all present and future active schools within the selected region; school transfers revoke dynamic access. Existing selected-school access remains unchanged unless an administrator opts in. Summary/report-only access is retained: this is NOT an unrestricted regional admin role.
- Encrypt selected issue photographs with existing Expo AES-GCM, one device-keystore key per file, attachment identity bound to authenticated data; retain encrypted files through app restarts, checkpoint uploads, clean accepted files. Real device interruption and integrity testing is required. An expired session still requires reconnecting before authentication. Service-provider resolution proof remains online-only.
- Native notification response routes to the authenticated inbox. The dispatch worker tracks Expo provider receipts separately from accepted send tickets; provider acknowledgement does not prove physical-device delivery.
- Live inspection showed the daily reports cron enabled and push worker absent. Push worker deployment, FCM setup, Expo access token and dispatch secret, authenticated scheduling and device receipt remain external release gates. Do not share private tokens in chat; configure them in authorized dashboards.
- Full regional mutations require a separate scope-aware authorization design for every write and storage path. No global admin privileges have been delegated.

## Firebase setup and Android build gate
- The installed signed pilot uses `com.cyientconnect.mobile.pilot` (not the future store identifier `com.cyientconnect.mobile`). Configuring FCM for the store app does not configure the pilot. Use the existing Expo project and preserve the permanent Android signing key.
- In Firebase, register the pilot application and obtain its Android **client** configuration (google-services.json). Add its JSON contents to the GitHub Actions repository secret `CYIENT_GOOGLE_SERVICES_JSON` (or keep it local and set GOOGLE_SERVICES_JSON to its absolute file path for a local native build). The build validates that the client configuration contains the correct Android package. Do not commit credentials or put private service account JSON into this secret.
- Separately, in Expo's project Credentials page, add the FCM V1 service account credential for the pilot application identifier; never place the private service account key in the app, public repository or chat. See https://docs.expo.dev/push-notifications/fcm-credentials/.
- The native Firebase client configuration requires a new signed APK, a versionCode increase and a new runtime version; OTA alone cannot install it. The Android workflow may build a private artifact from a feature branch but only publishes releases from android-pilot after the native smoke gate.
- Before live push is enabled: deploy dispatch worker with server-side credentials, schedule authenticated invocations, test an opted-in device, confirm Expo ticket + receipt, and physically confirm notification/inbox navigation in foreground/background/terminated states. Keep in-app inbox available independently.

## Increment 3 (resolution recovery and dispatch activation)
- Firebase project `cyient-connect` was created on Spark, FCM V1 enabled and Android pilot package registered. Google Cloud service-account management returned HTTP 403 in the accessible browser; client JSON download and Expo push credentials are not verified. Do not point any APK at another Firebase app or replace the signing key.
- Android service providers and admins can queue up to 20 resolutions, each with up to five encrypted proof files. The queue is per staff identity, serializes upload checkpoints, preserves exact file paths, supports multiple tickets, retries when the authenticated app is active and on foreground resume, and displays pending failures in Issues. It does not bypass school or actor authorization. Server response loss is reconciled only when the original resolving actor and ordered proof paths match the stored record. Native OS-scheduled background execution/terminated-device delivery is not claimed.
- `supabase/deployment/activate-push-dispatch.sql` is an explicit opt-in activation script, NOT a migration. It checks private Vault secrets, uses a fixed verified project endpoint and schedules dispatch every five minutes; the worker checks both backend service-role authorization and the dispatch secret. Configure the same secret in edge secrets/Vault, set EXPO_ACCESS_TOKEN in edge secrets, deploy with JWT verification, verify private opt-in delivery and receipts first, then run the script. Pause via cron.unschedule. Do not execute on production before verification.
- Regional write permissions, trainer multi-session and report outbox, native background execution, and external report delivery still require further work and acceptance. Current regional managers retain read-only scope. No production deployment in this increment.
