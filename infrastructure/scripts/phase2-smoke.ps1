<#
BuildHub Phase-2 (Property Inventory) API smoke test — development only.

Prereqs (demo tenant + inventory seeded):
    docker compose exec backend python manage.py seed_foundation --demo
    docker compose exec backend python manage.py seed_property_inventory --demo

Exercises: login -> select-company -> projects (list + create) -> buildings
(create) -> units (create) -> status transition -> price change -> chessboard ->
inventory stats -> CSV import (upload + confirm). Tokens are never printed.

Usage:
    powershell -ExecutionPolicy Bypass -File infrastructure/scripts/phase2-smoke.ps1
#>
param(
    [string]$Email = "owner@demo.buildhub.local",
    [string]$Password = "DemoOwner!2026"
)
$ErrorActionPreference = "Continue"

$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$EnvFile = Join-Path $Root ".env"
function Get-EnvPort([string]$Name, [string]$Default) {
    if (Test-Path $EnvFile) {
        $line = Get-Content $EnvFile | Where-Object { $_ -match "^\s*$Name\s*=" } | Select-Object -First 1
        if ($line) { return ($line -split "=", 2)[1].Trim() }
    }
    return $Default
}
$backend = Get-EnvPort "BUILDHUB_BACKEND_PORT" "8001"
$base = "http://127.0.0.1:$backend/api/v1"
$fail = 0
$suffix = (Get-Date -Format "HHmmss")

function Fail($msg) { Write-Host "FAIL  $msg"; $script:fail = 1 }
function Pass($msg) { Write-Host "PASS  $msg" }

