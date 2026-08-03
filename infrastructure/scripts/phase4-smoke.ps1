<#
BuildHub — smoke-и Phase 4 (Вебсайти оммавии tenant) бар зидди stack-и ЗИНДА.

Скрипт тамоми сарҳади оммавиро аз ҳалли tenant то ҳадди суръат мегузаронад:

    саломатӣ -> login -> ҳалли tenant (subdomain / path-slug / host-и бегона)
      -> конвергенсияи фикстура (сайт + лоиҳа + бино + ошёна + квартира
         + саҳифаи мазмун + офис)
      -> homepage -> лоиҳаҳо -> тафсилоти лоиҳа -> бино -> ошёна
      -> каталоги квартираҳо -> тафсилоти квартира -> ҷустуҷӯ -> харита
      -> inquiry -> дархости банд -> ипотека -> интихобшудаҳо -> муқоиса
      -> блог/хабарҳо -> FAQ -> тамос -> офисҳо -> sitemap -> robots
      -> пешнамоиш -> publish/unpublish -> изолятсияи tenant
      -> набудани майдонҳои хусусӣ -> медиа -> invalidation-и cache
      -> ҳадди суръат -> омодагии тозакунӣ

30 қадам. Ҳар қадам як банди §15-и супориши Phase 4-ро мепӯшонад.

*** ТРАНЗАКСИОНӢ ***. Тамоми ҷараён дар try/finally меравад: тозакунӣ
(`Invoke-SmokeCleanup`) ҲАМЕША иҷро мешавад — ҳам дар PASS, ҳам дар FAIL, ҳам
дар хатои ғайричашмдошт. Ҳар объекти сохташаванда маркери ЯГОНАИ run-ро
(`SMOKE4-<timestamp>-<random>`) дар майдони матнии ҶУСТУҶӮШАВАНДА мегирад
(slug, номи офис, рақами квартира, сарлавҳаи оммавӣ) ва ID-и он дар феҳристи
хотиравӣ сабт мешавад.

*** МАЪНОИ «ТОЗА» БАРОИ ФАЗАИ 4 ***
Сарҳади оммавӣ як кафолати ягона дорад: «он чи нашр нашудааст, дида
намешавад». Бинобар ин тоза = ҳеҷ объекти маркердор ба сарҳади ОММАВӢ
намебарояд ва танзимоти сайт ба snapshot-и пеш аз run баргардонида шудааст:

    саҳифаи мазмун  -> unpublish + DELETE (API дорад)
    офис            -> unpublish + DELETE (API дорад)
    квартира        -> unpublish + archive (DELETE дар домен нест)
    лоиҳа/бино/ошёна-> unpublish ТАНҲО агар маҳз ҳамин run онҳоро нашр карда
                       бошад (вагарна ҳолати бегона даст намерасад)
    танзимоти сайт  -> PATCH-и барқарорсозӣ ба snapshot (feature-ҳо, subdomain)
    файлҳо          -> DELETE /files/<id>/

Дар охири тозакунӣ санҷиши боқимонда меравад: ҳам сарҳади ОММАВӢ (ҷустуҷӯи
маркер дар каталог) ва ҳам API-и MANAGE (рӯйхатҳо) бояд 0 объекти маркердор
диҳанд — вагарна exit ғайрисифр.

*** ИСТИСНОИ ҲУҶҶАТНОКШУДА: inquiry ва reservation-request ***
`POST /api/public/v1/inquiries/` ва `.../reservation-requests/` объект
месозанд, вале қуттии дархостҳо дар dashboard ҳанӯз вуҷуд надорад — на
рӯйхат, на архив, на ягон route дар `/api/v1/`. Ин сатрҳо ба сарҳади ОММАВӢ ҲЕҶ ГОҲ
намебароянд (endpoint-ҳо танҳо навиштанӣ), бинобар ин онҳо боқимондаи оммавӣ
нестанд ва ҳамчун истиснои ошкоро қайд мешаванд — ҳамон тавре ки
phase3-smoke бо export-job рафтор мекунад. Ҳар run ДУ сатр месозад; ҳадди
antispam аз рӯи IP 10/соат аст, яъне то 5 run дар як соат бехатар аст.

Пешниёз (stack бархоста ва migration/seed иҷрошуда):
    docker compose up -d
    docker compose exec backend python manage.py migrate --noinput
    docker compose exec backend python manage.py seed_foundation --demo
    docker compose exec backend python manage.py seed_property_inventory --demo

*** ТАКРОРИ RUN ДАР STACK-И DEV ***
Ҳар run 4 дархости формаи оммавӣ мефиристад, ва antispam аз рӯи IP 10 дархост
дар СОАТ иҷозат медиҳад (`PUBLIC_INQUIRY_IP_LIMIT`, ҳисобкунак дар Redis бо
TTL=3600s). Дар CI ин ҳеҷ гоҳ муаммо нест — ҳар job stack-и тоза мегирад. Дар
stack-и dev пас аз ~2 run-и пайдарпай қадами 12/13 бо 429 меафтад. Ҳалли
тавсияшуда пеш аз run-и такрорӣ (ТАНҲО dev):

    docker compose exec redis sh -lc "redis-cli --scan --pattern '*public-inquiry*' | xargs -r redis-cli del"

Ин ҳисобкунакҳои antispam-ро тоза мекунад ва ҳеҷ маълумоти доменро даст
намерасонад.

Истифода:
    powershell -ExecutionPolicy Bypass -File infrastructure/scripts/phase4-smoke.ps1
    powershell ... -File phase4-smoke.ps1 -BaseUrl http://localhost:8091
    powershell ... -File phase4-smoke.ps1 -FailAfterStep 15   # санҷиши cleanup
    powershell ... -File phase4-smoke.ps1 -CleanupOnly -RunMarker SMOKE4-260802213000-ab12cd
    powershell ... -File phase4-smoke.ps1 -SelfTest   # исботи «тасдиқҳо кӯр нестанд», бе шабака

Параметрҳо:
    -BaseUrl        сарчашмаи ҲАМАИ URL-ҳо (пешфарз http://localhost:8081 ё
                    порт аз .env). Host-и оммавӣ аз ҳамин сохта мешавад:
                    `<subdomain>.<host>:<port>`.
    -FailAfterStep  N — пас аз қадами N хатои ҚАСДОНА мепартояд. ТАНҲО барои
                    санҷиши тозакунӣ: исбот мекунад, ки cleanup дар FAIL ҳам
                    иҷро мешавад ва 0 боқимонда мемонад.
    -CleanupOnly    ҳамроҳи -RunMarker: танҳо тозакунии объектҳои run-и
                    номбурда. ТАНҲО дар муҳити dev/test истифода шавад.
    -SkipRateLimit  қадами 29-ро (ҳадди суръат) мегузаронад. Он ~120 дархости
                    ҷустуҷӯ мефиристад ва ~40 сония мегирад; барои ташхиси
                    тези қадамҳои дигар фоиданок аст. Дар CI ҲЕҶ ГОҲ дода
                    намешавад.
    -SelfTest       ҲЕҶ дархости шабака намекунад: функсияҳои тасдиқро бо
                    payload-ҳои сунъӣ (солим ва вайрон) медавонад ва талаб
                    мекунад, ки ҳар payload-и вайрон FAIL диҳад. Ин «тасдиқи
                    кӯр»-ро — шарте, ки ҳеҷ гоҳ намегирад — ошкор мекунад.
                    Дар CI пеш аз smoke-и воқеӣ давонда шавад (~1 сония).

МАХФИЯТ. Скрипт ҲЕҶ ГОҲ чоп намекунад: токени дастрасӣ/навсозӣ, токени
ПЕШНАМОИШ (он дар query-и URL-и preview меистад ва дастрасии мазмуни
нанашрро медиҳад), URL-и пурраи presigned (имзо дар query аст), почта ва
телефони воқеии меҳмон. Ҳар URL-и берунӣ пеш аз чоп бо `Hide-Query` бурида
мешавад. Маркери run махфӣ НЕСТ — вай маҳз барои ҷустуҷӯи ошкоро аст.

*** ЧАРО HttpClient, НА Invoke-WebRequest ***
Сарҳади оммавӣ tenant-ро аз сарлавҳаи `Host` ҳал мекунад. Дар PowerShell 5.1
`Invoke-WebRequest -Headers @{ Host = ... }` истисно мепартояд («The 'Host'
header must be modified using the appropriate property»), бинобар ин ҳамаи
дархостҳо аз болои `System.Net.Http.HttpClient` мераванд: он `Headers.Host`-и
оддӣ дорад ва дар PS 5.1 ва pwsh 7 якхела кор мекунад. Иловатан бадани ҷавоб
ҳамеша ҳамчун байт гирифта, худамон UTF-8 рамзкушоӣ мекунем — ҳеҷ гуна
«Ð¢ÐµÑÑ»-и Latin-1.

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
    [switch]$SkipRateLimit,
    [switch]$SelfTest,
    [string]$RunMarker = ""
)

# Ҳар хатои ғайричашмдошт фавран боло мебарояд; ҳолатҳои ИНТИЗОРШАВАНДАИ хато
# (400, 404, 429) тавассути `Invoke-Api` идора мешаванд ва ҳеҷ гоҳ намепаранд.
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
$PublicApi = "$Base/api/public/v1"
$BaseUri = [Uri]$Base
$BaseHost = $BaseUri.Host
$HostSuffix = if ($BaseUri.IsDefaultPort) { $BaseHost } else { "${BaseHost}:$($BaseUri.Port)" }

$TotalSteps = 30
if ($FailAfterStep -lt 0 -or $FailAfterStep -gt $TotalSteps) {
    Write-Host "ХАТО: -FailAfterStep бояд дар 1..$TotalSteps бошад ($TotalSteps қадам мавҷуд аст)." -ForegroundColor Red
    exit 2
}

# --- маркери run -------------------------------------------------------------
# Ҳар иҷро маркери ягона мегирад: SMOKE4-<yyMMddHHmmss>-<random>. Вай ба ҳар
# объекти сохташаванда дар майдони матнии ҶУСТУҶӮШАВАНДА гузошта мешавад
# (slug, number, name, public_title), то ки тозакунӣ ва санҷиши боқимонда
# ТАНҲО объектҳои ҳамин run-ро ёбад. Шакли хурдҳарф барои slug лозим аст.
if (-not $RunMarker) {
    if ($CleanupOnly) {
        Write-Host "ХАТО: -CleanupOnly бе -RunMarker маъно надорад." -ForegroundColor Red
        exit 2
    }
    $randPart = -join ((97..122) + (48..57) | Get-Random -Count 6 | ForEach-Object { [char]$_ })
    $RunMarker = "SMOKE4-$(Get-Date -Format 'yyMMddHHmmss')-$randPart"
}
if ($RunMarker -notmatch '^SMOKE4-\d{12}-[a-z0-9]{4,12}$') {
    # Ҳимоя аз маркери «фарох»: cleanup бо сатри дилхоҳ метавонист объектҳои
    # бегонаро ба ҷустуҷӯ афтонад. Формат қатъист.
    Write-Host "ХАТО: RunMarker бояд формати SMOKE4-<12 рақам>-<random> дошта бошад." -ForegroundColor Red
    exit 2
}
#: Шакли slug/хурдҳарфи маркер — барои `slug`-и саҳифаи мазмун.
$MarkerSlug = $RunMarker.ToLowerInvariant()

$script:Fail = 0
$script:Passed = 0
$script:CleanupFail = $false
$script:FaultFired = $false
$script:LastStep = 0
$script:H = $null
$script:CompanyId = ""
$script:PublicHost = ""
$script:Locale = "tg"

# Феҳристи объектҳои сохташуда — манбаи асосии тозакунӣ.
$script:Created = @{
    contentPage     = @()
    office          = @()
    unit            = @()
    file            = @()
    # Бахши homepage, ки маҳз ҳамин run сохтааст (дар пойгоҳи тоза homepage
    # ягон бахш надорад ва publish бе он рад мешавад).
    homepageSection = @()
}

# Объектҳое, ки маҳз ҳамин run НАШР кардааст (яъне пеш аз run нашр набуданд).
# Танҳо ҳамин объектҳо дар тозакунӣ unpublish мешаванд — ҳолати бегона
# (масалан лоиҳаи нашркардаи фикстураи E2E) даст намерасад.
$script:Owned = @{
    project                   = $null
    building                  = $null
    floor                     = $null
    site                      = $false
    homepage                  = $false
    # Бахши МАВҶУДА, ки ҳамин run онро фаъол кардааст (сохта НАШУДААСТ).
    homepageSection           = $null
    homepageSectionWasEnabled = $true
}

#: Snapshot-и танзимоти сайт то ҳар тағйир (барои барқарорсозӣ).
$script:SiteSnapshot = $null

#: Шиносаҳои фикстураи ҷорӣ (пас аз конвергенсия пур мешаванд).
$script:Fixture = @{
    projectId      = ""
    projectSlug    = ""
    buildingId     = ""
    buildingSlug   = ""
    floorId        = ""
    floorIdent     = ""
    unitId         = ""
    unitSlug       = ""
    unitNumber     = ""
    #: `public_id`-и корти каталог (қадами 8) — қадами 10 маҳз ҳамин объектро
    #: дар ҷустуҷӯ талаб мекунад.
    unitPublicId   = ""
    fileId         = ""
    contentPageId  = ""
    officeId       = ""
}

#: PNG-и 1x1 — cover-и квартира (нашр бе тасвир манъ аст, §5).
$PngBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="

#: Забонҳои сайти оммавӣ — ҳамон рӯйхати backend.
$Locales = @("tg", "ru", "en")

<#
Майдонҳое, ки ҲЕҶ ГОҲ ба сарҳади оммавӣ намебароянд.

Рӯйхат айнан аз `backend/tests/test_apartment_catalog_api.py` (FORBIDDEN_KEYS)
гирифта шудааст. Такрори он ин ҷо ҚАСДАН аст: тести воҳидӣ қарордодро дар
муҳити ҷудогона месанҷад, smoke бошад — дар stack-и ЗИНДА, ки serializer,
cache ва nginx ҳама дар ҷараёнанд.
#>
$ForbiddenPublicKeys = @(
    "id", "unit", "unit_id", "company", "company_id", "project_id", "building_id",
    "floor_id", "code", "internal_code", "cadastral_number", "external_reference",
    "sales_note", "blocked_reason", "price_note", "price_locked_until",
    "reservation_expires_at", "base_price", "current_price", "final_price",
    "discount_type", "discount_value", "discount_amount", "discount_percent",
    "weighted_area", "pricing_area_type", "sort_order", "row_version",
    "published_snapshot", "published_by", "created_by", "updated_by", "deleted_at"
)

