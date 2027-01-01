# Run from an up-to-date repository on an organization-controlled Windows PC.
# Requires Node 24+, npm ci, PostgreSQL 17+ client tools, and an encrypted destination.
# Credentials are prompted locally, never written to the repository or command line.
[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][ValidateSet('staging','production')][string]$Environment,
  [Parameter(Mandatory=$true)][string]$Destination,
  [Parameter(Mandatory=$true)][string]$CaCertificate
)
$ErrorActionPreference='Stop'
$repo=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$root=(Resolve-Path $Destination).Path
$repoPrefix=$repo.TrimEnd('\')+'\'
if ($root -eq $repo -or $root.StartsWith($repoPrefix,[StringComparison]::OrdinalIgnoreCase)) {throw 'Destination must be outside the repository.'}
if ($root.StartsWith('\\')) {throw 'Use an encrypted local volume, not a network share.'}
$ref=if ($Environment -eq 'production') {'fhjbbcoqyefetqpggnvo'} else {'sgbkrpwmzandxtpjpudm'}
if ((Read-Host "Confirm encrypted, non-synced destination and approved quiet window. Type $ref") -ne $ref) {throw 'Target not confirmed.'}
$ca=(Resolve-Path $CaCertificate).Path
foreach ($tool in @('pg_dump','pg_restore','node')) {Get-Command $tool -ErrorAction Stop | Out-Null}
$hostName=Read-Host 'Database hostname from Supabase Connect (direct or session pooler)'
if ($hostName -notmatch '^db\.[a-z0-9]+\.supabase\.co$|^[a-z0-9.-]+\.pooler\.supabase\.com$') {throw 'Invalid Supabase hostname.'}
if ($hostName.StartsWith('db.') -and $hostName -ne "db.$ref.supabase.co") {throw 'Wrong project hostname.'}
$userName=if ($hostName.StartsWith('db.')) {'postgres'} else {"postgres.$ref"}
$port=5432
$stamp=(Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ')
$run=Join-Path $root "CYIENT-$Environment-$stamp"
New-Item -ItemType Directory -Path $run -ErrorAction Stop | Out-Null
$start=(Get-Date).ToUniversalTime()
# Keep a marker until all validation passes. Never delete incomplete data automatically.
Set-Content -LiteralPath (Join-Path $run 'INCOMPLETE.txt') -Value 'Not a verified backup.'
$pw=Read-Host 'Database password (local entry only)' -AsSecureString
try {
  $env:PGHOST=$hostName
  $env:PGPORT="$port"
  $env:PGUSER=$userName
  $env:PGDATABASE='postgres'
  $env:PGSSLMODE='verify-full'
  $env:PGSSLROOTCERT=$ca
  $env:PGPASSWORD=[System.Net.NetworkCredential]::new('', $pw).Password
  # pg_dump includes database schema and data, including auth/storage metadata where accessible.
  # Do not blindly restore managed schemas into an existing live Supabase project.
  $dumpPath=Join-Path $run 'database.dump'
  & pg_dump --no-password --format=custom --file $dumpPath
  if ($LASTEXITCODE -ne 0) {throw 'Database dump failed.'}
  & pg_restore --list (Join-Path $run 'database.dump') | Set-Content -LiteralPath (Join-Path $run 'database-toc.txt')
  if ($LASTEXITCODE -ne 0) {throw 'Archive validation failed.'}
} finally {
  foreach ($name in @('PGHOST','PGPORT','PGUSER','PGDATABASE','PGSSLMODE','PGSSLROOTCERT','PGPASSWORD')) {Remove-Item "Env:$name" -ErrorAction SilentlyContinue}
  $pw.Dispose()
}
$key=Read-Host 'Project storage service key (local entry only; never share)' -AsSecureString
try {
  $env:CYIENT_BACKUP_PROJECT_REF=$ref
  $env:CYIENT_BACKUP_STORAGE_KEY=[System.Net.NetworkCredential]::new('', $key).Password
  & node (Join-Path $PSScriptRoot 'backup-storage.mjs') export $run
  if ($LASTEXITCODE -ne 0) {throw 'Storage export failed.'}
} finally {
  Remove-Item Env:CYIENT_BACKUP_PROJECT_REF,Env:CYIENT_BACKUP_STORAGE_KEY -ErrorAction SilentlyContinue
  $key.Dispose()
}
$files=@('database.dump','database-toc.txt','storage-manifest.json')
$hashes=@($files | ForEach-Object {
  $hash=Get-FileHash -LiteralPath (Join-Path $run $_) -Algorithm SHA256
  [ordered]@{file=$_;sha256=$hash.Hash.ToLowerInvariant()}
})
[ordered]@{version=1;projectRef=$ref;environment=$Environment;startedAt=$start.ToString('o');finishedAt=(Get-Date).ToUniversalTime().ToString('o');files=$hashes;storage='Verified by separate per-object SHA-256 manifest';restoreVerified=$false} |
  ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $run 'backup-manifest.json') -Encoding utf8
Remove-Item -LiteralPath (Join-Path $run 'INCOMPLETE.txt')
Write-Host 'Backup captured and checksummed. This is NOT a verified disaster recovery restore.'
Write-Host $run
