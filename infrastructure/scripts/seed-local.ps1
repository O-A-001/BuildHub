<#
BuildHub — маълумоти намоишӣ барои муҳити маҳаллӣ.

Идемпотент аст: такрор давондан маълумоти мавҷударо вайрон намекунад.
Маълумоти мавҷударо НЕСТ НАМЕКУНАД.

Корбарони намоишӣ (танҳо барои муҳити маҳаллӣ):
    owner@demo.buildhub.local     / DemoOwner!2026
    approver@demo.buildhub.local  / DemoApprover!2026   (тасдиқкунандаи дуюм)

Истифода:
    powershell -ExecutionPolicy Bypass -File infrastructure/scripts/seed-local.ps1
    ... -FoundationOnly    # танҳо иҷозатҳо/нақшҳо/ширкати намоишӣ
#>
param([switch]$FoundationOnly)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $Root

function Invoke-Seed($command, $label) {
    Write-Host "`n--- $label ---" -ForegroundColor Cyan
    docker compose exec -T backend python manage.py $command --demo
    if ($LASTEXITCODE -ne 0) { throw "$label ноком шуд." }
}

docker info *> $null
if ($LASTEXITCODE -ne 0) { throw "Docker кор намекунад. Аввал start-local.ps1-ро давонед." }

Invoke-Seed "seed_foundation" "Таҳкурсӣ: иҷозатҳо, нақшҳо, ширкати намоишӣ"

if (-not $FoundationOnly) {
    # Ин фармонҳо агар дар лоиҳа мавҷуд бошанд, давонда мешаванд.
    foreach ($cmd in @("seed_property_inventory", "seed_sales_crm")) {
        $exists = docker compose exec -T backend python manage.py help $cmd 2>$null
        if ($LASTEXITCODE -eq 0) {
            Invoke-Seed $cmd "Маълумоти намоишӣ: $cmd"
        } else {
            Write-Host "  ($cmd мавҷуд нест — гузашт)" -ForegroundColor DarkGray
        }
    }
}

Write-Host "`nМаълумоти намоишӣ тайёр." -ForegroundColor Green
Write-Host "Ворид шавед: http://localhost:8081/login"
Write-Host "  owner@demo.buildhub.local / DemoOwner!2026"