#: Feature-ҳое, ки smoke барои санҷиши ҳамаи бахшҳо фаъол мекунад.
$RequiredFeatures = @(
    "feature_projects", "feature_apartments", "feature_favorites", "feature_compare",
    "feature_reservations", "feature_mortgage", "feature_map", "feature_blog",
    "feature_promotions", "feature_contact_form"
)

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

<#
Қатъи ҷараён бе гурехтан аз finally.

Abort маҳз THROW мекунад, то идоракунӣ ба catch/finally-и берунӣ гузарад ва
тозакунӣ ҲАТМАН иҷро шавад.
#>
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

Маҳз дар query имзои presigned ва токени пешнамоиш меистанд — чопи URL-и
пурра ба маънои гузоштани калиди дастрасӣ дар лог мебуд.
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

# AllowAutoRedirect = $false: смоук бояд ХУДИ 307/308-ро бинад (масалан `/` ->
# `/tg`), на натиҷаи ниҳоии пас аз редирект.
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

Бармегардонад: @{ status; body; json; etag; cacheControl }. Маҳз ҳамин ба
скрипт имкон медиҳад, ки ҳолатҳои ИНТИЗОРШАВАНДАИ хаторо (400, 404, 429)
ҳамчун натиҷаи дуруст санҷад, дар ҳоле ки `$ErrorActionPreference = "Stop"`
фаъол аст.

