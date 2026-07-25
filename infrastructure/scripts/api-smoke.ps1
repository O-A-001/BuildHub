<#
BuildHub API/auth smoke test (development only — needs the demo tenant seeded:
  docker compose exec backend python manage.py seed_foundation --demo
).
Exercises login -> companies -> select-company -> me -> branches -> notifications
-> audit. Raw access/refresh tokens are NEVER printed or logged.

Usage:
    powershell -ExecutionPolicy Bypass -File infrastructure/scripts/api-smoke.ps1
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

function Fail($msg) { Write-Host "FAIL  $msg"; $script:fail = 1 }
function Pass($msg) { Write-Host "PASS  $msg" }

try {
    $login = Invoke-RestMethod -Uri "$base/auth/login/" -Method Post -ContentType "application/json" `
        -Body (@{ identifier = $Email; password = $Password } | ConvertTo-Json)
    if (-not $login.access) { Fail "login: no access token"; exit 1 }
    Pass "login (user=$($login.user.email), companies=$($login.companies.Count))"
} catch { Fail "login: $($_.Exception.Message)"; exit 1 }

if ($login.companies.Count -lt 1) { Fail "no companies for demo owner (seed --demo?)"; exit 1 }
$companyId = $login.companies[0].id
$access = $login.access

try {
    $sel = Invoke-RestMethod -Uri "$base/auth/select-company/" -Method Post `
        -Headers @{ Authorization = "Bearer $access" } -ContentType "application/json" `
        -Body (@{ company_id = $companyId } | ConvertTo-Json)
    $access = $sel.access
    Pass "select-company ($($sel.company.name))"
} catch { Fail "select-company: $($_.Exception.Message)" }

$h = @{ Authorization = "Bearer $access" }

function GetJson($name, $url) {
    try {
        $r = Invoke-RestMethod -Uri $url -Headers $h -Method Get
        Pass "$name"
        return $r
    } catch { Fail "${name}: $($_.Exception.Message)"; return $null }
}

$me = GetJson "me" "$base/auth/me/"
if ($me) { Write-Host "        current_company=$($me.current_company_id) permissions=$($me.permissions.Count)" }
$branches = GetJson "branches" "$base/branches/"
if ($branches) { Write-Host "        branches count=$($branches.count)" }
$notifs = GetJson "notifications" "$base/notifications/"
if ($notifs) { Write-Host "        notifications count=$($notifs.count)" }
$audit = GetJson "audit-events" "$base/audit-events/"
if ($audit) { Write-Host "        audit count=$($audit.count)" }

if ($fail -ne 0) { Write-Host "`nAPI SMOKE: FAIL"; exit 1 }
Write-Host "`nAPI SMOKE: PASS"; exit 0
