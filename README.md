# CYIENT AI LABS — Training management

Next.js App Router application using Supabase Authentication, PostgreSQL row-level security, private Storage and Vercel.

## Deployment / repair procedure

1. Back up the current Supabase database. On a **new** project only, run `supabase/schema.sql` first. On an existing project, do NOT rerun that baseline schema or sample seed.
2. In the SQL editor of the correct Supabase project, review and apply `supabase/migrations/20261221_functionality_repair.sql` once. It is transactional and can be rerun; it changes access policies, adds the Maps URL column, establishes least-privilege Data API grants and private authorization helpers, controlled issue transitions, repairs audit logging and creates a private issue-photo bucket. It does not erase school, trainer, student or attendance records. Test in a database branch/staging copy first if possible.
3. Apply the additional `supabase/migrations/20261221_school_trainer_creation.sql` migration after the functionality repair. It creates an admin-only atomic school/trainer operation.
4. Apply `supabase/migrations/20261221_independent_school_staff_deletion.sql` after the school/trainer migration. It adds independent, reversible admin deletion operations.
5. Apply `supabase/migrations/20261221_trainer_assignment_history.sql` after the deletion migration. It creates read-only admin assignment history, tracks normal staff changes, adds the atomic replacement/transfer operation, and retains staff profiles when Auth identities are deleted. Existing profile and historical activity dates are labelled as estimates, not confirmed joining dates.
6. Apply `supabase/migrations/20261221_trainer_login_provisioning.sql`. Set a confidential Vault secret called `cyient_trainer_initial_password` using the authorized Supabase dashboard, then deploy `supabase/functions/trainer-accounts/index.ts` with JWT verification enabled. The Edge Function uses the hosted service-role key; do not add it to Vercel or the browser.
7. Verify that the intended administrator already exists under Authentication → Users and has an active `staff_profiles` row with `role='admin'` and the exact matching `user_id`. If absent, an authorized database administrator must explicitly create that profile using the verified Auth UUID. Never grant an admin role based on a client-supplied email or password.
8. In Vercel (and an uncommitted local `.env.local`), configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. No service-role key is required. Do not add credentials to this public repository.
9. Install the original locked dependencies (`npm ci`), then `npm run build` and `npm run start`. Deploy the reviewed commit from the appropriate Vercel branch only after the database migration is ready.

## Workflows

- Admin: create a school and first trainer in one submission, automatically resolving coordinates from supported Google Maps pin/share links; edit school location and geofence; active/inactive status; assign/edit additional trainers and manage service providers; automatically provision new trainer accounts; link an **existing** Auth user by email only when intended; add/edit students and create classes.
- Admin student directory: Classes & students opens with all non-deleted students across schools, including inactive students and archived school/class associations. Filter by school, class, status, name or roll number; totals are exact and the results are paginated. Management forms remain available below. Trainers can access their assigned school only.
- Trainers: assigned school attendance, GPS check-in/check-out, class roster, daily student attendance, leave requests, issue reports.
- Service providers: assigned-school issue review, before/after evidence, inspection and resolution.
- Issue approval: reported → inspected → resolved → pending trainer review (legacy DB status `pending_teacher_approval`) → pending admin approval → approved. Rejection requires a reason. Admin can act as an override. State changes and history are atomic.
- Trainer history: use View school for all-time school records and current/former trainer assignments; use Replace trainer to create a distinct profile or transfer an existing one with confirmed effective dates. Ordinary school changes, deactivation and archive also close/open assignments automatically. Actual replacements must have dates on or before today; future-dated changes are not scheduled.
- Reports: monthly or yearly school-specific PDF and Excel exports containing assignment history and all four datasets, with India time-zone date boundaries and optional current/former trainer filtering. Student attendance is attributed to the staff member who marked it.
- School and staff have separate Delete actions. Deleting a school archives it and unassigns its current staff without deleting them. Deleting a staff profile disables app access without removing their school or historical records. Deleted records can be restored inactive; edit and activate as appropriate. Archived schools remain selectable in monthly reports. Student records are retained using inactive status. The application requires an online connection to save records. The legacy IndexedDB sync was disabled because it could report success without a database write. Any legacy queued records should be reconciled separately rather than silently replayed.
- New schools and new replacement trainers create their Auth account and link it in the same workflow. Existing unlinked active trainers can use Create login in Schools & staff. The temporary password must be changed before workspace data is available, and old sessions are invalidated. Existing linked accounts and passwords are not changed. A shared temporary password is inherently weaker than unique one-time credentials; distribute it privately and have each trainer change it promptly. Location accuracy is a heuristic, not proof against browser GPS spoofing.

