<#
BuildHub Windows developer helper. Usage:
    ./infrastructure/scripts/dev.ps1 <command>
Commands: install migrate seed superuser test lint format typecheck openapi runserver worker beat up down logs build compose-config
#>
param([Parameter(Position = 0)][string]$Command = "help")

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$Backend = Join-Path $Root "backend"
$Py = Join-Path $Backend ".venv\Scripts\python.exe"

function Invoke-Py { & $Py @args }

switch ($Command) {
    "install" {
        & python -m venv (Join-Path $Backend ".venv")
        & $Py -m pip install -r (Join-Path $Backend "requirements\dev.txt")
    }
    "migrate"       { Push-Location $Backend; Invoke-Py manage.py migrate; Pop-Location }
    "seed"          { Push-Location $Backend; Invoke-Py manage.py seed_foundation --demo; Pop-Location }
    "superuser"     { Push-Location $Backend; Invoke-Py manage.py createsuperuser; Pop-Location }
    "runserver"     { Push-Location $Backend; Invoke-Py manage.py runserver; Pop-Location }
    "worker"        { Push-Location $Backend; & $Py -m celery -A config worker -l info; Pop-Location }
    "beat"          { Push-Location $Backend; & $Py -m celery -A config beat -l info; Pop-Location }
    "test"          { Push-Location $Backend; & $Py -m pytest --cov=apps --cov-report=term-missing; Pop-Location }
    "lint"          { Push-Location $Backend; & $Py -m ruff check .; Pop-Location }
    "format"        { Push-Location $Backend; & $Py -m ruff format .; Pop-Location }
    "typecheck"     { Push-Location $Backend; & $Py -m mypy apps; Pop-Location }
    "openapi"       { Push-Location $Backend; Invoke-Py manage.py spectacular --file openapi.yaml --validate; Pop-Location }
    "up"            { docker compose up -d --build }
    "down"          { docker compose down }
    "logs"          { docker compose logs -f }
    "build"         { docker compose build }
    "compose-config" { docker compose config | Out-Null; Write-Host "compose config OK" }
    default {
        Write-Host "Commands: install migrate seed superuser test lint format typecheck openapi runserver worker beat up down logs build compose-config"
    }
}
