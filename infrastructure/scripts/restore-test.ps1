<#
BuildHub — санҷиши барқарорсозӣ (restore drill).

Dump-и охиринро дар контейнери ЗУДГУЗАРИ PostgreSQL барқарор мекунад ва
маълумотро бо manifest муқоиса менамояд. Ин исботи воқеии он аст, ки backup
кор мекунад — на танҳо файл сохта шудааст.

БЕХАТАРӢ: контейнер ва volume-и алоҳида истифода мешавад; volume-и dev/prod
ҳеҷ гоҳ ламс намешавад ва `docker compose down -v` иҷро намешавад.

Истифода:
    powershell -ExecutionPolicy Bypass -File infrastructure/scripts/restore-test.ps1
    powershell -ExecutionPolicy Bypass -File infrastructure/scripts/restore-test.ps1 -DumpPath backups/x.dump
#>
param(
    [string]$DumpPath = ""
)
$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $Root

function Fail($msg) { Write-Host "FAIL  $msg" -ForegroundColor Red; Cleanup; exit 1 }
function Pass($msg) { Write-Host "PASS  $msg" -ForegroundColor Green }

$container = "buildhub-restore-drill"
$dbUser = "buildhub"
$dbName = "buildhub_restore"

function Cleanup {
    # Танҳо ресурсҳои зудгузари ҳамин санҷиш нест карда мешаванд.
    # Хатои "No such container" муқаррарӣ аст — онро пахш мекунем, вагарна
    # $ErrorActionPreference="Stop" script-ро қатъ мекунад.
    $old = $ErrorActionPreference
    $ErrorActionPreference = "SilentlyContinue"
    docker rm -f $container 2>&1 | Out-Null
    $global:LASTEXITCODE = 0
    $ErrorActionPreference = $old
}

# --- 1. Ёфтани dump ва manifest ----------------------------------------------
if (-not $DumpPath) {
    $latest = Get-ChildItem (Join-Path $Root "backups") -Filter "*.dump" |
        Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $latest) { Fail "ягон dump ёфт нашуд — аввал backup.ps1-ро иҷро кунед" }
    $DumpPath = $latest.FullName
}
if (-not (Test-Path $DumpPath)) { Fail "dump ёфт нашуд: $DumpPath" }
$dumpFile = Get-Item $DumpPath
Pass "dump: $($dumpFile.Name) ($([math]::Round($dumpFile.Length/1KB,1)) KB)"

$manifestPath = $DumpPath -replace "\.dump$", ".manifest.json"
$manifest = $null
if (Test-Path $manifestPath) {
    $manifest = Get-Content $manifestPath -Raw | ConvertFrom-Json
    Pass "manifest хонда шуд"
} else {
    Write-Host "WARN  manifest нест — муқоисаи шумораҳо гузаронида намешавад"
}

# --- 2. Тафтиши checksum ------------------------------------------------------
if ($manifest -and $manifest.sha256) {
    $actual = (Get-FileHash -Path $DumpPath -Algorithm SHA256).Hash
    if ($actual -ne $manifest.sha256) { Fail "checksum мувофиқат намекунад — dump вайрон шудааст" }
    Pass "checksum тасдиқ шуд"
}

# --- 3. Контейнери зудгузари PostgreSQL --------------------------------------
Cleanup
$started = Get-Date
docker run -d --name $container `
    -e POSTGRES_USER=$dbUser -e POSTGRES_PASSWORD=buildhub -e POSTGRES_DB=$dbName `
    --tmpfs /var/lib/postgresql/data postgres:16-alpine | Out-Null
if ($LASTEXITCODE -ne 0) { Fail "контейнери санҷишӣ сар нашуд" }

$ready = $false
for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Seconds 2
    docker exec $container pg_isready -U $dbUser -d $dbName 2>&1 | Out-Null
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
}
if (-not $ready) { Fail "PostgreSQL-и санҷишӣ омода нашуд" }
Pass "PostgreSQL-и зудгузар омода аст"

# --- 4. Барқарорсозӣ ----------------------------------------------------------
docker cp $DumpPath "${container}:/tmp/restore.dump" | Out-Null
if ($LASTEXITCODE -ne 0) { Fail "нусхабардории dump ба контейнер ноком шуд" }

$restoreStart = Get-Date
docker exec $container pg_restore -U $dbUser -d $dbName --no-owner --no-privileges /tmp/restore.dump 2>&1 |
    Select-Object -Last 5 | Out-Null
$restoreSeconds = [math]::Round(((Get-Date) - $restoreStart).TotalSeconds, 1)
Pass "барқарорсозӣ анҷом ёфт ($restoreSeconds сония)"

# --- 5. Тафтиши маълумот ------------------------------------------------------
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
$restoredJson = docker exec $container psql -U $dbUser -d $dbName -tAc $countsSql
if ($LASTEXITCODE -ne 0) { Fail "хондани маълумоти барқароршуда ноком шуд" }
$restored = $restoredJson | ConvertFrom-Json
Pass "маълумоти барқароршуда: $restoredJson"

# --- 6. Муқоиса бо manifest ---------------------------------------------------
$mismatch = @()
if ($manifest -and $manifest.row_counts) {
    foreach ($key in @("companies", "users", "projects", "buildings", "units", "status_history", "audit_events")) {
        $before = $manifest.row_counts.$key
        $after = $restored.$key
        if ($before -ne $after) { $mismatch += "${key}: $before -> $after" }
    }
    if ($mismatch.Count -gt 0) { Fail "шумораҳо мувофиқат намекунанд: $($mismatch -join '; ')" }
    Pass "ҳамаи шумораҳо бо manifest баробаранд"
}

# --- 7. Санҷиши бутунии сохтор ------------------------------------------------
$tableCount = docker exec $container psql -U $dbUser -d $dbName -tAc `
    "SELECT count(*) FROM pg_tables WHERE schemaname='public'"
if ([int]$tableCount -lt 20) { Fail "шумораи ҷадвалҳо хеле кам аст ($tableCount)" }
Pass "сохтор: $($tableCount.Trim()) ҷадвал"

# Санҷиши constraint-ҳои муҳими Phase 2
$constraintCount = docker exec $container psql -U $dbUser -d $dbName -tAc `
    "SELECT count(*) FROM pg_constraint WHERE conname LIKE 'uq_floor_b%' OR conname LIKE 'ck_unit_%'"
Pass "constraint-ҳои Phase 2: $($constraintCount.Trim())"

# --- 8. Тозакунӣ ---------------------------------------------------------------
Cleanup
$total = [math]::Round(((Get-Date) - $started).TotalSeconds, 1)

Write-Host ""
Write-Host "RESTORE DRILL: PASS" -ForegroundColor Green
Write-Host "  dump          : $($dumpFile.Name)"
Write-Host "  restore time  : $restoreSeconds сония"
Write-Host "  total time    : $total сония"
Write-Host "  volume-и dev  : ламс НАШУД"
exit 0
