<#
BuildHub — эҷоди нусхаи эҳтиётӣ (backup).

Чӣ кор мекунад:
  1. pg_dump-и пурраи PostgreSQL (формати custom, фишурда);
  2. checksum-и SHA256 барои тафтиши бутунӣ;
  3. рӯйхати объектҳои MinIO (manifest);
  4. метаданҳо (шумораи ҷадвалҳо, лоиҳаҳо, объектҳо).

ҲЕҶ ГОҲ volume-и dev-ро тоза намекунад — танҳо мехонад.

Истифода:
    powershell -ExecutionPolicy Bypass -File infrastructure/scripts/backup.ps1
    powershell -ExecutionPolicy Bypass -File infrastructure/scripts/backup.ps1 -Label pre-deploy
#>
param(
    [string]$Label = "manual"
)
$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $Root

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupDir = Join-Path $Root "backups"
if (-not (Test-Path $backupDir)) { New-Item -ItemType Directory -Path $backupDir | Out-Null }

$dumpName = "buildhub-$Label-$stamp.dump"
$dumpPath = Join-Path $backupDir $dumpName
$manifestPath = Join-Path $backupDir "buildhub-$Label-$stamp.manifest.json"

function Fail($msg) { Write-Host "FAIL  $msg" -ForegroundColor Red; exit 1 }
function Pass($msg) { Write-Host "PASS  $msg" -ForegroundColor Green }

# --- 1. Санҷиши дастрасии PostgreSQL ----------------------------------------
$dbUser = "buildhub"
$dbName = "buildhub"
try {
    docker compose exec -T postgres pg_isready -U $dbUser -d $dbName | Out-Null
    if ($LASTEXITCODE -ne 0) { Fail "postgres дастрас нест" }
    Pass "postgres дастрас аст"
} catch { Fail "postgres: $($_.Exception.Message)" }

# --- 2. pg_dump ---------------------------------------------------------------
# Муҳим: dump-и binary-ро тавассути pipe-и PowerShell намегузаронем (он
# байтҳоро вайрон мекунад). Дар дохили контейнер файл месозем ва `docker cp`
# мекунем — ин комилан binary-safe аст.
Write-Host "...эҷоди dump"
$containerPath = "/tmp/$dumpName"
docker compose exec -T postgres pg_dump -U $dbUser -d $dbName -Fc -f $containerPath
if ($LASTEXITCODE -ne 0) { Fail "pg_dump ноком шуд" }

docker compose cp "postgres:$containerPath" $dumpPath
if ($LASTEXITCODE -ne 0) { Fail "нусхабардории dump аз контейнер ноком шуд" }
docker compose exec -T postgres rm -f $containerPath | Out-Null
if (-not (Test-Path $dumpPath)) { Fail "файли dump сохта нашуд" }

$dumpSize = (Get-Item $dumpPath).Length
if ($dumpSize -lt 1024) { Fail "dump хеле хурд аст ($dumpSize bytes) — эҳтимол холӣ" }
Pass "dump сохта шуд: $dumpName ($([math]::Round($dumpSize/1KB,1)) KB)"

# --- 3. Checksum --------------------------------------------------------------
$checksum = (Get-FileHash -Path $dumpPath -Algorithm SHA256).Hash
Pass "checksum SHA256: $($checksum.Substring(0,16))…"

# --- 4. Шумориши маълумот (барои муқоиса баъди restore) ----------------------
$countsSql = @"
SELECT json_build_object(
  'companies', (SELECT count(*) FROM companies_company),
  'users', (SELECT count(*) FROM accounts_user),
  'projects', (SELECT count(*) FROM projects_project),
  'buildings', (SELECT count(*) FROM properties_building),
  'units', (SELECT count(*) FROM properties_unit),
  'status_history', (SELECT count(*) FROM properties_unit_status_history),
  'audit_events', (SELECT count(*) FROM audit_event)
)
"@
$countsJson = docker compose exec -T postgres psql -U $dbUser -d $dbName -tAc $countsSql
if ($LASTEXITCODE -ne 0) { Fail "шумориши маълумот ноком шуд" }
Pass "маълумот: $countsJson"

# --- 5. Manifest-и MinIO ------------------------------------------------------
$bucket = "buildhub"
$objects = @()
try {
    $mcOut = docker compose exec -T minio mc ls --recursive "local/$bucket" 2>&1
    if ($LASTEXITCODE -eq 0) {
        $objects = @($mcOut | Where-Object { "$_".Trim() -ne "" })
        Pass "MinIO: $($objects.Count) объект дар bucket '$bucket'"
    } else {
        Write-Host "WARN  MinIO рӯйхат гирифта нашуд (bucket холӣ ё дастнорас)"
    }
} catch {
    Write-Host "WARN  MinIO: $($_.Exception.Message)"
}

# --- 6. Manifest --------------------------------------------------------------
$manifest = [ordered]@{
    label          = $Label
    created_at     = (Get-Date).ToString("o")
    dump_file      = $dumpName
    dump_size      = $dumpSize
    sha256         = $checksum
    row_counts     = ($countsJson | ConvertFrom-Json)
    minio_bucket   = $bucket
    minio_objects  = $objects.Count
}
$manifest | ConvertTo-Json -Depth 5 | Set-Content -Path $manifestPath -Encoding utf8
Pass "manifest: $(Split-Path -Leaf $manifestPath)"

Write-Host ""
Write-Host "BACKUP: PASS" -ForegroundColor Green
Write-Host "  dump     : $dumpPath"
Write-Host "  manifest : $manifestPath"
exit 0