# --- auth -------------------------------------------------------------------
try {
    $login = Invoke-RestMethod -Uri "$base/auth/login/" -Method Post -ContentType "application/json" `
        -Body (@{ identifier = $Email; password = $Password } | ConvertTo-Json)
} catch { Fail "login: $($_.Exception.Message)"; exit 1 }
if (-not $login.access) { Fail "login: no token"; exit 1 }
$companyId = $login.companies[0].id
try {
    $sel = Invoke-RestMethod -Uri "$base/auth/select-company/" -Method Post `
        -Headers @{ Authorization = "Bearer $($login.access)" } -ContentType "application/json" `
        -Body (@{ company_id = $companyId } | ConvertTo-Json)
    Pass "select-company ($($sel.company.name))"
} catch { Fail "select-company: $($_.Exception.Message)"; exit 1 }
$access = $sel.access
$h = @{ Authorization = "Bearer $access" }
$hj = $h + @{ "Content-Type" = "application/json" }

function GetJson($name, $url) {
    try { $r = Invoke-RestMethod -Uri $url -Headers $h -Method Get; Pass $name; return $r }
    catch { Fail "${name}: $($_.Exception.Message)"; return $null }
}
function PostJson($name, $url, $body) {
    try {
        $r = Invoke-RestMethod -Uri $url -Headers $hj -Method Post -Body ($body | ConvertTo-Json)
        Pass $name; return $r
    } catch { Fail "${name}: $($_.Exception.Message)"; return $null }
}

# --- projects / buildings / units -------------------------------------------
$projects = GetJson "projects list" "$base/projects/"
if ($projects) { Write-Host "        projects count=$($projects.count)" }

$project = PostJson "create project" "$base/projects/" @{
    name = "Smoke Project $suffix"; code = "SMK-$suffix"; project_type = "residential"; city = "Dushanbe"
}
if (-not $project) { Write-Host "`nPHASE-2 SMOKE: FAIL"; exit 1 }

$building = PostJson "create building" "$base/buildings/" @{
    project = $project.id; name = "Smoke B"; code = "SB-$suffix"; floors_above_ground = 5
}
if (-not $building) { Write-Host "`nPHASE-2 SMOKE: FAIL"; exit 1 }

$unit = PostJson "create unit" "$base/units/" @{
    project = $project.id; building = $building.id; number = "101"
    total_area = "60.00"; base_price = "300000.00"; currency = "TJS"
}
if (-not $unit) { Write-Host "`nPHASE-2 SMOKE: FAIL"; exit 1 }

# --- status transition (draft -> available -> reserved) ---------------------
# `expected_version` ҳатмист (optimistic locking) — version-и ҷорӣ фиристода мешавад.
$s1 = PostJson "change-status draft->available" "$base/units/$($unit.id)/change-status/" @{
    to_status = "available"; expected_version = $unit.row_version
}
if ($s1) {
    $s2 = PostJson "change-status available->reserved" "$base/units/$($unit.id)/change-status/" @{
        to_status = "reserved"; expected_version = $s1.row_version
    }
    if ($s2) { Write-Host "        unit status=$($s2.status)"; $unit = $s2 }
}

# --- price change -----------------------------------------------------------
$p = PostJson "change-price" "$base/units/$($unit.id)/change-price/" @{
    base_price = "320000.00"; discount_percent = "5.00"; expected_version = $unit.row_version
}
if ($p) { $unit = $p }
if ($p) { Write-Host "        current_price=$($p.current_price)" }

# --- chessboard + stats -----------------------------------------------------
$board = GetJson "chessboard" "$base/buildings/$($building.id)/chessboard/"
if ($board) { Write-Host "        chessboard floors=$($board.floors.Count) units=$($board.unit_count)" }
$stats = GetJson "inventory stats" "$base/inventory/stats/?building=$($building.id)"
if ($stats) { Write-Host "        stats units=$($stats.unit_count) value=$($stats.value.total)" }

# --- CSV import (multipart, PS 5.1 compatible) ------------------------------
try {
    $csv = "number,base_price,floor_number`n201,150000,2`n202,160000,2`n"
    $boundary = [System.Guid]::NewGuid().ToString()
    $LF = "`r`n"
    $body = (
        "--$boundary", "Content-Disposition: form-data; name=`"building`"$LF", $building.id,
        "--$boundary",
        "Content-Disposition: form-data; name=`"file`"; filename=`"units.csv`"",
        "Content-Type: text/csv$LF", $csv, "--$boundary--$LF"
    ) -join $LF
    $job = Invoke-RestMethod -Uri "$base/unit-imports/" -Method Post -Headers $h `
        -ContentType "multipart/form-data; boundary=$boundary" -Body $body
    Pass "import upload (status=$($job.status), valid=$($job.valid_rows))"
    if ($job.status -eq "validated" -and $job.valid_rows -gt 0) {
        Invoke-RestMethod -Uri "$base/unit-imports/$($job.id)/confirm/" -Method Post -Headers $h | Out-Null
        # confirm only ENQUEUES a Celery task — poll until the worker finishes.
        $done = $null
        for ($i = 0; $i -lt 20; $i++) {
            Start-Sleep -Milliseconds 500
            $done = Invoke-RestMethod -Uri "$base/unit-imports/$($job.id)/" -Headers $h -Method Get
            if ($done.status -in @("completed", "failed", "cancelled")) { break }
        }
        if ($done.status -eq "completed" -and $done.created_rows -eq 2) {
            Pass "import confirm (status=$($done.status), created=$($done.created_rows))"
        } else {
            Fail "import confirm did not complete (status=$($done.status), created=$($done.created_rows))"
        }
    }
} catch { Fail "import: $($_.Exception.Message)" }

# --- histories --------------------------------------------------------------
$sh = GetJson "status history" "$base/units/$($unit.id)/status-history/"
if ($sh) {
    if ($sh.count -ge 2) { Write-Host "        status history entries=$($sh.count)" }
    else { Fail "status history should have >=2 entries, got $($sh.count)" }
}
$ph = GetJson "price history" "$base/units/$($unit.id)/price-history/"
if ($ph -and $ph.count -lt 1) { Fail "price history is empty after a price change" }

# --- optimistic locking (stale version must 409) ----------------------------
try {
    Invoke-RestMethod -Uri "$base/units/$($unit.id)/change-status/" -Method Post -Headers $hj `
        -Body (@{ to_status = "booked"; expected_version = 99999 } | ConvertTo-Json) | Out-Null
    Fail "stale expected_version was accepted (expected 409)"
} catch {
    if ($_.Exception.Response.StatusCode.value__ -eq 409) { Pass "stale version -> 409 conflict" }
    else { Fail "stale version: expected 409, got $($_.Exception.Response.StatusCode.value__)" }
}

# --- bulk preview + commit --------------------------------------------------
$preview = PostJson "bulk-create preview" "$base/units/bulk-create/" @{
    mode = "preview"; building = $building.id
    items = @(@{ number = "301"; base_price = "111000.00" }, @{ number = "302"; base_price = "112000.00" })
}
if ($preview -and $preview.valid -ne $true) { Fail "bulk preview reported invalid rows" }
$bulk = PostJson "bulk-create commit" "$base/units/bulk-create/" @{
    mode = "commit"; building = $building.id
    items = @(@{ number = "301"; base_price = "111000.00" }, @{ number = "302"; base_price = "112000.00" })
}
if ($bulk) {
    if ($bulk.created_count -eq 2) { Write-Host "        bulk created=$($bulk.created_count)" }
    else { Fail "bulk commit created $($bulk.created_count), expected 2" }
}
$bulkUpd = PostJson "bulk-update commit" "$base/units/bulk-update/" @{
    mode = "commit"; filters = @{ building = $building.id }; changes = @{ sort_order = 5 }
}
if ($bulkUpd -and $bulkUpd.updated -lt 1) { Fail "bulk-update updated nothing" }

# --- allowed actions (backend манбаи ҳақиқат) --------------------------------
$actions = GetJson "allowed-actions" "$base/units/$($unit.id)/allowed-actions/"
if ($actions) {
    Write-Host "        actions=$($actions.actions -join ',') transitions=$($actions.allowed_status_transitions.Count)"
    if (-not $actions.actions) { Fail "allowed-actions рӯйхати холӣ баргардонд" }
}

# --- inventory stats reflect the new units ----------------------------------
$stats2 = GetJson "inventory stats (after bulk)" "$base/inventory/stats/?building=$($building.id)"
if ($stats2 -and $stats2.unit_count -lt 3) { Fail "stats did not pick up bulk-created units" }

if ($fail -ne 0) { Write-Host "`nPHASE-2 SMOKE: FAIL"; exit 1 }
Write-Host "`nPHASE-2 SMOKE: PASS"; exit 0
