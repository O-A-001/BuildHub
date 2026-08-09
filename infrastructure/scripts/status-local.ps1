<#
BuildHub — ҳолати хизматрасониҳои маҳаллӣ.

Истифода:
    powershell -ExecutionPolicy Bypass -File infrastructure/scripts/status-local.ps1
#>
$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $Root

docker info *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Docker Desktop кор намекунад." -ForegroundColor Red
    exit 1
}

Write-Host "=== Контейнерҳо ===" -ForegroundColor Cyan
docker compose ps --format "table {{.Service}}\t{{.State}}\t{{.Status}}"

Write-Host "`n=== Volume-ҳо (маълумот) ===" -ForegroundColor Cyan
docker volume ls --filter "name=buildhub" --format "table {{.Name}}\t{{.Driver}}"

Write-Host "`n=== Celery ===" -ForegroundColor Cyan
$worker = docker compose ps --services --filter "status=running" | Select-String -Pattern "celery-worker" -Quiet
$beat = docker compose ps --services --filter "status=running" | Select-String -Pattern "celery-beat" -Quiet
Write-Host ("  worker: " + $(if ($worker) { "кор мекунад" } else { "хомӯш" }))
Write-Host ("  beat:   " + $(if ($beat) { "кор мекунад" } else { "хомӯш" }))

Write-Host "`nБарои санҷиши HTTP: infrastructure/scripts/health-local.ps1" -ForegroundColor DarkGray
