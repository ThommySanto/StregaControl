# Run on Windows PowerShell 5.1 as the Windows user who will retain the backup.
[CmdletBinding()]
param(
  [string]$PgBin = 'C:\Program Files\PostgreSQL\17\bin',
  [string]$DatabaseHost = ''
)

$ErrorActionPreference = 'Stop'
$dump = Join-Path $PgBin 'pg_dump.exe'
$restore = Join-Path $PgBin 'pg_restore.exe'
if (!(Test-Path -LiteralPath $dump) -or !(Test-Path -LiteralPath $restore)) {
  throw 'Install PostgreSQL client tools version 17 or newer, or pass -PgBin with their bin folder.'
}
$project = 'ppfwesltxfeblmolsydt'
Write-Host 'Use the Session pooler connection details from the StregaControl Supabase dashboard.'
$server = $DatabaseHost
if (!$server) { $server = Read-Host 'Database host' }
if ($server -ne "db.$project.supabase.co" -and $server -notmatch '^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.pooler\.supabase\.com$') {
  throw 'Unexpected Supabase host.'
}
$port = '5432'
if (!$DatabaseHost) { $port = Read-Host 'Port [5432]' }
if (!$port) { $port = '5432' }
if ($port -ne '5432') { throw 'Use the session pooler port 5432.' }
$user = if ($server -like "db.*") { "postgres" } else { "postgres.$project" }
if (!$DatabaseHost) { $user = Read-Host "Database user [$user]" }
if (!$user) { $user = "postgres.$project" }
if ($server -like 'db.*') {
  if ($user -ne 'postgres') { throw 'Use postgres for the direct connection.' }
} elseif ($user -ne "postgres.$project") { throw 'Pooler user must match the StregaControl project.' }

$password = Read-Host 'Database password (hidden)' -AsSecureString
Add-Type -AssemblyName System.Security
$folder = Join-Path $env:LOCALAPPDATA 'StregaControlBackups'
New-Item -ItemType Directory -Force -Path $folder | Out-Null
$id = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N')
$temp = Join-Path ([System.IO.Path]::GetTempPath()) ('strega-backup-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $temp | Out-Null
$app = Join-Path $temp 'app.dump'
$auth = Join-Path $temp 'auth.dump'
$vars = @('PGHOST','PGHOSTADDR','PGPORT','PGUSER','PGDATABASE','PGPASSWORD','PGSSLMODE','PGSERVICE','PGSERVICEFILE','PGOPTIONS')
$previous = @{}
foreach ($name in $vars) { $previous[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
$ptr = [IntPtr]::Zero
try {
  foreach ($name in $vars) { [Environment]::SetEnvironmentVariable($name, $null, 'Process') }
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
  $env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
  $env:PGHOST = $server
  $env:PGPORT = $port
  $env:PGUSER = $user
  $env:PGDATABASE = 'postgres'
  $env:PGSSLMODE = 'require'
  & $dump --no-password --format=custom --schema=public --schema=stregacontrol_private --file=$app
  if ($LASTEXITCODE -ne 0) { throw 'Application dump failed.' }
  & $dump --no-password --format=custom --data-only --schema=auth --file=$auth
  if ($LASTEXITCODE -ne 0) { throw 'Auth data dump failed.' }
  foreach ($file in @($app,$auth)) {
    & $restore --list $file | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Archive validation failed.' }
  }
  foreach ($file in @($app,$auth)) {
    $bytes = [IO.File]::ReadAllBytes($file)
    $encrypted = [Security.Cryptography.ProtectedData]::Protect($bytes, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)
    $target = Join-Path $folder ($id + '-' + [IO.Path]::GetFileName($file) + '.dpapi')
    [IO.File]::WriteAllBytes($target, $encrypted)
    [Array]::Clear($bytes, 0, $bytes.Length)
  }
  Write-Host "Encrypted archives saved in $folder"
  Write-Host 'Archive listing verified. A separate restore rehearsal is still required.'
} finally {
  if ($ptr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
  foreach ($name in $vars) { [Environment]::SetEnvironmentVariable($name, $previous[$name], 'Process') }
  foreach ($file in @($app,$auth)) { if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file -Force } }
  if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Force }
  $password.Dispose()
}