**Service providers:** Apply `supabase/migrations/20261221_service_provider_management.sql` after the previous migrations, then apply `supabase/migrations/20261221_service_provider_all_schools.sql` and deploy the updated `trainer-accounts` Edge Function and web app. The administrator-only Service Providers page creates an Auth login plus a provider profile. Access to every current and future active school is automatic; no per-school mapping is needed. A randomly generated temporary password is returned once to the creating administrator, who must share it privately; the provider must change it before accessing their workspace. Providers can inspect and resolve issues across all active, non-archived schools without receiving student or trainer attendance access. Deactivating or archiving a school or provider ends the corresponding access, while preserving issue history. Legacy school mappings are no longer used for access. The existing trainer temporary-password flow remains unchanged.

**Trainer GPS check-in:** Apply `supabase/migrations/20261221_school_gps_accuracy.sql` after the previous migrations, then redeploy the updated `trainer-accounts` Edge Function and web app. Administrators can set each school's check-in radius (distance from its map pin) and maximum reported GPS uncertainty independently. The accuracy limit defaults to 100 m (allowed range: 10–500 m); existing radii and records are unchanged. Check-in watches fresh high-accuracy browser GPS fixes for up to 30 seconds and uses the best fix, stopping once the configured accuracy requirement is met. Both the server and database independently validate the final fix and radius. Higher allowed uncertainty lowers location confidence; change it only when needed.

Google Maps links must identify a map location with usable coordinates. Short Google share URLs are expanded through restricted HTTPS redirects; if a link has no resolvable coordinates (e.g. a name-only link), use the full URL of the exact map pin. Coordinates are not guessed, so GPS attendance remains meaningful. The trainer login is created and linked automatically when the school is created.

## Verification

```bash
npm ci
npx tsc --noEmit
node --test tests/geofence.test.mjs tests/maps-location.test.mjs
npm run build
```

Use the following staging smoke-test checklist with test accounts and test data:

1. Admin signs in, sees role-based navigation, real totals, and all accessible schools.
2. Create / edit one staging school + active trainer. Confirm the login was created automatically; sign in with the temporary password and verify mandatory password change, then verify staff can sign in, inactive staff cannot load a workspace, and trainers cannot access unrelated schools.
3. Add a class and a student; mark attendance and change the status. Reload; verify one record exists per student/date/class.
4. Check in with coordinates within the staging school radius, check out, reload, retry duplicate check-in, and verify a trainer outside the radius is blocked. Admin override is explicitly identified.
5. Submit leave with valid dates; approve/reject with appropriate role, check persisted status and mandatory reason.
6. Submit issue with private JPG/PNG/WebP image, inspect, resolve with after photo, submit for review, approve trainer review and admin approval; verify history and private-photo access. Confirm unauthorized transitions fail.
7. Generate PDF/Excel for a selected month, including last-day records, absent/late statuses and multiple pages; inspect actual files.
8. Test separate school/staff deletion on staging records, confirm preserved history, verify staff can be reassigned and deleted accounts cannot access the app, then restore records inactive.
9. Replace a staging trainer with a new profile and transfer an existing trainer; verify the previous name, attendance and assignments survive, verify history read-only and archived records.
10. Sign out. Verify signed-out users cannot read records or call mutation actions.

The full original acceptance specification was not available during the repair. Confirm feature coverage against that specification before treating the project as complete.

Optional isolated PostgreSQL smoke test (synthetic records, no network calls to your Supabase project):

```bash
npm install --no-save --package-lock=false @electric-sql/pglite@0.6.3
node tests/db-smoke.mjs
```

This exercises the baseline plus the migration twice, role isolation, denied anonymous table access and TRUNCATE privileges, geofence/duplicate check-in and checkout, attendance updates, leave approval, issue transitions and audit records against an in-memory PostgreSQL engine with minimal Auth/Storage stubs. It does not replace a real Supabase integration test.

**Trainer email changes:** Editing an existing trainer updates the linked Supabase Auth login through the administrator-only `trainer-accounts` Edge Function. The same identity, existing password, password-change requirement and training history are retained. Previously mismatched emails can be repaired by saving the trainer again. Use Replace trainer rather than editing a profile when the person changes.

**Issue resolution proof:** Apply `supabase/migrations/20261222_issue_resolution_proof.sql` after the previous issue-photo and provider migrations. Resolve opens a required attachment dialog for 1–5 JPG/PNG/WebP images or PDF documents up to 5 MB each. The private bucket retains school-level access; the transition checks actual uploaded files bound to the resolving account and issue. Existing before/after attachments and historical statuses remain unchanged.
