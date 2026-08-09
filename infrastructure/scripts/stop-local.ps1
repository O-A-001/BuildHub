<#
BuildHub — қатъи бехатари муҳити маҳаллӣ.

Контейнерҳоро мехобонад. Volume-ҳо (PostgreSQL, MinIO, Redis) ЛАМС
НАМЕШАВАНД — маълумот мемонад.

Истифода:
    powershell -ExecutionPolicy Bypass -File infrastructure/scripts/stop-local.ps1
    ... -KeepContainers   # танҳо stop, контейнерҳо нест намешаванд
#>
param([switch]$KeepContainers)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $Root

docker info *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Docker кор намекунад — чизе барои қатъ кардан нест." -ForegroundColor Yellow
    exit 0
}

if ($KeepContainers) {
    Write-Host "Хобондани контейнерҳо..." -ForegroundColor Cyan
    docker compose stop
} else {
    # ДИҚҚАТ: БЕ `-v`. Ҳеҷ гоҳ volume нест накунед — база ва файлҳо аз байн мераванд.
    Write-Host "Қатъи хизматрасониҳо (volume-ҳо нигоҳ дошта мешаванд)..." -ForegroundColor Cyan
    docker compose down
}

Write-Host "Қатъ шуд. Маълумот бехатар аст." -ForegroundColor Green
docker volume ls --filter "name=buildhub" --format "  volume: {{.Name}}"
