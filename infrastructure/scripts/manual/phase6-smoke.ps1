<#
BuildHub — smoke-и Phase 6 (Таъминот + Анбор + Таҷҳизот) бар зидди stack-и ЗИНДА.

Скрипт тамоми сарҳади Phase 6-ро аз login то WebSocket мегузаронад:

    саломатӣ -> login (owner) -> select-company -> me
      -> session-и дуюм (approver) — тасдиқҳо ҳамеша аз корбари ДУЮМ
      -> фикстура: лоиҳа + воҳид + мавод -> анборҳо + ҷойгирҳо
      -> таъминкунанда (create + submit-for-review + approve бо корбари дуюм)
      -> ҳуҷҷати private-и таъминкунанда (presign + PUT + complete + download-url)
      -> сиёсати тасдиқи PR (тирезаи танг — ба дигар ҳуҷҷатҳо дахл намекунад)
      -> PR (create + submit -> in_review) -> SoD: худ-тасдиқ 422 -> approve бо дуюм
      -> RFQ (create + issue) -> нархнома (create + record-response) -> comparison
      -> award -> PO draft + PR fully_sourced -> close
      -> PO (submit -> approve бо дуюм -> issue) -> интиқоли таъминкунанда
      -> GRN (create + receive + inspect 90/6/4 + post) -> PO partially_delivered
      -> StockItem (90) -> банд 20 -> додани мавод 30 -> истеъмол 25 -> баргардонӣ 5
      -> WebSocket (ticket + пайванд) + transfer 40 -> рӯйдоди realtime
      -> барӯйхатгирӣ (create + start + submit + approve + post, фарқият 0)
      -> таҷҳизот (category + create + assign + usage + return)
      -> хизматрасонӣ (record + schedule + start + complete)
      -> analytics (се домени Phase 6) -> изолятсияи tenant -> маҳдудияти иҷозат
      -> омодагии тозакунӣ

28 қадам. Ҳар қадам як банди §28-и супориши Phase 6-ро мепӯшонад.

*** ТРАНЗАКСИОНӢ ***. Тамоми ҷараён дар try/finally меравад: тозакунӣ
(`Invoke-SmokeCleanup`) ҲАМЕША иҷро мешавад — ҳам дар PASS, ҳам дар FAIL, ҳам
дар хатои ғайричашмдошт. Ҳар объекти РЕШАГӢ маркери ЯГОНАИ run-ро
(`SMOKE6-<timestamp>-<random>`) дар майдони матнии ҶУСТУҶӮШАВАНДА мегирад
(коди лоиҳа/анбор/мавод/воҳид/таҷҳизот, номи ҳуқуқии таъминкунанда, сарлавҳаи
ҳуҷҷат) ва ID-и ҳар объект дар феҳристи хотиравӣ сабт мешавад.

*** МАЪНОИ «ТОЗА» БАРОИ ФАЗАИ 6 ***
Домени Phase 6 ledger-махвар аст: ҳаракатҳои захира, GRN ва ҳуҷҷатҳои гардиш
таърихи молиявианд ва ҲАЗФ намешаванд. Бинобар ин «тоза» ду қисм дорад:

    1. Ҳеҷ объекти РЕШАГИИ маркердор дар ягон рӯйхати ФАЪОЛ намемонад:
       таъминкунанда  -> suspend -> archive (ё block -> archive)
       ҳуҷҷати он     -> DELETE (soft) + файл DELETE (soft)
       мавод          -> archive (status=archived)
       воҳид          -> PATCH is_active=false (DELETE-ро маводи бойгонишуда
                         мебандад — истинод боқӣ мемонад)
       анбор/ҷойгир   -> DELETE (soft; танҳо пас аз сифр шудани захира)
       таҷҳизот/катег.-> DELETE (soft)
       лоиҳа          -> archive (ҳамон phase5)
       сиёсати тасдиқ -> DELETE (soft)
    2. ЗАХИРА ба сифр бармегардад: банди фаъол release, баъд ҳар slot-и
       боқимонда бо ҳаракати РАСМИИ adjustment_out (бо сабаб) пост мешавад —
       ислоҳ бе ҳуҷҷат нест, ҳамон қоидаи ledger.

*** ИСТИСНОҲОИ ҲУҶҶАТНОКШУДА (append-only/ledger) ***
PR/PO/RFQ/нархнома/GRN/ҳаракат/барӯйхатгирӣ/истеъмол/баргардонӣ/сабти
хизматрасонӣ/сабти истифода рақами серверӣ доранд (бе маркер) ва ба ҳолати
ТЕРМИНАЛӢ бурда мешаванд (closed/cancelled/posted/completed/received/awarded);
ҳуҷҷате, ки амали бекоркунӣ надорад (GRN-и draft, PO-и partially_delivered,
нархномаи submitted) ҳамчун сабти таърихи ба решаҳои бойгонишуда вобаста
мемонад — ҳамон рафтори phase5-smoke бо ҳисоботи рӯзона. Онҳо дар санҷиши
боқимондаи МАРКЕРӢ ҳеҷ гоҳ намебароянд.

Пешниёз (stack бархоста ва migration/seed иҷрошуда):
    docker compose up -d
    docker compose exec backend python manage.py migrate --noinput
    docker compose exec backend python manage.py seed_foundation --demo

Истифода:
    powershell -ExecutionPolicy Bypass -File infrastructure/scripts/phase6-smoke.ps1
    powershell ... -File phase6-smoke.ps1 -BaseUrl http://localhost:8081
    powershell ... -File phase6-smoke.ps1 -FailAfterStep 16   # санҷиши cleanup
    powershell ... -File phase6-smoke.ps1 -CleanupOnly -RunMarker SMOKE6-260806120000-ab12cd
    powershell ... -File phase6-smoke.ps1 -SelfTest   # тасдиқҳо кӯр нестанд, бе шабака

