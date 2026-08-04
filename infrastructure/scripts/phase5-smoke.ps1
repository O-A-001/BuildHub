<#
BuildHub — smoke-и Phase 5 (Идоракунии сохтмон) бар зидди stack-и ЗИНДА.

Скрипт тамоми сарҳади идоракунии сохтмонро аз login то WebSocket мегузаронад:

    саломатӣ -> login -> select-company -> me (user id + иҷозатҳо)
      -> конвергенсияи фикстура (лоиҳа + WBS-и решагӣ + work package + ҷойгиршавӣ)
      -> вазифа -> таъин -> оғоз (draft->planned->ready->in_progress)
      -> ҳисоботи рӯзона (сохтан + submit)
      -> эълони пешрафт (сохтан + submit + approve)
      -> санҷиш -> нуқс -> ревизияи ҳуҷҷат (presign + PUT + complete)
      -> боркашии файл (download-url + GET)
      -> dashboard -> analytics -> timeline
      -> изолятсияи tenant -> маҳдудияти иҷозат -> WebSocket
      -> омодагии тозакунӣ

18 қадам. Ҳар қадам як банди §30-и супориши Phase 5-ро мепӯшонад.

*** ТРАНЗАКСИОНӢ ***. Тамоми ҷараён дар try/finally меравад: тозакунӣ
(`Invoke-SmokeCleanup`) ҲАМЕША иҷро мешавад — ҳам дар PASS, ҳам дар FAIL, ҳам
дар хатои ғайричашмдошт. Ҳар объекти сохташаванда маркери ЯГОНАИ run-ро
(`SMOKE5-<timestamp>-<random>`) дар майдони матнии ҶУСТУҶӮШАВАНДА мегирад
(коди лоиҳа, сарлавҳаи вазифа, рақами ҳуҷҷат ва ғ.) ва ID-и он дар феҳристи
хотиравӣ сабт мешавад.

*** МАЪНОИ «ТОЗА» БАРОИ ФАЗАИ 5 ***
Фарқи асосӣ аз Phase 4: ин ҷо сарҳади ОММАВӢ нест — модул дохилист. Бинобар ин
«тоза» маънои «ҳеҷ объекти маркердор дар ягон РӮЙХАТИ ФАЪОЛ намемонад»-ро
дорад. Ҳамаи объектҳое, ки ҳолати терминалӣ доранд, ба бойгонӣ бурда мешаванд:

    лоиҳа        -> archive (реша; тамоми зеробъектҳо бо он ғайрифаъол мешаванд)
    вазифа       -> archive (archived_at; аз рӯйхати фаъол мебарояд)
    санҷиш       -> cancel  (archive НАДОРАД; терминали он ҳолати ниҳоии
                             cancelled/passed/failed/conditional аст)
    нуқс         -> status=cancelled -> archive (archive ТАНҲО пас аз баста
                             шудан; ниг. `archive_defect`)
    ҳуҷҷат       -> archive
    WBS/локатсия -> бо archive-и лоиҳа аз рӯйхати фаъол мебароянд

Дар охири тозакунӣ санҷиши боқимонда меравад: ҷустуҷӯи маркер дар ҳар рӯйхати
идоракунӣ бояд 0 объекти ФАЪОЛ диҳад. task/нуқс/ҳуҷҷат рӯйхаташон archived_at-ро
филтр мекунанд, пас ҳар сатри боқимонда фаъол аст; санҷиш archived_at надорад,
бинобар ин сатри бо ҳолати НИҲОӢ боқимонда фаъол ҳисоб намешавад.

*** ИСТИСНОИ ҲУҶҶАТНОКШУДА: ҳисоботи рӯзона ва эълони пешрафт ***
`DailySiteReport` ва `ProgressUpdate` сабтҳои append-only (аудитмонанд)-анд:
домен барои онҳо на DELETE ва на archive дорад — таҳрифи таърих манъ аст. Онҳо
ба лоиҳаи МАРКЕРДОРИ бойгонишуда вобастаанд ва дар ягон рӯйхати фаъоли
умумитенантӣ намебароянд (ҳамчун сабти лоиҳаи бойгонишуда). Бинобар ин онҳо
боқимондаи фаъол ҳисоб намешаванд ва ҳамчун истиснои ошкоро қайд мешаванд —
ҳамон тавре ки phase4-smoke бо inquiry/reservation-request рафтор мекунад.

Пешниёз (stack бархоста ва migration/seed иҷрошуда):
    docker compose up -d
    docker compose exec backend python manage.py migrate --noinput
    docker compose exec backend python manage.py seed_foundation --demo

Истифода:
    powershell -ExecutionPolicy Bypass -File infrastructure/scripts/phase5-smoke.ps1
    powershell ... -File phase5-smoke.ps1 -BaseUrl http://localhost:8091
    powershell ... -File phase5-smoke.ps1 -FailAfterStep 10   # санҷиши cleanup
    powershell ... -File phase5-smoke.ps1 -CleanupOnly -RunMarker SMOKE5-260804213000-ab12cd
    powershell ... -File phase5-smoke.ps1 -SelfTest   # исботи «тасдиқҳо кӯр нестанд», бе шабака

Параметрҳо:
    -BaseUrl        сарчашмаи ҲАМАИ URL-ҳо (пешфарз http://localhost:8081 ё
                    порт аз .env).
    -FailAfterStep  N — пас аз қадами N хатои ҚАСДОНА мепартояд. ТАНҲО барои
                    санҷиши тозакунӣ: исбот мекунад, ки cleanup дар FAIL ҳам
                    иҷро мешавад ва 0 боқимонда мемонад.
    -CleanupOnly    ҳамроҳи -RunMarker: танҳо тозакунии объектҳои run-и
                    номбурда. ТАНҲО дар муҳити dev/test истифода шавад.
    -SkipWebSocket  қадами WebSocket-ро мегузаронад (агар муҳит WS-ро надошта
                    бошад). Дар CI ҲЕҶ ГОҲ дода намешавад.
    -SelfTest       ҲЕҶ дархости шабака намекунад: функсияҳои тасдиқро бо
                    payload-ҳои сунъӣ (солим ва вайрон) медавонад ва талаб
                    мекунад, ки ҳар payload-и вайрон FAIL диҳад.

МАХФИЯТ. Скрипт ҲЕҶ ГОҲ чоп намекунад: токени дастрасӣ/навсозӣ, ticket-и
WebSocket (он якдафъаина аст ва дастрасии realtime-ро медиҳад), URL-и пурраи
presigned (имзо дар query аст). Ҳар URL-и берунӣ пеш аз чоп бо `Hide-Query`
бурида мешавад. Маркери run махфӣ НЕСТ — вай маҳз барои ҷустуҷӯи ошкор аст.

*** ЧАРО HttpClient, НА Invoke-WebRequest ***
Ҳамон сабаби phase4-smoke: `System.Net.Http.HttpClient` дар PS 5.1 ва pwsh 7
якхела кор мекунад ва бадани ҷавобро ҳамчун байт мегирем, то UTF-8-ро худамон
рамзкушоӣ кунем — ҳеҷ гуна «Ð¢ÐµÑÑ»-и Latin-1.

*** ЧАРО ticket БАРОИ WebSocket, НА token ***
`apps/authentication/channels_auth.py` роҳи асосиро `?ticket=<ws-ticket>`
эълон мекунад: query string дар access log-и nginx сабт мешавад, бинобар ин
гузоштани access JWT дар он ихроҷи токен мебуд. Скрипт пеш аз ҳар пайваст
ticket-и якдафъаинаи кӯтоҳумр аз `POST /notifications/ws-ticket/` мегирад.

ФАЙЛ БО UTF-8 BOM нигоҳ дошта мешавад: PowerShell 5.1 бе BOM матни тоҷикиро
вайрон мехонад.
#>
param(
    [string]$BaseUrl = "",
    [int]$Port = 0,
    [string]$Email = "owner@demo.buildhub.local",
    [string]$Password = "DemoOwner!2026",
    [int]$FailAfterStep = 0,
    [switch]$CleanupOnly,
    [switch]$SkipWebSocket,
    [switch]$SelfTest,
    [string]$RunMarker = ""
)

# Ҳар хатои ғайричашмдошт фавран боло мебарояд; ҳолатҳои ИНТИЗОРШАВАНДАИ хато
# (400, 404, 409, 422) тавассути `Invoke-Api` идора мешаванд ва ҳеҷ гоҳ намепаранд.
$ErrorActionPreference = "Stop"

# --- танзимоти асосӣ ---------------------------------------------------------
$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$EnvFile = Join-Path $Root ".env"

function Get-EnvValue([string]$Name, [string]$Default) {
    if (Test-Path $EnvFile) {
        $line = Get-Content $EnvFile | Where-Object { $_ -match "^\s*$Name\s*=" } | Select-Object -First 1
        if ($line) { return ($line -split "=", 2)[1].Trim() }
    }
    return $Default
}

# Тартиби ҳалли манзил: -BaseUrl (қарордод бо CI) > -Port > .env > 8081.
if ($BaseUrl) {
    $Base = $BaseUrl.TrimEnd("/")
} elseif ($Port -ne 0) {
    $Base = "http://localhost:$Port"
} else {
    $Base = "http://localhost:$([int](Get-EnvValue 'BUILDHUB_NGINX_PORT' '8081'))"
}
$Api = "$Base/api/v1"
$Con = "$Api/construction"