`-PublicHost` сарлавҳаи `Host`-ро мегузорад: маҳз аз рӯи он nginx server
block-и сайти оммавиро интихоб мекунад ва backend tenant-ро ҳал менамояд.
#>
function Invoke-Api {
    param(
        [Parameter(Mandatory = $true)][string]$Method,
        [Parameter(Mandatory = $true)][string]$Url,
        [hashtable]$Headers = @{},
        $Body = $null,
        [byte[]]$RawBody = $null,
        [string]$ContentType = "application/json; charset=utf-8",
        [string]$PublicHost = ""
    )
    $request = $null
    $response = $null
    try {
        $httpMethod = New-Object System.Net.Http.HttpMethod -ArgumentList $Method
        $request = New-Object System.Net.Http.HttpRequestMessage -ArgumentList $httpMethod, $Url
        if ($PublicHost) { $request.Headers.Host = $PublicHost }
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
            # `(, $payload)` — массиви байтро ҲАМЧУН ЯК аргумент медиҳад;
            # бе вергул PowerShell онро ба аргументҳои алоҳида мекушояд.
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

<# Сабаби хато аз `details.reason` — қарордоди ягонаи фазаи 4. #>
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

# --- кӯтоҳкунандаҳои сарҳади ОММАВӢ ------------------------------------------

<# GET-и Public API бо Host-и tenant. #>
function Invoke-Public {
    param([string]$Path, [string]$SiteHost = "", [hashtable]$Headers = @{}, [string]$Method = "GET", $Body = $null)
    $targetHost = if ($SiteHost) { $SiteHost } else { $script:PublicHost }
    return Invoke-Api -Method $Method -Url "$PublicApi$Path" -Headers $Headers -Body $Body -PublicHost $targetHost
}

<# GET-и HTML-и сайти оммавӣ (nginx -> frontend-public) бо Host-и tenant. #>
function Invoke-PublicPage {
    param([string]$Path, [string]$SiteHost = "")
    $targetHost = if ($SiteHost) { $SiteHost } else { $script:PublicHost }
    return Invoke-Api -Method "GET" -Url "$Base$Path" -PublicHost $targetHost
}

<# Кӯтоҳ: дархости муваффақи оммавӣ ё FAIL-и фаҳмо. #>
function Expect-PublicOk {
    param([string]$Name, [string]$Path)
    $result = Invoke-Public $Path
    if ($result.status -eq 200) {
        Pass $Name
        return $result.json
    }
    Fail "${Name}: HTTP $($result.status) code=$(Get-ErrorCode $result) reason=$(Get-ErrorReason $result)"
    return $null
}

<# Кӯтоҳ: ҳолати ИНТИЗОРШАВАНДАИ хатои сарҳади оммавӣ. #>
function Expect-PublicError {
    param(
        [string]$Name, [string]$Path, [int]$Status,
        [string[]]$Codes = @(), [string[]]$Reasons = @(), [string]$SiteHost = "",
        [hashtable]$Headers = @{}
    )
    $result = Invoke-Public -Path $Path -SiteHost $SiteHost -Headers $Headers
    if ($result.status -ne $Status) {
        Fail "${Name}: интизор HTTP $Status, гирифта шуд $($result.status)"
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
    Pass "$Name (HTTP $Status, code=$code$(if ($reason) { ", reason=$reason" }))"
}

<#
Шиносоии tenant дар `site/bootstrap/` — санҷиши ЯКУМДАРАҶАИ фазаи 4.

*** ЧАРО ИН ФУНКСИЯ ПАЙДО ШУД ***
Пештар қадами 2 як сатр буд:

    if ("$($bootstrap.company.name)" -eq "$companyName" -or "$($bootstrap.site.site_name)")

Он ду камбудӣ дошт.

ЯКУМ (ҳозира). Дар қарордоди §5 калиди `site.site_name` УМУМАН нест: блоки
`site` танҳо `name/tagline/status` дорад (`PublicSiteInfoSerializer`).
Яъне операнди дуюм ҳамеша сатри холӣ, яъне $false буд — коди МУРДА, ки ҳеҷ
чизро намесанҷид ва хонандаро ба хатогӣ мебурд.

ДУЮМ (латентӣ, хатарноктар). Ҳамон лаҳзае, ки касе ба payload калиди
`site_name` илова кунад (ё `name`-ро ба `site_name` иваз кунад), шарт ба ТАВТОЛОГИЯ
табдил меёбад: дар PowerShell `<ҳар чӣ> -or "<сатри ғайрихолӣ>"` ҳамеша
$true аст. Он гоҳ санҷиши муҳимтарини tenant-и фазаи 4 хомӯшона сабз мешуд
ва вайроншавии изолятсия ноаён мемонд.

Акнун СЕ тасдиқи ҷудогона меравад — ҳар яке паёми худро дорад, то нокомӣ
сабабро НОМБАР кунад, на танҳо «ғайричашмдошт»:
  1. `tenant.public_id` = ҳамон ширкате, ки session ба он scope шудааст.
     Маҳз ин изолятсияи tenant-ро месанҷад (UUID аст, на ID-и пайдарпай).
  2. `company.name` = номи ширкати login.
  3. Блоки `site` пур аст ва `status=published` — фикстура сайтро ҳатман
     нашр мекунад (`Initialize-PublicSite`), бинобар ин ҳар қимати дигар
     регрессия аст.
#>
function Test-BootstrapIdentity {
    param(
        [AllowNull()]$Bootstrap,
        [string]$ExpectedCompanyName,
        [string]$ExpectedCompanyId
    )
    if ($null -eq $Bootstrap) {
        Fail "bootstrap: ҷавоби JSON нест — шиносоии tenant санҷида нашуд"
        return
    }

    $actualTenantId = "$($Bootstrap.tenant.public_id)"
    if ($actualTenantId -and $actualTenantId -eq "$ExpectedCompanyId") {
        Pass "bootstrap ҳамон tenant-ро дод, ки session ба он scope шудааст"
    } else {
        Fail "bootstrap tenant-и бегона дод: tenant.public_id=«$actualTenantId», интизор «$ExpectedCompanyId»"
    }

    $actualCompanyName = "$($Bootstrap.company.name)"
    if ($actualCompanyName -eq "$ExpectedCompanyName") {
        Pass "bootstrap номи дурусти ширкатро дод ($actualCompanyName)"
    } else {
        Fail "bootstrap номи ғайричашмдошти ширкат дод: «$actualCompanyName», интизор «$ExpectedCompanyName»"
    }

    $siteName = "$($Bootstrap.site.name)".Trim()
    $siteStatus = "$($Bootstrap.site.status)"
    if ($siteName -and $siteStatus -eq "published") {
        Pass "блоки site пур аст (name=«$siteName», status=$siteStatus)"
    } else {
        Fail "блоки site нодуруст: name=«$siteName», status=«$siteStatus» (интизор номи ғайрихолӣ + published)"
    }
}

<#
Қадами 10: ҷустуҷӯи оммавӣ бояд МАҲЗ квартираи маркердорро диҳад.

Пештар ин ҷо танҳо `Info "натиҷаҳо: count=..."` буд: `Expect-PublicOk` HTTP
200-ро месанҷид ва натиҷа ҳатто ПУРРА ХОЛӢ буда метавонист — гейт сабз
мемонд. Ҳол он ки қадами 8 (каталог) ошкоро талаб мекунад «маҳз 1 корт».

Акнун ҳамон сахтӣ ин ҷо низ ҳаст ва иловатан объект бо `public_id` шинохта
мешавад: каталог ва ҷустуҷӯ бояд АЙНАН ҳамон як квартираро бинанд.
#>
function Test-PublicSearchMarker {
    param(
        [AllowNull()]$Search,
        [string]$Marker,
        [string]$ExpectedPublicId
    )
    if ($null -eq $Search) {
        Fail "ҷустуҷӯи маркер: ҷавоби JSON нест"
        return
    }
    if (-not $ExpectedPublicId) {
        # Қадами 8 `public_id`-ро нагирифт, яъне каталог аллакай ноком аст.
        # Паёми ошкоро медиҳем, то сабаб бо «квартираи дигар» омехта нашавад.
        Fail "ҷустуҷӯи маркер: public_id-и корти каталог маълум нест (қадами 8 ноком шуд?)"
        return
    }

    $group = @(@($Search.groups) | Where-Object { "$($_.type)" -eq "apartments" })
    if ($group.Count -ne 1) {
        $kinds = (@($Search.groups) | ForEach-Object { "$($_.type)" }) -join ", "
        Fail "ҷустуҷӯ гурӯҳи apartments надод (гурӯҳҳо: $kinds) — feature_apartments хомӯш аст?"
        return
    }
    $rows = @($group[0].results)
    if ("$($Search.counts.apartments)" -ne "1" -or $rows.Count -ne 1) {
        Fail ("ҷустуҷӯи маркер counts.apartments=$($Search.counts.apartments), " +
            "сатрҳо=$($rows.Count) — интизор маҳз 1 ва 1")
        return
    }

    $row = $rows[0]
    if ("$($row.public_id)" -ne "$ExpectedPublicId") {
        Fail "ҷустуҷӯ квартираи дигар дод: public_id=«$($row.public_id)», интизор «$ExpectedPublicId»"
        return
    }
    if ("$($row.title)" -notlike "*$Marker*") {
        Fail "натиҷаи ҷустуҷӯ маркерро дар сарлавҳа надорад: «$($row.title)»"
        return
    }
    Pass "ҷустуҷӯ маҳз квартираи маркердорро дод (public_id=$($row.public_id), count=$($Search.count))"
}

<#
Интизори ҲОЛАТ, на вақт: саҳифаи SSR ба ҳолати дилхоҳ мерасад.

SSR-и public-site bootstrap-ро бо `next.revalidate = 60` кэш мекунад
(қарордод §7). Пас аз фаъол кардани feature саҳифа то 60 сония метавонад ҳанӯз
404 диҳад. Ин ҷо ба ҲОЛАТ интизор мешавем — ҳамон қоидаи умумии маҷмӯа.
#>
function Wait-PublicPage {
    param([string]$Path, [int]$ExpectedStatus = 200, [int]$TimeoutSec = 90)
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    $last = 0
    while ((Get-Date) -lt $deadline) {
        $result = Invoke-PublicPage $Path
        $last = $result.status
        if ($last -eq $ExpectedStatus) { return $result }
        Start-Sleep -Seconds 3
    }
    return @{ status = $last; body = ""; json = $null }
}

<# Ҳамон интизорӣ, вале барои JSON-и Public API. #>
function Wait-PublicApi {
    param([string]$Path, [int]$ExpectedStatus = 200, [int]$TimeoutSec = 60)
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    $result = $null
    while ((Get-Date) -lt $deadline) {
        $result = Invoke-Public $Path
        if ($result.status -eq $ExpectedStatus) { return $result }
        Start-Sleep -Seconds 2
    }
    return $result
}

# =============================================================================
# КОНВЕРГЕНСИЯИ ФИКСТУРА — ҳама идемпотент
# =============================================================================

<# Матни локалӣ барои се забон. #>
function Get-LocaleText([string]$Locale, [string]$Tg, [string]$Ru, [string]$En) {
    switch ($Locale) {
        "tg" { return $Tg }
        "ru" { return $Ru }
        default { return $En }
    }
}

<#
Файли оммавии тасвир: presign -> PUT -> complete (ҷараёни ВОҚЕИИ корбар).

URL-и presigned ҲЕҶ ГОҲ пурра чоп намешавад — имзо дар query аст.
#>
function New-PublicImage([string]$Filename) {
    $bytes = [Convert]::FromBase64String($PngBase64)
    $presign = Set-Manage "POST" "/files/presign-upload/" @{
        filename     = $Filename
        content_type = "image/png"
        size         = $bytes.Length
        category     = "public-apartments"
        is_private   = $false
    } "presign-upload"

    $uploadHeaders = @{}
    if ($null -ne $presign.upload.headers) {
        foreach ($property in $presign.upload.headers.PSObject.Properties) {
            # Content-Type ҳамчун сарлавҳаи мазмун меравад, на сарлавҳаи дархост.
            if ($property.Name -ieq "Content-Type") { continue }
            $uploadHeaders[$property.Name] = "$($property.Value)"
        }
    }
    $put = Invoke-Api -Method "PUT" -Url "$($presign.upload.url)" -Headers $uploadHeaders `
        -RawBody $bytes -ContentType "image/png"
    if ($put.status -lt 200 -or $put.status -ge 300) {
        Abort "боркунии тасвир: PUT $(Hide-Query $presign.upload.url) -> HTTP $($put.status)"
    }
    [void](Set-Manage "POST" "/files/complete-upload/" @{ file_id = "$($presign.file.id)" } "complete-upload")
    $script:Created.file = @($script:Created.file) + @("$($presign.file.id)")
    Info "тасвири оммавӣ бор шуд -> $(Hide-Query $presign.upload.url)"
    return "$($presign.file.id)"
}

<#
Танзимоти сайтро ба ҳолати лозимӣ меорад ва snapshot-и барқарорсозӣ мегирад.

Тағйирот ҲАДДИ АҚАЛ аст: subdomain танҳо вақте гузошта мешавад, ки холӣ бошад
(вагарна фикстураи E2E-и ҳамзамон шикаста мешуд), feature-ҳо танҳо онҳое, ки
хомӯшанд. Ҳар тағйир дар snapshot қайд мешавад ва дар тозакунӣ бармегардад.
#>
function Initialize-PublicSite {
    $settings = Get-Manage "/public-site/settings/"

    # Snapshot: ҳамаи майдонҳое, ки метавонем тағйир диҳем.
    $snapshot = @{
        row_version   = $settings.row_version
        status        = "$($settings.status)"
        subdomain     = "$($settings.subdomain)"
        contact_phone = "$($settings.contact_phone)"
        contact_email = "$($settings.contact_email)"
        # `logo` дар ҷавоб объект аст (ё `null`); барои PATCH танҳо id лозим.
        logo_id       = if ($null -ne $settings.logo) { "$($settings.logo.id)" } else { "" }
        features      = @{}
    }
    foreach ($feature in $RequiredFeatures) {
        $snapshot.features[$feature] = [bool]$settings.$feature
    }
    $script:SiteSnapshot = $snapshot
    Info "snapshot-и танзимот: status=$($snapshot.status) subdomain=«$($snapshot.subdomain)» feature-ҳои фаъол=$((($snapshot.features.GetEnumerator() | Where-Object { $_.Value }) | Measure-Object).Count)/$($RequiredFeatures.Count)"

    $patch = @{}
    if (-not $settings.subdomain) {
        # `demo` дар RESERVED_SUBDOMAINS-и backend аст — маркер бехатар аст.
        $patch["subdomain"] = "smoke4-$($MarkerSlug.Split('-')[-1])"
    }
    foreach ($feature in $RequiredFeatures) {
        if (-not $settings.$feature) { $patch[$feature] = $true }
    }

    # *** ЧАРО ИН ҶО ТАМОС ВА ЛОГО ***
    #
    # `_publish_blockers` (apps/public_site/services.py) талаб мекунад, ки сайт
    # ҳатман логотип (аз худи сайт ё аз ширкат) ва ақаллан ЯК роҳи тамос дошта
    # бошад. Дар пойгоҳи додаҳои КОРӢ ин майдонҳо одатан аллакай пур ҳастанд,
    # бинобар ин скрипт солҳо бе ин блок мегузашт — ва маҳз ҳамин ӯро ба
    # ҳолати МАВҶУДА вобаста мекард. Дар stack-и ТОЗА (job-и `production-smoke`
    # дар CI) сайт `draft` бо майдонҳои холӣ аст ва publish 422 медод:
    #   business_rule_violation missing=["logo_required","contact_required"]
    # Скрипти smoke бояд ҳолати лозимиро ХУДАШ созад, на онро фарз кунад.
    if (-not "$($settings.contact_phone)".Trim() -and -not "$($settings.contact_email)".Trim()) {
        $patch["contact_email"] = "smoke4-$MarkerSlug@example.invalid"
    }
    $hasSiteLogo = $null -ne $settings.logo
    $hasCompanyLogo = $null -ne $settings.company -and $null -ne $settings.company.logo
    if (-not $hasSiteLogo -and -not $hasCompanyLogo) {
        # Ҳамон роҳи боркунии тасвир, ки фикстура истифода мебарад; файл ба
        # `Created.file` меафтад ва дар тозакунӣ нест карда мешавад.
        $patch["logo"] = New-PublicImage "smoke4-logo-$MarkerSlug.png"
        Info "логотипи сайт гузошта шуд (блокери publish: logo_required)"
    }
    if ($patch.Count -gt 0) {
        $patch["expected_version"] = $settings.row_version
        $changed = @($patch.Keys | Where-Object { $_ -ne "expected_version" } | Sort-Object)
        $settings = Set-Manage "PATCH" "/public-site/settings/" $patch "PATCH танзимоти сайт"
        Info "танзимот навсозӣ шуд: $($changed -join ', ')"
    }

    if ("$($settings.status)" -ne "published") {
        $settings = Set-Manage "POST" "/public-site/settings/publish/" `
            @{ expected_version = $settings.row_version } "publish-и сайт"
        $script:Owned.site = $true
    }
    if ("$($settings.status)" -ne "published") {
        Abort "сайт нашр нашуд: status=$($settings.status)"
    }

    $script:PublicHost = "$($settings.subdomain).$HostSuffix"
    $script:Locale = "$($settings.default_locale)"
    if (-not $script:Locale) { $script:Locale = "tg" }
    return $settings
}

<# Саҳифаи асосии landing нашршуда — homepage-и оммавӣ бе он холӣ мебуд. #>
function Initialize-Homepage {
    $page = Get-Manage "/public-site/homepage/"
    if ("$($page.status)" -eq "published") { return }

    # *** ЧАРО ИН ҶО БАХШ СОХТА МЕШАВАД ***
    #
    # `landing_services` барои publish ақаллан ЯК бахши ФАЪОЛ талаб мекунад
    # (`enabled_section_required`). Дар пойгоҳи КОРӢ homepage одатан аллакай
    # бахш дорад, бинобар ин скрипт бе ин блок мегузашт — ва маҳз ҳамин ӯро ба
    # ҳолати МАВҶУДА вобаста мекард. Дар stack-и ТОЗА (`production-smoke` дар
    # CI) `seed_foundation --demo` саҳифаро БЕ ягон бахш месозад ва publish
    # 422 медиҳад. Скрипт бояд ҳолати лозимиро ХУДАШ созад, на фарз кунад.
    #
    # `hero_or_title_required` бо худи `title`-и саҳифа қонеъ мешавад (seed
    # номи ширкатро мегузорад), бинобар ин навъи бахш аҳамияти ҳалкунанда
    # надорад; `hero` интихоб мешавад, зеро `single_hero_required` танҳо
    # БЕШТАР аз якро манъ мекунад.
    $sections = Get-Manage "/public-site/homepage/sections/"
    $rows = @($sections.results)
    $enabled = @($rows | Where-Object { $_.is_enabled })
    if ($enabled.Count -eq 0) {
        $disabled = @($rows | Where-Object { -not $_.is_enabled }) | Select-Object -First 1
        if ($null -ne $disabled) {
            [void](Set-Manage "PATCH" "/public-site/homepage/sections/$($disabled.id)/" `
                    @{ is_enabled = $true; expected_version = $disabled.row_version } `
                    "фаъол кардани бахши homepage")
            $script:Owned.homepageSection = "$($disabled.id)"
            $script:Owned.homepageSectionWasEnabled = $false
            Info "бахши мавҷудаи homepage фаъол карда шуд ($($disabled.section_type))"
        } else {
            # Тарҷума ҲАТМИСТ: `translation_required:<type>` барои ҳар бахши
            # фаъол ва `hero_title_required` махсус барои `hero` талаб карда
            # мешаванд, бинобар ин ҳар се локал бо сарлавҳаи маънодор пур
            # мешавад (локали пешфарзи tenant метавонад ҳар кадоме бошад).
            $translations = @()
            foreach ($locale in $Locales) {
                $translations += @{
                    locale = $locale
                    title  = Get-LocaleText $locale `
                        "Хуш омадед" "Добро пожаловать" "Welcome"
                }
            }
            $created = Set-Manage "POST" "/public-site/homepage/sections/" @{
                section_type = "hero"
                is_enabled   = $true
                translations = $translations
            } "сохтани бахши hero-и homepage"
            $script:Created.homepageSection = @($script:Created.homepageSection) + @("$($created.id)")
            Info "бахши hero-и homepage сохта шуд (блокери publish: enabled_section_required)"
        }
        # `row_version`-и саҳифа пас аз тағйири бахш кӯҳна шуда метавонад.
        $page = Get-Manage "/public-site/homepage/"
    }

    [void](Set-Manage "POST" "/public-site/homepage/publish/" `
            @{ expected_version = $page.row_version } "publish-и homepage")
    $script:Owned.homepage = $true
}

<# Лоиҳаи фаъол нашршуда (идемпотент; ownership қайд мешавад). #>
function Initialize-Project {
    $projects = Get-Manage "/projects/?page_size=100"
    $project = @($projects.results) | Where-Object { "$($_.status)" -eq "active" -and $_.is_active } | Select-Object -First 1
    if ($null -eq $project) { Abort "лоиҳаи фаъол ёфт нашуд — seed_property_inventory иҷро шудааст?" }

    $endpoint = "/projects/$($project.id)/public-profile/"
    $pubProfile = Get-Manage $endpoint
    if ("$($pubProfile.publication_status)" -eq "published" -and $pubProfile.is_public) {
        $script:Fixture.projectId = "$($project.id)"
        $script:Fixture.projectSlug = "$($pubProfile.public_slug)"
        Info "лоиҳа аллакай нашр шудааст: $($pubProfile.public_slug) (даст расонида намешавад)"
        return
    }
    $translations = @()
    foreach ($locale in $Locales) {
        $translations += @{
            locale            = $locale
            title             = (Get-LocaleText $locale "Лоиҳаи smoke" "Проект smoke" "Smoke project")
            short_description = (Get-LocaleText $locale "Тавсифи кӯтоҳ" "Краткое описание" "Short description")
            full_description  = (Get-LocaleText $locale "Тавсифи пурра" "Полное описание" "Full description")
            location_label    = "Dushanbe"
            status_label      = (Get-LocaleText $locale "Фаъол" "Активен" "Active")
            seo_title         = ""
            seo_description   = ""
            image_alt         = ""
        }
    }
    $slug = if ($pubProfile.public_slug) { "$($pubProfile.public_slug)" } else { $MarkerSlug }
    $pubProfile = Set-Manage "PATCH" $endpoint @{
        expected_version = $pubProfile.row_version
        public_slug      = $slug
        translations     = $translations
    } "PATCH профили лоиҳа"
    $pubProfile = Set-Manage "POST" "${endpoint}publish/" `
        @{ expected_version = $pubProfile.row_version } "publish-и лоиҳа"
    $script:Owned.project = "$($project.id)"
    $script:Fixture.projectId = "$($project.id)"
    $script:Fixture.projectSlug = "$($pubProfile.public_slug)"
}

<# Бино + ошёнаи нашршуда дар лоиҳаи фикстура (идемпотент). #>
function Initialize-Building([string]$ImageId) {
    $buildings = Get-Manage "/buildings/?project=$($script:Fixture.projectId)&page_size=100"
    $building = @($buildings.results) | Where-Object { $_.is_active } | Select-Object -First 1
    if ($null -eq $building) { Abort "бинои фаъол дар лоиҳа ёфт нашуд" }
    $script:Fixture.buildingId = "$($building.id)"

    $floors = Get-Manage "/floors/?building=$($building.id)&page_size=100"
    $floor = @($floors.results) | Where-Object { $_.is_active } | Select-Object -First 1
    if ($null -eq $floor) { Abort "ошёнаи фаъол дар бино ёфт нашуд" }
    $script:Fixture.floorId = "$($floor.id)"

    $endpoint = "/buildings/$($building.id)/public-profile/"
    $pubProfile = Get-Manage $endpoint
    $alreadyPublished = ("$($pubProfile.publication_status)" -eq "published" -and $pubProfile.is_public)

    if (-not $alreadyPublished) {
        $translations = @()
        foreach ($locale in $Locales) {
            $translations += @{
                locale            = $locale
                title             = (Get-LocaleText $locale "Бинои smoke" "Дом smoke" "Smoke building")
                short_description = (Get-LocaleText $locale "Тавсифи кӯтоҳ" "Краткое описание" "Short description")
                full_description  = (Get-LocaleText $locale "Тавсифи пурра" "Полное описание" "Full description")
                public_location   = "Dushanbe"
                stage_label       = (Get-LocaleText $locale "Сохтор" "Каркас" "Structure")
                status_label      = (Get-LocaleText $locale "Дар сохтмон" "Строится" "Under construction")
                cta_label         = (Get-LocaleText $locale "Тамос" "Связаться" "Contact")
                seo_title         = ""
                seo_description   = ""
                image_alt         = (Get-LocaleText $locale "Бинои smoke" "Дом smoke" "Smoke building")
            }
        }
        $floorRows = @()
        $index = 0
        foreach ($row in @($pubProfile.floors)) {
            $floorTranslations = @()
            foreach ($locale in $Locales) {
                $floorTranslations += @{
                    locale          = $locale
                    public_label    = (Get-LocaleText $locale "Ошёнаи $($row.number)" "Этаж $($row.number)" "Floor $($row.number)")
                    plan_alt        = ""
                    seo_title       = ""
                    seo_description = ""
                }
            }
            $identifier = if ($row.public_identifier) { "$($row.public_identifier)" } else { "floor-$($row.number)" }
            $floorRows += @{
                floor             = "$($row.floor)"
                expected_version  = $row.row_version
                public_identifier = $identifier
                is_visible        = $true
                display_order     = $index
                show_unit_numbers = $true
                show_prices       = $true
                show_statuses     = $true
                show_areas        = $true
                translations      = $floorTranslations
            }
            $index++
        }
        $pubProfile = Set-Manage "PATCH" $endpoint @{
            expected_version = $pubProfile.row_version
            public_slug      = $(if ($pubProfile.public_slug) { "$($pubProfile.public_slug)" } else { "b-$MarkerSlug" })
            cover_image      = $ImageId
            hero_image       = $ImageId
            show_floors      = $true
            show_prices      = $true
            translations     = $translations
            floors           = $floorRows
        } "PATCH профили бино"
        $pubProfile = Set-Manage "POST" "${endpoint}publish/" `
            @{ expected_version = $pubProfile.row_version } "publish-и бино"
        $script:Owned.building = "$($building.id)"
    }

    $script:Fixture.buildingSlug = "$($pubProfile.public_slug)"

    # Ошёнаҳо алоҳида нашр мешаванд (қарордоди §5: ошёнаи нанашр -> квартира
    # нашр намешавад).
    $pubProfile = Get-Manage $endpoint
    foreach ($row in @($pubProfile.floors)) {
        if ("$($row.floor)" -ne $script:Fixture.floorId) { continue }
        if ("$($row.publication_status)" -eq "published" -and $row.is_visible) {
            $script:Fixture.floorIdent = "$($row.public_identifier)"
            return
        }
        [void](Set-Manage "POST" "/floors/$($row.floor)/public-profile/publish/" `
                @{ expected_version = $row.row_version } "publish-и ошёна")
        $script:Owned.floor = "$($row.floor)"
    }
    $pubProfile = Get-Manage $endpoint
    foreach ($row in @($pubProfile.floors)) {
        if ("$($row.floor)" -eq $script:Fixture.floorId) {
            if ("$($row.publication_status)" -ne "published") {
                Abort "ошёна нашр нашуд: $($row.publication_status)"
            }
            $script:Fixture.floorIdent = "$($row.public_identifier)"
        }
    }
}

<# Квартираи маркердор: сохтан -> профил -> нашр. #>
function Initialize-Unit([string]$ImageId) {
    $unit = Set-Manage "POST" "/units/" @{
        project      = $script:Fixture.projectId
        building     = $script:Fixture.buildingId
        floor        = $script:Fixture.floorId
        number       = $RunMarker
        rooms        = 3
        bedrooms     = 2
        bathrooms    = 1
        total_area   = "77.00"
        living_area  = "60.00"
        orientation  = "south"
        currency     = "TJS"
        base_price   = "455000.00"
        is_active    = $true
    } "сохтани квартираи smoke"
    $script:Created.unit = @($script:Created.unit) + @("$($unit.id)")
    $script:Fixture.unitId = "$($unit.id)"
    $script:Fixture.unitNumber = $RunMarker

    # Объекти нав дар ҳолати `draft` таваллуд мешавад, ва `draft` дар қарордоди
    # §5 ҳолати ХОРИҶШУДА аст (`unit_not_publishable`). Гузариш ҳатман аз рӯи
    # матритсаи ВОҚЕИИ ҳолатҳо меравад — ҳеҷ навиштани мустақим ба база.
    if ("$($unit.status)" -ne "available") {
        $unit = Set-Manage "POST" "/units/$($unit.id)/change-status/" @{
            to_status        = "available"
            expected_version = $unit.row_version
            reason           = "phase4 smoke $RunMarker"
        } "гузариши ҳолати квартира -> available"
    }

    $endpoint = "/units/$($unit.id)/public/"
    $pubProfile = Get-Manage $endpoint
    $translations = @()
    foreach ($locale in $Locales) {
        $translations += @{
            locale            = $locale
            public_title      = "Smoke $RunMarker"
            short_description = (Get-LocaleText $locale "Квартираи smoke" "Квартира smoke" "Smoke apartment")
        }
    }
    $pubProfile = Set-Manage "PATCH" $endpoint @{
        expected_version   = $pubProfile.row_version
        public_slug        = $MarkerSlug
        public_title       = "Smoke $RunMarker"
        is_featured        = $false
        display_order      = 0
        cover_image        = $ImageId
        show_unit_number   = $true
        show_price         = $true
        show_price_per_m2  = $true
        show_status        = $true
        show_area          = $true
        show_floor         = $true
        show_project       = $true
        show_building      = $true
        show_features      = $true
        translations       = $translations
    } "PATCH профили квартира"

    if ($pubProfile.publish_blockers -and @($pubProfile.publish_blockers).Count -gt 0) {
        Abort "квартира нашр намешавад: $(@($pubProfile.publish_blockers) -join ', ')"
    }
    $pubProfile = Set-Manage "POST" "${endpoint}publish/" `
        @{ expected_version = $pubProfile.row_version } "publish-и квартира"
    $script:Fixture.unitSlug = "$($pubProfile.public_slug)"
}

<# Саҳифаи мазмун (хабар) бо маркер: сохтан -> нашр. #>
function Initialize-ContentPage {
    $translations = @()
    foreach ($locale in $Locales) {
        $translations += @{
            locale    = $locale
            title     = "Smoke $RunMarker $locale"
            summary   = (Get-LocaleText $locale "Хулоса" "Кратко" "Summary")
            body_html = "<p>$RunMarker</p>"
        }
    }
    $page = Set-Manage "POST" "/public-site/content/pages/" @{
        content_type = "news"
        slug         = $MarkerSlug
        translations = $translations
    } "сохтани саҳифаи хабар"
    $script:Created.contentPage = @($script:Created.contentPage) + @("$($page.id)")
    $script:Fixture.contentPageId = "$($page.id)"
    [void](Set-Manage "POST" "/public-site/content/pages/$($page.id)/publish/" `
            @{ expected_version = $page.row_version } "publish-и саҳифаи хабар")
}

<# Офиси маркердор: сохтан -> тарҷумаҳо -> координатҳо -> нашр. #>
function Initialize-Office {
    $office = Set-Manage "POST" "/public-site/offices/" @{
        name        = "Smoke $RunMarker"
        office_type = "sales"
        address     = "Dushanbe"
        city        = "Dushanbe"
        country     = "TJ"
        phones      = @("+992900000001")
        emails      = @("office@demo.buildhub.local")
        is_primary  = $false
    } "сохтани офис"
    $script:Created.office = @($script:Created.office) + @("$($office.public_id)")
    $script:Fixture.officeId = "$($office.public_id)"

    $translationMap = @{}
    foreach ($locale in $Locales) {
        $translationMap[$locale] = @{
            title        = "Smoke $RunMarker $locale"
            address_line = "Dushanbe"
        }
    }
    [void](Set-Manage "PUT" "/public-site/offices/$($office.public_id)/translations/" `
            @{ translations = $translationMap } "тарҷумаҳои офис")

    $office = Get-Manage "/public-site/offices/$($office.public_id)/"
    $office = Set-Manage "PATCH" "/public-site/offices/$($office.public_id)/" @{
        expected_version = $office.row_version
        latitude         = "38.560000"
        longitude        = "68.787000"
    } "координатҳои офис"
    if (@($office.publish_blockers).Count -gt 0) {
        Abort "офис нашр намешавад: $(@($office.publish_blockers) -join ', ')"
    }
    [void](Set-Manage "POST" "/public-site/offices/$($office.public_id)/publish/" `
            @{ expected_version = $office.row_version } "publish-и офис")
}

<# Тамоми фикстураро ба ҳолати каноникӣ меорад. #>
function Initialize-SmokeFixture {
    [void](Initialize-PublicSite)
    Initialize-Homepage
    $imageId = New-PublicImage "smoke4-$MarkerSlug.png"
    $script:Fixture.fileId = $imageId
    Initialize-Project
    Initialize-Building $imageId
    Initialize-Unit $imageId
    Initialize-ContentPage
    Initialize-Office
    Info "фикстура: лоиҳа=$($script:Fixture.projectSlug) бино=$($script:Fixture.buildingSlug) ошёна=$($script:Fixture.floorIdent) квартира=$($script:Fixture.unitSlug)"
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
Профили оммавиро аз нашр мебарорад. IDEMPOTENT аз рӯи сохт:

    GET -> 404 = аллакай нест = муваффақ
        -> аллакай нанашр = муваффақ, амал НАМЕРАВАД
        -> вагарна POST unpublish -> 2xx = муваффақ
        -> дар ғайри ин ҳолат GET-и такрорӣ: агар ҳоло тоза бошад — муваффақ.
#>
function Clear-PublicProfile {
    param([string]$Label, [string]$Endpoint)
    $row = Invoke-Manage "GET" $Endpoint
    if ($row.status -eq 404) { Write-CleanupOk "$Label аллакай нест (404)"; return }
    if ($row.status -ne 200) {
        Write-CleanupFail "${Label}: хондан нашуд (HTTP $($row.status) code=$(Get-ErrorCode $row))"
        return
    }
    if ("$($row.json.publication_status)" -ne "published") {
        Write-CleanupOk "$Label аллакай нанашр (ҳолат=$($row.json.publication_status))"
        return
    }
    $act = Invoke-Manage "POST" "${Endpoint}unpublish/" @{ expected_version = $row.json.row_version }
    if ($act.status -ge 200 -and $act.status -lt 300) {
        Write-CleanupOk "$Label аз нашр гирифта шуд"
        return
    }
    $again = Invoke-Manage "GET" $Endpoint
    if ($again.status -eq 404 -or ($again.status -eq 200 -and "$($again.json.publication_status)" -ne "published")) {
        Write-CleanupOk "$Label аз нашр гирифта шуд (амал такрорӣ буд: HTTP $($act.status))"
        return
    }
    Write-CleanupFail "${Label}: unpublish нашуд (HTTP $($act.status) code=$(Get-ErrorCode $act))"
}

<# Объектеро, ки DELETE дорад, пурра нест мекунад (пас аз unpublish). #>
function Remove-SmokeObject {
    param([string]$Label, [string]$Endpoint)
    $row = Invoke-Manage "GET" $Endpoint
    if ($row.status -eq 404) { Write-CleanupOk "$Label аллакай нест (404)"; return }
    if ($row.status -eq 200 -and "$($row.json.status)" -eq "published") {
        [void](Invoke-Manage "POST" "${Endpoint}unpublish/" @{ expected_version = $row.json.row_version })
    } elseif ($row.status -eq 200 -and "$($row.json.publication_status)" -eq "published") {
        [void](Invoke-Manage "POST" "${Endpoint}unpublish/" @{ expected_version = $row.json.row_version })
    }
    $deleted = Invoke-Manage "DELETE" $Endpoint
    if ($deleted.status -in @(200, 202, 204, 404)) {
        Write-CleanupOk "$Label нест карда шуд (HTTP $($deleted.status))"
        return
    }
    Write-CleanupFail "${Label}: DELETE нашуд (HTTP $($deleted.status) code=$(Get-ErrorCode $deleted))"
}

<#
Квартираи smoke: unpublish + archive.

DELETE дар домени объект нест (қоидаи домен, ҳамон тавре ки дар Phase 3) —
«тоза» маънои «аз каталоги оммавӣ берун ва дар бойгонӣ» дорад.
#>
function Clear-SmokeUnit([string]$UnitId) {
    Clear-PublicProfile "квартира $UnitId" "/units/$UnitId/public/"
    $unit = Invoke-Manage "GET" "/units/$UnitId/"
    if ($unit.status -eq 404) { Write-CleanupOk "квартира $UnitId аллакай нест"; return }
    if ($unit.status -ne 200) {
        Write-CleanupFail "квартира ${UnitId}: хондан нашуд (HTTP $($unit.status))"
        return
    }
    if ("$($unit.json.status)" -eq "archived" -or $unit.json.is_active -eq $false) {
        Write-CleanupOk "квартира $UnitId аллакай бойгонӣ шудааст"
        return
    }
    $archived = Invoke-Manage "POST" "/units/$UnitId/archive/" @{ expected_version = $unit.json.row_version }
    if ($archived.status -ge 200 -and $archived.status -lt 300) {
        Write-CleanupOk "квартира $UnitId бойгонӣ шуд"
        return
    }
    # Бойгонӣ метавонад бо қоидаи домен манъ бошад (масалан ҳолати фурӯхта).
    # Дар ин ҳолат кофист, ки объект аз сарҳади ОММАВӢ берун бошад — санҷиши
    # боқимонда маҳз ҳаминро тасдиқ мекунад.
    Write-CleanupOk "квартира ${UnitId}: бойгонӣ имконнопазир (HTTP $($archived.status) code=$(Get-ErrorCode $archived)) — аз каталог берун аст"
}

<# Танзимоти сайтро ба snapshot бармегардонад. #>
function Restore-SiteSettings {
    if ($null -eq $script:SiteSnapshot) {
        Write-CleanupOk "snapshot-и танзимот гирифта нашуда буд — барқарорсозӣ лозим нест"
        return
    }
    $current = Invoke-Manage "GET" "/public-site/settings/"
    if ($current.status -ne 200) {
        Write-CleanupFail "танзимоти сайт хонда нашуд (HTTP $($current.status))"
        return
    }
    $patch = @{}
    foreach ($feature in $RequiredFeatures) {
        $want = [bool]$script:SiteSnapshot.features[$feature]
        if ([bool]$current.json.$feature -ne $want) { $patch[$feature] = $want }
    }
    if ("$($current.json.subdomain)" -ne "$($script:SiteSnapshot.subdomain)") {
        $patch["subdomain"] = "$($script:SiteSnapshot.subdomain)"
    }
    # Тамос ва логотип низ ба ҳолати пешина бармегарданд — вагарна скрипт
    # изи худро дар танзимоти tenant мемонд.
    foreach ($field in @("contact_phone", "contact_email")) {
        if ("$($current.json.$field)" -ne "$($script:SiteSnapshot.$field)") {
            $patch[$field] = "$($script:SiteSnapshot.$field)"
        }
    }
    $currentLogoId = if ($null -ne $current.json.logo) { "$($current.json.logo.id)" } else { "" }
    if ($currentLogoId -ne "$($script:SiteSnapshot.logo_id)") {
        $patch["logo"] = if ("$($script:SiteSnapshot.logo_id)") { "$($script:SiteSnapshot.logo_id)" } else { $null }
    }
    if ($patch.Count -gt 0) {
        $patch["expected_version"] = $current.json.row_version
        $applied = Invoke-Manage "PATCH" "/public-site/settings/" $patch
        if ($applied.status -ne 200) {
            Write-CleanupFail "барқарорсозии танзимот нашуд (HTTP $($applied.status) code=$(Get-ErrorCode $applied))"
            return
        }
        Write-CleanupOk "танзимот барқарор шуд ($($patch.Count - 1) майдон)"
    } else {
        Write-CleanupOk "танзимот аллакай ба snapshot баробар аст"
    }

    if ($script:Owned.site) {
        $fresh = Invoke-Manage "GET" "/public-site/settings/"
        if ($fresh.status -eq 200 -and "$($fresh.json.status)" -eq "published") {
            $undone = Invoke-Manage "POST" "/public-site/settings/unpublish/" `
                @{ expected_version = $fresh.json.row_version }
            if ($undone.status -ge 200 -and $undone.status -lt 300) {
                Write-CleanupOk "сайт ба ҳолати пешинаи нанашр баргардонида шуд"
            } else {
                Write-CleanupFail "unpublish-и сайт нашуд (HTTP $($undone.status))"
            }
        }
    }
}

<#
Санҷиши боқимонда.

ДУ САТҲ санҷида мешавад:
  1. Сарҳади ОММАВӢ — ҳеҷ объекти маркердор дида намешавад (кафолати асосии
     фазаи 4). Агар сайт дар охири тозакунӣ нанашр бошад, ҳамаи endpoint-ҳо
     404 медиҳанд — ин низ «дида намешавад» аст ва ҳамчун тоза қабул мешавад.
  2. API-и MANAGE — саҳифаи мазмун ва офиси маркердор ВОҚЕАН нест шудаанд,
     квартираи маркердор нанашр аст.
#>
function Test-SmokeResidue {
    $residue = @()

    # --- 1. Сарҳади оммавӣ ---------------------------------------------------
    $catalog = Invoke-Public "/apartments/?search=$RunMarker"
    if ($catalog.status -eq 200) {
        foreach ($card in @($catalog.json.results)) {
            $residue += "квартира дар каталоги оммавӣ: slug=$($card.slug)"
        }
    } elseif ($catalog.status -notin @(404)) {
        $residue += "каталоги оммавӣ ҷавоби ғайричашмдошт дод (HTTP $($catalog.status))"
    }

    $news = Invoke-Public "/content/news/"
    if ($news.status -eq 200) {
        foreach ($row in @($news.json.results)) {
            if ("$($row.slug)" -eq $MarkerSlug) {
                $residue += "саҳифаи хабар дар сарҳади оммавӣ: $($row.slug)"
            }
        }
    }

    $offices = Invoke-Public "/offices/"
    if ($offices.status -eq 200) {
        foreach ($row in @($offices.json.results)) {
            if ("$($row.title)" -like "*$RunMarker*") {
                $residue += "офис дар сарҳади оммавӣ: $($row.public_id)"
            }
        }
    }

    # --- 2. API-и manage -----------------------------------------------------
    foreach ($pageId in @($script:Created.contentPage)) {
        $row = Invoke-Manage "GET" "/public-site/content/pages/$pageId/"
        if ($row.status -ne 404) { $residue += "саҳифаи мазмун $pageId нест карда нашуд (HTTP $($row.status))" }
    }
    foreach ($officeId in @($script:Created.office)) {
        $row = Invoke-Manage "GET" "/public-site/offices/$officeId/"
        if ($row.status -ne 404) { $residue += "офис $officeId нест карда нашуд (HTTP $($row.status))" }
    }
    foreach ($unitId in @($script:Created.unit)) {
        $row = Invoke-Manage "GET" "/units/$unitId/public/"
        if ($row.status -eq 200 -and "$($row.json.publication_status)" -eq "published") {
            $residue += "квартира $unitId ҳанӯз нашршуда аст"
        }
    }

    # --- 3. Объектҳое, ки run онҳоро нашр карда буд ---------------------------
    if ($script:Owned.project) {
        $row = Invoke-Manage "GET" "/projects/$($script:Owned.project)/public-profile/"
        if ($row.status -eq 200 -and "$($row.json.publication_status)" -eq "published") {
            $residue += "лоиҳаи $($script:Owned.project) ҳанӯз нашршуда аст"
        }
    }
    if ($script:Owned.building) {
        $row = Invoke-Manage "GET" "/buildings/$($script:Owned.building)/public-profile/"
        if ($row.status -eq 200 -and "$($row.json.publication_status)" -eq "published") {
            $residue += "бинои $($script:Owned.building) ҳанӯз нашршуда аст"
        }
    }
    if ($script:Owned.floor) {
        $row = Invoke-Manage "GET" "/floors/$($script:Owned.floor)/public-profile/"
        if ($row.status -eq 200 -and "$($row.json.publication_status)" -eq "published") {
            $residue += "ошёнаи $($script:Owned.floor) ҳанӯз нашршуда аст"
        }
    }

    return $residue
}

<#
Дар режими -CleanupOnly феҳристи хотиравӣ нест — объектҳо аз рӯи МАРКЕР
ёфта мешаванд. Танҳо саҳифаи мазмун, офис ва квартира чунин ҷустуҷӯ доранд.
#>
function Find-MarkedObjects {
    $pages = Invoke-Manage "GET" "/public-site/content/pages/?page_size=100"
    if ($pages.status -eq 200) {
        foreach ($row in @($pages.json.results)) {
            if ("$($row.slug)" -eq $MarkerSlug) {
                $script:Created.contentPage = @($script:Created.contentPage) + @("$($row.id)")
            }
        }
    }
    $offices = Invoke-Manage "GET" "/public-site/offices/?page_size=100"
    if ($offices.status -eq 200) {
        foreach ($row in @($offices.json.results)) {
            if ("$($row.name)" -like "*$RunMarker*") {
                $script:Created.office = @($script:Created.office) + @("$($row.public_id)")
            }
        }
    }
    $units = Invoke-Manage "GET" "/units/?search=$RunMarker&page_size=100"
    if ($units.status -eq 200) {
        foreach ($row in @($units.json.results)) {
            if ("$($row.number)" -eq $RunMarker) {
                $script:Created.unit = @($script:Created.unit) + @("$($row.id)")
            }
        }
    }
    Info "ҷустуҷӯи маркерӣ: саҳифа=$(@($script:Created.contentPage).Count) офис=$(@($script:Created.office).Count) квартира=$(@($script:Created.unit).Count)"
}

function Invoke-SmokeCleanup {
    Write-Host ""
    Write-Host "ТОЗАКУНӢ (marker=$RunMarker)" -ForegroundColor Cyan

    if ($null -eq $script:H) {
        Write-CleanupFail "session нест — тозакунӣ имконнопазир (login афтод?)"
        return
    }

    foreach ($pageId in @($script:Created.contentPage)) {
        Remove-SmokeObject "саҳифаи мазмун $pageId" "/public-site/content/pages/$pageId/"
    }
    foreach ($officeId in @($script:Created.office)) {
        Remove-SmokeObject "офис $officeId" "/public-site/offices/$officeId/"
    }
    foreach ($unitId in @($script:Created.unit)) {
        Clear-SmokeUnit $unitId
    }
    if ($script:Owned.floor) {
        Clear-PublicProfile "ошёна $($script:Owned.floor)" "/floors/$($script:Owned.floor)/public-profile/"
    }
    if ($script:Owned.building) {
        Clear-PublicProfile "бино $($script:Owned.building)" "/buildings/$($script:Owned.building)/public-profile/"
    }
    if ($script:Owned.project) {
        Clear-PublicProfile "лоиҳа $($script:Owned.project)" "/projects/$($script:Owned.project)/public-profile/"
    }
    # Бахши homepage ПЕШ аз файлҳо тоза мешавад: агар бахш ба тасвир ишора
    # кунад, DELETE-и файл то он вақт манъ мешуд.
    foreach ($sectionId in @($script:Created.homepageSection)) {
        Remove-SmokeObject "бахши homepage $sectionId" "/public-site/homepage/sections/$sectionId/"
    }
    if ($script:Owned.homepageSection -and -not $script:Owned.homepageSectionWasEnabled) {
        $section = Invoke-Manage "GET" "/public-site/homepage/sections/$($script:Owned.homepageSection)/"
        if ($section.status -eq 200) {
            $reverted = Invoke-Manage "PATCH" "/public-site/homepage/sections/$($script:Owned.homepageSection)/" `
                @{ is_enabled = $false; expected_version = $section.json.row_version }
            if ($reverted.status -eq 200) {
                Write-CleanupOk "бахши homepage ба ҳолати ғайрифаъоли пешина баргардонида шуд"
            } else {
                Write-CleanupFail "бахши homepage баргардонида нашуд (HTTP $($reverted.status))"
            }
        }
    }
    foreach ($fileId in @($script:Created.file)) {
        $deleted = Invoke-Manage "DELETE" "/files/$fileId/"
        if ($deleted.status -in @(200, 202, 204, 404)) {
            Write-CleanupOk "файли $fileId нест карда шуд (HTTP $($deleted.status))"
        } else {
            Write-CleanupFail "файли ${fileId}: DELETE нашуд (HTTP $($deleted.status))"
        }
    }
    # Homepage-ро ҳамин run нашр кард -> ҳамин run онро бармегардонад.
    # Пештар `Owned.homepage` гузошта мешуд, вале ҳеҷ ҷо истифода намешуд —
    # скрипт homepage-и tenant-ро нашршуда мемонд.
    if ($script:Owned.homepage) {
        $fresh = Invoke-Manage "GET" "/public-site/homepage/"
        if ($fresh.status -eq 200 -and "$($fresh.json.status)" -eq "published") {
            $undone = Invoke-Manage "POST" "/public-site/homepage/unpublish/" `
                @{ expected_version = $fresh.json.row_version }
            if ($undone.status -ge 200 -and $undone.status -lt 300) {
                Write-CleanupOk "homepage ба ҳолати пешинаи нанашр баргардонида шуд"
            } else {
                Write-CleanupFail "unpublish-и homepage нашуд (HTTP $($undone.status))"
            }
        }
    }
    Restore-SiteSettings

    # Истиснои ҳуҷҷатнокшуда — ниг. эзоҳи сарлавҳа.
    Write-CleanupOk "inquiry/reservation-request: API-и идоракунӣ вуҷуд надорад (қуттии дархостҳо ҳанӯз сохта нашудааст) — ба сарҳади оммавӣ намебароянд, боқимонда ҳисоб намешаванд"

    $left = @(Test-SmokeResidue)
    if ($left.Count -eq 0) {
        Write-Host "      cleanup: 0 объекти маркердор бо маркери $RunMarker монд" -ForegroundColor Green
    } else {
        foreach ($item in $left) { Write-CleanupFail "боқимонда: $item" }
    }
}

<#
Login + select-company. Токен ҲЕҶ ГОҲ чоп намешавад.
#>
function Connect-SmokeSession {
    $auth = Invoke-Api -Method "POST" -Url "$Api/auth/login/" `
        -Body @{ identifier = $Email; password = $Password }
    if ($auth.status -ne 200 -or -not $auth.json.access) {
        throw "SMOKE_ABORT::login: HTTP $($auth.status)"
    }
    $companyId = "$($auth.json.companies[0].id)"
    if (-not $companyId) { throw "SMOKE_ABORT::login: корбар узви ягон ширкат нест" }
    $scoped = Invoke-Api -Method "POST" -Url "$Api/auth/select-company/" `
        -Headers @{ Authorization = "Bearer $($auth.json.access)" } `
        -Body @{ company_id = $companyId }
    if ($scoped.status -ne 200) { throw "SMOKE_ABORT::select-company: HTTP $($scoped.status)" }
    $script:H = @{ Authorization = "Bearer $($scoped.json.access)"; "X-Company-ID" = $companyId }
    $script:CompanyId = $companyId
    return "$($auth.json.companies[0].name)"
}

# =============================================================================
# ХУДСАНҶӢ (-SelfTest) — исботи он, ки тасдиқҳо воқеан МЕГИРАНД
# =============================================================================
#
# Smoke танҳо бар зидди stack-и зинда медавад, бинобар ин «тасдиқи кӯр» —
# шарте, ки ҳеҷ гоҳ FAIL намедиҳад — метавонад солҳо ноаён монад. Маҳз чунин
# ҳолат бо санҷиши bootstrap-и қадами 2 рух дод.
#
# `-SelfTest` ҳеҷ дархости шабака намекунад: он функсияҳои тасдиқро бо
# payload-ҳои СУНЪӢ (ҳам солим, ҳам вайрон) медавонад ва талаб мекунад, ки
# ҳар payload-и вайрон ҳатман FAIL диҳад. Ин фарқи «гейт кор мекунад» ва
# «гейт хомӯш аст»-ро ошкоро мекунад.
if ($SelfTest) {
    Write-Host ""
    Write-Host "BuildHub Phase-4 smoke — ХУДСАНҶИИ тасдиқҳо (бе шабака)" -ForegroundColor Cyan
    Write-Host ""

    $selfBroken = 0
    # Ҳар ҳолат: ном, блоки скрипт ва интизории «бояд FAIL диҳад» ё не.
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

    # --- payload-и каноникии bootstrap (қарордоди §5) ---
    $goodBootstrap = '{"tenant":{"slug":"demo","public_id":"11111111-1111-1111-1111-111111111111"},' +
    '"site":{"name":"Сайти demo","tagline":"","status":"published"},' +
    '"company":{"name":"Demo Company"}}' | ConvertFrom-Json
    $goodId = "11111111-1111-1111-1111-111111111111"

    $selfBroken += Invoke-SelfCase "bootstrap-и солим мегузарад" {
        Test-BootstrapIdentity -Bootstrap $goodBootstrap -ExpectedCompanyName "Demo Company" -ExpectedCompanyId $goodId
    } $false

    # Маҳз ҳамин ҳолат бо шарти кӯҳна ХОМӮШОНА мегузашт, вақте payload калиди
    # `site_name`-ро медошт: `-or "<сатри ғайрихолӣ>"` ҳамеша $true аст.
    $foreignTenant = '{"tenant":{"slug":"other","public_id":"22222222-2222-2222-2222-222222222222"},' +
    '"site":{"name":"Сайти бегона","site_name":"Сайти бегона","status":"published"},' +
    '"company":{"name":"Ширкати БЕГОНА"}}' | ConvertFrom-Json
    $selfBroken += Invoke-SelfCase "tenant-и бегона FAIL медиҳад" {
        Test-BootstrapIdentity -Bootstrap $foreignTenant -ExpectedCompanyName "Demo Company" -ExpectedCompanyId $goodId
    } $true

    $emptySite = '{"tenant":{"slug":"demo","public_id":"11111111-1111-1111-1111-111111111111"},' +
    '"site":{"name":"","tagline":"","status":"draft"},"company":{"name":"Demo Company"}}' | ConvertFrom-Json
    $selfBroken += Invoke-SelfCase "site-и холӣ/нанашр FAIL медиҳад" {
        Test-BootstrapIdentity -Bootstrap $emptySite -ExpectedCompanyName "Demo Company" -ExpectedCompanyId $goodId
    } $true

    $selfBroken += Invoke-SelfCase "bootstrap-и набуда FAIL медиҳад" {
        Test-BootstrapIdentity -Bootstrap $null -ExpectedCompanyName "Demo Company" -ExpectedCompanyId $goodId
    } $true

    # --- payload-ҳои ҷустуҷӯ ---
    $marker = "SMOKE4-260803010203-ab12cd"
    $goodSearch = ('{"count":1,"counts":{"projects":0,"buildings":0,"apartments":1,"content":0},' +
        '"groups":[{"type":"apartments","count":1,"results":[' +
        '{"type":"apartments","public_id":"apt-0001","title":"Smoke ' + $marker + '"}]}]}') | ConvertFrom-Json
    $selfBroken += Invoke-SelfCase "ҷустуҷӯи солим мегузарад" {
        Test-PublicSearchMarker -Search $goodSearch -Marker $marker -ExpectedPublicId "apt-0001"
    } $false

    # Маҳз ин ҳолат бо коди кӯҳна хомӯшона мегузашт: HTTP 200 + натиҷаи ХОЛӢ.
    $emptySearch = '{"count":0,"counts":{"projects":0,"buildings":0,"apartments":0,"content":0},' +
    '"groups":[{"type":"apartments","count":0,"results":[]}]}' | ConvertFrom-Json
    $selfBroken += Invoke-SelfCase "ҷустуҷӯи ХОЛӢ FAIL медиҳад" {
        Test-PublicSearchMarker -Search $emptySearch -Marker $marker -ExpectedPublicId "apt-0001"
    } $true

    $otherSearch = ('{"count":1,"counts":{"projects":0,"buildings":0,"apartments":1,"content":0},' +
        '"groups":[{"type":"apartments","count":1,"results":[' +
        '{"type":"apartments","public_id":"apt-9999","title":"Хонаи бегона"}]}]}') | ConvertFrom-Json
    $selfBroken += Invoke-SelfCase "ҷустуҷӯи объекти ДИГАР FAIL медиҳад" {
        Test-PublicSearchMarker -Search $otherSearch -Marker $marker -ExpectedPublicId "apt-0001"
    } $true

    $noGroup = '{"count":0,"counts":{"projects":0,"buildings":0,"apartments":0,"content":0},"groups":[]}' | ConvertFrom-Json
    $selfBroken += Invoke-SelfCase "набудани гурӯҳи apartments FAIL медиҳад" {
        Test-PublicSearchMarker -Search $noGroup -Marker $marker -ExpectedPublicId "apt-0001"
    } $true

    $selfBroken += Invoke-SelfCase "public_id-и холӣ (қадами 8 ноком) FAIL медиҳад" {
        Test-PublicSearchMarker -Search $goodSearch -Marker $marker -ExpectedPublicId ""
    } $true

    Write-Host ""
    if ($selfBroken -ne 0) {
        Write-Host "PHASE-4 SMOKE SELF-TEST: FAIL ($selfBroken ҳолат нодуруст) — тасдиқҳо кӯранд" -ForegroundColor Red
        exit 1
    }
    Write-Host "PHASE-4 SMOKE SELF-TEST: PASS" -ForegroundColor Green
    exit 0
}

# =============================================================================
# Оғоз
# =============================================================================

Write-Host ""
Write-Host "BuildHub Phase-4 (вебсайти оммавӣ) smoke -> $Base" -ForegroundColor Cyan
Write-Host "RunMarker=$RunMarker" -ForegroundColor Cyan
Write-Host ""

if ($CleanupOnly) {
    # Режими танҳо-тозакунӣ: барои run-и қаблан нимкора монда. ТАНҲО dev/test.
    if ($BaseHost -notin @("localhost", "127.0.0.1")) {
        Write-Host "ОГОҲӢ: -CleanupOnly танҳо барои муҳити dev/test пешбинӣ шудааст (host=$BaseHost)." -ForegroundColor Yellow
    }
    try {
        [void](Connect-SmokeSession)
        Pass "login + select-company (session барои cleanup)"
        $settings = Invoke-Manage "GET" "/public-site/settings/"
        if ($settings.status -eq 200) { $script:PublicHost = "$($settings.json.subdomain).$HostSuffix" }
        Find-MarkedObjects
        Invoke-SmokeCleanup
    } catch {
        $message = "$_"
        if ($message -notlike "SMOKE_ABORT*") { Fail "cleanup-only: $message" }
        $script:CleanupFail = $true
    }
    Write-Host ""
    if ($script:Fail -ne 0 -or $script:CleanupFail) {
        Write-Host "PHASE-4 SMOKE (cleanup-only): FAIL" -ForegroundColor Red
        exit 1
    }
    Write-Host "PHASE-4 SMOKE (cleanup-only): PASS (marker=$RunMarker)" -ForegroundColor Green
    exit 0
}

# Тамоми ҷараён дар try меравад: finally тозакуниро ҲАМЕША иҷро мекунад —
# ҳам дар PASS, ҳам дар Abort, ҳам дар fault injection, ҳам дар хатои
# ғайричашмдошт. Ин аст маънои «транзаксионӣ» барои smoke.
try {

# --- 1. Саломатии стек + воридшавӣ -------------------------------------------
foreach ($path in @("/health/live/", "/health/ready/")) {
    $health = Invoke-Api -Method "GET" -Url "$Api$path"
    if ($health.status -eq 200) { Pass "health $path -> 200" } else { Fail "health $path -> $($health.status)" }
}
$companyName = Connect-SmokeSession
Pass "login + select-company ($companyName)"
Invoke-StepGate 1

# --- 2. Ҳалли tenant ---------------------------------------------------------
# Конвергенсия маҳз ин ҷо меравад: он худаш ҷараёни ВОҚЕИИ нашрро истифода
# мебарад ва ҳамаи қадамҳои минбаъда ба ҳолати каноникӣ такя мекунанд.
Initialize-SmokeFixture
Info "host-и оммавӣ: $($script:PublicHost)"

$bootstrap = Expect-PublicOk "site/bootstrap/ (subdomain)" "/site/bootstrap/"
Test-BootstrapIdentity -Bootstrap $bootstrap -ExpectedCompanyName $companyName `
    -ExpectedCompanyId $script:CompanyId

# Host-и ба ҳеҷ tenant тааллуқ надошта -> 404-и ЯКХЕЛА (ҳеҷ ифшои мавҷудият).
Expect-PublicError -Name "host-и бегона -> 404 tenant_not_found" -Path "/site/bootstrap/" `
    -Status 404 -Codes @("tenant_not_found") -SiteHost "no-such-$($MarkerSlug).$HostSuffix"

# Режими роҳ `/c/<slug>`: сарлавҳаи X-Public-Site-Slug (ТАНҲО frontend-и мо).
$company = Get-Manage "/public-site/settings/"
$pathSlugResult = Invoke-Api -Method "GET" -Url "$PublicApi/site/bootstrap/" `
    -Headers @{ "X-Public-Site-Slug" = "$($company.path_slug)" } -PublicHost $HostSuffix
if ($pathSlugResult.status -eq 200) {
    Pass "ҳалли tenant аз рӯи X-Public-Site-Slug ($($company.path_slug))"
} else {
    Fail "X-Public-Site-Slug -> HTTP $($pathSlugResult.status) code=$(Get-ErrorCode $pathSlugResult)"
}
Invoke-StepGate 2

# --- 3. Саҳифаи асосӣ --------------------------------------------------------
$homepage = Expect-PublicOk "homepage/" "/homepage/"
if ($null -ne $homepage) {
    $sections = @($homepage.sections)
    if ($sections.Count -ge 1) {
        Pass "homepage $($sections.Count) бахши нашршуда дорад"
    } else {
        Fail "homepage ягон бахши нашршуда надорад"
    }
}
$html = Wait-PublicPage "/$($script:Locale)"
if ($html.status -eq 200) { Pass "HTML-и саҳифаи асосӣ /$($script:Locale) -> 200" }
else { Fail "HTML-и саҳифаи асосӣ /$($script:Locale) -> $($html.status)" }
Invoke-StepGate 3

# --- 4. Каталоги лоиҳаҳо -----------------------------------------------------
$projects = Expect-PublicOk "projects/" "/projects/"
if ($null -ne $projects) {
    $found = @($projects.results) | Where-Object { "$($_.slug)" -eq $script:Fixture.projectSlug }
    if (@($found).Count -eq 1) {
        Pass "лоиҳаи фикстура дар каталог аст ($($script:Fixture.projectSlug))"
    } else {
        Fail "лоиҳаи фикстура дар каталог нест: $($script:Fixture.projectSlug)"
    }
}
Invoke-StepGate 4

# --- 5. Тафсилоти лоиҳа ------------------------------------------------------
$projectDetail = Expect-PublicOk "projects/<slug>/" "/projects/$($script:Fixture.projectSlug)/"
if ($null -ne $projectDetail -and "$($projectDetail.slug)" -ne $script:Fixture.projectSlug) {
    Fail "тафсилоти лоиҳа slug-и дигар дод: $($projectDetail.slug)"
}
Expect-PublicError -Name "лоиҳаи вуҷуднадошта -> 404" `
    -Path "/projects/no-such-$MarkerSlug/" -Status 404
Invoke-StepGate 5

# --- 6. Бино -----------------------------------------------------------------
$buildings = Expect-PublicOk "projects/<slug>/buildings/" "/projects/$($script:Fixture.projectSlug)/buildings/"
if ($null -ne $buildings) {
    $row = @($buildings.results) | Where-Object { "$($_.slug)" -eq $script:Fixture.buildingSlug }
    if (@($row).Count -eq 1) { Pass "бинои фикстура дар рӯйхат аст ($($script:Fixture.buildingSlug))" }
    else { Fail "бинои фикстура дар рӯйхат нест: $($script:Fixture.buildingSlug)" }
}
[void](Expect-PublicOk "тафсилоти бино" "/projects/$($script:Fixture.projectSlug)/buildings/$($script:Fixture.buildingSlug)/")
Invoke-StepGate 6

# --- 7. Ошёна ----------------------------------------------------------------
$floors = Expect-PublicOk "ошёнаҳои бино" "/projects/$($script:Fixture.projectSlug)/buildings/$($script:Fixture.buildingSlug)/floors/"
if ($null -ne $floors) {
    $row = @($floors.results) | Where-Object { "$($_.identifier)" -eq $script:Fixture.floorIdent }
    if (@($row).Count -ge 1) { Pass "ошёнаи фикстура дар рӯйхат аст ($($script:Fixture.floorIdent))" }
    else { Fail "ошёнаи фикстура дар рӯйхат нест: $($script:Fixture.floorIdent)" }
}
[void](Expect-PublicOk "тафсилоти ошёна" "/projects/$($script:Fixture.projectSlug)/buildings/$($script:Fixture.buildingSlug)/floors/$($script:Fixture.floorIdent)/")
Invoke-StepGate 7

# --- 8. Каталоги квартираҳо --------------------------------------------------
$catalog = Wait-PublicApi "/apartments/?search=$RunMarker"
if ($null -ne $catalog -and $catalog.status -eq 200) {
    $cards = @($catalog.json.results)
    if ($cards.Count -eq 1 -and "$($cards[0].slug)" -eq $script:Fixture.unitSlug) {
        # `public_id`-и ҳамин корт ба қадами 10 меравад: ҷустуҷӯ бояд АЙНАН
        # ҳамин объектро диҳад, на танҳо «чизе».
        $script:Fixture.unitPublicId = "$($cards[0].public_id)"
        Pass "квартираи маркердор дар каталог аст (search=$RunMarker)"
    } else {
        Fail "ҷустуҷӯи маркер $($cards.Count) сатр дод (интизор 1)"
    }
} else {
    Fail "каталоги квартираҳо -> HTTP $($catalog.status)"
}
$options = Expect-PublicOk "apartments/filter-options/" "/apartments/filter-options/"
if ($null -ne $options -and $options.total -ge 1) {
    Pass "filter-options: total=$($options.total) ҳуҷраҳо=$(@($options.rooms).Count) ҳолатҳо=$(@($options.statuses).Count)"
} else {
    Fail "filter-options холӣ аст"
}
# Филтри ғайримувофиқ бояд маҳз ХОЛӢ диҳад, на ҳамаро — вагарна филтр нодида
# гирифта мешавад ва «филтр кор мекунад» бо «филтр нест» омехта мешуд.
$filtered = Invoke-Public "/apartments/?search=$RunMarker&rooms=1"
if ($filtered.status -eq 200 -and @($filtered.json.results).Count -eq 0) {
    Pass "филтри rooms=1 квартираи 3-ҳуҷраро хориҷ кард (0 сатр)"
} else {
    Fail "филтри rooms=1 натиҷаи ғайричашмдошт дод (HTTP $($filtered.status), сатрҳо=$(@($filtered.json.results).Count))"
}
$badFilter = Invoke-Public "/apartments/?page_size=9999"
if ($badFilter.status -eq 400) {
    Pass "page_size-и ғайриҷоиз -> 400 $(Get-ErrorReason $badFilter)"
} else {
    Fail "page_size-и ғайриҷоиз -> HTTP $($badFilter.status) (интизор 400)"
}
Invoke-StepGate 8

# --- 9. Тафсилоти квартира ---------------------------------------------------
$detail = Expect-PublicOk "apartments/<slug>/" "/apartments/$($script:Fixture.unitSlug)/"
if ($null -ne $detail) {
    if ("$($detail.number)" -eq $script:Fixture.unitNumber) {
        Pass "тафсилот рақами дурустро дод ($($detail.number))"
    } else {
        Fail "тафсилот рақами дигар дод: $($detail.number)"
    }
}
Expect-PublicError -Name "квартираи вуҷуднадошта -> 404" `
    -Path "/apartments/no-such-$MarkerSlug/" -Status 404
Invoke-StepGate 9

# --- 10. Ҷустуҷӯи оммавӣ -----------------------------------------------------
Expect-PublicError -Name "ҷустуҷӯи хеле кӯтоҳ -> 400" -Path "/search/?q=a" `
    -Status 400 -Reasons @("SEARCH_QUERY_TOO_SHORT")
$search = Expect-PublicOk "search/?q=<marker>" "/search/?q=$RunMarker"
Info "натиҷаҳои ҷустуҷӯ: count=$($search.count) квартираҳо=$($search.counts.apartments)"
Test-PublicSearchMarker -Search $search -Marker $RunMarker `
    -ExpectedPublicId $script:Fixture.unitPublicId
Invoke-StepGate 10

# --- 11. Харита ва locations -------------------------------------------------
$locations = Expect-PublicOk "locations/ (feature_map фаъол)" "/locations/"
if ($null -ne $locations) {
    # *** ЧАРО ИН ҶО ТАСДИҚИ ВОҚЕӢ, НА «сохтори ҷавобро дод» ***
    # Пештар ин ҷо танҳо `if ($null -ne $locations) { Pass ... }` буд, ки
    # маънояш ҳамагӣ «HTTP 200» аст. Айнан ҳамон камбудии қадами 10 —
    # endpoint метавонист рӯйхати ХОЛӢ диҳад (маркерҳо гум шаванд, филтри
    # tenant шиканад) ва қадам PASS мемонд. Ҳоло маҳз офиси ҳамин run
    # ҷустуҷӯ мешавад: ҳамон объект дар `/offices/` низ ҳаст, бинобар ин
    # мухолифати ду endpoint-и оммавӣ фавран ошкор мешавад.
    $officeMarker = @($locations.offices) | Where-Object { "$($_.title)" -like "*$RunMarker*" }
    if (@($officeMarker).Count -ge 1) {
        Pass "офиси маркердор дар locations аст (маркерҳо: $(@($locations.offices).Count))"
    } else {
        Fail ("офиси маркердор дар locations нест — офисҳо=$(@($locations.offices).Count), " +
              "counts.offices=$($locations.counts.offices)")
    }
    if ($null -ne $locations.center -and $null -ne $locations.center.lat) {
        Pass "locations маркази харитаро дод"
    } else {
        Fail "locations маркази харита надод (маркери координатдор нест?)"
    }
}
$mapPage = Wait-PublicPage "/$($script:Locale)/map"
if ($mapPage.status -eq 200) { Pass "HTML-и /map -> 200" } else { Fail "HTML-и /map -> $($mapPage.status)" }
Invoke-StepGate 11

# --- 12. Дархости оммавӣ (inquiry) -------------------------------------------
# ЭЗОҲ: телефон ва почта СОХТА ва ба run вобастаанд; онҳо чоп намешаванд.
$inquiryPhone = "+99290" + $RunMarker.Substring(7, 7)
$inquiry = Invoke-Public -Method "POST" -Path "/inquiries/" -Body @{
    full_name          = "Smoke $RunMarker"
    phone              = $inquiryPhone
    email              = "$MarkerSlug@example.invalid"
    message            = "$RunMarker inquiry"
    consent            = $true
    topic              = "general"
    preferred_language = $script:Locale
    source_page        = "/$($script:Locale)/contact"
}
if ($inquiry.status -in @(200, 201, 202) -and "$($inquiry.json.reference)") {
    Pass "inquiry сохта шуд (reference=$($inquiry.json.reference), status=$($inquiry.json.status))"
} elseif ($inquiry.status -eq 429) {
    # Antispam аз рӯи IP 10 дархост дар СОАТ иҷозат медиҳад ва ҳисоб дар Redis
    # аст — на дар база. Дар CI ҳар job stack-и тоза мегирад, вале дар stack-и
    # dev run-ҳои пайдарпай ҳамин сатилро тақсим мекунанд.
    Fail "inquiry -> 429 rate_limited: буҷаи соатии antispam аз рӯи IP сарф шудааст. Интизор шавед (то 1 соат) ё PUBLIC_INQUIRY_IP_LIMIT-ро дар муҳити dev баланд кунед."
} else {
    Fail "inquiry -> HTTP $($inquiry.status) code=$(Get-ErrorCode $inquiry)"
}
# Майдони дом: боти эҳтимолӣ ХОМӮШОНА партофта мешавад — reference=null.
$honeypot = Invoke-Public -Method "POST" -Path "/inquiries/" -Body @{
    full_name       = "Bot $RunMarker"
    phone           = $inquiryPhone
    consent         = $true
    company_website = "http://spam.example"
}
if ($honeypot.status -in @(200, 201, 202) -and -not "$($honeypot.json.reference)") {
    Pass "honeypot: дархост хомӯшона партофта шуд (reference=null)"
} elseif ($honeypot.status -eq 429) {
    # Санҷиши МАНФӢ: мақсад «дархости бот сатр насозад» аст. 429 низ маҳз
    # ҳамин натиҷаро медиҳад (сатр сохта намешавад), бинобар ин он ҳамчун
    # шакли дигари РАД қабул мешавад ва ошкоро қайд мегардад.
    Pass "honeypot: дархост бо 429 rate_limited рад шуд (сатр сохта нашуд)"
} else {
    Fail "honeypot: интизор reference=null, гирифта шуд «$($honeypot.json.reference)» (HTTP $($honeypot.status))"
}
Invoke-StepGate 12

# --- 13. Дархости банд (reservation request) ---------------------------------
$reservation = Invoke-Public -Method "POST" -Path "/reservation-requests/" -Body @{
    full_name              = "Smoke $RunMarker"
    phone                  = "+99291" + $RunMarker.Substring(7, 7)
    message                = "$RunMarker reservation"
    consent                = $true
    apartment              = $script:Fixture.unitSlug
    financing_type         = "cash"
    preferred_contact_time = "morning"
}
if ($reservation.status -in @(200, 201, 202) -and "$($reservation.json.reference)") {
    Pass "дархости банд сохта шуд (reference=$($reservation.json.reference))"
} elseif ($reservation.status -eq 429) {
    Fail "дархости банд -> 429 rate_limited: буҷаи соатии antispam аз рӯи IP сарф шудааст (ниг. эзоҳи қадами 12)."
} else {
    Fail "дархости банд -> HTTP $($reservation.status) code=$(Get-ErrorCode $reservation)"
}
# Квартираи вуҷуднадошта набояд қабул шавад — вагарна форма ба объекти
# ширкати бегона истинод сохта метавонист.
$badReservation = Invoke-Public -Method "POST" -Path "/reservation-requests/" -Body @{
    full_name = "Smoke $RunMarker"
    phone     = "+99292" + $RunMarker.Substring(7, 7)
    consent   = $true
    apartment = "no-such-$MarkerSlug"
}
if ($badReservation.status -in @(400, 404)) {
    Pass "дархости банд ба slug-и вуҷуднадошта рад шуд (HTTP $($badReservation.status), code=$(Get-ErrorCode $badReservation))"
} elseif ($badReservation.status -eq 429) {
    # Ҳамон мулоҳиза, ки дар honeypot: ин санҷиши МАНФӢ аст ва 429 низ рад аст.
    Pass "дархости банд ба slug-и вуҷуднадошта бо 429 rate_limited рад шуд"
} else {
    Fail "дархости банд ба slug-и вуҷуднадошта -> HTTP $($badReservation.status) (интизор 400/404/429)"
}
Invoke-StepGate 13

# --- 14. Ипотека -------------------------------------------------------------
# ЭЗОҲ: парчами feature-ҳо дар `/site/bootstrap/` мебошад, на дар
# `/site/settings/` — охирин танҳо ном, мавзӯъ, забонҳо, SEO ва branding-ро
# медиҳад (қарордоди 4.1). Ин фарқ ҳангоми навиштани smoke ошкор шуд.
[void](Expect-PublicOk "site/settings/" "/site/settings/")
$bootstrapNow = Expect-PublicOk "site/bootstrap/ (feature-ҳо)" "/site/bootstrap/"
$features = if ($null -ne $bootstrapNow) { $bootstrapNow.features } else { $null }
if ($null -ne $features -and $features.mortgage -eq $true) {
    Pass "feature mortgage дар сарҳади оммавӣ фаъол аст"
} else {
    Fail "feature mortgage дар сарҳади оммавӣ хомӯш аст"
}
$mortgagePage = Wait-PublicPage "/$($script:Locale)/mortgage"
if ($mortgagePage.status -eq 200) { Pass "HTML-и /mortgage -> 200" } else { Fail "HTML-и /mortgage -> $($mortgagePage.status)" }
Invoke-StepGate 14

# --- 15. Интихобшудаҳо (favorites) -------------------------------------------
$favPage = Wait-PublicPage "/$($script:Locale)/favorites"
if ($favPage.status -eq 200) { Pass "HTML-и /favorites -> 200" } else { Fail "HTML-и /favorites -> $($favPage.status)" }
if ($null -ne $features -and $features.favorites -eq $true) {
    Pass "feature favorites дар сарҳади оммавӣ фаъол аст"
} else {
    Fail "feature favorites дар сарҳади оммавӣ хомӯш аст"
}
Invoke-StepGate 15

# --- 16. Муқоиса (compare) ---------------------------------------------------
$comparePage = Wait-PublicPage "/$($script:Locale)/compare"
if ($comparePage.status -eq 200) { Pass "HTML-и /compare -> 200" } else { Fail "HTML-и /compare -> $($comparePage.status)" }
if ($null -ne $features -and $features.compare -eq $true) {
    Pass "feature compare дар сарҳади оммавӣ фаъол аст"
} else {
    Fail "feature compare дар сарҳади оммавӣ хомӯш аст"
}
Invoke-StepGate 16

# --- 17. Блог/хабарҳо --------------------------------------------------------
$newsList = Wait-PublicApi "/content/news/"
if ($null -ne $newsList -and $newsList.status -eq 200) {
    $row = @($newsList.json.results) | Where-Object { "$($_.slug)" -eq $MarkerSlug }
    if (@($row).Count -eq 1) { Pass "хабари маркердор дар рӯйхат аст ($MarkerSlug)" }
    else { Fail "хабари маркердор дар рӯйхат нест ($($newsList.json.count) сатр)" }
} else {
    Fail "content/news/ -> HTTP $($newsList.status)"
}
$newsDetail = Expect-PublicOk "content/news/<slug>/" "/content/news/$MarkerSlug/"
if ($null -ne $newsDetail -and "$($newsDetail.body_html)" -notlike "*$RunMarker*") {
    Fail "тафсилоти хабар матни маркердорро надод"
}
Invoke-StepGate 17

# --- 18. FAQ ----------------------------------------------------------------
$faq = Expect-PublicOk "content/faq/" "/content/faq/"
if ($null -ne $faq -and "$($faq.content_type)" -eq "faq") { Pass "FAQ сохтори ҷавобро дод" }
$faqPage = Wait-PublicPage "/$($script:Locale)/faq"
if ($faqPage.status -eq 200) { Pass "HTML-и /faq -> 200" } else { Fail "HTML-и /faq -> $($faqPage.status)" }
Invoke-StepGate 18

# --- 19. Тамос ---------------------------------------------------------------
if ($null -ne $features -and $features.contact_form -eq $true) {
    Pass "feature contact_form фаъол аст"
} else {
    Fail "feature contact_form хомӯш аст"
}
$contactPage = Wait-PublicPage "/$($script:Locale)/contact"
if ($contactPage.status -eq 200) { Pass "HTML-и /contact -> 200" } else { Fail "HTML-и /contact -> $($contactPage.status)" }
Invoke-StepGate 19

# --- 20. Офисҳо --------------------------------------------------------------
$offices = Expect-PublicOk "offices/" "/offices/"
if ($null -ne $offices) {
    $row = @($offices.results) | Where-Object { "$($_.title)" -like "*$RunMarker*" }
    if (@($row).Count -ge 1) {
        Pass "офиси маркердор дар сарҳади оммавӣ аст"
        if ("$($row[0].map_url)") { Pass "офис map_url дорад (координатҳо нашр шуданд)" }
    } else {
        Fail "офиси маркердор дар сарҳади оммавӣ нест ($($offices.count) сатр)"
    }
}
$officesPage = Wait-PublicPage "/$($script:Locale)/offices"
if ($officesPage.status -eq 200) { Pass "HTML-и /offices -> 200" } else { Fail "HTML-и /offices -> $($officesPage.status)" }
Invoke-StepGate 20

# --- 21. Sitemap -------------------------------------------------------------
$sitemap = Expect-PublicOk "site/sitemap/" "/site/sitemap/"
if ($null -ne $sitemap) {
    $dump = $sitemap | ConvertTo-Json -Depth 12 -Compress
    if ($dump -like "*$($script:Fixture.unitSlug)*") {
        Pass "sitemap квартираи нашршударо дар бар мегирад"
    } else {
        Fail "sitemap квартираи нашршударо надорад ($($script:Fixture.unitSlug))"
    }
}
$sitemapXml = Wait-PublicPage "/sitemap.xml"
if ($sitemapXml.status -eq 200 -and $sitemapXml.body -like "*<urlset*") {
    Pass "/sitemap.xml XML-и валид дод"
} else {
    Fail "/sitemap.xml -> HTTP $($sitemapXml.status)"
}
Invoke-StepGate 21

# --- 22. Robots --------------------------------------------------------------
[void](Expect-PublicOk "site/robots/" "/site/robots/")
$robotsTxt = Wait-PublicPage "/robots.txt"
if ($robotsTxt.status -eq 200 -and $robotsTxt.body -like "*User-agent*") {
    Pass "/robots.txt дархостро дод"
} else {
    Fail "/robots.txt -> HTTP $($robotsTxt.status)"
}
if ($robotsTxt.body -like "*Sitemap*") { Pass "robots.txt ба sitemap ишора мекунад" }
else { Info "robots.txt ишораи sitemap надорад (сайт метавонад noindex бошад)" }
Invoke-StepGate 22

# --- 23. Пешнамоиш -----------------------------------------------------------
# ТОКЕНИ ПЕШНАМОИШ ЧОП НАМЕШАВАД: он дастрасии мазмуни НАНАШРРО медиҳад.
$profileRow = Get-Manage "/units/$($script:Fixture.unitId)/public/"
$preview = Invoke-Manage "POST" "/units/$($script:Fixture.unitId)/public/preview/" @{}
if ($preview.status -in @(200, 201, 202) -and "$($preview.json.token)") {
    Pass "пешнамоиши квартира токен дод (expires_in=$($preview.json.expires_in)s; токен чоп намешавад)"
    if ("$($preview.json.url)") { Info "URL-и пешнамоиш -> $(Hide-Query "$Base$($preview.json.url)")" }
} else {
    Fail "пешнамоиш -> HTTP $($preview.status) code=$(Get-ErrorCode $preview)"
}
# Пешнамоиш набояд ҳолати нашрро тағйир диҳад.
$afterPreview = Get-Manage "/units/$($script:Fixture.unitId)/public/"
if ("$($afterPreview.publication_status)" -eq "$($profileRow.publication_status)") {
    Pass "пешнамоиш ҳолати нашрро тағйир надод ($($afterPreview.publication_status))"
} else {
    Fail "пешнамоиш ҳолати нашрро тағйир дод: $($profileRow.publication_status) -> $($afterPreview.publication_status)"
}
Invoke-StepGate 23

# --- 24. Publish / unpublish -------------------------------------------------
$endpoint = "/units/$($script:Fixture.unitId)/public/"
$before = Get-Manage $endpoint
$unpublished = Set-Manage "POST" "${endpoint}unpublish/" `
    @{ expected_version = $before.row_version } "unpublish-и квартира"
if ("$($unpublished.publication_status)" -eq "unpublished" -and -not $unpublished.is_public) {
    Pass "unpublish: ҳолат -> unpublished"
} else {
    Fail "unpublish: ҳолат $($unpublished.publication_status)"
}
$gone = Invoke-Public "/apartments/?search=$RunMarker"
if ($gone.status -eq 200 -and @($gone.json.results).Count -eq 0) {
    Pass "квартираи аз нашр гирифташуда фавран аз каталог нопадид шуд"
} else {
    Fail "квартира пас аз unpublish ҳанӯз дар каталог аст ($(@($gone.json.results).Count) сатр)"
}
Expect-PublicError -Name "тафсилоти квартираи нанашр -> 404" `
    -Path "/apartments/$($script:Fixture.unitSlug)/" -Status 404

# Ихтилофи версия: expected_version-и кӯҳна бояд 409 диҳад.
$stale = Invoke-Manage "POST" "${endpoint}publish/" @{ expected_version = $before.row_version }
if ($stale.status -eq 409) {
    Pass "publish бо версияи кӯҳна -> 409 $(Get-ErrorReason $stale)"
} else {
    Fail "publish бо версияи кӯҳна -> HTTP $($stale.status) (интизор 409)"
}

$fresh = Get-Manage $endpoint
$republished = Set-Manage "POST" "${endpoint}publish/" `
    @{ expected_version = $fresh.row_version } "republish-и квартира"
if ("$($republished.publication_status)" -eq "published") { Pass "republish: ҳолат -> published" }
else { Fail "republish: ҳолат $($republished.publication_status)" }
$back = Invoke-Public "/apartments/?search=$RunMarker"
if ($back.status -eq 200 -and @($back.json.results).Count -eq 1) {
    Pass "квартира пас аз republish ба каталог баргашт"
} else {
    Fail "квартира пас аз republish дар каталог нест"
}
Invoke-StepGate 24

# --- 25. Изолятсияи tenant ---------------------------------------------------
# 1) Host-и бегона -> 404 (аллакай дар қадами 2), ин ҷо ҷанбаи МАЪЛУМОТ:
#    сарлавҳаи X-Company-ID-и сохта дар сарҳади оммавӣ ҳеҷ маъно надорад.
$spoofed = Invoke-Api -Method "GET" -Url "$PublicApi/apartments/?search=$RunMarker" `
    -Headers @{ "X-Company-ID" = "00000000-0000-4000-8000-000000000000" } -PublicHost $script:PublicHost
$honest = Invoke-Public "/apartments/?search=$RunMarker"
if ($spoofed.status -eq 200 -and $honest.status -eq 200 -and
    @($spoofed.json.results).Count -eq @($honest.json.results).Count) {
    Pass "X-Company-ID-и бегона дар сарҳади оммавӣ натиҷаро тағйир намедиҳад"
} else {
    Fail "изолятсия: X-Company-ID натиҷаро тағйир дод (HTTP $($spoofed.status))"
}
# 2) Slug-и бегона дар сарлавҳаи роҳ -> 404-и якхела.
Expect-PublicError -Name "X-Public-Site-Slug-и бегона -> 404" -Path "/site/bootstrap/" `
    -Status 404 -Codes @("tenant_not_found") -SiteHost $HostSuffix `
    -Headers @{ "X-Public-Site-Slug" = "no-such-$($MarkerSlug.Split('-')[-1])" }
# 3) Slug-и квартираи мо аз host-и бегона дида намешавад.
$crossHost = Invoke-Public -Path "/apartments/$($script:Fixture.unitSlug)/" -SiteHost "no-such-$($MarkerSlug).$HostSuffix"
if ($crossHost.status -eq 404) {
    Pass "slug-и квартира аз host-и бегона -> 404"
} else {
    Fail "изолятсия: квартира аз host-и бегона дастрас шуд (HTTP $($crossHost.status))"
}
Invoke-StepGate 25

# --- 26. Набудани майдонҳои хусусӣ -------------------------------------------
$cards = @((Invoke-Public "/apartments/?search=$RunMarker").json.results)
if ($cards.Count -lt 1) { Abort "корти квартираи маркердор барои санҷиши майдонҳо ёфт нашуд" }
$card = $cards[0]
$leaked = @()
foreach ($key in $ForbiddenPublicKeys) {
    if ($null -ne $card.PSObject.Properties[$key]) { $leaked += $key }
}
if ($leaked.Count -eq 0) {
    Pass "корти каталог ҳеҷ яке аз $($ForbiddenPublicKeys.Count) майдони мамнӯъро надорад"
} else {
    Fail "корти каталог майдонҳои хусусиро ифшо кард: $($leaked -join ', ')"
}
$detailResult = Invoke-Public "/apartments/$($script:Fixture.unitSlug)/"
$detailJson = $detailResult.json
$leakedDetail = @()
foreach ($key in $ForbiddenPublicKeys) {
    if ($null -ne $detailJson.PSObject.Properties[$key]) { $leakedDetail += $key }
}
if ($leakedDetail.Count -eq 0) {
    Pass "тафсилоти квартира ҳеҷ майдони мамнӯъро надорад"
} else {
    Fail "тафсилоти квартира майдонҳои хусусиро ифшо кард: $($leakedDetail -join ', ')"
}
# ID-и ДОХИЛИИ объект (pk-и `Unit`) набояд дар бадани хом бошад — маҳз он
# калиди API-и дохилист. UUID-и ШИРКАТ санҷида НАМЕШАВАД: сарҳади оммавӣ онро
# қасдан ҳамчун `tenant.public_id` медиҳад ва он дар роҳи медиаи оммавӣ низ
# ҳаст — ин қарордоди эълоншуда аст, на ихроҷ.
if ($detailResult.body -notlike "*$($script:Fixture.unitId)*") {
    Pass "бадани оммавӣ pk-и дохилии объектро дар бар намегирад"
} else {
    Fail "бадани оммавӣ pk-и дохилии объектро ифшо кард"
}
# Нархи ДОХИЛИИ базавӣ низ набояд ҳамчун майдони алоҳида барояд.
if ($null -eq $detailJson.PSObject.Properties["base_price"]) {
    Pass "нархи базавии дохилӣ (base_price) дар сарҳади оммавӣ нест"
} else {
    Fail "base_price ба сарҳади оммавӣ баромад"
}
Invoke-StepGate 26

# --- 27. Медиа ---------------------------------------------------------------
$imageRef = "$($card.image)"
# Сарҳади оммавӣ метавонад ҳам URL-и МУТЛАҚ ва ҳам роҳи НИСБӢ диҳад (вобаста
# ба `S3_PUBLIC_ENDPOINT_URL`). Ҳарду ҳолат бояд кор кунад — вагарна санҷиш
# аз танзимоти муҳит вобаста мешуд, на аз рафтори маҳсулот.
$imageUrl = if ($imageRef -like "http*") { $imageRef } elseif ($imageRef) { "$Base$imageRef" } else { "" }
if (-not $imageUrl) {
    Fail "корти каталог тасвир надорад"
} else {
    $media = Invoke-Api -Method "GET" -Url $imageUrl -PublicHost $script:PublicHost
    if ($media.status -eq 200) {
        Pass "медиаи корт дастрас аст -> $(Hide-Query $imageUrl)"
    } else {
        Fail "медиаи корт -> HTTP $($media.status) ($(Hide-Query $imageUrl)) $($media.body)"
    }
    # Файли оммавӣ бояд бе сессия дастрас бошад, вале URL-и он имзо дорад —
    # маҳз барои ҳамин он ҳеҷ гоҳ пурра чоп намешавад.
    if ($imageUrl -like "*Signature=*" -or $imageUrl -like "*X-Amz-Signature*") {
        Pass "URL-и медиа имзошуда аст (дар лог пинҳон мешавад)"
    } else {
        Info "URL-и медиа имзо надорад (bucket-и оммавӣ)"
    }
}
Invoke-StepGate 27

# --- 28. Invalidation-и cache ------------------------------------------------
$first = Invoke-Public "/apartments/?search=$RunMarker"
if (-not $first.etag) { Fail "каталог ETag намедиҳад" } else { Pass "каталог ETag медиҳад" }
if ($first.cacheControl -like "*max-age*") {
    Pass "каталог Cache-Control дорад ($($first.cacheControl))"
} else {
    Fail "каталог Cache-Control надорад"
}
# If-None-Match -> 304 (бе бадан).
$conditional = Invoke-Public -Path "/apartments/?search=$RunMarker" -Headers @{ "If-None-Match" = $first.etag }
if ($conditional.status -eq 304) {
    Pass "If-None-Match -> 304 (cache-и муштарӣ кор мекунад)"
} else {
    Fail "If-None-Match -> HTTP $($conditional.status) (интизор 304)"
}
# Пас аз unpublish ETag бояд ФАВРАН иваз шавад — на пас аз max-age.
$endpoint = "/units/$($script:Fixture.unitId)/public/"
$row = Get-Manage $endpoint
[void](Set-Manage "POST" "${endpoint}unpublish/" @{ expected_version = $row.row_version } "unpublish барои санҷиши cache")
$afterInvalidate = Invoke-Public "/apartments/?search=$RunMarker"
if ($afterInvalidate.etag -and $afterInvalidate.etag -ne $first.etag) {
    Pass "publish -> cache фавран invalidate шуд (ETag иваз шуд)"
} else {
    Fail "ETag пас аз unpublish иваз нашуд — cache invalidate намешавад"
}
$row = Get-Manage $endpoint
[void](Set-Manage "POST" "${endpoint}publish/" @{ expected_version = $row.row_version } "republish пас аз санҷиши cache")
Invoke-StepGate 28

# --- 29. Ҳадди суръат --------------------------------------------------------
if ($SkipRateLimit) {
    Info "қадами ҳадди суръат бо -SkipRateLimit гузаронида шуд"
} else {
    # Scope-и `public_search` = 120/min аз рӯи IP. Тирезаи он ЯК ДАҚИҚА аст,
    # бинобар ин пас аз санҷиш худаш барқарор мешавад — маҳз барои ҳамин ин
    # scope интихоб шудааст, на `public_inquiry` (тирезаи он як СОАТ аст ва
    # run-и такрориро дар ҳамон соат мешикаст).
    $limited = $false
    $sent = 0
    for ($i = 1; $i -le 200; $i++) {
        $probe = Invoke-Public "/search/?q=$MarkerSlug$i"
        $sent++
        if ($probe.status -eq 429) {
            $limited = $true
            if ((Get-ErrorCode $probe) -eq "rate_limited") {
                Pass "ҳадди суръат пас аз $sent дархост -> 429 rate_limited"
            } else {
                Pass "ҳадди суръат пас аз $sent дархост -> 429 (code=$(Get-ErrorCode $probe))"
            }
            break
        }
        if ($probe.status -ne 200) {
            Fail "ҷустуҷӯ дар давоми санҷиши ҳад -> HTTP $($probe.status)"
            break
        }
    }
    if (-not $limited) { Fail "пас аз $sent дархост ҳадди суръат ба кор наомад" }

    # *** ЧАРО ИН ҶО X-Forwarded-For САНҶИДА МЕШАВАД ***
    # Ҳадди суръат аз рӯи IP кор мекунад, ва IP-и клиент дар паси nginx аз
    # `X-Forwarded-For` гирифта мешавад. nginx ин сарлавҳаро ИЛОВА мекунад
    # (`$proxy_add_x_forwarded_for`), яъне қимати аввали он аз ҷониби клиент
    # фиристода мешавад. Агар backend маҳз он қиматро гирад, ҳар бот бо як
    # сарлавҳаи оддӣ сатили нав мегирад ва ҳадди суръат бемаъно мешавад.
    # Дархости зерин ПАС АЗ 429 меравад: агар он 200 диҳад, сатил иваз шудааст.
    if ($limited) {
        $spoofIp = Invoke-Api -Method "GET" -Url "$PublicApi/search/?q=${MarkerSlug}xff" `
            -Headers @{ "X-Forwarded-For" = "203.0.113.$((Get-Random -Minimum 2 -Maximum 250))" } `
            -PublicHost $script:PublicHost
        if ($spoofIp.status -eq 429) {
            Pass "X-Forwarded-For-и ҷаълӣ сатили ҳадди суръатро иваз намекунад"
        } else {
            Fail "ҳадди суръат бо сарлавҳаи X-Forwarded-For гурехта мешавад (HTTP $($spoofIp.status)) — калиди сатил бояд аз охири XFF ё аз X-Real-IP гирифта шавад"
        }
    }

    # Интизори ҲОЛАТ: тиреза баста мешавад ва ҷустуҷӯ дубора кор мекунад.
    # Бе ин run-и такрорӣ метавонист дар қадами 10 афтад.
    $deadline = (Get-Date).AddSeconds(90)
    $recovered = $false
    while ((Get-Date) -lt $deadline) {
        Start-Sleep -Seconds 5
        if ((Invoke-Public "/search/?q=$MarkerSlug").status -eq 200) { $recovered = $true; break }
    }
    if ($recovered) { Pass "ҳадди суръат пас аз тиреза барқарор шуд" }
    else { Fail "ҳадди суръат дар 90 сония барқарор нашуд" }
}
Invoke-StepGate 29

# --- 30. Омодагии тозакунӣ ---------------------------------------------------
# Пеш аз тозакунӣ ошкоро тасдиқ мешавад, ки ҲАМАИ объектҳои run бо маркер
# ёфта мешаванд — вагарна тозакунӣ метавонист хомӯшона чизе гузарад.
$readiness = @()
if (@($script:Created.contentPage).Count -lt 1) { $readiness += "саҳифаи мазмун сабт нашудааст" }
if (@($script:Created.office).Count -lt 1) { $readiness += "офис сабт нашудааст" }
if (@($script:Created.unit).Count -lt 1) { $readiness += "квартира сабт нашудааст" }
if (@($script:Created.file).Count -lt 1) { $readiness += "файл сабт нашудааст" }
if ($null -eq $script:SiteSnapshot) { $readiness += "snapshot-и танзимот нест" }
if ($readiness.Count -eq 0) {
    Pass "феҳристи тозакунӣ пур аст: саҳифа=$(@($script:Created.contentPage).Count) офис=$(@($script:Created.office).Count) квартира=$(@($script:Created.unit).Count) файл=$(@($script:Created.file).Count)"
} else {
    Fail "омодагии тозакунӣ: $($readiness -join '; ')"
}
# Ҷустуҷӯи маркерӣ низ бояд ҳамон объектҳоро ёбад (роҳи -CleanupOnly).
$markedUnits = Invoke-Manage "GET" "/units/?search=$RunMarker&page_size=100"
$matchedUnits = @(@($markedUnits.json.results) | Where-Object { "$($_.number)" -eq $RunMarker })
if ($markedUnits.status -eq 200 -and $matchedUnits.Count -ge 1) {
    Pass "ҷустуҷӯи маркерии manage квартираи run-ро меёбад (-CleanupOnly кор мекунад)"
} else {
    Fail "ҷустуҷӯи маркерии manage квартираи run-ро наёфт (HTTP $($markedUnits.status), ҳамагӣ=$(@($markedUnits.json.results).Count), мувофиқ=$($matchedUnits.Count)) — режими -CleanupOnly кор намекунад"
}
Invoke-StepGate 30

} catch {
    # Се синфи хато аз ҳам ҷудо мешаванд, вале ҲАМАИ онҳо exit-ро ғайрисифр
    # мекунанд ва finally тозакуниро мегузаронад:
    #   SMOKE_FAULT — хатои қасдонаи -FailAfterStep (санҷиши худи cleanup);
    #   SMOKE_ABORT — Abort, паёмаш аллакай чоп шудааст;
    #   дигар ҳама — хатои воқеан ғайричашмдошт.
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
    Write-Host "PHASE-4 SMOKE: FAIL ($($script:Passed) санҷиш гузашт; cleanup=$(if ($script:CleanupFail) { 'FAIL' } else { 'OK' }); marker=$RunMarker)" -ForegroundColor Red
    exit 1
}
Write-Host "PHASE-4 SMOKE: PASS ($($script:Passed) санҷиш; $TotalSteps қадам; cleanup OK; marker=$RunMarker)" -ForegroundColor Green
exit 0
