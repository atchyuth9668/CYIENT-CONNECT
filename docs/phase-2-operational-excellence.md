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
