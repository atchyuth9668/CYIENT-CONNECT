# Operations expansion

- Inventory per school: tagged stock, damaged and usable quantities, minimum stock, archived items and dated stock activity. Admin manages; assigned trainer reads.
- Assessments: per-student, per-date, per-skill 1–5 rating, remarks and preserved student/class labels. Role and school boundaries enforced by database.
- Roster: admin CSV preview and atomic import of up to 500 students, case-insensitive roll validation; bulk class promotion preserves student IDs and class history.
- Issues: admin priority, due date and optional provider ownership; providers retain all-school visibility. Safety issues start urgent; resolution evidence still required.
- Inbox: private, persistent workflow updates. Native clients share the same authenticated API and database rules.
- The expansion is additive. It does not reset passwords, change existing account roles, or populate fabricated student data. Previously enrolled MFA remains enforced; unenrolled admin access remains active.
- Forward release order: database migration, app deployment, smoke test each role. New records preserve history, so permanently deleting a school containing linked records is restricted. Back up and test restoration in a staging database before destructive cleanup.
- Mobile release: see mobile/README.md. Physical-device validation, signed Android/iOS builds, store submissions, push credentials, delivery receipts, and full admin mobile parity are separate release gates.