$TotalSteps = 18
if ($FailAfterStep -lt 0 -or $FailAfterStep -gt $TotalSteps) {
    Write-Host "ХАТО: -FailAfterStep бояд дар 1..$TotalSteps бошад ($TotalSteps қадам мавҷуд аст)." -ForegroundColor Red
    exit 2
}

# --- маркери run -------------------------------------------------------------
# Ҳар иҷро маркери ягона мегирад: SMOKE5-<yyMMddHHmmss>-<random>. Вай ба ҳар
# объекти сохташаванда дар майдони матнии ҶУСТУҶӮШАВАНДА гузошта мешавад (коди
# лоиҳа, сарлавҳаи вазифа, рақами ҳуҷҷат) то тозакунӣ ва санҷиши боқимонда
# ТАНҲО объектҳои ҳамин run-ро ёбад.
if (-not $RunMarker) {
    if ($CleanupOnly) {
        Write-Host "ХАТО: -CleanupOnly бе -RunMarker маъно надорад." -ForegroundColor Red
        exit 2
    }
    $randPart = -join ((97..122) + (48..57) | Get-Random -Count 6 | ForEach-Object { [char]$_ })
    $RunMarker = "SMOKE5-$(Get-Date -Format 'yyMMddHHmmss')-$randPart"
}
if ($RunMarker -notmatch '^SMOKE5-\d{12}-[a-z0-9]{4,12}$') {
    # Ҳимоя аз маркери «фарох»: cleanup бо сатри дилхоҳ метавонист объектҳои
    # бегонаро ба ҷустуҷӯ афтонад. Формат қатъист.
    Write-Host "ХАТО: RunMarker бояд формати SMOKE5-<12 рақам>-<random> дошта бошад." -ForegroundColor Red
    exit 2
}

$script:Fail = 0
$script:Passed = 0
$script:CleanupFail = $false
$script:FaultFired = $false
$script:LastStep = 0
$script:H = $null
$script:CompanyId = ""
$script:OwnerId = ""
$script:LoginAccess = ""   # токени ПЕШ аз select-company — барои санҷиши scope

# Феҳристи объектҳои сохташуда — манбаи асосии тозакунӣ. Ҳар яке archive дорад,
# ба ҷуз лоиҳа, ки реша аст ва охирин бойгонӣ мешавад.
$script:Created = @{
    project    = ""
    wbsRoot    = ""
    workPkg    = ""
    location   = ""
    task       = ""
    dailyReport = ""
    progress   = ""
    inspection = ""
    defect     = ""
    document   = ""
    file       = @()
}

#: Байтҳои ревизия — файли хурди PDF (нашр бе checksum манъ аст).
$PdfBytes = [System.Text.Encoding]::ASCII.GetBytes("%PDF-1.4`n% smoke5`n1 0 obj<<>>endobj`ntrailer<<>>`n%%EOF`n")

# =============================================================================
# Чоп
# =============================================================================

function Pass([string]$Message) {
    Write-Host "PASS  $Message" -ForegroundColor Green
    $script:Passed++
}
function Fail([string]$Message) {
    Write-Host "FAIL  $Message" -ForegroundColor Red
    $script:Fail = 1
}
function Info([string]$Message) { Write-Host "      $Message" -ForegroundColor DarkGray }

<# Қатъи ҷараён бе гурехтан аз finally — THROW то catch/finally-и берунӣ. #>
function Abort([string]$Message) {
    Fail $Message
    throw "SMOKE_ABORT::$Message"
}

<#
Fault injection (-FailAfterStep N): пас аз қадами N хатои қасдона.

`-ge` ба ҷои `-eq` меистад, то параметри аз қадами охирин калонтар ҳам кор
кунад; парчами `FaultFired` такрори партобро манъ мекунад.
#>
function Invoke-StepGate([int]$StepNumber) {
    $script:LastStep = $StepNumber
    if ($FailAfterStep -gt 0 -and -not $script:FaultFired -and $StepNumber -ge $FailAfterStep) {
        $script:FaultFired = $true
        throw "SMOKE_FAULT::хатои қасдона пас аз қадами $StepNumber (-FailAfterStep $FailAfterStep)"
    }
}

<#
URL-ро барои log бехатар мекунад: query бурида мешавад.

Маҳз дар query имзои presigned меистад — чопи URL-и пурра ба маънои гузоштани
калиди дастрасӣ дар лог мебуд.
#>
function Hide-Query([string]$Url) {
    if (-not $Url) { return "<холӣ>" }
    try {
        $u = [Uri]$Url
        $portPart = if ($u.IsDefaultPort) { "" } else { ":$($u.Port)" }
        return "$($u.Scheme)://$($u.Host)$portPart$($u.AbsolutePath) (query пинҳон)"
    } catch {
        return "<URL-и нохондашаванда>"
    }
}

# =============================================================================
# HTTP (System.Net.Http) — ниг. эзоҳи сарлавҳа
# =============================================================================

try {
    Add-Type -AssemblyName System.Net.Http -ErrorAction Stop
} catch {
    # Дар pwsh 7 ин assembly аллакай бор шудааст ва Add-Type метавонад хато
    # диҳад — ин муаммо нест, худи навъ дастрас аст.
}

$script:HttpHandler = New-Object System.Net.Http.HttpClientHandler
$script:HttpHandler.AllowAutoRedirect = $false
$script:HttpHandler.UseCookies = $false
$script:HttpClient = New-Object System.Net.Http.HttpClient($script:HttpHandler)
$script:HttpClient.Timeout = [TimeSpan]::FromSeconds(90)

<# Қимати сарлавҳаи ҷавоб (аз ҳам response ва ҳам content headers). #>
function Get-ResponseHeader($Response, [string]$Name) {
    $values = $null
    if ($Response.Headers.TryGetValues($Name, [ref]$values)) { return (@($values) -join ", ") }
    if ($null -ne $Response.Content -and $Response.Content.Headers.TryGetValues($Name, [ref]$values)) {
        return (@($values) -join ", ")
    }
    return ""
}

<#
Дархости HTTP, ки ҲЕҶ ГОҲ намепарад.

