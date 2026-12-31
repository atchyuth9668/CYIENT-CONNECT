# Phase 1 — web/mobile experience and parity

Phase 1 extends the existing 2.8.0 runtime; it does not require a replacement APK, a new signing key, or a schema migration.

## Native capability parity

| Workflow | Web | Android |
|---|---|---|
| School access | Region-first creation, search, region filter, select all regional schools | Region-first creation; same directory search and region filter |
| Completed sessions | Historic attendance and trainer-owned corrections | Scoped list, school/date filters, session detail, actual duration, attendance and trainer-owned corrections |
| Lab inventory | Search, active/archive, create/edit, stock history, QR lookup | Native equivalent including archive/restore through edit |
| Curriculum | List/create/edit/archive, complete against saved session | Native equivalent with planned minutes and existing optimistic-lock versions |
| Roster import and progression | CSV validation and preview; selected student promotion and history | Native document picker, server-validated preview, confirmation, promotion history |
| Issues | Priority/due date/provider assignment | Native priority/due date/provider assignment; urgent priority aligned with backend |
| Trainer attendance | Existing policy, calendar, requests, exports for admin | Existing calendar, requests, individual/selected/all exports for admin |
| Directory and profiles | Existing school, trainer and student profiles | Existing school, trainer and student profiles |
| Account | Existing editable profile and authentication settings | Existing editable profile, recovery, security and update settings |

The existing server actions and Supabase rules remain the authority. New admin writes have both API-level role guards and the underlying action authorization. No school, account, attendance, or session rows are changed by the release itself. A CSV preview parses text in memory; it is not a write. Imported and promoted students go through existing transactional database functions.

## Acceptance gates

- Web and mobile TypeScript checks, web and mobile regression suites, Android JavaScript bundle export.
- GitHub source and successful Vercel deployment before production-connected Android OTA.
- Verify OTA publication on the existing runtime and pilot channel.
- After device receipt, exercise the new screens with representative admin/trainer/service-provider/oversight accounts; validate CSV import and promotion in isolated testing only. Confirm the layout on small and large Android displays, including both themes.
- Do not certify Phase 1 complete merely because the code compiles. Real-device and all-role authenticated acceptance are still required.

## Next phase

Phase 2: regional administration permission model (including future-school scope), reliable synchronization, push delivery, approval centre and automation. Phase 3: role isolation, load testing, independent security testing, staged deployment/rollback, backup restoration and monitoring. No new unrestricted administrator role or database mutation is introduced by Phase 1.
