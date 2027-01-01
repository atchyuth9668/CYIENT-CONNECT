# Isolated local private-storage recovery rehearsal
Do not execute while a backup is being captured. This is an optional helper for the separate recovery exercise, NOT a live migration or a complete Supabase restore. Follow the PC backup runbook and verify the complete archive first.

1. On an authorized encrypted Windows PC create a dedicated disposable local Supabase instance (Docker data volumes must also be encrypted, and the gateway must bind only to localhost). Do not link it to any hosted project. Disconnect public access and cloud sync. Do not use a shared development instance. Confirm the local API listens at exactly http://127.0.0.1:54321. No hosted URL is supported by the helper.
2. Back up and test using staging synthetic data first. The target must be empty of object data; exact matching empty private buckets may already exist (e.g. created by local migrations). This tool refuses any public source bucket, populated target or unrelated target bucket. A failed attempt may leave partial synthetic data; use a newly provisioned isolated instance, not a live target.
3. Run the following in PowerShell at the repository root, replacing the placeholder directory with the actual verified backup on the encrypted volume. Use the **local** service role credential, not the cloud service key. Never paste either key into chat or GitHub. The command does not print filenames or personal data.

```powershell
$key = Read-Host 'LOCAL Supabase service key only' -AsSecureString
try {
  $env:CYIENT_LOCAL_RESTORE_KEY = [System.Net.NetworkCredential]::new('', $key).Password
  node scripts/restore-storage-local.mjs staging 'E:\CYIENT-Encrypted-Backups\CYIENT-staging-<timestamp>' ISOLATED-LOCAL-ENCRYPTED
  if ($LASTEXITCODE -ne 0) { throw 'Storage recovery did not pass.' }
} finally {
  Remove-Item Env:CYIENT_LOCAL_RESTORE_KEY -ErrorAction SilentlyContinue
  $key.Dispose()
}
```

The result contains counts, storageBytesRestored=true and fullRecoveryVerified=false only when all bytes, inventory, and SHA-256 checks pass. No overwrites or redirects are allowed. The helper verifies the original backup integrity and hashes each object again just before upload and after download.

Production is permitted only **after** successful staging recovery, approval of an organization-controlled encrypted local recovery instance, and verification of the backup's integrity. Replace staging with production and use the matching production backup path. Never restore real records into the hosted synthetic staging service.

This tool does not restore database rows, Auth, bucket policies, original Storage metadata/owners, signed URLs, Vault or Edge secrets. These must be restored and verified separately according to the Supabase migration documentation and the organization recovery plan. Do not blindly restore managed schemas into a running project. Verify access isolation and end-to-end application behavior before accepting a recovery. Clean up the disposable local recovery environment per the organization's approved retention policy. Neither a successful checksum nor this helper's success is an enterprise disaster recovery sign-off.

Local automated tests use an in-memory synthetic storage adapter to test restoration, checksum mismatch, public/occupied target rejection and remote transport rejection. A real local Docker recovery is not yet verified.
