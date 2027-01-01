# PC backup procedure (CYIENT Connect)
## Before running
- Use an approved encrypted local volume (e.g. BitLocker or an organization-approved encrypted external drive), not a Git repository, cloud-sync folder, shared drive or ChatGPT upload. Student and staff records, Auth data, and private files are highly sensitive.
- Install PostgreSQL client tools matching or newer than the source server; check `pg_dump --version`, `pg_restore --version`, and Node 24. Run `npm ci` in the project. Use the official Supabase dashboard Connect panel for the direct hostname or **session** pooler hostname (port 5432) and project CA certificate. Do not use transaction pooling for logical backups. Never turn off TLS certificate validation.
- Keep the original administrator session open. Plan a quiet window with no writes, including scheduled jobs, because DB and Storage snapshots are not atomic. No production data may be restored into the synthetic staging project.
- Staging first: `sgbkrpwmzandxtpjpudm`. Production: `fhjbbcoqyefetqpggnvo`. The script prompts for the project reference, DB password and storage service key locally. Do not paste credentials into chat or shell history. The service key is used only in a short-lived child process environment. Use a trusted PC, then rotate any temporary key as appropriate.
## Run
From the repository root, in PowerShell:
```powershell
.\scripts\backup-on-pc.ps1 -Environment staging -Destination 'E:\CYIENT-Encrypted-Backups' -CaCertificate 'E:\supabase-ca.crt'
```
Replace both paths with real paths on your encrypted volume. Run staging first; use `-Environment production` only after staging restore validation and on the approved production backup destination.
The script rejects a repository or network-share destination, requires the precise project reference, uses TLS verification, captures a PostgreSQL custom archive, verifies the archive table of contents, independently enumerates private Storage objects, checks object sizes and SHA-256, rechecks inventory and records a manifest. Incomplete captures retain INCOMPLETE.txt. An operator must verify the drive is encrypted and access restricted; the script cannot prove encryption or an atomic snapshot.
## Never restore directly into production
The custom archive is a logical recovery input, not a turnkey Supabase project clone. Managed Auth/Storage schemas, extension-owned objects, role ownership, role passwords, Vault secrets, external Edge Function secrets, scheduled jobs and migration metadata must be reviewed separately. Use the official Supabase migration guide and a dedicated empty isolated restore target, not the live project. For managed schema changes, use the official schema-diff instructions; never blindly restore managed schema DDL.
Validate archive hashes with Get-FileHash, then use `node scripts/backup-storage.mjs verify <backup-folder>` on the approved PC. Compare row counts and policies, and restore object bytes via Storage API into private buckets using the manifest mapping. Confirm auth, RLS, application workflows, object hashes, snapshot consistency and RPO/RTO. Keep restoration credentials and reports private. Preserve a second encrypted off-site copy with agreed retention. A successful backup script run alone does not complete the disaster-recovery gate.
Official guidance: https://supabase.com/docs/guides/platform/backups and https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore

## Phase 3 acceptance evidence (1 January 2027 IST)
- Main merge `481276cca0f37c16e2a3251a417278088069d731`, Vercel reported successful. Live health returned {"status":"ok"}; anonymous mobile profile and admin directory returned "Sign in first."
- Android 2.9.2 release workflow 53087824530 passed, published exact signed artifact. Owner confirmed physical in-place update and app operation.
- Hosted staging rollback-only MFA fixture: verified administrator AAL1 denied access to student rows, AAL2 permitted access to all 5,000 synthetic students; synthetic identity rolled back. Production has one enrolled administrator. Owner later confirmed real private-window MFA authentication; recovery exercise still pending; no new live access policy imposed.
- New storage export tests: 102 synthetic files via pagination and folder recursion, hash corruption rejected, changing inventory rejected. PowerShell wrapper has not been executed on the owner's Windows PC; actual hosted recovery and production backup remain open.
- Sentry account/SDK activation, independent penetration test, complete authenticated production-like capacity test and off-site restore acceptance still required before enterprise go-live.

### Independent offline integrity verification
After creating the backup, run the following command on the same encrypted PC (or after copying to a second approved encrypted destination):

```powershell
node scripts/verify-backup.mjs staging 'E:\CYIENT-Encrypted-Backups\CYIENT-staging-<timestamp>'
```

Use `production` only for a production backup. The check rejects incomplete markers, wrong project/environment, missing or duplicate manifest entries, corrupt archives, missing/extra objects and symlinked files. It outputs only counts and integrity status, does not access the network, does not expose contents, and deliberately returns `restoreVerified:false`. The original archive list validation is not a restore. A successful restore into an isolated approved target is still required.