Параметрҳо:
    -BaseUrl        сарчашмаи ҲАМАИ URL-ҳо (пешфарз http://localhost:8081 ё .env).
    -FailAfterStep  N — пас аз қадами N хатои ҚАСДОНА: исботи cleanup дар FAIL.
    -CleanupOnly    ҳамроҳи -RunMarker: танҳо тозакунии run-и номбурда (dev/test).
    -SkipWebSocket  қадами WebSocket-ро мегузаронад (transfer мемонад). Дар CI ҲЕҶ ГОҲ.
    -SelfTest       ҲЕҶ дархости шабака: функсияҳои тасдиқ бо payload-ҳои солим
                    ва вайрон — ҳар payload-и вайрон бояд FAIL диҳад.

МАХФИЯТ. Скрипт ҲЕҶ ГОҲ чоп намекунад: токенҳо, ticket-и WebSocket, URL-и
пурраи presigned (имзо дар query аст — `Hide-Query` мебурад), рақами ҳисоби
бонкӣ, driver_name (умуман фиристода намешавад). Маркер махфӣ НЕСТ.

*** ЧАРО HttpClient, НА Invoke-WebRequest ***
Ҳамон сабаби phase4/phase5: `System.Net.Http.HttpClient` дар PS 5.1 ва pwsh 7
якхела кор мекунад ва баданро ҳамчун байт мегирем — UTF-8-ро худамон
рамзкушоӣ мекунем, бе «Ð¢ÐµÑÑ»-и Latin-1.

*** ЧАРО ticket БАРОИ WebSocket, НА token ***
`apps/authentication/channels_auth.py`: query string дар access log-и nginx
сабт мешавад — access JWT дар он ихроҷи токен мебуд. Ticket якдафъаина ва
кӯтоҳумр аст (`POST /notifications/ws-ticket/`).

ФАЙЛ БО UTF-8 BOM нигоҳ дошта мешавад: PowerShell 5.1 бе BOM матни тоҷикиро
вайрон мехонад.
#>
param(
    [string]$BaseUrl = "",
    [int]$Port = 0,
    [string]$Email = "owner@demo.buildhub.local",
    [string]$Password = "DemoOwner!2026",
    [string]$ApproverEmail = "approver@demo.buildhub.local",
    [string]$ApproverPassword = "DemoApprover!2026",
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

$TotalSteps = 28
if ($FailAfterStep -lt 0 -or $FailAfterStep -gt $TotalSteps) {
    Write-Host "ХАТО: -FailAfterStep бояд дар 1..$TotalSteps бошад ($TotalSteps қадам мавҷуд аст)." -ForegroundColor Red
    exit 2
}

# --- маркери run -------------------------------------------------------------
# SMOKE6-<yyMMddHHmmss>-<random> дар майдонҳои матнии ҶУСТУҶӮШАВАНДА меравад,
# то тозакунӣ ва санҷиши боқимонда ТАНҲО объектҳои ҳамин run-ро ёбад.
if (-not $RunMarker) {
    if ($CleanupOnly) {
        Write-Host "ХАТО: -CleanupOnly бе -RunMarker маъно надорад." -ForegroundColor Red
        exit 2
    }
    $randPart = -join ((97..122) + (48..57) | Get-Random -Count 6 | ForEach-Object { [char]$_ })
    $RunMarker = "SMOKE6-$(Get-Date -Format 'yyMMddHHmmss')-$randPart"
}
if ($RunMarker -notmatch '^SMOKE6-\d{12}-[a-z0-9]{4,12}$') {
    # Ҳимоя аз маркери «фарох»: cleanup бо сатри дилхоҳ объектҳои бегонаро
    # ба ҷустуҷӯ меафтонд. Формат қатъист.
    Write-Host "ХАТО: RunMarker бояд формати SMOKE6-<12 рақам>-<random> дошта бошад." -ForegroundColor Red
    exit 2
}

$script:Fail = 0
$script:Passed = 0
$script:CleanupFail = $false
$script:FaultFired = $false
$script:LastStep = 0
$script:H = $null      # session-и owner (scoped)
$script:H2 = $null     # session-и approver (scoped) — тасдиқҳо аз ин ҷо
$script:CompanyId = ""
$script:OwnerId = ""
$script:LoginAccess = ""

#: Тирезаи сиёсати тасдиқи PR: ҷамъи PR-и смоук МАҲЗ ба он меафтад
#: (100 × 12.3456 = 1234.56) ва эҳтимоли бархӯрд бо PR-ҳои бегона ночиз аст.
$PolicyMin = "1234.56"
$PolicyMax = "1234.57"

# Феҳристи объектҳои сохташуда — манбаи асосии тозакунӣ (тартиби баръакс).
$script:Created = @{
    project     = ""
    unit        = ""
    material    = ""
    wh1         = ""
    wh2         = ""
    loc1        = ""
    loc2        = ""
    supplier    = ""
    supplierDoc = ""
    file        = ""
    policy      = ""
    pr          = ""
    rfq         = ""
    quotation   = ""
    po          = ""
    delivery    = ""
    grn         = ""
    reservation = ""
    issue       = ""
    consumption = ""
    matReturn   = ""
    count       = ""
    eqCategory  = ""
    equipment   = ""
    maintRecord = ""
}

#: Байтҳои ҳуҷҷати таъминкунанда — PDF-и хурд (боркунӣ бе checksum манъ аст).
$PdfBytes = [System.Text.Encoding]::ASCII.GetBytes("%PDF-1.4`n% smoke6`n1 0 obj<<>>endobj`ntrailer<<>>`n%%EOF`n")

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
`-ge` ба ҷои `-eq`, то параметри калонтар аз қадами охирин ҳам кор кунад;
`FaultFired` такрори партобро манъ мекунад.
#>
function Invoke-StepGate([int]$StepNumber) {
    $script:LastStep = $StepNumber
    if ($FailAfterStep -gt 0 -and -not $script:FaultFired -and $StepNumber -ge $FailAfterStep) {
        $script:FaultFired = $true
        throw "SMOKE_FAULT::хатои қасдона пас аз қадами $StepNumber (-FailAfterStep $FailAfterStep)"
    }
}

<# URL барои log: query бурида мешавад — маҳз дар query имзои presigned меистад. #>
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
    # Дар pwsh 7 assembly аллакай бор шудааст — худи навъ дастрас аст.
}

$script:HttpHandler = New-Object System.Net.Http.HttpClientHandler
$script:HttpHandler.AllowAutoRedirect = $false
$script:HttpHandler.UseCookies = $false
$script:HttpClient = New-Object System.Net.Http.HttpClient($script:HttpHandler)
$script:HttpClient.Timeout = [TimeSpan]::FromSeconds(90)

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
Бармегардонад: @{ status; body; json; location }. Ҳолатҳои интизоршавандаи
хато (400/404/409/422) ҳамчун натиҷаи муқаррарӣ санҷида мешаванд.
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
            # `(, $payload)` — массиви байт ҲАМЧУН ЯК аргумент.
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
            status   = [int]$response.StatusCode
            body     = $text
            json     = $parsed
            location = (Get-ResponseHeader $response "Location")
        }
    } catch {
        # Хатои сатҳи нақлиёт (пайваст нашуд, timeout). Status=0 — ҳеҷ ҷавоб.
        return @{ status = 0; body = "$($_.Exception.Message)"; json = $null; location = "" }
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

# --- кӯтоҳкунандаҳо (owner пешфарз; -AsApprover барои корбари дуюм) ----------

function Invoke-Manage {
    param([string]$Method, [string]$Path, $Body = $null, [switch]$AsApprover)
    $headers = if ($AsApprover) { $script:H2 } else { $script:H }
    return Invoke-Api -Method $Method -Url "$Api$Path" -Headers $headers -Body $Body
}

function Get-Manage([string]$Path) {
    $result = Invoke-Manage "GET" $Path
    if ($result.status -ne 200) {
        Abort "GET $Path -> HTTP $($result.status) code=$(Get-ErrorCode $result)"
    }
    return $result.json
}

function Set-Manage {
    param([string]$Method, [string]$Path, $Body, [string]$Label, [switch]$AsApprover)
    $result = Invoke-Manage $Method $Path $Body -AsApprover:$AsApprover
    if ($result.status -lt 200 -or $result.status -ge 300) {
        Abort "$Label ($Method $Path) -> HTTP $($result.status) code=$(Get-ErrorCode $result) $($result.body)"
    }
    return $result.json
}

<# Амали versioned бо version-и ТОЗА: GET -> POST <path><action>/ бо version. #>
function Invoke-Versioned {
    param(
        [string]$Path, [string]$Action, [hashtable]$Extra = @{},
        [string]$Label, [switch]$AsApprover
    )
    $row = Get-Manage $Path
    $body = @{ expected_version = $row.row_version }
    foreach ($key in $Extra.Keys) { $body[$key] = $Extra[$key] }
    return Set-Manage "POST" "$Path$Action/" $body $Label -AsApprover:$AsApprover
}

<# Кӯтоҳ: GET-и муваффақ ё FAIL-и фаҳмо. #>
function Expect-Ok {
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
function Expect-ApiError {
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
Ҳуҷҷат бояд дар ҳолати ИНТИЗОРШАВАНДА бошад: id + status. «Гузариш кор кард»
бо «дархост қабул шуд» омехта намешавад — ҳамон дарси Phase 5.
#>
function Test-DocState {
    param([AllowNull()]$Doc, [string]$ExpectedId, [string]$ExpectedStatus, [string]$Label)
    if ($null -eq $Doc) {
        Fail "${Label}: ҷавоби JSON нест"
        return
    }
    if ("$($Doc.id)" -ne "$ExpectedId") {
        Fail "${Label}: объекти дигар дод (id=«$($Doc.id)», интизор «$ExpectedId»)"
        return
    }
    if ("$($Doc.status)" -ne "$ExpectedStatus") {
        Fail "${Label}: status=«$($Doc.status)», интизор «$ExpectedStatus»"
        return
    }
    Pass "$Label дар ҳолати «$ExpectedStatus» аст"
}

<#
Баланси StockItem бояд бо ҳисоби интизорӣ АЙНАН хонад (муқоисаи decimal).
HTTP 200 бо рақами нодуруст маҳз ҳамон камбудест, ки смоук бояд гирад.
#>
function Test-StockLevel {
    param([AllowNull()]$Item, [string]$OnHand, [string]$Reserved, [string]$Label)
    if ($null -eq $Item) {
        Fail "${Label}: StockItem ёфт нашуд"
        return
    }
    $actualOn = [decimal]"$($Item.quantity_on_hand)"
    $actualRes = [decimal]"$($Item.quantity_reserved)"
    if ($actualOn -ne [decimal]$OnHand) {
        Fail "${Label}: on_hand=$actualOn, интизор $OnHand"
        return
    }
    if ($actualRes -ne [decimal]$Reserved) {
        Fail "${Label}: reserved=$actualRes, интизор $Reserved"
        return
    }
    Pass "$Label (on_hand=$actualOn reserved=$actualRes)"
}

<#
Ҷадвали муқоиса бояд нархномаи run-ро дар бар гирад ва auto_award=false бошад
(қарор ҳамеша аз они одам — қарордоди §28).
#>
function Test-ComparisonHasQuotation {
    param([AllowNull()]$Comparison, [string]$QuotationId)
    if ($null -eq $Comparison) {
        Fail "comparison: ҷавоби JSON нест"
        return
    }
    if ($Comparison.auto_award -ne $false) {
        Fail "comparison: auto_award бояд false бошад (гирифта шуд «$($Comparison.auto_award)»)"
        return
    }
    if (-not "$($Comparison.formula)") {
        Fail "comparison: формулаи шаффоф нест"
        return
    }
    $match = @(@($Comparison.rows) | Where-Object { "$($_.quotation_id)" -eq "$QuotationId" })
    if ($match.Count -lt 1) {
        Fail "comparison: нархномаи run дар ҷадвал нест ($(@($Comparison.rows).Count) сатр)"
        return
    }
    Pass "comparison нархномаи run-ро бо score дорад (score=$($match[0].score); auto_award=false)"
}

<#
Сатри PO бояд received_quantity-и интизорӣ дошта бошад — исботи он, ки GRN-и
постшуда танҳо миқдори ҚАБУЛШУДАРО (на омадаро) ба фармоиш навишт.
#>
function Test-ReceivedQuantity {
    param([AllowNull()]$OrderLine, [string]$Expected)
    if ($null -eq $OrderLine) {
        Fail "PO line: ҷавоби JSON нест"
        return
    }
    $actual = [decimal]"$($OrderLine.received_quantity)"
    if ($actual -ne [decimal]$Expected) {
        Fail "PO line: received_quantity=$actual, интизор $Expected"
        return
    }
    Pass "сатри PO received_quantity=$actual дорад (танҳо қабулшуда)"
}

<#
Барӯйхатгирии постшуда бо шумориши counted==snapshot бояд фарқияти 0 диҳад —
вагарна ё snapshot шикастааст, ё variance нодуруст ҳисоб мешавад.
#>
function Test-CountPostedNoVariance {
    param([AllowNull()]$Count, [string]$ExpectedId)
    if ($null -eq $Count) {
        Fail "барӯйхатгирӣ: ҷавоби JSON нест"
        return
    }
    if ("$($Count.id)" -ne "$ExpectedId") {
        Fail "барӯйхатгирӣ: объекти дигар (id=$($Count.id))"
        return
    }
    if ("$($Count.status)" -ne "posted") {
        Fail "барӯйхатгирӣ: status=$($Count.status), интизор posted"
        return
    }
    $rows = @($Count.lines)
    if ($rows.Count -lt 1) {
        Fail "барӯйхатгирӣ: сатр надорад — snapshot нагирифтааст"
        return
    }
    $bad = @($rows | Where-Object { [decimal]"$($_.variance)" -ne 0 })
    if ($bad.Count -gt 0) {
        Fail "барӯйхатгирӣ: $($bad.Count) сатр фарқияти ғайрисифр дорад"
        return
    }
    Pass "барӯйхатгирӣ пост шуд, фарқият дар ҳамаи $($rows.Count) сатр = 0"
}

# =============================================================================
# SESSION: owner + approver
# =============================================================================

<#
Login + select-company барои ҳар ду корбар. Токенҳо ҲЕҶ ГОҲ чоп намешаванд.
Тасдиқҳои молиявӣ (supplier/PR/PO approve) ҳамеша аз session-и ДУЮМ мераванд
— ҳамин «корбари дуюм»-и §28 аст ва SoD-ро воқеӣ месанҷад.
#>
function Connect-SmokeSession {
    $auth = Invoke-Api -Method "POST" -Url "$Api/auth/login/" `
        -Body @{ identifier = $Email; password = $Password }
    if ($auth.status -ne 200 -or -not $auth.json.access) {
        throw "SMOKE_ABORT::login(owner): HTTP $($auth.status)"
    }
    $script:LoginAccess = "$($auth.json.access)"
    $companyId = "$($auth.json.companies[0].id)"
    if (-not $companyId) { throw "SMOKE_ABORT::login(owner): корбар узви ягон ширкат нест" }

    $scoped = Invoke-Api -Method "POST" -Url "$Api/auth/select-company/" `
        -Headers @{ Authorization = "Bearer $($auth.json.access)" } `
        -Body @{ company_id = $companyId }
    if ($scoped.status -ne 200) { throw "SMOKE_ABORT::select-company(owner): HTTP $($scoped.status)" }
    $script:H = @{ Authorization = "Bearer $($scoped.json.access)"; "X-Company-ID" = $companyId }
    $script:CompanyId = $companyId

    $me = Invoke-Api -Method "GET" -Url "$Api/auth/me/" -Headers $script:H
    if ($me.status -eq 200 -and $me.json.user.id) {
        $script:OwnerId = "$($me.json.user.id)"
    }
    return "$($auth.json.companies[0].name)"
}

function Connect-ApproverSession {
    $auth = Invoke-Api -Method "POST" -Url "$Api/auth/login/" `
        -Body @{ identifier = $ApproverEmail; password = $ApproverPassword }
    if ($auth.status -ne 200 -or -not $auth.json.access) {
        throw "SMOKE_ABORT::login(approver): HTTP $($auth.status)"
    }
    $membership = @($auth.json.companies) | Where-Object { "$($_.id)" -eq $script:CompanyId } | Select-Object -First 1
    if ($null -eq $membership) {
        throw "SMOKE_ABORT::approver узви ширкати demo нест"
    }
    $scoped = Invoke-Api -Method "POST" -Url "$Api/auth/select-company/" `
        -Headers @{ Authorization = "Bearer $($auth.json.access)" } `
        -Body @{ company_id = $script:CompanyId }
    if ($scoped.status -ne 200) { throw "SMOKE_ABORT::select-company(approver): HTTP $($scoped.status)" }
    $script:H2 = @{ Authorization = "Bearer $($scoped.json.access)"; "X-Company-ID" = $script:CompanyId }
}

# =============================================================================
# WebSocket
# =============================================================================

<# Handshake-и яккарата (барои санҷиши рад бе ticket). Ticket чоп намешавад. #>
function Test-WsHandshake {
    param([string]$WsUrl, [string]$Origin, [int]$TimeoutMs = 10000)
    $client = New-Object System.Net.WebSockets.ClientWebSocket
    $cts = New-Object System.Threading.CancellationTokenSource
    $cts.CancelAfter($TimeoutMs)
    try {
        if ($Origin) { $client.Options.SetRequestHeader("Origin", $Origin) }
        # [void]: GetResult()-и Task-и дохилан Task<VoidTaskResult> дар PS ба
        # pipeline қимат мебарорад ва натиҷаи функсияро массив мекард.
        [void]$client.ConnectAsync([Uri]$WsUrl, $cts.Token).GetAwaiter().GetResult()
        $state = "$($client.State)"
        try {
            $close = [System.Net.WebSockets.WebSocketCloseStatus]::NormalClosure
            [void]$client.CloseAsync($close, "smoke done", [System.Threading.CancellationToken]::None).GetAwaiter().GetResult()
        } catch { }
        return @{ ok = ($state -eq "Open"); state = $state; error = "" }
    } catch {
        return @{ ok = $false; state = "$($client.State)"; error = "$($_.Exception.Message)" }
    } finally {
        $client.Dispose()
        $cts.Dispose()
    }
}

<# Пайванди КУШОДА бармегардонад (даъваткунанда масъули Dispose аст). #>
function Open-WsClient {
    param([string]$WsUrl, [string]$Origin, [int]$TimeoutMs = 10000)
    $client = New-Object System.Net.WebSockets.ClientWebSocket
    $cts = New-Object System.Threading.CancellationTokenSource
    $cts.CancelAfter($TimeoutMs)
    try {
        if ($Origin) { $client.Options.SetRequestHeader("Origin", $Origin) }
        # [void] — ҳамон сабаби Test-WsHandshake: ифлосшавии pipeline.
        [void]$client.ConnectAsync([Uri]$WsUrl, $cts.Token).GetAwaiter().GetResult()
        if ("$($client.State)" -eq "Open") { return $client }
        $client.Dispose()
        return $null
    } catch {
        $client.Dispose()
        return $null
    } finally {
        $cts.Dispose()
    }
}

<# Як паёми пурраи матниро бо timeout мегирад. #>
function Receive-WsMessage {
    param($Client, [int]$TimeoutMs = 15000)
    $buffer = New-Object byte[] 16384
    $segment = New-Object "System.ArraySegment[byte]" -ArgumentList (, $buffer)
    $cts = New-Object System.Threading.CancellationTokenSource
    $cts.CancelAfter($TimeoutMs)
    try {
        $sb = New-Object System.Text.StringBuilder
        do {
            $result = $Client.ReceiveAsync($segment, $cts.Token).GetAwaiter().GetResult()
            [void]$sb.Append([System.Text.Encoding]::UTF8.GetString($buffer, 0, $result.Count))
        } while (-not $result.EndOfMessage)
        return @{ ok = $true; text = $sb.ToString() }
    } catch {
        return @{ ok = $false; text = "" }
    } finally {
        $cts.Dispose()
    }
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

<# GET-и бе Abort барои cleanup: 404 = аллакай нест. #>
function Get-CleanupRow([string]$Path) {
    $row = Invoke-Manage "GET" $Path
    if ($row.status -eq 404) { return $null }
    if ($row.status -ne 200) {
        Write-CleanupFail "GET ${Path} -> HTTP $($row.status) code=$(Get-ErrorCode $row)"
        return $null
    }
    return $row.json
}

<# POST-и амал бо version; муваффақ = 2xx Ё ҳолати ҳадаф аллакай ҳосил аст. #>
function Invoke-CleanupAction {
    param([string]$Path, [string]$Action, [hashtable]$Extra, [string]$Label, [string[]]$DoneStatuses)
    $row = Get-CleanupRow $Path
    if ($null -eq $row) { Write-CleanupOk "$Label аллакай нест (404)"; return $true }
    if ($DoneStatuses -contains "$($row.status)") {
        Write-CleanupOk "$Label аллакай дар ҳолати ниҳоӣ ($($row.status))"
        return $true
    }
    $body = @{ expected_version = $row.row_version }
    foreach ($key in $Extra.Keys) { $body[$key] = $Extra[$key] }
    $act = Invoke-Manage "POST" "$Path$Action/" $body
    if ($act.status -ge 200 -and $act.status -lt 300) {
        Write-CleanupOk "$Label -> $Action иҷро шуд"
        return $true
    }
    $again = Get-CleanupRow $Path
    if ($null -eq $again -or $DoneStatuses -contains "$($again.status)") {
        Write-CleanupOk "$Label -> $Action (амал такрорӣ буд: HTTP $($act.status))"
        return $true
    }
    Write-CleanupFail "${Label}: $Action нашуд (HTTP $($act.status) code=$(Get-ErrorCode $act))"
    return $false
}

<# DELETE-и soft бо version (404 = аллакай нест = муваффақ). #>
function Remove-CleanupRow {
    param([string]$Path, [string]$Label, [switch]$NoVersion)
    $row = Invoke-Manage "GET" $Path
    if ($row.status -eq 404) { Write-CleanupOk "$Label аллакай нест (404)"; return $true }
    if ($row.status -ne 200) {
        Write-CleanupFail "${Label}: хондан нашуд (HTTP $($row.status))"
        return $false
    }
    $body = if ($NoVersion) { $null } else { @{ expected_version = $row.json.row_version } }
    $del = Invoke-Manage "DELETE" $Path $body
    if ($del.status -in @(200, 202, 204, 404)) {
        Write-CleanupOk "$Label ҳазф (soft) шуд"
        return $true
    }
    Write-CleanupFail "${Label}: DELETE нашуд (HTTP $($del.status) code=$(Get-ErrorCode $del))"
    return $false
}

<#
Захираро ба сифр мебарад: банди фаъол release, баъд ҳар slot-и он анбор бо
ҳаракати РАСМИИ adjustment_out (бо сабаб) пост мешавад. Ислоҳ бе ҳуҷҷат нест
— маҳз ҳамин қоидаи ledger; воҳиди сатр аз base_unit-и мавод хонда мешавад.
#>
function Clear-WarehouseStock {
    param([string]$WarehouseId, [string]$Label)
    if (-not $WarehouseId) { return }
    $exists = Invoke-Manage "GET" "/warehouse/warehouses/$WarehouseId/"
    if ($exists.status -eq 404) { Write-CleanupOk "$Label аллакай нест — захира намонд"; return }

    # 1. Бандҳои фаъоли анбор release мешаванд (баланси reserved -> 0).
    $reservations = Invoke-Manage "GET" "/warehouse/reservations/?warehouse=$WarehouseId&status=active&page_size=100"
    if ($reservations.status -eq 200) {
        foreach ($row in @($reservations.json.results)) {
            $rel = Invoke-Manage "POST" "/warehouse/reservations/$($row.id)/release/" @{}
            if ($rel.status -ge 200 -and $rel.status -lt 300) {
                Write-CleanupOk "банди фаъол release шуд (id=$($row.id))"
            } else {
                Write-CleanupFail "банд ${WarehouseId}: release нашуд (HTTP $($rel.status))"
            }
        }
    }

    # 2. Slot-ҳои бо on_hand > 0 -> adjustment_out бо сабаб + пост.
    $items = Invoke-Manage "GET" "/warehouse/stock-items/?warehouse=$WarehouseId&page_size=100"
    if ($items.status -ne 200) {
        Write-CleanupFail "${Label}: рӯйхати stock-items хонда нашуд (HTTP $($items.status))"
        return
    }
    $lines = @()
    foreach ($item in @($items.json.results)) {
        if ([decimal]"$($item.quantity_on_hand)" -le 0) { continue }
        $material = Get-CleanupRow "/warehouse/materials/$($item.material)/"
        if ($null -eq $material) {
            Write-CleanupFail "${Label}: маводи slot хонда нашуд (material=$($item.material))"
            continue
        }
        $line = @{
            material = "$($item.material)"
            quantity = "$($item.quantity_on_hand)"
            unit     = "$($material.base_unit)"
        }
        if ($item.location) { $line.from_location = "$($item.location)" }
        if ($item.batch) { $line.batch = "$($item.batch)" }
        $lines += , $line
    }
    if ($lines.Count -eq 0) {
        Write-CleanupOk "${Label}: захира аллакай 0"
        return
    }
    $movement = Invoke-Manage "POST" "/warehouse/movements/" @{
        movement_type = "adjustment_out"
        warehouse     = $WarehouseId
        reason        = "phase6 smoke cleanup $RunMarker"
        lines         = $lines
    }
    if ($movement.status -ne 201) {
        Write-CleanupFail "${Label}: ҳаракати adjustment_out сохта нашуд (HTTP $($movement.status) $($movement.body))"
        return
    }
    $post = Invoke-Manage "POST" "/warehouse/movements/$($movement.json.id)/post/" @{
        expected_version = $movement.json.row_version
    }
    if ($post.status -ge 200 -and $post.status -lt 300) {
        Write-CleanupOk "${Label}: захира бо adjustment_out ба 0 бурда шуд ($($lines.Count) slot)"
    } else {
        Write-CleanupFail "${Label}: пости adjustment_out нашуд (HTTP $($post.status) code=$(Get-ErrorCode $post))"
    }
}

<# Таъминкунанда: status-ро мехонад ва бо роҳи дурусти матритса ба archived мебарад. #>
function Clear-Supplier {
    param([string]$Id)
    if (-not $Id) { return }
    $path = "/procurement/suppliers/$Id/"
    for ($attempt = 0; $attempt -lt 4; $attempt++) {
        $row = Get-CleanupRow $path
        if ($null -eq $row) { Write-CleanupOk "таъминкунанда аллакай нест (404)"; return }
        $status = "$($row.status)"
        if ($status -eq "archived") { Write-CleanupOk "таъминкунанда аллакай бойгонӣ шудааст"; return }
        $action = switch ($status) {
            "draft" { "archive" }
            "pending_review" { "block" }
            "approved" { "suspend" }
            "suspended" { "archive" }
            "blocked" { "archive" }
            default { "" }
        }
        if (-not $action) {
            Write-CleanupFail "таъминкунанда ${Id}: ҳолати ношинос «$status»"
            return
        }
        $act = Invoke-Manage "POST" "$path$action/" @{
            expected_version = $row.row_version
            reason           = "phase6 smoke cleanup"
        }
        if ($act.status -lt 200 -or $act.status -ge 300) {
            Write-CleanupFail "таъминкунанда ${Id}: $action нашуд (HTTP $($act.status) code=$(Get-ErrorCode $act))"
            return
        }
    }
    $final = Get-CleanupRow $path
    if ($null -eq $final -or "$($final.status)" -eq "archived") {
        Write-CleanupOk "таъминкунанда бойгонӣ шуд"
    } else {
        Write-CleanupFail "таъминкунанда ${Id}: то archived нарасид (status=$($final.status))"
    }
}

<# PR: аз ҳар ҳолат ба ҳолати ниҳоӣ (closed/cancelled). #>
function Clear-PurchaseRequest {
    param([string]$Id)
    if (-not $Id) { return }
    $path = "/procurement/purchase-requests/$Id/"
    $row = Get-CleanupRow $path
    if ($null -eq $row) { Write-CleanupOk "PR аллакай нест (404)"; return }
    $status = "$($row.status)"
    if ($status -in @("closed", "cancelled")) {
        Write-CleanupOk "PR аллакай дар ҳолати ниҳоӣ ($status)"
        return
    }
    if ($status -in @("partially_sourced", "fully_sourced")) {
        [void](Invoke-CleanupAction $path "close" @{} "PR $Id" @("closed", "cancelled"))
    } else {
        [void](Invoke-CleanupAction $path "cancel" @{ reason = "phase6 smoke cleanup" } "PR $Id" @("closed", "cancelled"))
    }
}

<# PO: draft/submitted/approved/issued -> cancel; ҳолатҳои supply — истиснои ledger. #>
function Clear-PurchaseOrder {
    param([string]$Id)
    if (-not $Id) { return }
    $path = "/procurement/purchase-orders/$Id/"
    $row = Get-CleanupRow $path
    if ($null -eq $row) { Write-CleanupOk "PO аллакай нест (404)"; return }
    $status = "$($row.status)"
    if ($status -in @("cancelled", "closed")) {
        Write-CleanupOk "PO аллакай дар ҳолати ниҳоӣ ($status)"
        return
    }
    if ($status -in @("partially_delivered", "delivered")) {
        # Истиснои ҳуҷҷатнокшуда: PO-и молгирифта таърихи ledger аст — амали
        # бекоркунӣ надорад ва ба таъминкунандаи бойгонишуда вобаста мемонад.
        Write-CleanupOk "PO дар ҳолати «$status» — сабти таърихии ledger, бе амали бекоркунӣ (истисно)"
        return
    }
    [void](Invoke-CleanupAction $path "cancel" @{ reason = "phase6 smoke cleanup" } "PO $Id" @("cancelled", "closed"))
}

<# Таҷҳизот: таъини фаъол -> return; хизматрасонии кушода -> cancel; баъд DELETE. #>
function Clear-Equipment {
    param([string]$Id)
    if (-not $Id) { return }
    $path = "/equipment/equipment/$Id/"
    $row = Get-CleanupRow $path
    if ($null -eq $row) { Write-CleanupOk "таҷҳизот аллакай нест (404)"; return }
    if ("$($row.status)" -in @("assigned", "in_use")) {
        $ret = Invoke-Manage "POST" "${path}return/" @{ expected_version = $row.row_version }
        if ($ret.status -ge 200 -and $ret.status -lt 300) {
            Write-CleanupOk "таъини фаъоли таҷҳизот баргардонда шуд"
        } else {
            Write-CleanupFail "таҷҳизот ${Id}: return нашуд (HTTP $($ret.status))"
        }
    }
    # Сабтҳои кушодаи хизматрасонӣ (planned/scheduled/in_progress) -> cancel.
    $records = Invoke-Manage "GET" "/equipment/maintenance-records/?equipment=$Id&page_size=100"
    if ($records.status -eq 200) {
        foreach ($record in @($records.json.results)) {
            if ("$($record.status)" -in @("completed", "cancelled")) { continue }
            [void](Invoke-CleanupAction "/equipment/maintenance-records/$($record.id)/" "cancel" @{} `
                "сабти хизматрасонӣ $($record.id)" @("completed", "cancelled"))
        }
    }
    [void](Remove-CleanupRow $path "таҷҳизот $Id")
}

<#
Санҷиши боқимонда: ҷустуҷӯи МАРКЕР дар ҳар рӯйхати идоракунӣ — 0 объекти
ФАЪОЛ. Ҳуҷҷатҳои гардиш рақами серверӣ доранд (бе маркер) ва ба ин санҷиш
намебароянд — истиснои ҳуҷҷатнокшуда, ниг. сарлавҳа.
#>
function Test-SmokeResidue {
    $residue = @()

    # Лоиҳа: набояд дар рӯйхати фаъол бошад.
    $projects = Invoke-Manage "GET" "/projects/?search=$RunMarker&page_size=100"
    if ($projects.status -eq 200) {
        foreach ($row in @($projects.json.results)) {
            if ("$($row.code)" -eq $RunMarker -and "$($row.status)" -ne "archived") {
                $residue += "лоиҳаи фаъол: $($row.code) (status=$($row.status))"
            }
        }
    } elseif ($projects.status -ne 404) {
        $residue += "рӯйхати лоиҳаҳо ҷавоби ғайричашмдошт дод (HTTP $($projects.status))"
    }

    $domains = @(
        @{ label = "таъминкунанда"; path = "/procurement/suppliers/?search=$RunMarker&page_size=100";
           active = { param($r) "$($r.status)" -ne "archived" } },
        @{ label = "ҳуҷҷати таъминкунанда"; path = "/procurement/supplier-documents/?search=$RunMarker&page_size=100";
           active = { param($r) $true } },
        @{ label = "мавод"; path = "/warehouse/materials/?search=$RunMarker&page_size=100";
           active = { param($r) "$($r.status)" -ne "archived" } },
        @{ label = "воҳид"; path = "/warehouse/units/?search=$RunMarker&page_size=100";
           active = { param($r) $r.is_active -eq $true } },
        @{ label = "анбор"; path = "/warehouse/warehouses/?search=$RunMarker&page_size=100";
           active = { param($r) $true } },
        @{ label = "таҷҳизот"; path = "/equipment/equipment/?search=$RunMarker&page_size=100";
           active = { param($r) $true } },
        @{ label = "категорияи таҷҳизот"; path = "/equipment/categories/?search=$RunMarker&page_size=100";
           active = { param($r) $true } }
    )
    foreach ($domain in $domains) {
        $list = Invoke-Manage "GET" $domain.path
        if ($list.status -ne 200) {
            $residue += "$($domain.label): рӯйхат хонда нашуд (HTTP $($list.status))"
            continue
        }
        foreach ($row in @($list.json.results)) {
            if (& $domain.active $row) {
                $residue += "$($domain.label) фаъол монд: id=$($row.id) ($(if ($row.status) { "status=$($row.status)" } else { "code=$($row.code)" }))"
            }
        }
    }

    # Захираи анборҳои run бояд 0 бошад (агар анборҳо ҳанӯз ҳастанд).
    foreach ($pair in @(@{ id = $script:Created.wh1; label = "WH1" }, @{ id = $script:Created.wh2; label = "WH2" })) {
        if (-not $pair.id) { continue }
        $items = Invoke-Manage "GET" "/warehouse/stock-items/?warehouse=$($pair.id)&page_size=100"
        if ($items.status -ne 200) { continue }
        foreach ($item in @($items.json.results)) {
            if ([decimal]"$($item.quantity_on_hand)" -ne 0 -or [decimal]"$($item.quantity_reserved)" -ne 0) {
                $residue += "захираи $($pair.label) сифр нест: on_hand=$($item.quantity_on_hand) reserved=$($item.quantity_reserved)"
            }
        }
    }

    return $residue
}

<# Дар -CleanupOnly феҳристи хотиравӣ нест — решаҳо аз МАРКЕР, гардиш аз филтрҳо. #>
function Find-MarkedObjects {
    # Решаҳои маркердор.
    $lists = @(
        @{ key = "project"; path = "/projects/?search=$RunMarker&page_size=100"; match = { param($r) "$($r.code)" -eq $RunMarker } },
        @{ key = "supplier"; path = "/procurement/suppliers/?search=$RunMarker&page_size=100"; match = { param($r) $true } },
        @{ key = "supplierDoc"; path = "/procurement/supplier-documents/?search=$RunMarker&page_size=100"; match = { param($r) $true } },
        @{ key = "material"; path = "/warehouse/materials/?search=$RunMarker&page_size=100"; match = { param($r) $true } },
        @{ key = "unit"; path = "/warehouse/units/?search=$RunMarker&page_size=100"; match = { param($r) $true } },
        @{ key = "eqCategory"; path = "/equipment/categories/?search=$RunMarker&page_size=100"; match = { param($r) $true } },
        @{ key = "equipment"; path = "/equipment/equipment/?search=$RunMarker&page_size=100"; match = { param($r) $true } }
    )
    foreach ($spec in $lists) {
        $list = Invoke-Manage "GET" $spec.path
        if ($list.status -ne 200) { continue }
        $row = @($list.json.results) | Where-Object { & $spec.match $_ } | Select-Object -First 1
        if ($null -ne $row) { $script:Created[$spec.key] = "$($row.id)" }
    }
    # Анборҳо: WH1-/WH2- аз рӯи код.
    $warehouses = Invoke-Manage "GET" "/warehouse/warehouses/?search=$RunMarker&page_size=100"
    if ($warehouses.status -eq 200) {
        foreach ($row in @($warehouses.json.results)) {
            if ("$($row.code)" -like "WH1-*") { $script:Created.wh1 = "$($row.id)" }
            if ("$($row.code)" -like "WH2-*") { $script:Created.wh2 = "$($row.id)" }
        }
    }
    foreach ($pair in @(@{ wh = $script:Created.wh1; key = "loc1" }, @{ wh = $script:Created.wh2; key = "loc2" })) {
        if (-not $pair.wh) { continue }
        $locations = Invoke-Manage "GET" "/warehouse/locations/?warehouse=$($pair.wh)&page_size=100"
        if ($locations.status -eq 200) {
            $row = @($locations.json.results) | Where-Object { "$($_.code)" -like "*$RunMarker*" } | Select-Object -First 1
            if ($null -ne $row) { $script:Created[$pair.key] = "$($row.id)" }
        }
    }
    # Файл — аз ҳуҷҷати таъминкунанда.
    if ($script:Created.supplierDoc) {
        $doc = Get-CleanupRow "/procurement/supplier-documents/$($script:Created.supplierDoc)/"
        if ($null -ne $doc -and $doc.file) { $script:Created.file = "$($doc.file)" }
    }
    # Сиёсати тасдиқ — аз тирезаи хоси min/max (идентификатсияи амалӣ).
    $policies = Invoke-Manage "GET" "/procurement/approval-policies/?page_size=100"
    if ($policies.status -eq 200) {
        $row = @($policies.json.results) | Where-Object {
            "$($_.document_type)" -eq "PR" -and [decimal]"$($_.min_amount)" -eq [decimal]$PolicyMin
        } | Select-Object -First 1
        if ($null -ne $row) { $script:Created.policy = "$($row.id)" }
    }
    # Гардиш — аз филтрҳои решагӣ.
    if ($script:Created.project) {
        $requests = Invoke-Manage "GET" "/procurement/purchase-requests/?project=$($script:Created.project)&page_size=100"
        if ($requests.status -eq 200) {
            $row = @($requests.json.results) | Select-Object -First 1
            if ($null -ne $row) { $script:Created.pr = "$($row.id)" }
        }
    }
    if ($script:Created.supplier) {
        $orders = Invoke-Manage "GET" "/procurement/purchase-orders/?supplier=$($script:Created.supplier)&page_size=100"
        if ($orders.status -eq 200) {
            $row = @($orders.json.results) | Select-Object -First 1
            if ($null -ne $row) { $script:Created.po = "$($row.id)" }
        }
    }
    if ($script:Created.wh1) {
        $issues = Invoke-Manage "GET" "/warehouse/material-issues/?warehouse=$($script:Created.wh1)&page_size=100"
        if ($issues.status -eq 200) {
            $row = @($issues.json.results) | Select-Object -First 1
            if ($null -ne $row) { $script:Created.issue = "$($row.id)" }
        }
    }
    Info ("ҷустуҷӯи маркерӣ: лоиҳа=$(if ($script:Created.project) { '1' } else { '0' }) " +
        "таъминкунанда=$(if ($script:Created.supplier) { '1' } else { '0' }) мавод=$(if ($script:Created.material) { '1' } else { '0' }) " +
        "анбор=$(if ($script:Created.wh1) { '1' } else { '0' })/$(if ($script:Created.wh2) { '1' } else { '0' }) " +
        "таҷҳизот=$(if ($script:Created.equipment) { '1' } else { '0' })")
}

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

function Invoke-SmokeCleanup {
    Write-Host ""
    Write-Host "ТОЗАКУНӢ (marker=$RunMarker)" -ForegroundColor Cyan

    if ($null -eq $script:H) {
        Write-CleanupFail "session нест — тозакунӣ имконнопазир (login афтод?)"
        return
    }

    # --- 1. Таҷҳизот: return + cancel-и хизматрасонӣ + DELETE; баъд категория ---
    Clear-Equipment $script:Created.equipment
    if ($script:Created.eqCategory) {
        [void](Remove-CleanupRow "/equipment/categories/$($script:Created.eqCategory)/" "категорияи таҷҳизот")
    }

    # --- 2. Ҳуҷҷати додани мавод: ба ҳолати ниҳоӣ ---
    if ($script:Created.issue) {
        $issue = Get-CleanupRow "/warehouse/material-issues/$($script:Created.issue)/"
        if ($null -ne $issue) {
            $status = "$($issue.status)"
            if ($status -in @("draft", "requested", "approved")) {
                # Ҳуҷҷати ҳанӯз надодашуда cancel надорад дар API? — дорад:
                # cancel танҳо дар service; API амали cancel-ро ошкор намекунад,
                # бинобар ин ҳуҷҷати нимкора то issued намеравад ва ҳамчун
                # истиснои ҳуҷҷатнокшуда мемонад (бе маркер, ба анбори
                # ҳазфшаванда вобаста). Инро ошкоро қайд мекунем.
                Write-CleanupOk "ҳуҷҷати додани мавод дар «$status» — амали бекоркунӣ дар API нест (истисно)"
            } elseif ($status -in @("issued", "partially_returned")) {
                [void](Invoke-CleanupAction "/warehouse/material-issues/$($script:Created.issue)/" "close" @{} `
                    "ҳуҷҷати додани мавод" @("closed", "cancelled"))
            } else {
                Write-CleanupOk "ҳуҷҷати додани мавод аллакай дар ҳолати ниҳоӣ ($status)"
            }
        } else {
            Write-CleanupOk "ҳуҷҷати додани мавод аллакай нест (404)"
        }
    }

    # --- 3. Барӯйхатгирӣ: агар нимкора — cancel ---
    if ($script:Created.count) {
        $count = Get-CleanupRow "/warehouse/stock-counts/$($script:Created.count)/"
        if ($null -ne $count -and "$($count.status)" -notin @("posted", "cancelled")) {
            [void](Invoke-CleanupAction "/warehouse/stock-counts/$($script:Created.count)/" "cancel" @{} `
                "барӯйхатгирӣ" @("posted", "cancelled"))
        } elseif ($null -ne $count) {
            Write-CleanupOk "барӯйхатгирӣ аллакай дар ҳолати ниҳоӣ ($($count.status))"
        }
    }

    # --- 4. Захира ба сифр (release + adjustment_out) — пеш аз ҳазфи анборҳо ---
    Clear-WarehouseStock $script:Created.wh1 "WH1"
    Clear-WarehouseStock $script:Created.wh2 "WH2"

    # --- 5. Ҳуҷҷатҳои гардиши таъминот: PR/PO ба ҳолати ниҳоӣ, RFQ/нархнома ---
    Clear-PurchaseRequest $script:Created.pr
    Clear-PurchaseOrder $script:Created.po
    if ($script:Created.rfq) {
        $rfq = Get-CleanupRow "/procurement/rfqs/$($script:Created.rfq)/"
        if ($null -ne $rfq) {
            if ("$($rfq.status)" -eq "draft") {
                [void](Remove-CleanupRow "/procurement/rfqs/$($script:Created.rfq)/" "RFQ (draft)")
            } else {
                # awarded/issued — ҳолати ниҳоии флоу; amali бекоркунӣ надорад.
                Write-CleanupOk "RFQ дар ҳолати «$($rfq.status)» — сабти таърихӣ, бе амали бекоркунӣ (истисно)"
            }
        }
    }
    if ($script:Created.quotation) {
        $quotation = Get-CleanupRow "/procurement/supplier-quotations/$($script:Created.quotation)/"
        if ($null -ne $quotation) {
            if ("$($quotation.status)" -eq "draft") {
                [void](Remove-CleanupRow "/procurement/supplier-quotations/$($script:Created.quotation)/" "нархнома (draft)")
            } else {
                Write-CleanupOk "нархнома дар ҳолати «$($quotation.status)» — терминалии флоуи RFQ (истисно)"
            }
        }
    }
    if ($script:Created.delivery) {
        [void](Remove-CleanupRow "/procurement/supplier-deliveries/$($script:Created.delivery)/" "интиқоли таъминкунанда")
    }
    if ($script:Created.grn) {
        $grn = Get-CleanupRow "/warehouse/goods-receipts/$($script:Created.grn)/"
        if ($null -ne $grn) {
            # GRN ҳазф/бекоркунӣ надорад (ledger); posted/reversed — ниҳоӣ.
            Write-CleanupOk "GRN дар ҳолати «$($grn.status)» — ҳуҷҷати ledger, ҳазф надорад (истисно)"
        }
    }

    # --- 6. Сиёсати тасдиқ: DELETE (то ба ҳуҷҷатҳои дигари tenant дахл накунад) ---
    if ($script:Created.policy) {
        [void](Remove-CleanupRow "/procurement/approval-policies/$($script:Created.policy)/" "сиёсати тасдиқи PR")
    }

    # --- 7. Ҳуҷҷат + файли таъминкунанда, баъд худи таъминкунанда ---
    if ($script:Created.supplierDoc) {
        [void](Remove-CleanupRow "/procurement/supplier-documents/$($script:Created.supplierDoc)/" "ҳуҷҷати таъминкунанда")
    }
    if ($script:Created.file) {
        [void](Remove-CleanupRow "/files/$($script:Created.file)/" "файли ҳуҷҷат" -NoVersion)
    }
    Clear-Supplier $script:Created.supplier

    # --- 8. Ҷойгирҳо ва анборҳо (захира аллакай 0) ---
    if ($script:Created.loc1) { [void](Remove-CleanupRow "/warehouse/locations/$($script:Created.loc1)/" "ҷойгири WH1") }
    if ($script:Created.loc2) { [void](Remove-CleanupRow "/warehouse/locations/$($script:Created.loc2)/" "ҷойгири WH2") }
    if ($script:Created.wh1) { [void](Remove-CleanupRow "/warehouse/warehouses/$($script:Created.wh1)/" "анбори WH1") }
    if ($script:Created.wh2) { [void](Remove-CleanupRow "/warehouse/warehouses/$($script:Created.wh2)/" "анбори WH2") }

    # --- 9. Мавод -> archive; воҳид -> is_active=false ---
    if ($script:Created.material) {
        $material = Get-CleanupRow "/warehouse/materials/$($script:Created.material)/"
        if ($null -ne $material -and "$($material.status)" -ne "archived") {
            $act = Invoke-Manage "POST" "/warehouse/materials/$($script:Created.material)/archive/" @{
                expected_version = $material.row_version
            }
            if ($act.status -ge 200 -and $act.status -lt 300) {
                Write-CleanupOk "мавод бойгонӣ шуд"
            } else {
                Write-CleanupFail "мавод: archive нашуд (HTTP $($act.status) code=$(Get-ErrorCode $act))"
            }
        } elseif ($null -ne $material) {
            Write-CleanupOk "мавод аллакай бойгонӣ шудааст"
        }
    }
    if ($script:Created.unit) {
        $unit = Get-CleanupRow "/warehouse/units/$($script:Created.unit)/"
        if ($null -ne $unit -and $unit.is_active -eq $true) {
            # DELETE-ро истиноди маводи бойгонишуда мебандад (409) — роҳи
            # дурусти «ғайрифаъол» PATCH is_active=false аст.
            $patch = Invoke-Manage "PATCH" "/warehouse/units/$($script:Created.unit)/" @{
                expected_version = $unit.row_version
                is_active        = $false
            }
            if ($patch.status -ge 200 -and $patch.status -lt 300) {
                Write-CleanupOk "воҳид ғайрифаъол шуд (is_active=false)"
            } else {
                Write-CleanupFail "воҳид: ғайрифаъолкунӣ нашуд (HTTP $($patch.status) code=$(Get-ErrorCode $patch))"
            }
        } elseif ($null -ne $unit) {
            Write-CleanupOk "воҳид аллакай ғайрифаъол аст"
        }
    }

    # --- 10. Лоиҳа (реша; охирин) ---
    Clear-Project

    # Истиснои ҳуҷҷатнокшуда — ниг. эзоҳи сарлавҳа.
    Write-CleanupOk ("ҳуҷҷатҳои ledger (ҳаракат/GRN/истеъмол/баргардонӣ/сабти истифода): рақами " +
        "серверӣ, бе маркер; терминалӣ ё ба решаҳои бойгонишуда вобаста — боқимондаи фаъол ҳисоб намешаванд")

    $left = @(Test-SmokeResidue)
    if ($left.Count -eq 0) {
        Write-Host "      cleanup: 0 объекти фаъоли маркердор бо маркери $RunMarker монд" -ForegroundColor Green
    } else {
        foreach ($item in $left) { Write-CleanupFail "боқимонда: $item" }
    }
}

# =============================================================================
# ХУДСАНҶӢ (-SelfTest) — исботи он, ки тасдиқҳо воқеан МЕГИРАНД
# =============================================================================
if ($SelfTest) {
    Write-Host ""
    Write-Host "BuildHub Phase-6 smoke — ХУДСАНҶИИ тасдиқҳо (бе шабака)" -ForegroundColor Cyan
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

    # --- Test-DocState ---
    $goodDoc = '{"id":"d-1","status":"approved","row_version":3}' | ConvertFrom-Json
    $selfBroken += Invoke-SelfCase "ҳуҷҷати солим мегузарад" {
        Test-DocState -Doc $goodDoc -ExpectedId "d-1" -ExpectedStatus "approved" -Label "PR"
    } $false
    $selfBroken += Invoke-SelfCase "ҳолати нодуруст FAIL медиҳад" {
        Test-DocState -Doc $goodDoc -ExpectedId "d-1" -ExpectedStatus "issued" -Label "PR"
    } $true
    $selfBroken += Invoke-SelfCase "id-и дигар FAIL медиҳад" {
        Test-DocState -Doc $goodDoc -ExpectedId "d-2" -ExpectedStatus "approved" -Label "PR"
    } $true
    $selfBroken += Invoke-SelfCase "ҳуҷҷати набуда FAIL медиҳад" {
        Test-DocState -Doc $null -ExpectedId "d-1" -ExpectedStatus "approved" -Label "PR"
    } $true

    # --- Test-StockLevel ---
    $goodItem = '{"quantity_on_hand":"90.000","quantity_reserved":"20.000"}' | ConvertFrom-Json
    $selfBroken += Invoke-SelfCase "баланси дуруст мегузарад" {
        Test-StockLevel -Item $goodItem -OnHand "90" -Reserved "20" -Label "WH1"
    } $false
    # Ҳолати хатарнок: HTTP 200 бо рақами НОДУРУСТ.
    $selfBroken += Invoke-SelfCase "on_hand-и нодуруст FAIL медиҳад" {
        Test-StockLevel -Item $goodItem -OnHand "100" -Reserved "20" -Label "WH1"
    } $true
    $selfBroken += Invoke-SelfCase "reserved-и нодуруст FAIL медиҳад" {
        Test-StockLevel -Item $goodItem -OnHand "90" -Reserved "0" -Label "WH1"
    } $true
    $selfBroken += Invoke-SelfCase "StockItem-и набуда FAIL медиҳад" {
        Test-StockLevel -Item $null -OnHand "90" -Reserved "20" -Label "WH1"
    } $true

    # --- Test-ComparisonHasQuotation ---
    $goodComparison = ('{"auto_award":false,"formula":"score = 0.5*...","rows":[' +
        '{"quotation_id":"q-1","score":"0.9500"}]}') | ConvertFrom-Json
    $selfBroken += Invoke-SelfCase "comparison-и солим мегузарад" {
        Test-ComparisonHasQuotation -Comparison $goodComparison -QuotationId "q-1"
    } $false
    $selfBroken += Invoke-SelfCase "comparison бе нархномаи run FAIL медиҳад" {
        Test-ComparisonHasQuotation -Comparison $goodComparison -QuotationId "q-X"
    } $true
    $autoComparison = ('{"auto_award":true,"formula":"f","rows":[{"quotation_id":"q-1","score":"1"}]}') | ConvertFrom-Json
    $selfBroken += Invoke-SelfCase "auto_award=true FAIL медиҳад" {
        Test-ComparisonHasQuotation -Comparison $autoComparison -QuotationId "q-1"
    } $true

    # --- Test-ReceivedQuantity ---
    $goodLine = '{"received_quantity":"90.000"}' | ConvertFrom-Json
    $selfBroken += Invoke-SelfCase "received_quantity-и дуруст мегузарад" {
        Test-ReceivedQuantity -OrderLine $goodLine -Expected "90"
    } $false
    # Маҳз доми over-receipt: агар пост миқдори ОМАДА (100)-ро навишта бошад.
    $selfBroken += Invoke-SelfCase "received=100 (омада, на қабулшуда) FAIL медиҳад" {
        Test-ReceivedQuantity -OrderLine ('{"received_quantity":"100.000"}' | ConvertFrom-Json) -Expected "90"
    } $true

    # --- Test-CountPostedNoVariance ---
    $goodCount = ('{"id":"c-1","status":"posted","lines":[' +
        '{"variance":"0.000"},{"variance":"0.000"}]}') | ConvertFrom-Json
    $selfBroken += Invoke-SelfCase "барӯйхатгирии постшудаи бе фарқият мегузарад" {
        Test-CountPostedNoVariance -Count $goodCount -ExpectedId "c-1"
    } $false
    $badCount = ('{"id":"c-1","status":"posted","lines":[{"variance":"-5.000"}]}') | ConvertFrom-Json
    $selfBroken += Invoke-SelfCase "фарқияти ғайрисифр FAIL медиҳад" {
        Test-CountPostedNoVariance -Count $badCount -ExpectedId "c-1"
    } $true
    $draftCount = ('{"id":"c-1","status":"approved","lines":[{"variance":"0.000"}]}') | ConvertFrom-Json
    $selfBroken += Invoke-SelfCase "барӯйхатгирии post-нашуда FAIL медиҳад" {
        Test-CountPostedNoVariance -Count $draftCount -ExpectedId "c-1"
    } $true

    Write-Host ""
    if ($selfBroken -ne 0) {
        Write-Host "PHASE-6 SMOKE SELF-TEST: FAIL ($selfBroken ҳолат нодуруст) — тасдиқҳо кӯранд" -ForegroundColor Red
        exit 1
    }
    Write-Host "PHASE-6 SMOKE SELF-TEST: PASS" -ForegroundColor Green
    exit 0
}

# =============================================================================
# Оғоз
# =============================================================================

Write-Host ""
Write-Host "BuildHub Phase-6 (таъминот + анбор + таҷҳизот) smoke -> $Base" -ForegroundColor Cyan
Write-Host "RunMarker=$RunMarker" -ForegroundColor Cyan
Write-Host ""

if ($CleanupOnly) {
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
        Write-Host "PHASE-6 SMOKE (cleanup-only): FAIL" -ForegroundColor Red
        exit 1
    }
    Write-Host "PHASE-6 SMOKE (cleanup-only): PASS (marker=$RunMarker)" -ForegroundColor Green
    exit 0
}

# Тамоми ҷараён дар try меравад: finally тозакуниро ҲАМЕША иҷро мекунад.
try {

# --- 1. Саломатӣ + login (owner + approver) ----------------------------------
foreach ($path in @("/health/live/", "/health/ready/")) {
    $health = Invoke-Api -Method "GET" -Url "$Api$path"
    if ($health.status -eq 200) { Pass "health $path -> 200" } else { Fail "health $path -> $($health.status)" }
}
$companyName = Connect-SmokeSession
Pass "login + select-company: owner ($companyName)"
if (-not $script:OwnerId) { Abort "me: user id гирифта нашуд" }
Connect-ApproverSession
Pass "login + select-company: approver (session-и дуюм барои тасдиқҳо)"
Invoke-StepGate 1

# --- 2. Фикстура: лоиҳа + воҳид + мавод --------------------------------------
$project = Set-Manage "POST" "/projects/" @{
    name = "Smoke6 $RunMarker"
    code = $RunMarker
    project_type = "residential"
    is_active = $true
} "сохтани лоиҳаи smoke"
$script:Created.project = "$($project.id)"

$unit = Set-Manage "POST" "/warehouse/units/" @{
    code = "U$RunMarker"
    name = "Дона $RunMarker"
    category = "count"
} "сохтани воҳиди ченак"
$script:Created.unit = "$($unit.id)"

$material = Set-Manage "POST" "/warehouse/materials/" @{
    sku = "M-$RunMarker"
    name = "Семент $RunMarker"
    base_unit = "$($unit.id)"
    material_type = "cement"
    status = "active"
} "сохтани мавод"
$script:Created.material = "$($material.id)"
if ("$($material.status)" -eq "active" -and "$($material.sku)" -eq "M-$RunMarker") {
    Pass "фикстура: лоиҳа + воҳид + маводи фаъол (sku=M-$RunMarker)"
} else {
    Fail "мавод: status=$($material.status) sku=$($material.sku)"
}
Invoke-StepGate 2

# --- 3. Анборҳо + ҷойгирҳо ---------------------------------------------------
$wh1 = Set-Manage "POST" "/warehouse/warehouses/" @{
    code = "WH1-$RunMarker"
    name = "Анбори марказӣ $RunMarker"
    warehouse_type = "central"
} "сохтани анбори WH1"
$script:Created.wh1 = "$($wh1.id)"
$wh2 = Set-Manage "POST" "/warehouse/warehouses/" @{
    code = "WH2-$RunMarker"
    name = "Анбори майдонӣ $RunMarker"
    warehouse_type = "site"
    project = "$($project.id)"
} "сохтани анбори WH2"
$script:Created.wh2 = "$($wh2.id)"
$loc1 = Set-Manage "POST" "/warehouse/locations/" @{
    warehouse = "$($wh1.id)"
    code = "L1-$RunMarker"
    kind = "zone"
} "сохтани ҷойгири WH1"
$script:Created.loc1 = "$($loc1.id)"
$loc2 = Set-Manage "POST" "/warehouse/locations/" @{
    warehouse = "$($wh2.id)"
    code = "L2-$RunMarker"
    kind = "zone"
} "сохтани ҷойгири WH2"
$script:Created.loc2 = "$($loc2.id)"
Pass "ду анбор (central + site) ва ду ҷойгир сохта шуданд"
Invoke-StepGate 3

# --- 4. Таъминкунанда: create + submit-for-review + approve бо корбари дуюм --
$supplier = Set-Manage "POST" "/procurement/suppliers/" @{
    legal_name = "Smoke6 $RunMarker LLC"
    display_name = "Smoke6 $RunMarker"
    tax_id = "$RunMarker"
    currency = "TJS"
} "сохтани таъминкунанда"
$script:Created.supplier = "$($supplier.id)"
Test-DocState -Doc $supplier -ExpectedId $script:Created.supplier -ExpectedStatus "draft" -Label "таъминкунанда"
if ("$($supplier.supplier_code)" -notmatch '^SUP-\d{6}$') {
    Fail "коди таъминкунанда autogen нест: «$($supplier.supplier_code)»"
} else {
    Info "supplier_code=$($supplier.supplier_code)"
}
$supplier = Invoke-Versioned "/procurement/suppliers/$($script:Created.supplier)/" "submit-for-review" @{} "submit-for-review"
Test-DocState -Doc $supplier -ExpectedId $script:Created.supplier -ExpectedStatus "pending_review" -Label "таъминкунанда (пас аз submit)"
$supplier = Invoke-Versioned "/procurement/suppliers/$($script:Created.supplier)/" "approve" @{} "approve-и таъминкунанда (корбари дуюм)" -AsApprover
Test-DocState -Doc $supplier -ExpectedId $script:Created.supplier -ExpectedStatus "approved" -Label "таъминкунанда (approve бо корбари дуюм)"
Invoke-StepGate 4

# --- 5. Ҳуҷҷати private-и таъминкунанда (presign + PUT + complete + download) -
$md5 = [System.Security.Cryptography.MD5]::Create()
$checksum = ([BitConverter]::ToString($md5.ComputeHash($PdfBytes)) -replace '-', '').ToLowerInvariant()
$md5.Dispose()

$presign = Set-Manage "POST" "/files/presign-upload/" @{
    filename = "supplier-$RunMarker.pdf"
    content_type = "application/pdf"
    size = $PdfBytes.Length
    category = "supplier_document"
    is_private = $true
} "presign-upload"
$script:Created.file = "$($presign.file.id)"
$uploadHeaders = @{}
if ($null -ne $presign.upload.headers) {
    foreach ($property in $presign.upload.headers.PSObject.Properties) {
        if ($property.Name -ieq "Content-Type") { continue }
        $uploadHeaders[$property.Name] = "$($property.Value)"
    }
}
$put = Invoke-Api -Method "PUT" -Url "$($presign.upload.url)" -Headers $uploadHeaders `
    -RawBody $PdfBytes -ContentType "application/pdf"
if ($put.status -lt 200 -or $put.status -ge 300) {
    Abort "боркунии файл: PUT $(Hide-Query $presign.upload.url) -> HTTP $($put.status)"
}
Info "файл бор шуд -> $(Hide-Query $presign.upload.url)"
[void](Set-Manage "POST" "/files/complete-upload/" @{
    file_id = "$($script:Created.file)"
    checksum = $checksum
} "complete-upload")

$supplierDoc = Set-Manage "POST" "/procurement/supplier-documents/" @{
    supplier = "$($script:Created.supplier)"
    kind = "license"
    file = "$($script:Created.file)"
    title = "Иҷозатнома $RunMarker"
} "сохтани ҳуҷҷати таъминкунанда"
$script:Created.supplierDoc = "$($supplierDoc.id)"
Pass "ҳуҷҷати private ба таъминкунанда часпонда шуд (kind=license)"

$dl = Invoke-Manage "GET" "/files/$($script:Created.file)/download-url/"
if ($dl.status -eq 200 -and "$($dl.json.url)") {
    Pass "download-url дода шуд -> $(Hide-Query $dl.json.url)"
    if ($dl.json.url -like "*Signature=*" -or $dl.json.url -like "*X-Amz-Signature*") {
        Pass "URL-и боркашӣ имзошуда аст (raw key дар лог нест)"
    } else {
        Info "URL имзои query надорад (storage-и локалӣ?) — пинҳонкунӣ дар ҳар сурат фаъол"
    }
} else {
    Fail "download-url -> HTTP $($dl.status) code=$(Get-ErrorCode $dl)"
}
Invoke-StepGate 5

# --- 6. Сиёсати тасдиқи PR (тирезаи танг) ------------------------------------
$policy = Set-Manage "POST" "/procurement/approval-policies/" @{
    document_type = "PR"
    min_amount = $PolicyMin
    max_amount = $PolicyMax
    is_active = $true
} "сохтани сиёсати тасдиқи PR"
$script:Created.policy = "$($policy.id)"
Pass "сиёсати тасдиқи PR сохта шуд (тиреза [$PolicyMin, $PolicyMax) — танҳо PR-и smoke меафтад)"
Invoke-StepGate 6

# --- 7. PR: create + submit -> in_review -------------------------------------
$requiredDate = (Get-Date).AddDays(7).ToString("yyyy-MM-dd")
$pr = Set-Manage "POST" "/procurement/purchase-requests/" @{
    project = "$($script:Created.project)"
    required_date = $requiredDate
    priority = "normal"
    lines = @(
        @{
            material = "$($script:Created.material)"
            quantity = "100.000"
            unit = "$($script:Created.unit)"
            estimated_price = "12.3456"
        }
    )
} "сохтани PR"
$script:Created.pr = "$($pr.id)"
Test-DocState -Doc $pr -ExpectedId $script:Created.pr -ExpectedStatus "draft" -Label "PR"
if ([decimal]"$($pr.total_estimated)" -ne [decimal]$PolicyMin) {
    Fail "PR: total_estimated=$($pr.total_estimated), интизор $PolicyMin (ҷамъ фақат server)"
} else {
    Pass "ҷамъи PR server-ҳисоб аст (total_estimated=$($pr.total_estimated))"
}
$prLineId = "$(@($pr.lines)[0].id)"
$pr = Invoke-Versioned "/procurement/purchase-requests/$($script:Created.pr)/" "submit" @{} "submit-и PR"
Test-DocState -Doc $pr -ExpectedId $script:Created.pr -ExpectedStatus "in_review" -Label "PR (пас аз submit, бо policy)"
Invoke-StepGate 7

# --- 8. SoD: худ-тасдиқ 422; approve бо корбари дуюм -------------------------
# Муаллиф (owner) PR-и худро тасдиқ карда наметавонад — services_approvals
# бо танзимоти пешфарз (self_approval_allowed=false) 422 медиҳад.
Expect-ApiError -Name "муаллиф PR-и худро approve карда наметавонад" -Method "POST" `
    -Path "/procurement/purchase-requests/$($script:Created.pr)/approve/" `
    -Statuses @(409, 422) -Reasons @("self_approval_forbidden") `
    -Body @{ expected_version = $pr.row_version }
$pr = Invoke-Versioned "/procurement/purchase-requests/$($script:Created.pr)/" "approve" @{} "approve-и PR (корбари дуюм)" -AsApprover
Test-DocState -Doc $pr -ExpectedId $script:Created.pr -ExpectedStatus "approved" -Label "PR (approve бо корбари дуюм)"
Invoke-StepGate 8

# --- 9. RFQ: create + issue --------------------------------------------------
$rfq = Set-Manage "POST" "/procurement/rfqs/" @{
    currency = "TJS"
    terms = "phase6 smoke $RunMarker"
    lines = @(
        @{
            material = "$($script:Created.material)"
            quantity = "100.000"
            unit = "$($script:Created.unit)"
            source_request_line = $prLineId
        }
    )
    suppliers = @("$($script:Created.supplier)")
} "сохтани RFQ"
$script:Created.rfq = "$($rfq.id)"
Test-DocState -Doc $rfq -ExpectedId $script:Created.rfq -ExpectedStatus "draft" -Label "RFQ"
$rfqLineId = "$(@($rfq.lines)[0].id)"
$rfq = Invoke-Versioned "/procurement/rfqs/$($script:Created.rfq)/" "issue" @{} "issue-и RFQ"
Test-DocState -Doc $rfq -ExpectedId $script:Created.rfq -ExpectedStatus "issued" -Label "RFQ (пас аз issue)"
Invoke-StepGate 9

# --- 10. Нархнома + record-response ------------------------------------------
$quotation = Set-Manage "POST" "/procurement/supplier-quotations/" @{
    rfq = "$($script:Created.rfq)"
    supplier = "$($script:Created.supplier)"
    quotation_number = "QT-$RunMarker"
    quote_date = (Get-Date).ToString("yyyy-MM-dd")
    currency = "TJS"
    delivery_days = 5
    lines = @(
        @{
            rfq_line = $rfqLineId
            unit_price = "10.0000"
            quantity = "100.000"
        }
    )
} "сохтани нархнома"
$script:Created.quotation = "$($quotation.id)"
if ([decimal]"$($quotation.total)" -ne [decimal]"1000.00") {
    Fail "нархнома: total=$($quotation.total), интизор 1000.00 (ҷамъ фақат server)"
} else {
    Pass "нархнома сохта шуд (total=$($quotation.total) — server-ҳисоб)"
}
$quotationLineId = "$(@($quotation.lines)[0].id)"
$rfq = Invoke-Versioned "/procurement/rfqs/$($script:Created.rfq)/" "record-response" @{
    supplier = "$($script:Created.supplier)"
    quotation = "$($script:Created.quotation)"
} "record-response"
Test-DocState -Doc $rfq -ExpectedId $script:Created.rfq -ExpectedStatus "responses_received" -Label "RFQ (ҷавоби охирин)"
Invoke-StepGate 10

# --- 11. Comparison — маълумот, ҳеҷ auto-award --------------------------------
$comparison = Expect-Ok "rfqs/<id>/comparison/" "/procurement/rfqs/$($script:Created.rfq)/comparison/"
Test-ComparisonHasQuotation -Comparison $comparison -QuotationId $script:Created.quotation
Invoke-StepGate 11

# --- 12. Award -> PO draft; PR fully_sourced -> close -------------------------
$rfqRow = Get-Manage "/procurement/rfqs/$($script:Created.rfq)/"
$award = Set-Manage "POST" "/procurement/rfqs/$($script:Created.rfq)/award/" @{
    expected_version = $rfqRow.row_version
    warehouse = "$($script:Created.wh1)"
    selections = @(
        @{ quotation_line = $quotationLineId; quantity = "100.000" }
    )
} "award-и RFQ"
if ("$($award.rfq.status)" -ne "awarded") {
    Fail "award: RFQ status=$($award.rfq.status), интизор awarded"
} else {
    Pass "RFQ award шуд (awarded)"
}
$orders = @($award.orders)
if ($orders.Count -ne 1 -or "$($orders[0].status)" -ne "draft") {
    Abort "award бояд 1 PO-и draft медод (гирифта шуд $($orders.Count))"
}
$script:Created.po = "$($orders[0].id)"
Info "PO сохта шуд: number=$($orders[0].number) total=$($orders[0].total_amount)"

$pr = Get-Manage "/procurement/purchase-requests/$($script:Created.pr)/"
Test-DocState -Doc $pr -ExpectedId $script:Created.pr -ExpectedStatus "fully_sourced" -Label "PR (пас аз award)"
$pr = Invoke-Versioned "/procurement/purchase-requests/$($script:Created.pr)/" "close" @{} "close-и PR"
Test-DocState -Doc $pr -ExpectedId $script:Created.pr -ExpectedStatus "closed" -Label "PR (баста шуд)"
Invoke-StepGate 12

# --- 13. PO: submit -> approve (корбари дуюм) -> issue ------------------------
$po = Invoke-Versioned "/procurement/purchase-orders/$($script:Created.po)/" "submit" @{} "submit-и PO"
Test-DocState -Doc $po -ExpectedId $script:Created.po -ExpectedStatus "submitted" -Label "PO (пас аз submit)"
$po = Invoke-Versioned "/procurement/purchase-orders/$($script:Created.po)/" "approve" @{} "approve-и PO (корбари дуюм)" -AsApprover
Test-DocState -Doc $po -ExpectedId $script:Created.po -ExpectedStatus "approved" -Label "PO (approve бо корбари дуюм)"
$po = Invoke-Versioned "/procurement/purchase-orders/$($script:Created.po)/" "issue" @{} "issue-и PO"
Test-DocState -Doc $po -ExpectedId $script:Created.po -ExpectedStatus "issued" -Label "PO (фиристода шуд)"
$poLineId = "$(@($po.lines)[0].id)"
Invoke-StepGate 13

# --- 14. Интиқоли таъминкунанда ----------------------------------------------
# driver_name ҚАСДАН фиристода намешавад — PII дар smoke ҷой надорад.
$delivery = Set-Manage "POST" "/procurement/supplier-deliveries/" @{
    order = "$($script:Created.po)"
    delivery_reference = "DLV-$RunMarker"
    lines = @(
        @{ order_line = $poLineId; quantity_delivered = "100.000" }
    )
} "сохтани интиқол"
$script:Created.delivery = "$($delivery.id)"
Pass "интиқоли таъминкунанда сабт шуд (reference=DLV-$RunMarker, бе PII)"
Invoke-StepGate 14

# --- 15. GRN: create + receive (санҷиш ҳатмӣ) + inspect 90/6/4 ---------------
$grn = Set-Manage "POST" "/warehouse/goods-receipts/" @{
    warehouse = "$($script:Created.wh1)"
    order = "$($script:Created.po)"
    delivery = "$($script:Created.delivery)"
    lines = @(
        @{
            material = "$($script:Created.material)"
            quantity_received = "100.000"
            order_line = $poLineId
        }
    )
} "сохтани GRN"
$script:Created.grn = "$($grn.id)"
Test-DocState -Doc $grn -ExpectedId $script:Created.grn -ExpectedStatus "draft" -Label "GRN"
$grn = Invoke-Versioned "/warehouse/goods-receipts/$($script:Created.grn)/" "receive" @{
    require_inspection = $true
} "receive-и GRN"
Test-DocState -Doc $grn -ExpectedId $script:Created.grn -ExpectedStatus "inspection_pending" -Label "GRN (интизори санҷиш)"
$grnLineId = "$(@($grn.lines)[0].id)"
$inspection = Invoke-Versioned "/warehouse/goods-receipts/$($script:Created.grn)/" "inspect" @{
    notes = "phase6 smoke"
    lines = @(
        @{
            receipt_line_id = $grnLineId
            quantity_passed = "90.000"
            quantity_failed = "6.000"
            quantity_damaged = "4.000"
            reason = "нуқси намуна"
        }
    )
} "inspect-и GRN"
if ("$($inspection.status)" -ne "partial") {
    Fail "санҷиши қабул: status=$($inspection.status), интизор partial (90/6/4)"
} else {
    Pass "санҷиши қабул: тақсими 90/6/4 сабт шуд (partial; failed -> quarantine)"
}
$grn = Get-Manage "/warehouse/goods-receipts/$($script:Created.grn)/"
Test-DocState -Doc $grn -ExpectedId $script:Created.grn -ExpectedStatus "partially_accepted" -Label "GRN (пас аз санҷиш)"
Invoke-StepGate 15

# --- 16. GRN post -> PO partially_delivered (танҳо қабулшуда) -----------------
$grn = Invoke-Versioned "/warehouse/goods-receipts/$($script:Created.grn)/" "post" @{} "post-и GRN"
Test-DocState -Doc $grn -ExpectedId $script:Created.grn -ExpectedStatus "posted" -Label "GRN (пост шуд)"
$po = Get-Manage "/procurement/purchase-orders/$($script:Created.po)/"
Test-DocState -Doc $po -ExpectedId $script:Created.po -ExpectedStatus "partially_delivered" -Label "PO (пас аз пости GRN)"
Test-ReceivedQuantity -OrderLine (@($po.lines)[0]) -Expected "90"
Invoke-StepGate 16

# --- 17. StockItem: баланс аз ledger -----------------------------------------
function Get-StockItem([string]$WarehouseId) {
    $list = Invoke-Manage "GET" "/warehouse/stock-items/?warehouse=$WarehouseId&material=$($script:Created.material)&page_size=100"
    if ($list.status -ne 200) { return $null }
    return @($list.json.results) | Select-Object -First 1
}
Test-StockLevel -Item (Get-StockItem $script:Created.wh1) -OnHand "90" -Reserved "0" -Label "StockItem WH1 (пас аз GRN: танҳо 90 қабулшуда)"
Invoke-StepGate 17

# --- 18. Банд (reservation) --------------------------------------------------
$reservation = Set-Manage "POST" "/warehouse/reservations/" @{
    warehouse = "$($script:Created.wh1)"
    material = "$($script:Created.material)"
    quantity = "20.000"
    project = "$($script:Created.project)"
} "сохтани банд"
$script:Created.reservation = "$($reservation.id)"
Test-DocState -Doc $reservation -ExpectedId $script:Created.reservation -ExpectedStatus "active" -Label "банд"
Test-StockLevel -Item (Get-StockItem $script:Created.wh1) -OnHand "90" -Reserved "20" -Label "StockItem WH1 (пас аз банд)"
# Банди аз available зиёд бояд рад шавад — ҳимояи insufficient_stock.
Expect-ApiError -Name "банди аз available зиёд рад мешавад" -Method "POST" -Path "/warehouse/reservations/" `
    -Statuses @(409, 422) -Body @{
        warehouse = "$($script:Created.wh1)"
        material = "$($script:Created.material)"
        quantity = "1000.000"
    }
Invoke-StepGate 18

# --- 19. Додани мавод: create + submit + approve + issue ----------------------
$issue = Set-Manage "POST" "/warehouse/material-issues/" @{
    warehouse = "$($script:Created.wh1)"
    project = "$($script:Created.project)"
    reservation = "$($script:Created.reservation)"
    lines = @(
        @{
            material = "$($script:Created.material)"
            quantity = "30.000"
            unit = "$($script:Created.unit)"
        }
    )
} "сохтани ҳуҷҷати додани мавод"
$script:Created.issue = "$($issue.id)"
Test-DocState -Doc $issue -ExpectedId $script:Created.issue -ExpectedStatus "draft" -Label "додани мавод"
$issue = Invoke-Versioned "/warehouse/material-issues/$($script:Created.issue)/" "submit" @{} "submit-и додан"
Test-DocState -Doc $issue -ExpectedId $script:Created.issue -ExpectedStatus "requested" -Label "додани мавод (дархост)"
$issue = Invoke-Versioned "/warehouse/material-issues/$($script:Created.issue)/" "approve" @{} "approve-и додан (менеҷери анбор)" -AsApprover
Test-DocState -Doc $issue -ExpectedId $script:Created.issue -ExpectedStatus "approved" -Label "додани мавод (тасдиқ)"
$issue = Invoke-Versioned "/warehouse/material-issues/$($script:Created.issue)/" "issue" @{} "issue-и додан"
Test-DocState -Doc $issue -ExpectedId $script:Created.issue -ExpectedStatus "issued" -Label "додани мавод (дода шуд)"
$issueLineId = "$(@($issue.lines)[0].id)"
# Банд ҳангоми додан release шуд ва миқдор дода шуд: 90-30=60, reserved=0.
Test-StockLevel -Item (Get-StockItem $script:Created.wh1) -OnHand "60" -Reserved "0" -Label "StockItem WH1 (пас аз додан: банд release + 30 дода шуд)"
$reservation = Get-Manage "/warehouse/reservations/$($script:Created.reservation)/"
Test-DocState -Doc $reservation -ExpectedId $script:Created.reservation -ExpectedStatus "released" -Label "банд (release ҳангоми додан)"
Invoke-StepGate 19

# --- 20. Истеъмол: create + submit + approve ---------------------------------
$consumption = Set-Manage "POST" "/warehouse/material-consumptions/" @{
    issue = "$($script:Created.issue)"
    lines = @(
        @{ issue_line = $issueLineId; quantity = "25.000" }
    )
} "сохтани истеъмол"
$script:Created.consumption = "$($consumption.id)"
Test-DocState -Doc $consumption -ExpectedId $script:Created.consumption -ExpectedStatus "draft" -Label "истеъмол"
$consumption = Invoke-Versioned "/warehouse/material-consumptions/$($script:Created.consumption)/" "submit" @{} "submit-и истеъмол"
$consumption = Invoke-Versioned "/warehouse/material-consumptions/$($script:Created.consumption)/" "approve" @{} "approve-и истеъмол" -AsApprover
Test-DocState -Doc $consumption -ExpectedId $script:Created.consumption -ExpectedStatus "approved" -Label "истеъмол (тасдиқ шуд)"
Invoke-StepGate 20

# --- 21. Баргардонӣ: create + approve + receive -> close-и додан --------------
$matReturn = Set-Manage "POST" "/warehouse/material-returns/" @{
    issue = "$($script:Created.issue)"
    warehouse = "$($script:Created.wh1)"
    condition = "ok"
    lines = @(
        @{ issue_line = $issueLineId; quantity = "5.000" }
    )
} "сохтани баргардонӣ"
$script:Created.matReturn = "$($matReturn.id)"
$matReturn = Invoke-Versioned "/warehouse/material-returns/$($script:Created.matReturn)/" "approve" @{} "approve-и баргардонӣ" -AsApprover
$matReturn = Invoke-Versioned "/warehouse/material-returns/$($script:Created.matReturn)/" "receive" @{} "receive-и баргардонӣ"
Test-DocState -Doc $matReturn -ExpectedId $script:Created.matReturn -ExpectedStatus "received" -Label "баргардонӣ"
Test-StockLevel -Item (Get-StockItem $script:Created.wh1) -OnHand "65" -Reserved "0" -Label "StockItem WH1 (60 + 5 баргашта)"
$issue = Get-Manage "/warehouse/material-issues/$($script:Created.issue)/"
Test-DocState -Doc $issue -ExpectedId $script:Created.issue -ExpectedStatus "partially_returned" -Label "додани мавод (қисман баргашт)"
$issue = Invoke-Versioned "/warehouse/material-issues/$($script:Created.issue)/" "close" @{} "close-и додан"
Test-DocState -Doc $issue -ExpectedId $script:Created.issue -ExpectedStatus "closed" -Label "додани мавод (баста шуд)"
Invoke-StepGate 21

# --- 22. WebSocket + transfer: пайванд КУШОДА рӯйдоди realtime мегирад --------
# Огоҳиномаҳо АКТОРро истисно мекунанд (`_unique_recipients`), бинобар ин
# сокет аз номи КОРБАРИ ДУЮМ (approver) кушода мешавад ва transfer-ро owner
# иҷро мекунад — маҳз ҳамин тавр рӯйдод воқеан ба гиранда мерасад.
$wsClient = $null
if (-not $SkipWebSocket) {
    $ticketResult = Invoke-Manage "POST" "/notifications/ws-ticket/" @{} -AsApprover
    if ($ticketResult.status -ne 200 -or -not $ticketResult.json.ticket) {
        Fail "ws-ticket (approver) -> HTTP $($ticketResult.status) code=$(Get-ErrorCode $ticketResult)"
    } else {
        Pass "ws-ticket барои approver дода шуд (expires_in=$($ticketResult.json.expires_in)s; ticket чоп намешавад)"
        $wsBase = $Base -replace '^http', 'ws'
        $wsClient = Open-WsClient -WsUrl "$wsBase/ws/notifications/?ticket=$($ticketResult.json.ticket)" -Origin $Base
        if ($null -ne $wsClient) {
            Pass "WebSocket-и approver бо ticket кушода шуд (state=Open) — интизори рӯйдод"
        } else {
            Fail "WebSocket бо ticket кушода нашуд"
        }
    }
} else {
    Info "қадами WebSocket бо -SkipWebSocket гузаронида шуд (transfer мемонад)"
}

$transferResult = Invoke-Manage "POST" "/warehouse/transfers/" @{
    source_warehouse = "$($script:Created.wh1)"
    destination_warehouse = "$($script:Created.wh2)"
    lines = @(
        @{
            material = "$($script:Created.material)"
            quantity = "40.000"
            unit = "$($script:Created.unit)"
        }
    )
}
if ($transferResult.status -ne 201) {
    Abort "transfer -> HTTP $($transferResult.status) code=$(Get-ErrorCode $transferResult) $($transferResult.body)"
}
$movements = @($transferResult.json)
$posted = @($movements | Where-Object { "$($_.status)" -eq "posted" })
if ($movements.Count -eq 2 -and $posted.Count -eq 2) {
    Pass "transfer: ҷуфти атомии transfer_out + transfer_in ҳарду posted"
} else {
    Fail "transfer: $($movements.Count) ҳаракат, posted=$($posted.Count) (интизор 2/2)"
}
Test-StockLevel -Item (Get-StockItem $script:Created.wh1) -OnHand "25" -Reserved "0" -Label "StockItem WH1 (пас аз transfer 40)"
Test-StockLevel -Item (Get-StockItem $script:Created.wh2) -OnHand "40" -Reserved "0" -Label "StockItem WH2 (40 расид)"

if ($null -ne $wsClient) {
    # То 6 паём / 25s: саломномаи connection.ready гузаронда мешавад — қадам
    # танҳо бо РӮЙДОДИ ДОМЕН (warehouse.material_transfer.*) PASS мешавад.
    $domainEvent = ""
    $seenTypes = @()
    $deadline = (Get-Date).AddSeconds(25)
    for ($i = 0; $i -lt 6 -and -not $domainEvent -and (Get-Date) -lt $deadline; $i++) {
        $remaining = [int][Math]::Max(1000, ($deadline - (Get-Date)).TotalMilliseconds)
        $wsMessage = Receive-WsMessage -Client $wsClient -TimeoutMs $remaining
        if (-not $wsMessage.ok -or -not $wsMessage.text) { break }
        # Ду шакли паём: {"type":"notification","data":{type:<event>,...}} —
        # огоҳиномаи корбарӣ; {"type":"warehouse","data":{event:<event>,...}} —
        # пахши company-scope. Ҳарду ҳолат рӯйдоди пурраи доменро дар data доранд.
        $eventType = ""
        try {
            $parsedWs = $wsMessage.text | ConvertFrom-Json
            $eventType = "$($parsedWs.type)"
            $detail = "$($parsedWs.data.event)"
            if (-not $detail) { $detail = "$($parsedWs.data.type)" }
            if ($detail) { $eventType = $detail }
        } catch { }
        $seenTypes += $eventType
        if ($eventType -like "warehouse.material_transfer.*") { $domainEvent = $eventType }
    }
    if ($domainEvent) {
        Pass "рӯйдоди realtime-и transfer тавассути WebSocket расид (type=$domainEvent)"
    } else {
        Fail "рӯйдоди домении transfer нарасид (гирифта шуд: $($seenTypes -join ', '))"
    }
    try {
        $close = [System.Net.WebSockets.WebSocketCloseStatus]::NormalClosure
        [void]$wsClient.CloseAsync($close, "smoke done", [System.Threading.CancellationToken]::None).GetAwaiter().GetResult()
    } catch { }
    $wsClient.Dispose()
    $wsClient = $null

    # Ticket-и қалбакӣ бояд РАД шавад (handshake кушода намешавад).
    $wsBase = $Base -replace '^http', 'ws'
    $bad = Test-WsHandshake -WsUrl "$wsBase/ws/notifications/?ticket=not-a-real-ticket-$RunMarker" -Origin $Base -TimeoutMs 8000
    if (-not $bad.ok) {
        Pass "WebSocket бе эътимоднома рад шуд (state=$($bad.state))"
    } else {
        Fail "WebSocket ticket-и қалбакиро қабул кард — рад бояд мешуд"
    }
}
Invoke-StepGate 22

# --- 23. Барӯйхатгирӣ дар WH2: create + start + submit + approve + post ------
$count = Set-Manage "POST" "/warehouse/stock-counts/" @{
    warehouse = "$($script:Created.wh2)"
} "сохтани барӯйхатгирӣ"
$script:Created.count = "$($count.id)"
Test-DocState -Doc $count -ExpectedId $script:Created.count -ExpectedStatus "draft" -Label "барӯйхатгирӣ"
$count = Invoke-Versioned "/warehouse/stock-counts/$($script:Created.count)/" "start" @{} "start-и барӯйхатгирӣ (freeze + snapshot)"
Test-DocState -Doc $count -ExpectedId $script:Created.count -ExpectedStatus "in_progress" -Label "барӯйхатгирӣ (snapshot)"
$countRows = @($count.lines)
if ($countRows.Count -lt 1) { Abort "барӯйхатгирӣ: snapshot сатр надорад" }
$countedLines = @()
foreach ($row in $countRows) {
    $countedLines += , @{ line_id = "$($row.id)"; counted_quantity = "$($row.snapshot_quantity)" }
}
$count = Invoke-Versioned "/warehouse/stock-counts/$($script:Created.count)/" "submit" @{
    lines = $countedLines
} "submit-и шумориш (counted = snapshot)"
Test-DocState -Doc $count -ExpectedId $script:Created.count -ExpectedStatus "submitted" -Label "барӯйхатгирӣ (шуморида шуд)"
$count = Invoke-Versioned "/warehouse/stock-counts/$($script:Created.count)/" "approve" @{} "approve-и барӯйхатгирӣ" -AsApprover
$count = Invoke-Versioned "/warehouse/stock-counts/$($script:Created.count)/" "post" @{} "post-и барӯйхатгирӣ"
Test-CountPostedNoVariance -Count (Get-Manage "/warehouse/stock-counts/$($script:Created.count)/") -ExpectedId $script:Created.count
Invoke-StepGate 23

# --- 24. Таҷҳизот: category + create + assign + usage + return ----------------
$eqCategory = Set-Manage "POST" "/equipment/categories/" @{
    name = "Категорияи $RunMarker"
    code = "EC-$RunMarker"
} "сохтани категорияи таҷҳизот"
$script:Created.eqCategory = "$($eqCategory.id)"
$equipment = Set-Manage "POST" "/equipment/equipment/" @{
    code = "EQ-$RunMarker"
    name = "Кран $RunMarker"
    category = "$($eqCategory.id)"
    warehouse = "$($script:Created.wh1)"
    meter_type = "hours"
} "сохтани таҷҳизот"
$script:Created.equipment = "$($equipment.id)"
Test-DocState -Doc $equipment -ExpectedId $script:Created.equipment -ExpectedStatus "available" -Label "таҷҳизот"

$assignment = Set-Manage "POST" "/equipment/equipment/$($script:Created.equipment)/assign/" @{
    expected_version = $equipment.row_version
    project = "$($script:Created.project)"
    responsible = "$($script:OwnerId)"
} "assign-и таҷҳизот"
if ("$($assignment.status)" -eq "active") {
    Pass "таҷҳизот ба лоиҳа таъин шуд (assignment active)"
} else {
    Fail "assign: status=$($assignment.status), интизор active"
}
$equipment = Get-Manage "/equipment/equipment/$($script:Created.equipment)/"
Test-DocState -Doc $equipment -ExpectedId $script:Created.equipment -ExpectedStatus "assigned" -Label "таҷҳизот (пас аз assign)"

$usage = Set-Manage "POST" "/equipment/usage-logs/" @{
    equipment = "$($script:Created.equipment)"
    date = (Get-Date).ToString("yyyy-MM-dd")
    hours = "6.5"
    project = "$($script:Created.project)"
} "сабти истифода"
if ("$($usage.id)") {
    Pass "сабти истифода навишта шуд (hours=6.5; append-only)"
} else {
    Fail "сабти истифода: ҷавоб id надорад"
}

$assignment = Invoke-Versioned "/equipment/equipment/$($script:Created.equipment)/" "return" @{} "return-и таҷҳизот"
if ("$($assignment.status)" -eq "returned") {
    Pass "таҷҳизот баргардонда шуд (assignment returned)"
} else {
    Fail "return: status=$($assignment.status), интизор returned"
}
$equipment = Get-Manage "/equipment/equipment/$($script:Created.equipment)/"
Test-DocState -Doc $equipment -ExpectedId $script:Created.equipment -ExpectedStatus "available" -Label "таҷҳизот (пас аз return)"
Invoke-StepGate 24

# --- 25. Хизматрасонӣ: record + schedule + start + complete ------------------
$maintRecord = Set-Manage "POST" "/equipment/maintenance-records/" @{
    equipment = "$($script:Created.equipment)"
    kind = "preventive"
} "сохтани сабти хизматрасонӣ"
$script:Created.maintRecord = "$($maintRecord.id)"
Test-DocState -Doc $maintRecord -ExpectedId $script:Created.maintRecord -ExpectedStatus "planned" -Label "хизматрасонӣ"
$maintRecord = Invoke-Versioned "/equipment/maintenance-records/$($script:Created.maintRecord)/" "schedule" @{
    scheduled_at = (Get-Date).AddDays(1).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
} "schedule-и хизматрасонӣ"
Test-DocState -Doc $maintRecord -ExpectedId $script:Created.maintRecord -ExpectedStatus "scheduled" -Label "хизматрасонӣ (нақша)"
$maintRecord = Invoke-Versioned "/equipment/maintenance-records/$($script:Created.maintRecord)/" "start" @{} "start-и хизматрасонӣ"
Test-DocState -Doc $maintRecord -ExpectedId $script:Created.maintRecord -ExpectedStatus "in_progress" -Label "хизматрасонӣ (рафта истодааст)"
$equipment = Get-Manage "/equipment/equipment/$($script:Created.equipment)/"
Test-DocState -Doc $equipment -ExpectedId $script:Created.equipment -ExpectedStatus "maintenance" -Label "таҷҳизот (дар хизматрасонӣ)"
$maintRecord = Invoke-Versioned "/equipment/maintenance-records/$($script:Created.maintRecord)/" "complete" @{
    cost = "150.00"
    notes = "phase6 smoke"
} "complete-и хизматрасонӣ"
Test-DocState -Doc $maintRecord -ExpectedId $script:Created.maintRecord -ExpectedStatus "completed" -Label "хизматрасонӣ (анҷом)"
$equipment = Get-Manage "/equipment/equipment/$($script:Created.equipment)/"
Test-DocState -Doc $equipment -ExpectedId $script:Created.equipment -ExpectedStatus "available" -Label "таҷҳизот (пас аз хизматрасонӣ)"
Invoke-StepGate 25

# --- 26. Analytics: се домени Phase 6 ----------------------------------------
foreach ($view in @(
    "/procurement/analytics/summary/",
    "/procurement/analytics/suppliers/",
    "/procurement/analytics/purchase-orders/",
    "/warehouse/analytics/stock/",
    "/warehouse/analytics/consumption/",
    "/warehouse/analytics/movements/",
    "/equipment/analytics/"
)) {
    [void](Expect-Ok "analytics $view" $view)
}
Invoke-StepGate 26

# --- 27. Изолятсияи tenant ---------------------------------------------------
# 1) X-Company-ID-и ҷаълӣ натиҷаро тағйир намедиҳад — scope аз токен меояд.
$spoofed = Invoke-Api -Method "GET" -Url "$Api/procurement/suppliers/?search=$RunMarker" `
    -Headers @{ Authorization = $script:H.Authorization; "X-Company-ID" = "00000000-0000-4000-8000-000000000000" }
$honest = Invoke-Manage "GET" "/procurement/suppliers/?search=$RunMarker"
if ($spoofed.status -eq 200 -and $honest.status -eq 200 -and
    @($spoofed.json.results).Count -eq @($honest.json.results).Count) {
    Pass "X-Company-ID-и ҷаълӣ натиҷаро тағйир намедиҳад (scope аз токен)"
} else {
    Fail "изолятсия: X-Company-ID натиҷаро тағйир дод (HTTP $($spoofed.status))"
}
# 2) ID-и ширкати дигар/нобуда -> 404-и ЯКХЕЛА (ҳеҷ ифшои мавҷудият).
Expect-ApiError -Name "таъминкунандаи бегона/нобуда -> 404" -Method "GET" `
    -Path "/procurement/suppliers/00000000-0000-4000-8000-000000000000/" -Statuses @(404)
Expect-ApiError -Name "PO-и бегона/нобуда -> 404" -Method "GET" `
    -Path "/procurement/purchase-orders/00000000-0000-4000-8000-000000000000/" -Statuses @(404)
# 3) Истиноди cross-tenant дар сохтан рад мешавад (TenantPrimaryKeyRelatedField).
Expect-ApiError -Name "PR бо лоиҳаи бегона рад мешавад" -Method "POST" -Path "/procurement/purchase-requests/" `
    -Statuses @(400, 404) -Body @{
        project = "00000000-0000-4000-8000-000000000000"
        required_date = $requiredDate
    }
Invoke-StepGate 27

# --- 28. Маҳдудияти иҷозат + омодагии тозакунӣ --------------------------------
# 1) Бе токен -> 401/403.
$anon = Invoke-Api -Method "GET" -Url "$Api/procurement/suppliers/"
if ($anon.status -in @(401, 403)) {
    Pass "procurement бе токен рад шуд (HTTP $($anon.status))"
} else {
    Fail "procurement бе токен -> HTTP $($anon.status) (интизор 401/403)"
}
$anonWh = Invoke-Api -Method "GET" -Url "$Api/warehouse/stock-items/"
if ($anonWh.status -in @(401, 403)) {
    Pass "warehouse бе токен рад шуд (HTTP $($anonWh.status))"
} else {
    Fail "warehouse бе токен -> HTTP $($anonWh.status) (интизор 401/403)"
}
# 2) Токени қалбакӣ -> 401.
$garbage = Invoke-Api -Method "GET" -Url "$Api/equipment/equipment/" `
    -Headers @{ Authorization = "Bearer not-a-real-token-$RunMarker" }
if ($garbage.status -in @(401, 403)) {
    Pass "токени қалбакӣ рад шуд (HTTP $($garbage.status))"
} else {
    Fail "токени қалбакӣ -> HTTP $($garbage.status) (интизор 401/403)"
}
# 3) Маҳдудияти воқеии дохилитенантӣ (SoD) дар қадами 8 санҷида шуд:
#    муаллифи PR худро тасдиқ карда наметавонад (422 self_approval_forbidden).

# Омодагии тозакунӣ: феҳрист пур аст ва ҷустуҷӯи маркерӣ решаҳоро меёбад.
$readiness = @()
foreach ($pair in @(
    @{ k = "project"; label = "лоиҳа" },
    @{ k = "supplier"; label = "таъминкунанда" },
    @{ k = "material"; label = "мавод" },
    @{ k = "wh1"; label = "анбори WH1" },
    @{ k = "wh2"; label = "анбори WH2" },
    @{ k = "pr"; label = "PR" },
    @{ k = "po"; label = "PO" },
    @{ k = "grn"; label = "GRN" },
    @{ k = "issue"; label = "додани мавод" },
    @{ k = "count"; label = "барӯйхатгирӣ" },
    @{ k = "equipment"; label = "таҷҳизот" }
)) {
    if (-not $script:Created[$pair.k]) { $readiness += "$($pair.label) сабт нашудааст" }
}
if ($readiness.Count -eq 0) {
    Pass "феҳристи тозакунӣ пур аст (решаҳо + гардиш)"
} else {
    Fail "омодагии тозакунӣ: $($readiness -join '; ')"
}
$markedSuppliers = Invoke-Manage "GET" "/procurement/suppliers/?search=$RunMarker&page_size=100"
$matched = @(@($markedSuppliers.json.results) | Where-Object { "$($_.id)" -eq $script:Created.supplier })
if ($markedSuppliers.status -eq 200 -and $matched.Count -ge 1) {
    Pass "ҷустуҷӯи маркерӣ таъминкунандаи run-ро меёбад (-CleanupOnly кор мекунад)"
} else {
    Fail "ҷустуҷӯи маркерӣ таъминкунандаро наёфт (HTTP $($markedSuppliers.status)) — -CleanupOnly кор намекунад"
}
Invoke-StepGate 28

} catch {
    # Се синфи хато ҷудо мешаванд, вале ҲАМА exit-ро ғайрисифр мекунанд ва
    # finally тозакуниро мегузаронад.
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
    Write-Host "PHASE-6 SMOKE: FAIL ($($script:Passed) санҷиш гузашт; cleanup=$(if ($script:CleanupFail) { 'FAIL' } else { 'OK' }); marker=$RunMarker)" -ForegroundColor Red
    exit 1
}
Write-Host "PHASE-6 SMOKE: PASS ($($script:Passed) санҷиш; $TotalSteps қадам; cleanup OK; marker=$RunMarker)" -ForegroundColor Green
exit 0
