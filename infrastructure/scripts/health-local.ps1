<#
BuildHub — санҷиши тандурустии HTTP-и хизматрасониҳои маҳаллӣ.

Портҳо аз `.env`-и решагӣ хонда мешаванд (бо пешфарзҳои `docker-compose.yml`).
Ҳеҷ token, парол ё URL-и имзошуда чоп намешавад.

Истифода:
    powershell -ExecutionPolicy Bypass -File infrastructure/scripts/health-local.ps1
#>
$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $Root

# --- портҳо аз .env ---
$ports = @{
    NGINX   = 8081
    BACKEND = 8001
    FRONT   = 3001
    MINIO   = 9003
    MAIL    = 8026
}
if (Test-Path ".env") {
    foreach ($line in Get-Content ".env") {
        if ($line -match '^\s*BUILDHUB_NGINX_PORT=(\d+)')         { $ports.NGINX = [int]$Matches[1] }
        elseif ($line -match '^\s*BUILDHUB_BACKEND_PORT=(\d+)')   { $ports.BACKEND = [int]$Matches[1] }
        elseif ($line -match '^\s*BUILDHUB_FRONTEND_PORT=(\d+)')  { $ports.FRONT = [int]$Matches[1] }
        elseif ($line -match '^\s*BUILDHUB_MINIO_CONSOLE_PORT=(\d+)') { $ports.MINIO = [int]$Matches[1] }
        elseif ($line -match '^\s*BUILDHUB_MAILPIT_UI_PORT=(\d+)') { $ports.MAIL = [int]$Matches[1] }
    }
}

$checks = @(
    @{ Name = "Backend (ready)"; Url = "http://localhost:$($ports.NGINX)/api/v1/health/ready/" },
    @{ Name = "Backend (live)";  Url = "http://localhost:$($ports.NGINX)/api/v1/health/live/" },
    @{ Name = "Dashboard";       Url = "http://localhost:$($ports.NGINX)/login" },
    @{ Name = "Swagger";         Url = "http://localhost:$($ports.NGINX)/api/docs/" },
    @{ Name = "Backend бевосита"; Url = "http://localhost:$($ports.BACKEND)/api/v1/health/live/" },
    @{ Name = "MinIO консол";    Url = "http://localhost:$($ports.MINIO)/" },
    @{ Name = "Mailpit";         Url = "http://localhost:$($ports.MAIL)/" }
)

$failed = 0
Write-Host "=== Тандурустӣ ===" -ForegroundColor Cyan
foreach ($c in $checks) {
    try {
        $r = Invoke-WebRequest -Uri $c.Url -UseBasicParsing -TimeoutSec 10 -ErrorAction Stop
        $code = $r.StatusCode
    } catch {
        $code = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
    }
    $ok = ($code -ge 200 -and $code -lt 400)
    if (-not $ok) { $failed++ }
    $color = if ($ok) { "Green" } else { "Red" }
    Write-Host ("  {0,-20} {1}" -f $c.Name, $code) -ForegroundColor $color
}

# --- PostgreSQL / Redis дар дохили Docker ---
Write-Host "`n=== Дохилӣ ===" -ForegroundColor Cyan
docker compose exec -T postgres pg_isready -U buildhub *> $null
Write-Host ("  {0,-20} {1}" -f "PostgreSQL", $(if ($LASTEXITCODE -eq 0) { "healthy" } else { "НОКОМ"; $failed++ }))
docker compose exec -T redis redis-cli ping *> $null
Write-Host ("  {0,-20} {1}" -f "Redis", $(if ($LASTEXITCODE -eq 0) { "healthy" } else { "НОКОМ"; $failed++ }))

if ($failed -gt 0) {
    Write-Host "`n$failed санҷиш ноком шуд." -ForegroundColor Red
    exit 1
}
Write-Host "`nҲама хизматрасониҳо солиманд." -ForegroundColor Green
