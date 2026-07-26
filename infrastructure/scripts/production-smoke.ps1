<#
BuildHub — smoke-и stack-и production-и ҷудогона.

Тафовут аз smoke-и оддӣ: ин stack бо `config.settings.production` кор мекунад,
seed надорад, DEBUG хомӯш аст, cookie-ҳо secure ва танҳо nginx порт дорад.

Пешниёз (stack бояд бархоста бошад):
  docker compose -p buildhub-prodtest --env-file .env.prodtest `
    -f docker-compose.yml -f docker-compose.prod.yml -f docker-compose.prod.test.yml up -d

Истифода:
  powershell -ExecutionPolicy Bypass -File infrastructure/scripts/production-smoke.ps1
#>
param(
    [int]$Port = 8091
)
$ErrorActionPreference = "Continue"

$base = "http://127.0.0.1:$Port"
$api = "$base/api/v1"
$fail = 0
function Fail($m) { Write-Host "FAIL  $m" -ForegroundColor Red; $script:fail = 1 }
function Pass($m) { Write-Host "PASS  $m" -ForegroundColor Green }

# --- 1. Саломатии сервисҳо ----------------------------------------------------
foreach ($path in @("/api/v1/health/live/", "/api/v1/health/ready/")) {
    try {
        $r = Invoke-WebRequest -Uri "$base$path" -UseBasicParsing -TimeoutSec 10
        if ($r.StatusCode -eq 200) { Pass "health $path -> 200" } else { Fail "health $path -> $($r.StatusCode)" }
    } catch { Fail "health ${path}: $($_.Exception.Message)" }
}

# --- 2. Frontend тавассути nginx ---------------------------------------------
try {
    $r = Invoke-WebRequest -Uri "$base/login" -UseBasicParsing -TimeoutSec 15
    if ($r.StatusCode -eq 200) { Pass "nginx -> frontend /login -> 200" } else { Fail "frontend -> $($r.StatusCode)" }
} catch { Fail "frontend: $($_.Exception.Message)" }

# --- 3. DEBUG хомӯш аст (саҳифаи хатогӣ набояд stack trace диҳад) ------------
try {
    $r = Invoke-WebRequest -Uri "$api/nonexistent-endpoint-xyz/" -UseBasicParsing -TimeoutSec 10 -ErrorAction SilentlyContinue
    $body = "$($r.Content)"
} catch {
    $body = ""
    if ($_.Exception.Response) {
        $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $body = $reader.ReadToEnd()
    }
}
if ($body -match "Traceback|DJANGO_SETTINGS_MODULE|django\.db\.backends") {
    Fail "DEBUG фаъол аст — ҷузъиёти дохилӣ ошкор мешавад"
} else {
    Pass "DEBUG хомӯш (stack trace ошкор намешавад)"
}

# --- 4. Сарлавҳаҳои амниятӣ ----------------------------------------------------
try {
    $r = Invoke-WebRequest -Uri "$base/login" -UseBasicParsing -TimeoutSec 10
    $h = $r.Headers
    foreach ($name in @("X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy")) {
        if ($h[$name]) { Pass "header $name = $($h[$name])" } else { Fail "header $name нест" }
    }
    if ($h["Content-Security-Policy"]) {
        Pass "header Content-Security-Policy мавҷуд"
    } else {
        Fail "header Content-Security-Policy нест"
    }
} catch { Fail "сарлавҳаҳо: $($_.Exception.Message)" }

# --- 5. Mailpit ва MinIO console набояд дастрас бошанд ------------------------
foreach ($p in @(8026, 9003)) {
    $open = Test-NetConnection -ComputerName 127.0.0.1 -Port $p -InformationLevel Quiet -WarningAction SilentlyContinue
    # Порти 8026/9003-и stack-и DEV метавонад кушода бошад; ин санҷиш танҳо
    # барои stack-и prodtest маъно дорад, бинобар ин огоҳӣ медиҳем, на хато.
    if ($open) { Write-Host "WARN  порти $p кушода аст (эҳтимол stack-и dev)" }
    else { Pass "порти $p баста аст" }
}

# --- 6. API-и муҳофизатшуда бе токен 401 медиҳад ------------------------------
try {
    Invoke-RestMethod -Uri "$api/projects/" -Method Get -TimeoutSec 10 | Out-Null
    Fail "/projects/ бе аутентификатсия дастрас аст"
} catch {
    $code = $_.Exception.Response.StatusCode.value__
    if ($code -eq 401) { Pass "/projects/ бе токен -> 401" } else { Fail "/projects/ -> $code (интизор 401)" }
}

# --- 7. Схемаи OpenAPI --------------------------------------------------------
try {
    $r = Invoke-WebRequest -Uri "$base/api/schema/" -UseBasicParsing -TimeoutSec 15
    if ($r.StatusCode -eq 200 -and $r.Content.Length -gt 1000) { Pass "OpenAPI schema дастрас ($([math]::Round($r.Content.Length/1KB,1)) KB)" }
    else { Fail "OpenAPI schema хеле хурд ё дастнорас" }
} catch { Fail "OpenAPI: $($_.Exception.Message)" }

if ($fail -ne 0) { Write-Host ""; Write-Host "PRODUCTION SMOKE: FAIL" -ForegroundColor Red; exit 1 }
Write-Host ""
Write-Host "PRODUCTION SMOKE: PASS" -ForegroundColor Green
exit 0
