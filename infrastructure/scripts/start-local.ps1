<#
BuildHub — оғози муҳити маҳаллӣ.

Docker-ро мебардорад, миграцияро татбиқ мекунад ва тандурустиро месанҷад.
Volume-ҳо ҳеҷ гоҳ ламс намешаванд.

Истифода:
    powershell -ExecutionPolicy Bypass -File infrastructure/scripts/start-local.ps1
    ... -Build          # image-ҳоро аз нав созад (пас аз тағйири код)
    ... -SkipMigrate    # танҳо бардоштан
#>
param(
    [switch]$Build,
    [switch]$SkipMigrate
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $Root

function Write-Step($text) { Write-Host "`n=== $text ===" -ForegroundColor Cyan }

# --- 1. Docker зинда аст? ---
Write-Step "Санҷиши Docker"
docker info *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Docker Desktop кор намекунад. Онро оғоз мекунам..." -ForegroundColor Yellow
    Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe" -ErrorAction SilentlyContinue
    for ($i = 1; $i -le 40; $i++) {
        Start-Sleep -Seconds 15
        docker info *> $null
        if ($LASTEXITCODE -eq 0) { break }
        Write-Host "  интизори daemon ($i/40)..."
    }
    docker info *> $null
    if ($LASTEXITCODE -ne 0) { throw "Docker daemon дастрас нашуд." }
}
Write-Host "Docker тайёр." -ForegroundColor Green

# --- 2. Билд (ихтиёрӣ) ---
if ($Build) {
    Write-Step "Сохтани image-ҳо"
    docker compose build
    if ($LASTEXITCODE -ne 0) { throw "Билд ноком шуд." }
}

# --- 3. Бардоштан ---
Write-Step "Бардоштани хизматрасониҳо"
docker compose up -d
if ($LASTEXITCODE -ne 0) { throw "docker compose up ноком шуд." }

Write-Host "Интизори тайёрии контейнерҳо..."
Start-Sleep -Seconds 20

# --- 4. Миграция ---
if (-not $SkipMigrate) {
    Write-Step "Татбиқи миграция"
    docker compose exec -T backend python manage.py migrate
    if ($LASTEXITCODE -ne 0) { throw "Миграция ноком шуд." }
}

# --- 5. Навсозии nginx ---
# ЧАРО: nginx суроғаи backend-ро ҳангоми оғоз кэш мекунад. Агар контейнери
# backend пас аз nginx аз нав бархезад (билд, restart), nginx ба IP-и кӯҳна
# мезанад ва ҳама чиз 502 мешавад. Reload кэши DNS-ро тоза мекунад.
Write-Step "Навсозии nginx"
# ЭҲТИЁТ: `2>&1`-и фармони native дар PowerShell 5.1 ҳар сатри stderr-ро ба
# ErrorRecord табдил медиҳад ва скриптро мешиканад, ҳатто вақте фармон бо
# коди 0 анҷом меёбад. nginx паёми «signal process started»-ро маҳз ба stderr
# менависад — бинобар ин ҳеҷ redirect намекунем.
docker compose exec -T nginx nginx -s reload | Out-Null
Start-Sleep -Seconds 3

# --- 6. Тандурустӣ ---
Write-Step "Тандурустӣ"
& (Join-Path $PSScriptRoot "health-local.ps1")

Write-Host "`nBuildHub тайёр: http://localhost:8081" -ForegroundColor Green
Write-Host "Маълумоти намоишӣ лозим бошад: infrastructure/scripts/seed-local.ps1"