Бармегардонад: @{ status; body; json; etag; cacheControl; location }. Маҳз
ҳамин имкон медиҳад, ки ҳолатҳои ИНТИЗОРШАВАНДАИ хаторо (400, 404, 409, 422)
ҳамчун натиҷаи дуруст санҷем, дар ҳоле ки `$ErrorActionPreference = "Stop"`
фаъол аст.
#>
function Invoke-Api {
    param(
        [Parameter(Mandatory = $true)][string]$Method,
        [Parameter(Mandatory = $true)][string]$Url,
        [hashtable]$Headers = @{},
        $Body = $null,
        [byte[]]$RawBody = $null,
        [string]$ContentType = "application/json; charset=utf-8"
    )
    $request = $null
    $response = $null
    try {
        $httpMethod = New-Object System.Net.Http.HttpMethod -ArgumentList $Method
        $request = New-Object System.Net.Http.HttpRequestMessage -ArgumentList $httpMethod, $Url
        foreach ($key in $Headers.Keys) {
            [void]$request.Headers.TryAddWithoutValidation("$key", "$($Headers[$key])")
        }
        $payload = $null
        if ($null -ne $RawBody) {
            $payload = $RawBody
        } elseif ($null -ne $Body) {
            $json = if ($Body -is [string]) { $Body } else { $Body | ConvertTo-Json -Depth 12 }
            $payload = [System.Text.Encoding]::UTF8.GetBytes($json)
        }
        if ($null -ne $payload) {
            # `(, $payload)` — массиви байтро ҲАМЧУН ЯК аргумент медиҳад.
            $content = New-Object System.Net.Http.ByteArrayContent -ArgumentList (, $payload)
            $content.Headers.ContentType =
                [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse($ContentType)
            $request.Content = $content
        }
        $response = $script:HttpClient.SendAsync($request).GetAwaiter().GetResult()
        $bodyBytes = $response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()
        $text = if ($bodyBytes.Length -gt 0) {
            [System.Text.Encoding]::UTF8.GetString($bodyBytes)
        } else { "" }
        $parsed = $null
        try { $parsed = $text | ConvertFrom-Json } catch { $parsed = $null }
        return @{
            status       = [int]$response.StatusCode
            body         = $text
            json         = $parsed
            etag         = (Get-ResponseHeader $response "ETag")
            cacheControl = (Get-ResponseHeader $response "Cache-Control")
            location     = (Get-ResponseHeader $response "Location")
        }
    } catch {
        # Хатои сатҳи нақлиёт (пайваст нашуд, timeout). Status=0 — ҳеҷ ҷавоб.
        return @{ status = 0; body = "$($_.Exception.Message)"; json = $null; etag = ""; cacheControl = ""; location = "" }
    } finally {
        if ($null -ne $response) { $response.Dispose() }
        if ($null -ne $request) { $request.Dispose() }
    }
}

<# Коди хато аз лифофаи ягонаи `{"error":{code,...}}`. #>
function Get-ErrorCode($Result) {
    if ($null -eq $Result.json) { return "" }
    if ($null -eq $Result.json.error) { return "" }
    return "$($Result.json.error.code)"
}

<# Сабаби хато аз `details.reason` — қарордоди ягонаи хатоҳо. #>
function Get-ErrorReason($Result) {
    if ($null -eq $Result.json) { return "" }
    if ($null -eq $Result.json.error) { return "" }
    if ($null -eq $Result.json.error.details) { return "" }
    return "$($Result.json.error.details.reason)"
}

# --- кӯтоҳкунандаҳои сатҳи manage (бо токен) ---------------------------------

function Invoke-Manage {
    param([string]$Method, [string]$Path, $Body = $null)
    return Invoke-Api -Method $Method -Url "$Api$Path" -Headers $script:H -Body $Body
}

function Get-Manage([string]$Path) {
    $result = Invoke-Manage "GET" $Path
    if ($result.status -ne 200) {
        Abort "GET $Path -> HTTP $($result.status) code=$(Get-ErrorCode $result)"
    }
    return $result.json
}

function Set-Manage {
    param([string]$Method, [string]$Path, $Body, [string]$Label)
    $result = Invoke-Manage $Method $Path $Body
    if ($result.status -lt 200 -or $result.status -ge 300) {
        Abort "$Label ($Method $Path) -> HTTP $($result.status) code=$(Get-ErrorCode $result) $($result.body)"
    }
    return $result.json
}

<# Кӯтоҳ: GET-и муваффақи construction ё FAIL-и фаҳмо. #>
function Expect-ConOk {
    param([string]$Name, [string]$Path)
    $result = Invoke-Manage "GET" $Path
    if ($result.status -eq 200) {
        Pass $Name
        return $result.json
    }
    Fail "${Name}: HTTP $($result.status) code=$(Get-ErrorCode $result) reason=$(Get-ErrorReason $result)"
    return $null
}

<# Кӯтоҳ: ҳолати ИНТИЗОРШАВАНДАИ хато. #>
function Expect-ConError {
    param(
        [string]$Name, [string]$Method, [string]$Path,
        [int[]]$Statuses, [string[]]$Codes = @(), [string[]]$Reasons = @(), $Body = $null
    )
    $result = Invoke-Manage $Method $Path $Body
    if ($Statuses -notcontains $result.status) {
        Fail "${Name}: интизор HTTP [$($Statuses -join ', ')], гирифта шуд $($result.status)"
        return
    }
    $code = Get-ErrorCode $result
    if ($Codes.Count -gt 0 -and $Codes -notcontains $code) {
        Fail "${Name}: интизор коди [$($Codes -join ', ')], гирифта шуд «$code»"
        return
    }
    $reason = Get-ErrorReason $result
    if ($Reasons.Count -gt 0 -and $Reasons -notcontains $reason) {
        Fail "${Name}: интизор reason [$($Reasons -join ', ')], гирифта шуд «$reason»"
        return
    }
    Pass "$Name (HTTP $($result.status), code=$code$(if ($reason) { ", reason=$reason" }))"
}

# =============================================================================
# ФУНКСИЯҲОИ ТАСДИҚ — SelfTest-able (ниг. бахши ХУДСАНҶӢ)
# =============================================================================

<#
Вазифа бояд дар ҳолати ИНТИЗОРШАВАНДА бошад.

Пештар қадами «оғоз» метавонист танҳо HTTP 200-ро санҷад ва ҳолати воқеӣ
нодида монад. Ин функсия объектро аз рӯи `id` ва `status` мешиносад, то
«гузариш кор кард» бо «дархост қабул шуд» омехта нашавад.
#>
function Test-TaskState {
    param([AllowNull()]$Task, [string]$ExpectedId, [string]$ExpectedStatus)
    if ($null -eq $Task) {
        Fail "вазифа: ҷавоби JSON нест"
        return
    }
    if ("$($Task.id)" -ne "$ExpectedId") {
        Fail "вазифа объекти дигар дод: id=«$($Task.id)», интизор «$ExpectedId»"
        return
    }
    if ("$($Task.status)" -ne "$ExpectedStatus") {
        Fail "вазифа дар ҳолати нодуруст: status=«$($Task.status)», интизор «$ExpectedStatus»"
        return
    }
    Pass "вазифа дар ҳолати «$ExpectedStatus» аст (id=$($Task.id))"
}

<#
Dashboard бояд кори ҲАМИН run-ро ҳисоб карда бошад.

Хулосаи `analytics/summary/` бо филтри лоиҳа гирифта мешавад: азбаски лоиҳа
маҳз аз ин run аст, ҳар ҳисобкунак бояд ақаллан объекти сохтаи run-ро дар бар
гирад. Пештар хатари ҳамон камбудист: endpoint метавонад HTTP 200 бо рақами
ХОЛӢ диҳад (филтр шиканад, кэш кӯҳна бошад) ва қадам PASS монад.
#>
function Test-DashboardCountsOurWork {
    param([AllowNull()]$Summary)
    if ($null -eq $Summary) {
        Fail "dashboard: ҷавоби JSON нест"
        return
    }
    $checks = @(
        @{ name = "tasks.total";         value = [int]$Summary.tasks.total },
        @{ name = "daily_reports.total"; value = [int]$Summary.daily_reports.total },
        @{ name = "inspections.total";   value = [int]$Summary.inspections.total },
        @{ name = "defects.total";       value = [int]$Summary.defects.total }
    )
    $missing = @($checks | Where-Object { $_.value -lt 1 } | ForEach-Object { $_.name })
    if ($missing.Count -eq 0) {
        Pass ("dashboard кори run-ро ҳисоб кард (вазифа=$($Summary.tasks.total) " +
            "ҳисобот=$($Summary.daily_reports.total) санҷиш=$($Summary.inspections.total) " +
            "нуқс=$($Summary.defects.total))")
    } else {
        Fail "dashboard баъзе ҳисобкунакҳоро холӣ дод: $($missing -join ', ')"
    }
}

<#
Timeline бояд рӯйдоди вазифаи ҳамин run-ро дар бар гирад.

Манбаи timeline `ConstructionStatusHistory` аст: сохтан ва ҳар гузариши вазифа
сатр мемонад бо `entity_type="construction_task"` ва `entity_id=<taskId>`.
Пас timeline-и лоиҳа бояд ақаллан ЯК чунин сатр диҳад — вагарна ё pipeline-и
таърих кор намекунад, ё филтри лоиҳа шикастааст.
#>
function Test-TimelineHasTask {
    param([AllowNull()]$Timeline, [string]$TaskId)
    if ($null -eq $Timeline) {
        Fail "timeline: ҷавоби JSON нест"
        return
    }
    $rows = @($Timeline.results)
    $match = @($rows | Where-Object {
        "$($_.entity_type)" -eq "construction_task" -and "$($_.entity_id)" -eq "$TaskId"
    })
    if ($match.Count -ge 1) {
        Pass "timeline рӯйдоди вазифаи run-ро дорад ($($match.Count) сатр, ҳамагӣ=$($Timeline.count))"
    } else {
        $kinds = (@($rows | ForEach-Object { "$($_.entity_type)" }) | Select-Object -Unique) -join ", "
        Fail "timeline рӯйдоди вазифаи run-ро надод (навъҳо: $kinds, ҳамагӣ=$($Timeline.count))"
    }
}

# =============================================================================
# КОНВЕРГЕНСИЯИ ФИКСТУРА — ҳама идемпотент (объекти нав дар ҳар run)
# =============================================================================

<#
Login + me + select-company. Токен ҲЕҶ ГОҲ чоп намешавад.

`me` барои гирифтани `user id` (таъин) ва рӯйхати иҷозатҳо (нарратив) хонда
мешавад. Токени ПЕШ аз select-company низ нигоҳ дошта мешавад: қадами
маҳдудияти иҷозат онро истифода мебарад (токени бе scope-и ширкат бояд рад
шавад).
#>
function Connect-SmokeSession {
    $auth = Invoke-Api -Method "POST" -Url "$Api/auth/login/" `
        -Body @{ identifier = $Email; password = $Password }
    if ($auth.status -ne 200 -or -not $auth.json.access) {
        throw "SMOKE_ABORT::login: HTTP $($auth.status)"
    }
    $script:LoginAccess = "$($auth.json.access)"
    $companyId = "$($auth.json.companies[0].id)"
    if (-not $companyId) { throw "SMOKE_ABORT::login: корбар узви ягон ширкат нест" }

    $scoped = Invoke-Api -Method "POST" -Url "$Api/auth/select-company/" `
        -Headers @{ Authorization = "Bearer $($auth.json.access)" } `
        -Body @{ company_id = $companyId }
    if ($scoped.status -ne 200) { throw "SMOKE_ABORT::select-company: HTTP $($scoped.status)" }
    $script:H = @{ Authorization = "Bearer $($scoped.json.access)"; "X-Company-ID" = $companyId }
    $script:CompanyId = $companyId

    # `me` -> user id + иҷозатҳо (аз ҲУДУДИ токени scoped мебарояд).
    $me = Invoke-Api -Method "GET" -Url "$Api/auth/me/" -Headers $script:H
    if ($me.status -eq 200 -and $me.json.user.id) {
        $script:OwnerId = "$($me.json.user.id)"
    }
    return "$($auth.json.companies[0].name)"
}

<# Лоиҳаи маркердор: сохтан. Коди лоиҳа = маркер (ҷустуҷӯшаванда). #>
function Initialize-Project {
    $project = Set-Manage "POST" "/projects/" @{
        name = "Smoke5 $RunMarker"
        code = $RunMarker
        project_type = "residential"
        is_active = $true
    } "сохтани лоиҳаи smoke"
    $script:Created.project = "$($project.id)"
    Info "лоиҳа сохта шуд: code=$RunMarker id=$($project.id)"
}

<# WBS: гиреҳи решагӣ (phase) + work package. Ҳарду дар доираи лоиҳа. #>
function Initialize-Wbs {
    $wbsUrl = "/construction/projects/$($script:Created.project)/wbs/"
    $root = Set-Manage "POST" $wbsUrl @{
        code = "PH-$RunMarker"
        name = "Марҳилаи $RunMarker"
        node_type = "phase"
    } "сохтани гиреҳи решагии WBS"
    $script:Created.wbsRoot = "$($root.id)"

    $pkg = Set-Manage "POST" $wbsUrl @{
        code = "WP-$RunMarker"
        name = "Work package $RunMarker"
        node_type = "work_package"
        parent = "$($root.id)"
    } "сохтани work package"
    $script:Created.workPkg = "$($pkg.id)"
    Info "WBS: реша=$($root.code) work-package=$($pkg.code)"
}

<# Ҷойгиршавӣ (kind=project) — нуқс ба он ишора мекунад. Идемпотент. #>
function Initialize-Location {
    $loc = Set-Manage "POST" "/construction/locations/" @{
        project = "$($script:Created.project)"
        kind = "project"
    } "сохтани ҷойгиршавӣ"
    $script:Created.location = "$($loc.id)"
    Info "ҷойгиршавӣ: id=$($loc.id) kind=project"
}

<# Тамоми фикстураро ба ҳолати каноникӣ меорад. #>
function Initialize-SmokeFixture {
    Initialize-Project
    Initialize-Wbs
    Initialize-Location
}

# =============================================================================
# ТОЗАКУНӢ (Invoke-SmokeCleanup) — дили транзаксионии скрипт
# =============================================================================

function Write-CleanupOk([string]$Message) {
    Write-Host "      cleanup: $Message" -ForegroundColor DarkGray
}
function Write-CleanupFail([string]$Message) {
    Write-Host "CLEANUP-FAIL  $Message" -ForegroundColor Red
    $script:CleanupFail = $true
}

<#
Объекти дорои archive-ро ба бойгонӣ мебарад. IDEMPOTENT:

    GET -> 404 = аллакай нест = муваффақ
        -> status аллакай archived = муваффақ, амал НАМЕРАВАД
        -> вагарна POST archive/ бо expected_version -> 2xx = муваффақ
        -> дар ғайри ин GET-и такрорӣ: агар ҳоло archived бошад — муваффақ.
#>
function Clear-ConObject {
    param([string]$Label, [string]$Base, [string]$Id)
    if (-not $Id) { return }
    $endpoint = "$Base/$Id/"
    $row = Invoke-Manage "GET" $endpoint
    if ($row.status -eq 404) { Write-CleanupOk "$Label аллакай нест (404)"; return }
    if ($row.status -ne 200) {
        Write-CleanupFail "${Label}: хондан нашуд (HTTP $($row.status) code=$(Get-ErrorCode $row))"
        return
    }
    if ("$($row.json.status)" -eq "archived") {
        Write-CleanupOk "$Label аллакай бойгонӣ шудааст"
        return
    }
    $act = Invoke-Manage "POST" "${endpoint}archive/" @{ expected_version = $row.json.row_version; reason = "phase5 smoke cleanup" }
    if ($act.status -ge 200 -and $act.status -lt 300) {
        Write-CleanupOk "$Label бойгонӣ шуд"
        return
    }
    $again = Invoke-Manage "GET" $endpoint
    if ($again.status -eq 404 -or ($again.status -eq 200 -and "$($again.json.status)" -eq "archived")) {
        Write-CleanupOk "$Label бойгонӣ шуд (амал такрорӣ буд: HTTP $($act.status))"
        return
    }
    Write-CleanupFail "${Label}: archive нашуд (HTTP $($act.status) code=$(Get-ErrorCode $act))"
}

<#
Санҷиш ARCHIVE НАДОРАД — терминали он ``cancel`` аст.

Модели Inspection майдони ``archived_at`` надорад; ҳаёти он тавассути
``status`` меравад ва ҳолатҳои ниҳоӣ (passed/failed/conditional/cancelled) дар
``FINAL_STATUSES`` ҷамъанд (ниг. `models_inspection.py`). Барои санҷиши
маркердор роҳи ягонаи «бастан» ``POST cancel/`` аст: draft -> cancelled
(``reason`` ҲАТМист, ниг. `cancel_inspection` дар `services_inspection.py`).
IDEMPOTENT: 404 ё ҳолати ниҳоӣ = аллакай баста.
#>
$InspectionFinalStatuses = @("passed", "failed", "conditional", "cancelled")
function Clear-Inspection {
    param([string]$Id)
    if (-not $Id) { return }
    $endpoint = "/construction/inspections/$Id/"
    $row = Invoke-Manage "GET" $endpoint
    if ($row.status -eq 404) { Write-CleanupOk "санҷиш аллакай нест (404)"; return }
    if ($row.status -ne 200) {
        Write-CleanupFail "санҷиш ${Id}: хондан нашуд (HTTP $($row.status) code=$(Get-ErrorCode $row))"
        return
    }
    if ($InspectionFinalStatuses -contains "$($row.json.status)") {
        Write-CleanupOk "санҷиш аллакай дар ҳолати ниҳоӣ аст ($($row.json.status))"
        return
    }
    $act = Invoke-Manage "POST" "${endpoint}cancel/" @{ expected_version = $row.json.row_version; reason = "phase5 smoke cleanup" }
    if ($act.status -ge 200 -and $act.status -lt 300) {
        Write-CleanupOk "санҷиш бекор карда шуд (cancelled)"
        return
    }
    $again = Invoke-Manage "GET" $endpoint
    if ($again.status -eq 404 -or ($again.status -eq 200 -and $InspectionFinalStatuses -contains "$($again.json.status)")) {
        Write-CleanupOk "санҷиш бекор карда шуд (амал такрорӣ буд: HTTP $($act.status))"
        return
    }
    Write-CleanupFail "санҷиш ${Id}: cancel нашуд (HTTP $($act.status) code=$(Get-ErrorCode $act))"
}

<#
Нуқс: archive ТАНҲО пас аз баста шудан.

``archive_defect`` (дар `services_defect.py`) талаб мекунад, ки ҳолати нуқс дар
``CLOSED_STATUSES`` = {verified, rejected, cancelled} бошад — вагарна
``DefectVerificationRequired`` (422). Нуқси смоук дар ``open`` таваллуд мешавад,
пас тозакунӣ аввал онро аз рӯи матритса ба ``cancelled`` мебарад (open ->
cancelled иҷозат аст; ``reason`` ва иҷозати ``construction.approve`` ҲАТМист)
ва баъд archive мекунад. ``archive`` майдони ``archived_at``-ро мегузорад ва
объект аз рӯйхати фаъол (list ``archived_at__isnull=True``-ро филтр мекунад)
мебарояд. IDEMPOTENT: 404 ё ``archived_at`` гузошташуда = аллакай баста.
#>
function Clear-Defect {
    param([string]$Id)
    if (-not $Id) { return }
    $endpoint = "/construction/defects/$Id/"
    $row = Invoke-Manage "GET" $endpoint
    if ($row.status -eq 404) { Write-CleanupOk "нуқс аллакай нест (404)"; return }
    if ($row.status -ne 200) {
        Write-CleanupFail "нуқс ${Id}: хондан нашуд (HTTP $($row.status) code=$(Get-ErrorCode $row))"
        return
    }
    if ($row.json.archived_at) {
        Write-CleanupOk "нуқс аллакай бойгонӣ шудааст"
        return
    }
    $closed = @("verified", "rejected", "cancelled")
    $version = $row.json.row_version
    if ($closed -notcontains "$($row.json.status)") {
        # Ба ҳолати баста мебарем (open/assigned/... -> cancelled).
        $cancel = Invoke-Manage "POST" "${endpoint}status/" @{
            to_status = "cancelled"; reason = "phase5 smoke cleanup"; expected_version = $version
        }
        if ($cancel.status -lt 200 -or $cancel.status -ge 300) {
            Write-CleanupFail "нуқс ${Id}: гузариш ба cancelled нашуд (HTTP $($cancel.status) code=$(Get-ErrorCode $cancel))"
            return
        }
        $version = $cancel.json.row_version
    }
    $act = Invoke-Manage "POST" "${endpoint}archive/" @{ expected_version = $version; reason = "phase5 smoke cleanup" }
    if ($act.status -ge 200 -and $act.status -lt 300) {
        Write-CleanupOk "нуқс бойгонӣ шуд"
        return
    }
    $again = Invoke-Manage "GET" $endpoint
    if ($again.status -eq 404 -or ($again.status -eq 200 -and $again.json.archived_at)) {
        Write-CleanupOk "нуқс бойгонӣ шуд (амал такрорӣ буд: HTTP $($act.status))"
        return
    }
    Write-CleanupFail "нуқс ${Id}: archive нашуд (HTTP $($act.status) code=$(Get-ErrorCode $act))"
}

<# Лоиҳаро бойгонӣ мекунад (реша; охирин амал). #>
function Clear-Project {
    if (-not $script:Created.project) { return }
    $endpoint = "/projects/$($script:Created.project)/"
    $row = Invoke-Manage "GET" $endpoint
    if ($row.status -eq 404) { Write-CleanupOk "лоиҳа аллакай нест (404)"; return }
    if ($row.status -ne 200) {
        Write-CleanupFail "лоиҳа: хондан нашуд (HTTP $($row.status))"
        return
    }
    if ("$($row.json.status)" -eq "archived" -or $row.json.is_active -eq $false) {
        Write-CleanupOk "лоиҳа аллакай бойгонӣ шудааст"
        return
    }
    $act = Invoke-Manage "POST" "${endpoint}archive/" @{ expected_version = $row.json.row_version }
    if ($act.status -ge 200 -and $act.status -lt 300) {
        Write-CleanupOk "лоиҳа бойгонӣ шуд"
    } else {
        $again = Invoke-Manage "GET" $endpoint
        if ($again.status -eq 200 -and "$($again.json.status)" -eq "archived") {
            Write-CleanupOk "лоиҳа бойгонӣ шуд (амал такрорӣ буд)"
        } else {
            Write-CleanupFail "лоиҳа archive нашуд (HTTP $($act.status) code=$(Get-ErrorCode $act))"
        }
    }
}

<#
Санҷиши боқимонда.

Барои ҳар домени дорои archive ҷустуҷӯи маркер меравад: ягон объекти ФАЪОЛ
(нобойгонӣ) набояд монад. Лоиҳа низ набояд дар рӯйхати фаъол бошад.
#>
function Test-SmokeResidue {
    $residue = @()

    # --- лоиҳа: набояд дар рӯйхати фаъол бошад ---
    $projects = Invoke-Manage "GET" "/projects/?search=$RunMarker&is_active=true&page_size=100"
    if ($projects.status -eq 200) {
        foreach ($row in @($projects.json.results)) {
            if ("$($row.code)" -eq $RunMarker -and "$($row.status)" -ne "archived") {
                $residue += "лоиҳаи фаъол дар рӯйхат: $($row.code) (status=$($row.status))"
            }
        }
    } elseif ($projects.status -ne 404) {
        $residue += "рӯйхати лоиҳаҳо ҷавоби ғайричашмдошт дод (HTTP $($projects.status))"
    }

    # --- доменҳо: ҷустуҷӯи маркер -> ягон фаъол намонад ---
    # task/defect/document: рӯйхат ``archived_at``-ро филтр мекунад, пас ҳар
    # сатри боқимонда = фаъол. inspection: ``archived_at`` НАДОРАД — терминал
    # тавассути ``status`` (FINAL_STATUSES) аст, бинобар ин сатри бо ҳолати
    # ниҳоӣ боқимонда ҳисоб намешавад.
    $domains = @(
        @{ label = "вазифа";  path = "/construction/tasks/?search=$RunMarker&page_size=100";       ok = @() },
        @{ label = "санҷиш";  path = "/construction/inspections/?search=$RunMarker&page_size=100"; ok = $InspectionFinalStatuses },
        @{ label = "нуқс";    path = "/construction/defects/?search=$RunMarker&page_size=100";      ok = @() },
        @{ label = "ҳуҷҷат";  path = "/construction/documents/?search=$RunMarker&page_size=100";    ok = @() }
    )
    foreach ($domain in $domains) {
        $list = Invoke-Manage "GET" $domain.path
        if ($list.status -ne 200) {
            $residue += "$($domain.label): рӯйхат хонда нашуд (HTTP $($list.status))"
            continue
        }
        foreach ($row in @($list.json.results)) {
            if ($domain.ok -notcontains "$($row.status)") {
                $residue += "$($domain.label) фаъол монд: id=$($row.id) status=$($row.status)"
            }
        }
    }

    return $residue
}

<#
Дар режими -CleanupOnly феҳристи хотиравӣ нест — объектҳо аз рӯи МАРКЕР ёфта
мешаванд.
#>
function Find-MarkedObjects {
    $projects = Invoke-Manage "GET" "/projects/?search=$RunMarker&page_size=100"
    if ($projects.status -eq 200) {
        $match = @($projects.json.results) | Where-Object { "$($_.code)" -eq $RunMarker } | Select-Object -First 1
        if ($null -ne $match) { $script:Created.project = "$($match.id)" }
    }
    $map = @{
        task       = "/construction/tasks/?search=$RunMarker&page_size=100"
        inspection = "/construction/inspections/?search=$RunMarker&page_size=100"
        defect     = "/construction/defects/?search=$RunMarker&page_size=100"
        document   = "/construction/documents/?search=$RunMarker&page_size=100"
    }
    foreach ($key in $map.Keys) {
        $list = Invoke-Manage "GET" $map[$key]
        if ($list.status -eq 200) {
            $first = @($list.json.results) | Select-Object -First 1
            if ($null -ne $first) { $script:Created[$key] = "$($first.id)" }
        }
    }
    Info "ҷустуҷӯи маркерӣ: лоиҳа=$(if ($script:Created.project) { '1' } else { '0' }) вазифа=$(if ($script:Created.task) { '1' } else { '0' }) санҷиш=$(if ($script:Created.inspection) { '1' } else { '0' }) нуқс=$(if ($script:Created.defect) { '1' } else { '0' }) ҳуҷҷат=$(if ($script:Created.document) { '1' } else { '0' })"
}

function Invoke-SmokeCleanup {
    Write-Host ""
    Write-Host "ТОЗАКУНӢ (marker=$RunMarker)" -ForegroundColor Cyan

    if ($null -eq $script:H) {
        Write-CleanupFail "session нест — тозакунӣ имконнопазир (login афтод?)"
        return
    }

    # Тартиб: зеробъектҳо ПЕШ, лоиҳа ОХИР (то archive-и лоиҳа хондани
    # зеробъектҳоро дар GET манъ накунад).
    Clear-ConObject "вазифа $($script:Created.task)" "/construction/tasks" $script:Created.task
    Clear-Inspection $script:Created.inspection
    Clear-Defect $script:Created.defect
    Clear-ConObject "ҳуҷҷат $($script:Created.document)" "/construction/documents" $script:Created.document
    Clear-Project

    # Истиснои ҳуҷҷатнокшуда — ниг. эзоҳи сарлавҳа.
    Write-CleanupOk "ҳисоботи рӯзона/эълони пешрафт: сабтҳои append-only-и лоиҳаи бойгонишуда — archive/delete надоранд, боқимондаи фаъол ҳисоб намешаванд"

    $left = @(Test-SmokeResidue)
    if ($left.Count -eq 0) {
        Write-Host "      cleanup: 0 объекти фаъоли маркердор бо маркери $RunMarker монд" -ForegroundColor Green
    } else {
        foreach ($item in $left) { Write-CleanupFail "боқимонда: $item" }
    }
}

# =============================================================================
# WebSocket — ticket -> пайванди аутентификатсияшуда -> рад бе ticket
# =============================================================================

<#
Як пайванди WebSocket-ро бо scope ва token-и додашуда меозмояд.

Бармегардонад: @{ ok; state; error }. `ok=$true` танҳо вақте ки handshake ба
`Open` расид. Ticket ҲЕҶ ГОҲ чоп намешавад — танҳо роҳи бе query.
#>
function Test-WsHandshake {
    param([string]$WsUrl, [string]$Origin, [int]$TimeoutMs = 10000)
    $client = New-Object System.Net.WebSockets.ClientWebSocket
    $cts = New-Object System.Threading.CancellationTokenSource
    $cts.CancelAfter($TimeoutMs)
    try {
        # Origin ҳатмист: `AllowedHostsOriginValidator` host-и онро бо
        # ALLOWED_HOSTS муқоиса мекунад.
        if ($Origin) { $client.Options.SetRequestHeader("Origin", $Origin) }
        $client.ConnectAsync([Uri]$WsUrl, $cts.Token).GetAwaiter().GetResult()
        $state = "$($client.State)"
        try {
            $close = [System.Net.WebSockets.WebSocketCloseStatus]::NormalClosure
            $client.CloseAsync($close, "smoke done", [System.Threading.CancellationToken]::None).GetAwaiter().GetResult()
        } catch { }
        return @{ ok = ($state -eq "Open"); state = $state; error = "" }
    } catch {
        return @{ ok = $false; state = "$($client.State)"; error = "$($_.Exception.Message)" }
    } finally {
        $client.Dispose()
        $cts.Dispose()
    }
}

<#
Қадами WebSocket: ticket-и якдафъаина -> пайванди аутентификатсияшуда бояд
кушода шавад; ticket-и қалбакӣ бояд РАД шавад.

Realtime-и рӯйдодҳо (task/daily/…) ба гурӯҳи `company.<id>` мераванд, вале
пахши construction ҳанӯз ба ҳар mutation васл нашудааст (танҳо
`broadcast_construction` мавҷуд аст), бинобар ин смоук ба РАСИДАНИ паём такя
намекунад — вагарна run ноустувор мешуд. Санҷида мешавад: (1) handshake бо
ticket-и дуруст кушода мешавад, (2) handshake бе эътимоднома баста мешавад.
#>
function Invoke-WebSocketCheck {
    $ticketResult = Invoke-Manage "POST" "/notifications/ws-ticket/" @{}
    if ($ticketResult.status -ne 200 -or -not $ticketResult.json.ticket) {
        Fail "ws-ticket -> HTTP $($ticketResult.status) code=$(Get-ErrorCode $ticketResult)"
        return
    }
    Pass "ws-ticket дода шуд (expires_in=$($ticketResult.json.expires_in)s; ticket чоп намешавад)"

    $wsBase = $Base -replace '^http', 'ws'
    $goodUrl = "$wsBase/ws/notifications/?ticket=$($ticketResult.json.ticket)"
    $good = Test-WsHandshake -WsUrl $goodUrl -Origin $Base
    if ($good.ok) {
        Pass "WebSocket бо ticket-и дуруст кушода шуд (state=Open)"
    } else {
        Fail "WebSocket бо ticket кушода нашуд (state=$($good.state)) — $($good.error)"
    }

    # Ticket-и қалбакӣ: consumer бояд рад кунад (handshake кушода намешавад).
    $badUrl = "$wsBase/ws/notifications/?ticket=not-a-real-ticket-$RunMarker"
    $bad = Test-WsHandshake -WsUrl $badUrl -Origin $Base -TimeoutMs 8000
    if (-not $bad.ok) {
        Pass "WebSocket бе эътимоднома рад шуд (state=$($bad.state))"
    } else {
        Fail "WebSocket ticket-и қалбакиро қабул кард — рад бояд мешуд"
    }
}

# =============================================================================
# ХУДСАНҶӢ (-SelfTest) — исботи он, ки тасдиқҳо воқеан МЕГИРАНД
# =============================================================================
if ($SelfTest) {
    Write-Host ""
    Write-Host "BuildHub Phase-5 smoke — ХУДСАНҶИИ тасдиқҳо (бе шабака)" -ForegroundColor Cyan
    Write-Host ""

    $selfBroken = 0
    function Invoke-SelfCase([string]$Name, [scriptblock]$Body, [bool]$ExpectFail) {
        $savedFail = $script:Fail
        $savedPassed = $script:Passed
        $script:Fail = 0
        $script:Passed = 0
        & $Body | Out-Null
        $failed = ($script:Fail -ne 0)
        $script:Fail = $savedFail
        $script:Passed = $savedPassed
        if ($failed -ne $ExpectFail) {
            Write-Host "SELF-TEST FAIL  «$Name»: FAIL=$failed, интизор=$ExpectFail" -ForegroundColor Red
            return 1
        }
        Write-Host "self-ok  $Name (FAIL=$failed)" -ForegroundColor DarkGray
        return 0
    }

    # --- Test-TaskState ---
    $goodTask = '{"id":"t-1","status":"in_progress","row_version":5}' | ConvertFrom-Json
    $selfBroken += Invoke-SelfCase "вазифаи солим (in_progress) мегузарад" {
        Test-TaskState -Task $goodTask -ExpectedId "t-1" -ExpectedStatus "in_progress"
    } $false
    $selfBroken += Invoke-SelfCase "вазифаи ҳолати нодуруст FAIL медиҳад" {
        Test-TaskState -Task $goodTask -ExpectedId "t-1" -ExpectedStatus "ready"
    } $true
    $selfBroken += Invoke-SelfCase "вазифаи id-и дигар FAIL медиҳад" {
        Test-TaskState -Task $goodTask -ExpectedId "t-2" -ExpectedStatus "in_progress"
    } $true
    $selfBroken += Invoke-SelfCase "вазифаи набуда FAIL медиҳад" {
        Test-TaskState -Task $null -ExpectedId "t-1" -ExpectedStatus "in_progress"
    } $true

    # --- Test-DashboardCountsOurWork ---
    $goodSummary = ('{"tasks":{"total":2},"daily_reports":{"total":1},' +
        '"inspections":{"total":1},"defects":{"total":3}}') | ConvertFrom-Json
    $selfBroken += Invoke-SelfCase "dashboard-и пур мегузарад" {
        Test-DashboardCountsOurWork -Summary $goodSummary
    } $false
    # Маҳз ҳолати хатарнок: HTTP 200 бо ҳисобкунаки ХОЛӢ.
    $emptySummary = ('{"tasks":{"total":0},"daily_reports":{"total":1},' +
        '"inspections":{"total":1},"defects":{"total":1}}') | ConvertFrom-Json
    $selfBroken += Invoke-SelfCase "dashboard-и холӣ (вазифа=0) FAIL медиҳад" {
        Test-DashboardCountsOurWork -Summary $emptySummary
    } $true
    $selfBroken += Invoke-SelfCase "dashboard-и набуда FAIL медиҳад" {
        Test-DashboardCountsOurWork -Summary $null
    } $true

    # --- Test-TimelineHasTask ---
    $goodTimeline = ('{"count":2,"results":[' +
        '{"entity_type":"construction_task","entity_id":"task-9"},' +
        '{"entity_type":"construction_defect","entity_id":"d-1"}]}') | ConvertFrom-Json
    $selfBroken += Invoke-SelfCase "timeline бо рӯйдоди вазифа мегузарад" {
        Test-TimelineHasTask -Timeline $goodTimeline -TaskId "task-9"
    } $false
    # Ҳолати хатарнок: timeline ХОЛӢ ё бе вазифаи мо.
    $otherTimeline = ('{"count":1,"results":[' +
        '{"entity_type":"construction_defect","entity_id":"d-1"}]}') | ConvertFrom-Json
    $selfBroken += Invoke-SelfCase "timeline бе вазифаи run FAIL медиҳад" {
        Test-TimelineHasTask -Timeline $otherTimeline -TaskId "task-9"
    } $true
    $selfBroken += Invoke-SelfCase "timeline вазифаи id-и дигар FAIL медиҳад" {
        Test-TimelineHasTask -Timeline $goodTimeline -TaskId "task-X"
    } $true

    Write-Host ""
    if ($selfBroken -ne 0) {
        Write-Host "PHASE-5 SMOKE SELF-TEST: FAIL ($selfBroken ҳолат нодуруст) — тасдиқҳо кӯранд" -ForegroundColor Red
        exit 1
    }
    Write-Host "PHASE-5 SMOKE SELF-TEST: PASS" -ForegroundColor Green
    exit 0
}

# =============================================================================
# Оғоз
# =============================================================================

Write-Host ""
Write-Host "BuildHub Phase-5 (идоракунии сохтмон) smoke -> $Base" -ForegroundColor Cyan
Write-Host "RunMarker=$RunMarker" -ForegroundColor Cyan
Write-Host ""

if ($CleanupOnly) {
    # Режими танҳо-тозакунӣ: барои run-и қаблан нимкора монда. ТАНҲО dev/test.
    $BaseHost = ([Uri]$Base).Host
    if ($BaseHost -notin @("localhost", "127.0.0.1")) {
        Write-Host "ОГОҲӢ: -CleanupOnly танҳо барои муҳити dev/test пешбинӣ шудааст (host=$BaseHost)." -ForegroundColor Yellow
    }
    try {
        [void](Connect-SmokeSession)
        Pass "login + select-company (session барои cleanup)"
        Find-MarkedObjects
        Invoke-SmokeCleanup
    } catch {
        $message = "$_"
        if ($message -notlike "SMOKE_ABORT*") { Fail "cleanup-only: $message" }
        $script:CleanupFail = $true
    }
    Write-Host ""
    if ($script:Fail -ne 0 -or $script:CleanupFail) {
        Write-Host "PHASE-5 SMOKE (cleanup-only): FAIL" -ForegroundColor Red
        exit 1
    }
    Write-Host "PHASE-5 SMOKE (cleanup-only): PASS (marker=$RunMarker)" -ForegroundColor Green
    exit 0
}

# Тамоми ҷараён дар try меравад: finally тозакуниро ҲАМЕША иҷро мекунад.
try {

# --- 1. Саломатӣ + login + select-company + me -------------------------------
foreach ($path in @("/health/live/", "/health/ready/")) {
    $health = Invoke-Api -Method "GET" -Url "$Api$path"
    if ($health.status -eq 200) { Pass "health $path -> 200" } else { Fail "health $path -> $($health.status)" }
}
$companyName = Connect-SmokeSession
Pass "login + select-company ($companyName)"
if ($script:OwnerId) {
    Pass "me: user id гирифта шуд (таъин имконпазир)"
} else {
    Abort "me: user id гирифта нашуд — қадами таъин имконнопазир"
}
Invoke-StepGate 1

# --- 2. Фикстура: лоиҳа + WBS + work package + ҷойгиршавӣ ---------------------
Initialize-SmokeFixture
$wbsList = Expect-ConOk "projects/<id>/wbs/ (рӯйхат)" "/construction/projects/$($script:Created.project)/wbs/"
if ($null -ne $wbsList) {
    $codes = @($wbsList.results | ForEach-Object { "$($_.code)" })
    if ($codes -contains "PH-$RunMarker" -and $codes -contains "WP-$RunMarker") {
        Pass "ҳарду гиреҳи WBS дар дарахт ҳастанд (реша + work package)"
    } else {
        Fail "гиреҳҳои WBS дар дарахт нестанд (кодҳо: $($codes -join ', '))"
    }
}
Invoke-StepGate 2

# --- 3. Вазифа ---------------------------------------------------------------
$task = Set-Manage "POST" "/construction/tasks/" @{
    project = "$($script:Created.project)"
    wbs_node = "$($script:Created.workPkg)"
    title = "Бетонрезии $RunMarker"
    priority = "normal"
} "сохтани вазифа"
$script:Created.task = "$($task.id)"
Test-TaskState -Task $task -ExpectedId $script:Created.task -ExpectedStatus "draft"
Invoke-StepGate 3

# --- 4. Таъин ----------------------------------------------------------------
$assigned = Set-Manage "POST" "/construction/tasks/$($script:Created.task)/assign/" @{
    expected_version = $task.row_version
    responsible_user = "$($script:OwnerId)"
    note = "phase5 smoke $RunMarker"
} "таъини вазифа"
if ("$($assigned.responsible_user)" -eq "$($script:OwnerId)") {
    Pass "вазифа ба масъул таъин шуд"
} else {
    Fail "таъин нашуд: responsible_user=«$($assigned.responsible_user)»"
}
Invoke-StepGate 4

# --- 5. Оғоз (draft -> planned -> ready -> in_progress) -----------------------
# «Оғоз» гузариши ягона нест: матритсаи домен онро аз рӯи се қадам мебарад ва
# ҳар кадом version-и нав талаб мекунад.
$current = $assigned
foreach ($to in @("planned", "ready", "in_progress")) {
    $current = Set-Manage "POST" "/construction/tasks/$($script:Created.task)/transition/" @{
        to_status = $to
        expected_version = $current.row_version
    } "гузариши вазифа -> $to"
}
Test-TaskState -Task $current -ExpectedId $script:Created.task -ExpectedStatus "in_progress"
Invoke-StepGate 5

# --- 6. Ҳисоботи рӯзона (сохтан + submit) -------------------------------------
$reportDate = (Get-Date).AddDays(-1).ToString("yyyy-MM-dd")
$report = Set-Manage "POST" "/construction/daily-reports/" @{
    project = "$($script:Created.project)"
    report_date = $reportDate
    shift = "day"
    worker_count = 12
} "сохтани ҳисоботи рӯзона"
$script:Created.dailyReport = "$($report.id)"
if ("$($report.status)" -eq "draft") { Pass "ҳисоботи рӯзона дар ҳолати draft сохта шуд" }
else { Fail "ҳисоботи рӯзона: status=$($report.status) (интизор draft)" }
$submitted = Set-Manage "POST" "/construction/daily-reports/$($script:Created.dailyReport)/submit/" @{
    expected_version = $report.row_version
} "submit-и ҳисоботи рӯзона"
if ("$($submitted.status)" -eq "submitted") { Pass "ҳисоботи рӯзона submit шуд (draft -> submitted)" }
else { Fail "submit: status=$($submitted.status) (интизор submitted)" }
Invoke-StepGate 6

# --- 7. Эълони пешрафт (сохтан + submit + approve) ---------------------------
$progress = Set-Manage "POST" "/construction/progress-updates/" @{
    wbs_node = "$($script:Created.workPkg)"
    percent = "25.00"
    note = "$RunMarker progress"
} "сохтани эълони пешрафт"
$script:Created.progress = "$($progress.id)"
if ("$($progress.status)" -eq "draft") { Pass "эълони пешрафт дар ҳолати draft сохта шуд (percent=$($progress.percent))" }
else { Fail "эълони пешрафт: status=$($progress.status)" }
$progress = Set-Manage "POST" "/construction/progress-updates/$($script:Created.progress)/submit/" @{
    expected_version = $progress.row_version
} "submit-и эълони пешрафт"
$progress = Set-Manage "POST" "/construction/progress-updates/$($script:Created.progress)/approve/" @{
    expected_version = $progress.row_version
} "approve-и эълони пешрафт"
if ("$($progress.status)" -eq "approved") { Pass "эълони пешрафт тасдиқ шуд (draft -> submitted -> approved)" }
else { Fail "approve: status=$($progress.status) (интизор approved)" }
Invoke-StepGate 7

# --- 8. Санҷиш ---------------------------------------------------------------
$inspection = Set-Manage "POST" "/construction/inspections/" @{
    project = "$($script:Created.project)"
    title = "Санҷиши $RunMarker"
    inspection_type = "structural"
} "сохтани санҷиш"
$script:Created.inspection = "$($inspection.id)"
if ("$($inspection.id)" -and "$($inspection.status)") {
    Pass "санҷиш сохта шуд (status=$($inspection.status))"
} else {
    Fail "санҷиш сохта нашуд"
}
Invoke-StepGate 8

# --- 9. Нуқс -----------------------------------------------------------------
$defect = Set-Manage "POST" "/construction/defects/" @{
    project = "$($script:Created.project)"
    location = "$($script:Created.location)"
    title = "Тарқиши $RunMarker"
    severity = "high"
    category = "structural"
} "сохтани нуқс"
$script:Created.defect = "$($defect.id)"
if ("$($defect.status)" -eq "open" -and "$($defect.short_code)".StartsWith("D-")) {
    Pass "нуқс дар ҳолати open бо рамз сохта шуд (short_code=$($defect.short_code))"
} else {
    Fail "нуқс: status=$($defect.status) short_code=$($defect.short_code)"
}
Invoke-StepGate 9

# --- 10. Ревизияи ҳуҷҷат (presign + PUT + complete) --------------------------
# Checksum-и MD5-и байтҳо ҲАМОН арзиш ба add ва complete меравад — вагарна
# «ҳамон файл?» ҷавоби дуруст надорад.
$md5 = [System.Security.Cryptography.MD5]::Create()
$checksum = ([BitConverter]::ToString($md5.ComputeHash($PdfBytes)) -replace '-', '').ToLowerInvariant()
$md5.Dispose()

$document = Set-Manage "POST" "/construction/documents/" @{
    project = "$($script:Created.project)"
    document_number = "DOC-$RunMarker"
    title = "Нақшаи $RunMarker"
    doc_type = "drawing"
} "сохтани ҳуҷҷат"
$script:Created.document = "$($document.id)"

$revResult = Invoke-Manage "POST" "/construction/documents/$($script:Created.document)/revisions/" @{
    expected_version = $document.row_version
    revision_code = "A"
    filename = "plan-$RunMarker.pdf"
    content_type = "application/pdf"
    size = $PdfBytes.Length
    checksum = $checksum
}
if ($revResult.status -ne 201 -or -not $revResult.json.revision.id) {
    Abort "сохтани ревизия -> HTTP $($revResult.status) code=$(Get-ErrorCode $revResult) $($revResult.body)"
}
$revisionId = "$($revResult.json.revision.id)"
$upload = $revResult.json.upload

# PUT-и байтҳо ба presigned URL (URL ҳеҷ гоҳ пурра чоп намешавад).
$uploadHeaders = @{}
if ($null -ne $upload.headers) {
    foreach ($property in $upload.headers.PSObject.Properties) {
        if ($property.Name -ieq "Content-Type") { continue }
        $uploadHeaders[$property.Name] = "$($property.Value)"
    }
}
$put = Invoke-Api -Method "PUT" -Url "$($upload.url)" -Headers $uploadHeaders `
    -RawBody $PdfBytes -ContentType "application/pdf"
if ($put.status -lt 200 -or $put.status -ge 300) {
    Abort "боркунии ревизия: PUT $(Hide-Query $upload.url) -> HTTP $($put.status)"
}
Info "ревизия бор шуд -> $(Hide-Query $upload.url)"

# complete-revision: version-и ҲУҶҶАТ пас аз add кӯҳна шуд — аз нав хонда мешавад.
$docNow = Get-Manage "/construction/documents/$($script:Created.document)/"
$completed = Set-Manage "POST" "/construction/documents/$($script:Created.document)/revisions/$revisionId/complete/" @{
    expected_version = $docNow.row_version
    checksum = $checksum
} "complete-и ревизия"
if ("$($completed.revision_code)" -eq "A") {
    Pass "ревизияи ҳуҷҷат сохта, бор ва анҷом дода шуд (revision=A)"
} else {
    Pass "ревизияи ҳуҷҷат анҷом дода шуд"
}
Invoke-StepGate 10

# --- 11. Боркашии файл (download-url + GET) ----------------------------------
$dl = Invoke-Manage "GET" "/construction/documents/$($script:Created.document)/revisions/$revisionId/download-url/"
if ($dl.status -eq 200 -and "$($dl.json.url)") {
    Pass "download-url барои ревизия дода шуд (expires_in=$($dl.json.expires_in)s)"
    $fetch = Invoke-Api -Method "GET" -Url "$($dl.json.url)"
    if ($fetch.status -eq 200) {
        Pass "файли ревизия боркашӣ шуд -> $(Hide-Query $dl.json.url)"
    } else {
        Fail "боркашии файл -> HTTP $($fetch.status) ($(Hide-Query $dl.json.url))"
    }
    if ($dl.json.url -like "*Signature=*" -or $dl.json.url -like "*X-Amz-Signature*") {
        Pass "URL-и боркашӣ имзошуда аст (дар лог пинҳон)"
    } else {
        Info "URL-и боркашӣ имзо надорад (backend-и локалӣ?)"
    }
} else {
    Fail "download-url -> HTTP $($dl.status) code=$(Get-ErrorCode $dl)"
}
Invoke-StepGate 11

# --- 12. Dashboard (analytics/summary) ---------------------------------------
$summary = Expect-ConOk "analytics/summary/ (dashboard)" "/construction/analytics/summary/?project=$($script:Created.project)"
Test-DashboardCountsOurWork -Summary $summary
Invoke-StepGate 12

# --- 13. Analytics -----------------------------------------------------------
foreach ($view in @("tasks", "defects", "daily-reports", "inspections", "progress")) {
    [void](Expect-ConOk "analytics/$view/" "/construction/analytics/$view/?project=$($script:Created.project)")
}
# Истиноди БЕГОНА/нобуда бояд 404 диҳад, на натиҷаи ХОЛИИ гумроҳкунанда.
Expect-ConError -Name "analytics бо лоиҳаи нобуда -> 404" -Method "GET" `
    -Path "/construction/analytics/summary/?project=00000000-0000-4000-8000-000000000000" -Statuses @(404)
Invoke-StepGate 13

# --- 14. Timeline ------------------------------------------------------------
$timeline = Expect-ConOk "timeline/" "/construction/timeline/?project=$($script:Created.project)"
Test-TimelineHasTask -Timeline $timeline -TaskId $script:Created.task
Invoke-StepGate 14

# --- 15. Изолятсияи tenant ---------------------------------------------------
# 1) Company аз ҲУДУДИ токен ҳал мешавад; X-Company-ID-и ҷаълӣ бе `TENANT_HEADER_TRUSTED`
#    нодида гирифта мешавад — натиҷа бетағйир.
$spoofed = Invoke-Api -Method "GET" -Url "$Con/tasks/?search=$RunMarker" `
    -Headers @{ Authorization = $script:H.Authorization; "X-Company-ID" = "00000000-0000-4000-8000-000000000000" }
$honest = Invoke-Manage "GET" "/construction/tasks/?search=$RunMarker"
if ($spoofed.status -eq 200 -and $honest.status -eq 200 -and
    @($spoofed.json.results).Count -eq @($honest.json.results).Count) {
    Pass "X-Company-ID-и ҷаълӣ натиҷаро тағйир намедиҳад (scope аз токен меояд)"
} else {
    Fail "изолятсия: X-Company-ID натиҷаро тағйир дод (HTTP $($spoofed.status))"
}
# 2) ID-и объекти нобуда/бегона -> 404-и ЯКХЕЛА (ҳеҷ ифшои мавҷудият).
Expect-ConError -Name "вазифаи бегона/нобуда -> 404" -Method "GET" `
    -Path "/construction/tasks/00000000-0000-4000-8000-000000000000/" -Statuses @(404)
# 3) Сохтани вазифа бо лоиҳаи бегона/нобуда рад мешавад. `TenantPrimaryKeyRelatedField`
#    ID-и берун аз queryset-и ширкатро дар сатҳи валидатсия рад мекунад (400), то
#    ҳеҷ истиноди cross-tenant сохта нашавад; ID-и нобуда низ ҳамон роҳро меравад.
Expect-ConError -Name "вазифа бо лоиҳаи бегона рад мешавад" -Method "POST" -Path "/construction/tasks/" `
    -Statuses @(400, 404) -Body @{ project = "00000000-0000-4000-8000-000000000000"; title = "x $RunMarker" }
Invoke-StepGate 15

# --- 16. Маҳдудияти иҷозат ---------------------------------------------------
# 1) Дархости construction БЕ токен -> 401/403 (қабати иҷозат ҳатмист).
$anon = Invoke-Api -Method "GET" -Url "$Con/tasks/"
if ($anon.status -in @(401, 403)) {
    Pass "construction бе токен рад шуд (HTTP $($anon.status))"
} else {
    Fail "construction бе токен -> HTTP $($anon.status) (интизор 401/403)"
}
# 2) Токени ПЕШ аз select-company (бе даъвои company_id).
#    `resolve_request_tenant` (дар `apps/common/tenancy.py`) чор манбаъ дорад ва
#    манбаи №4 «узвияти ЯГОНАИ фаъол»-ро ҳамчун қулайӣ ҳал мекунад: корбари
#    demo-owner маҳз як ширкат дорад, бинобар ин токени бе scope ба ҲАМОН
#    ширкат ҳал мешавад — на рад, вале ҳам НЕ escalation. Пас интизор:
#    HTTP 200 бо ҲАМОН доираи tenant (натиҷа бо токени scoped мувофиқ).
$unscoped = Invoke-Api -Method "GET" -Url "$Con/tasks/?search=$RunMarker" -Headers @{ Authorization = "Bearer $($script:LoginAccess)" }
if ($unscoped.status -eq 200 -and $honest.status -eq 200 -and
    @($unscoped.json.results).Count -eq @($honest.json.results).Count) {
    Pass "токени бе scope ба узвияти ягона ҳал мешавад (ҳамон tenant; single_membership)"
} elseif ($unscoped.status -in @(401, 403)) {
    Pass "токени бе scope-и ширкат рад шуд (HTTP $($unscoped.status))"
} else {
    Fail "токени бе scope -> HTTP $($unscoped.status), натиҷа $(@($unscoped.json.results).Count) != scoped $(@($honest.json.results).Count) (интизор ҳамон tenant ё рад)"
}
# 3) Ҷудоии вазифаҳо (separation of duties): МУАЛЛИФ ҳисоботи худро тасдиқ карда
#    наметавонад — ҳатто соҳиб. Ин маҳдудияти ВОҚЕИИ дохилитенантист.
Expect-ConError -Name "муаллиф ҳисоботи худро approve карда наметавонад -> 422" -Method "POST" `
    -Path "/construction/daily-reports/$($script:Created.dailyReport)/approve/" `
    -Statuses @(422) -Codes @("daily_report_transition_invalid") -Reasons @("author_cannot_approve") `
    -Body @{ expected_version = $submitted.row_version }
Invoke-StepGate 16

# --- 17. WebSocket -----------------------------------------------------------
if ($SkipWebSocket) {
    Info "қадами WebSocket бо -SkipWebSocket гузаронида шуд"
} else {
    Invoke-WebSocketCheck
}
Invoke-StepGate 17

# --- 18. Омодагии тозакунӣ ---------------------------------------------------
# Пеш аз тозакунӣ ошкоро тасдиқ мешавад, ки ҲАМАИ объектҳои run сабт шудаанд ва
# ҷустуҷӯи маркерӣ (роҳи -CleanupOnly) онҳоро меёбад.
$readiness = @()
foreach ($pair in @(
    @{ k = "project"; label = "лоиҳа" },
    @{ k = "task"; label = "вазифа" },
    @{ k = "inspection"; label = "санҷиш" },
    @{ k = "defect"; label = "нуқс" },
    @{ k = "document"; label = "ҳуҷҷат" }
)) {
    if (-not $script:Created[$pair.k]) { $readiness += "$($pair.label) сабт нашудааст" }
}
if ($readiness.Count -eq 0) {
    Pass "феҳристи тозакунӣ пур аст (лоиҳа + вазифа + санҷиш + нуқс + ҳуҷҷат)"
} else {
    Fail "омодагии тозакунӣ: $($readiness -join '; ')"
}
$markedTasks = Invoke-Manage "GET" "/construction/tasks/?search=$RunMarker&page_size=100"
$matched = @(@($markedTasks.json.results) | Where-Object { "$($_.id)" -eq $script:Created.task })
if ($markedTasks.status -eq 200 -and $matched.Count -ge 1) {
    Pass "ҷустуҷӯи маркерӣ вазифаи run-ро меёбад (-CleanupOnly кор мекунад)"
} else {
    Fail "ҷустуҷӯи маркерӣ вазифаи run-ро наёфт (HTTP $($markedTasks.status)) — режими -CleanupOnly кор намекунад"
}
Invoke-StepGate 18

} catch {
    # Се синфи хато аз ҳам ҷудо мешаванд, вале ҲАМАИ онҳо exit-ро ғайрисифр
    # мекунанд ва finally тозакуниро мегузаронад.
    $message = "$_"
    if ($message -like "SMOKE_FAULT*") {
        Fail ($message -replace "^SMOKE_FAULT::", "")
    } elseif ($message -like "SMOKE_ABORT*") {
        Info "ҷараён бо Abort қатъ шуд — тозакунӣ идома дорад"
    } else {
        Fail "хатои ғайричашмдошт (пас аз қадами $($script:LastStep)): $message"
    }
} finally {
    Invoke-SmokeCleanup
    if ($null -ne $script:HttpClient) { $script:HttpClient.Dispose() }
}

# --- Ҷамъбаст ----------------------------------------------------------------
Write-Host ""
if ($script:CleanupFail) {
    Write-Host "CLEANUP: FAIL — боқимонда ё амали ноком дар боло номбар шудааст" -ForegroundColor Red
}
if ($script:Fail -ne 0 -or $script:CleanupFail) {
    Write-Host "PHASE-5 SMOKE: FAIL ($($script:Passed) санҷиш гузашт; cleanup=$(if ($script:CleanupFail) { 'FAIL' } else { 'OK' }); marker=$RunMarker)" -ForegroundColor Red
    exit 1
}
Write-Host "PHASE-5 SMOKE: PASS ($($script:Passed) санҷиш; $TotalSteps қадам; cleanup OK; marker=$RunMarker)" -ForegroundColor Green
exit 0
