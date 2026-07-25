<#
BuildHub HTTP smoke test. Verifies every exposed service returns healthy.
Reads host ports from the repo-root .env (falls back to defaults).
Exit code is non-zero if any check fails.

Usage:
    powershell -ExecutionPolicy Bypass -File infrastructure/scripts/smoke.ps1
#>
param()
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

$backend   = Get-EnvPort "BUILDHUB_BACKEND_PORT"    "8001"
$frontend  = Get-EnvPort "BUILDHUB_FRONTEND_PORT"   "3001"
$nginx     = Get-EnvPort "BUILDHUB_NGINX_PORT"      "8081"
$minioApi  = Get-EnvPort "BUILDHUB_MINIO_API_PORT"  "9002"
$mailpitUi = Get-EnvPort "BUILDHUB_MAILPIT_UI_PORT" "8026"

$script:Fail = 0

function Check([string]$Name, [string]$Url, [int]$Expect = 200) {
    try {
        $r = Invoke-WebRequest -UseBasicParsing -Uri $Url -TimeoutSec 10 -Method Get
        if ($r.StatusCode -eq $Expect) {
            Write-Host ("PASS  {0,-22} {1} -> {2}" -f $Name, $Url, $r.StatusCode)
        } else {
            Write-Host ("FAIL  {0,-22} {1} -> {2} (want {3})" -f $Name, $Url, $r.StatusCode, $Expect)
            $script:Fail = 1
        }
    } catch {
        $code = $null
        if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
        if ($code -eq $Expect) {
            Write-Host ("PASS  {0,-22} {1} -> {2}" -f $Name, $Url, $code)
        } else {
            Write-Host ("FAIL  {0,-22} {1} -> {2}" -f $Name, $Url, $_.Exception.Message)
            $script:Fail = 1
        }
    }
}

Write-Host "== BuildHub HTTP smoke (backend=$backend frontend=$frontend nginx=$nginx) =="
Check "backend live"     "http://127.0.0.1:$backend/api/v1/health/live/"
Check "backend ready"    "http://127.0.0.1:$backend/api/v1/health/ready/"
Check "backend schema"   "http://127.0.0.1:$backend/api/schema/"
Check "frontend login"   "http://127.0.0.1:$frontend/login"
Check "nginx health"     "http://127.0.0.1:$nginx/healthz"
Check "nginx->frontend"  "http://127.0.0.1:$nginx/login"
Check "nginx->api live"  "http://127.0.0.1:$nginx/api/v1/health/live/"
Check "minio health"     "http://127.0.0.1:$minioApi/minio/health/live"
Check "mailpit ui"       "http://127.0.0.1:$mailpitUi/"

if ($script:Fail -ne 0) { Write-Host "`nSMOKE: FAIL"; exit 1 }
Write-Host "`nSMOKE: PASS"; exit 0
