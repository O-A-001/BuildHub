<#
BuildHub — smoke-и Phase 3 (Sales CRM) бар зидди stack-и ЗИНДА.

Скрипт тамоми занҷири фурӯшро аз аввал то охир мегузаронад:

    login -> select-company -> изолятсияи tenant -> луғатҳо
          -> тамос -> дубликат -> lead -> таъин -> тасдиқи сифат -> табдил
          -> мутобиқати объект -> таваҷҷуҳ -> объекти асосӣ
          -> марҳилаи deal (дуруст ва нодуруст)
          -> фаъолият -> намоиш (таъин -> тасдиқ -> анҷом)
          -> банд (hold -> ихтилофи дуюм -> тасдиқ)
          -> timeline -> analytics
          -> замима (боркунӣ/боргирӣ) -> воридот -> содирот
          -> ихтилофи версия (409) -> рӯйдоди WebSocket

*** ТРАНЗАКСИОНӢ ***. Тамоми ҷараён дар try/finally меравад: тозакунӣ
(`Invoke-SmokeCleanup`) ҲАМЕША иҷро мешавад — ҳам дар PASS, ҳам дар FAIL, ҳам
дар хатои ғайричашмдошт. Ҳар объекти сохташаванда маркери ЯГОНАИ run-ро
(`SMOKE-<timestamp>-<random>`) дар майдони матнии ҷустуҷӯшаванда мегирад ва
ID-и он дар феҳристи хотиравӣ сабт мешавад. Тозакунӣ танҳо ҳамин ID-ҳо ва
объектҳои бо ҳамин маркер ёфтшударо мерасонад ба ҳолати хотимавӣ:

    release/cancel банд -> cancel намоиш/фаъолият -> reject таваҷҷуҳ
    -> mark-lost deal -> lead (lost) -> archive тамос -> archive замима
    -> cancel import job (агар то коркард бошад).

DELETE дар API мавҷуд нест (қоидаи домен) — «тоза» маънои ҳолати хотимавии
ғайрифаъолро дорад: контакт/замимаи бойгонӣ аз рӯйхат пинҳон мешавад, lead/deal
дар ҳолати lost, банд released, намоиш/фаъолият cancelled, таваҷҷуҳ rejected.
Дар охири тозакунӣ санҷиши боқимонда меравад: агар ягон объекти ФАЪОЛ бо
маркери run монда бошад — exit ғайрисифр.

Пешниёз (stack бархоста ва seed иҷрошуда):
    docker compose up -d
    docker compose exec backend python manage.py seed_foundation --demo
    docker compose exec backend python manage.py seed_property_inventory --demo
    docker compose exec backend python manage.py seed_sales_crm --demo

Истифода:
    powershell -ExecutionPolicy Bypass -File infrastructure/scripts/phase3-smoke.ps1
    powershell ... -File phase3-smoke.ps1 -BaseUrl http://localhost:8091
    powershell ... -File phase3-smoke.ps1 -FailAfterStep 20        # санҷиши cleanup
    powershell ... -File phase3-smoke.ps1 -CleanupOnly -RunMarker SMOKE-260728120000-ab12

Параметрҳо:
    -BaseUrl        сарчашмаи ҲАМАИ URL-ҳо (пешфарз http://localhost:8081 ё
                    порт аз .env). WebSocket низ аз ҳамин сохта мешавад.
    -FailAfterStep  N — пас аз қадами N хатои ҚАСДОНА мепартояд. ТАНҲО барои
                    санҷиши тозакунӣ: исбот мекунад, ки cleanup дар FAIL ҳам
                    иҷро мешавад.
    -CleanupOnly    ҳамроҳи -RunMarker: танҳо тозакунии объектҳои run-и
                    номбурда. ТАНҲО дар муҳити dev/test истифода шавад.

МАХФИЯТ. Скрипт ҲЕҶ ГОҲ чоп намекунад: токени дастрасӣ/навсозӣ, URL-и пурраи
presigned (имзо дар query аст), почта ва телефони контакт. Ҳар URL-и берунӣ
пеш аз чоп бо `Hide-Query` бурида мешавад. Маркери run махфӣ НЕСТ — вай маҳз
барои ҷустуҷӯи ошкоро пешбинӣ шудааст.

ФАЙЛ БО UTF-8 BOM нигоҳ дошта мешавад: PowerShell 5.1 бе BOM матни кириллӣ ва
тоҷикиро вайрон мехонад. Скрипт дар PowerShell 5.1 ВА pwsh 7 кор мекунад.
#>
param(
    [string]$BaseUrl = "",
    [int]$Port = 0,
    [string]$Email = "owner@demo.buildhub.local",
    [string]$Password = "DemoOwner!2026",
    [int]$FailAfterStep = 0,
    [switch]$CleanupOnly,
    [string]$RunMarker = ""
)

# Ҳар хатои ғайричашмдошт фавран боло мебарояд; ҳолатҳои ИНТИЗОРШАВАНДАИ хато
# (409, 401, 403) тавассути `Invoke-Api` идора мешаванд ва ҳеҷ гоҳ намепаранд.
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
$WsBase = $Base -replace "^http", "ws"

if ($FailAfterStep -lt 0 -or $FailAfterStep -gt 34) {
    Write-Host "ХАТО: -FailAfterStep бояд дар 1..34 бошад (34 қадам мавҷуд аст)." -ForegroundColor Red
    exit 2
}

# --- маркери run -------------------------------------------------------------
# Ҳар иҷро маркери ягона мегирад: SMOKE-<yyMMddHHmmss>-<random>. Вай ба ҳар
# объекти сохташаванда дар майдони матнии ҶУСТУҶӮШАВАНДА гузошта мешавад
# (title/note/comment/subject/last_name/filename), то ки тозакунӣ ва санҷиши
# боқимонда ТАНҲО объектҳои ҳамин run-ро ёбад.
if (-not $RunMarker) {
    if ($CleanupOnly) {
        Write-Host "ХАТО: -CleanupOnly бе -RunMarker маъно надорад." -ForegroundColor Red
        exit 2
    }
    $randPart = -join ((97..122) + (48..57) | Get-Random -Count 6 | ForEach-Object { [char]$_ })
    $RunMarker = "SMOKE-$(Get-Date -Format 'yyMMddHHmmss')-$randPart"
}
if ($RunMarker -notmatch '^SMOKE-\d{12}-[a-z0-9]{4,12}$') {
    # Ҳимоя аз маркери «фарох»: cleanup бо сатри дилхоҳ метавонист объектҳои
    # бегонаро ба ҷустуҷӯ афтонад. Формат қатъист.
    Write-Host "ХАТО: RunMarker бояд формати SMOKE-<12 рақам>-<random> дошта бошад." -ForegroundColor Red
    exit 2
}

$script:Fail = 0
$script:Passed = 0
$script:CleanupFail = $false
$script:FaultFired = $false
$script:LastStep = 0
$script:H = $null
$script:LostReasonId = $null
$Suffix = (Get-Date -Format "yyMMddHHmmss")

# Феҳристи ID-ҳои сохташуда — манбаи асосии тозакунӣ. Ҷустуҷӯи маркерӣ танҳо
# пуркунанда аст (масалан, контактҳое, ки job-и воридот дар сервер сохтааст).
$script:Created = @{
    reservation = @()
    showing     = @()
    activity    = @()
    interest    = @()
    opportunity = @()
    lead        = @()
    contact     = @()
    attachment  = @()
    import      = @()
    export      = @()
}

function Register-SmokeId([string]$Kind, $Id) {
    if ($null -eq $Id -or "$Id" -eq "") { return }
    $script:Created[$Kind] = @($script:Created[$Kind]) + @("$Id")
}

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

Пештар ин ҷо `exit 1` меистод — ҳоло Abort маҳз THROW мекунад, то идоракунӣ
ба catch/finally-и берунӣ гузарад ва тозакунӣ ҲАТМАН иҷро шавад. Матни махсуси
SMOKE_ABORT ба catch мегӯяд, ки паём аллакай чоп шудааст.
#>
function Abort([string]$Message) {
    Fail $Message
    throw "SMOKE_ABORT::$Message"
}

<#
Fault injection (-FailAfterStep N): пас аз қадами N хатои қасдона.

`-ge` ба ҷои `-eq` меистад, то параметри аз қадами охирин калонтар ҳам кор
кунад; парчами `FaultFired` такрори партобро манъ мекунад. Ин танҳо воситаи
санҷиши тозакунӣ аст ва ба ҷараёни муқаррарӣ ($FailAfterStep = 0) дахл надорад.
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

Маҳз дар query имзои presigned ва токени WebSocket меистанд — чопи URL-и пурра
ба маънои гузоштани калиди дастрасӣ дар лог мебуд.
#>
function Hide-Query([string]$Url) {
    if (-not $Url) { return "<холӣ>" }
    try {
        $u = [Uri]$Url
        return "$($u.Scheme)://$($u.Host):$($u.Port)$($u.AbsolutePath) (query пинҳон)"
    } catch {
        return "<URL-и нохондашаванда>"
    }
}

<#
Бадани ҷавобро ҲАМЕША ҳамчун UTF-8 мехонад.

`Invoke-WebRequest`-и PowerShell 5.1 ҳангоми набудани `charset` дар
`Content-Type` матнро ҳамчун ISO-8859-1 рамзкушоӣ мекунад — ва API-и мо маҳз
`application/json`-и бе `charset` медиҳад. Бе ин ҳар номи тоҷикӣ дар лог ҳамчун
«Ð¢ÐµÑÑ» пайдо мешуд ва муқоисаи матнӣ бемаъно мегашт.
#>
function Read-Utf8Content($Response) {
    $stream = $Response.RawContentStream
    if ($null -eq $stream -or $stream.Length -eq 0) { return "" }
    $bytes = New-Object byte[] $stream.Length
    $stream.Position = 0
    [void]$stream.Read($bytes, 0, $bytes.Length)
    return [System.Text.Encoding]::UTF8.GetString($bytes)
}

<#
Дархости API, ки ҲЕҶ ГОҲ намепарад.

Бармегардонад: @{ status; body; json }. Маҳз ҳамин ба скрипт имкон медиҳад, ки
ҳолатҳои ИНТИЗОРШАВАНДАИ хаторо (409 ихтилоф, 401 бе токен) ҳамчун натиҷаи
дуруст санҷад, дар ҳоле ки `$ErrorActionPreference = "Stop"` фаъол аст.
#>
function Invoke-Api {
    param(
        [Parameter(Mandatory = $true)][string]$Method,
        [Parameter(Mandatory = $true)][string]$Url,
        [hashtable]$Headers = @{},
        $Body = $null,
        [string]$ContentType = "application/json; charset=utf-8"
    )
    $arguments = @{
        Uri             = $Url
        Method          = $Method
        Headers         = $Headers
        UseBasicParsing = $true
        TimeoutSec      = 60
    }
    if ($null -ne $Body) {
        $json = if ($Body -is [string]) { $Body } else { $Body | ConvertTo-Json -Depth 8 }
        # Матни тоҷикӣ бояд ҲАТМАН UTF-8 равад: PS 5.1 сатрро бе ин ба кодировкаи
        # системавӣ табдил медиҳад ва сервер сатри вайроншуда мегирад.
        $arguments["Body"] = [System.Text.Encoding]::UTF8.GetBytes($json)
        $arguments["ContentType"] = $ContentType
    }
    try {
        $response = Invoke-WebRequest @arguments
        $content = Read-Utf8Content $response
    } catch {
        $webResponse = $_.Exception.Response
        if ($null -eq $webResponse) {
            return @{ status = 0; body = "$($_.Exception.Message)"; json = $null }
        }
        # *** ЧАРО БАДАНИ ХАТО АЗ `ErrorDetails` ГИРИФТА МЕШАВАД ***
        # PowerShell 5.1 бадани ҷавоби ХАТОро худаш пурра мехонад ва ба
        # `$_.ErrorDetails.Message` мегузорад. Баъд аз он `GetResponseStream()`
        # дар EOF аст ва сатри ХОЛӢ медиҳад — яъне скрипт `error.code`-ро ҳеҷ
        # гоҳ намедид ва ҳар санҷиши коди хато хомӯшона бемаъно мешуд (статус
        # дуруст, код ҳамеша «»). Матн он ҷо ҳамчун Latin-1 рамзкушоӣ шудааст,
        # бинобар ин байтҳо баргардонида ва аз нав ҳамчун UTF-8 хонда мешаванд.
        # *** ФАРҚИ PS 5.1 / pwsh 7 ***: pwsh 7 `ErrorDetails.Message`-ро аллакай
        # ҳамчун UTF-8-и дуруст медиҳад — гардиши Latin-1 он ҷо матнро ВАЙРОН
        # мекард, барои ҳамин вай танҳо дар Desktop edition иҷро мешавад.
        $content = "$($_.ErrorDetails.Message)"
        if ([string]::IsNullOrEmpty($content)) {
            $reader = $null
            try {
                $stream = $webResponse.GetResponseStream()
                $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::UTF8)
                $content = $reader.ReadToEnd()
            } catch {
                $content = ""
            } finally {
                if ($reader) { $reader.Close() }
            }
        } elseif ($PSVersionTable.PSEdition -eq "Desktop") {
            $content = [System.Text.Encoding]::UTF8.GetString(
                [System.Text.Encoding]::GetEncoding(28591).GetBytes($content)
            )
        }
        $parsed = $null
        try { $parsed = $content | ConvertFrom-Json } catch { $parsed = $null }
        return @{ status = [int]$webResponse.StatusCode; body = $content; json = $parsed }
    }
    $parsedOk = $null
    try { $parsedOk = $content | ConvertFrom-Json } catch { $parsedOk = $null }
    return @{ status = [int]$response.StatusCode; body = $content; json = $parsedOk }
}

<# Коди хато аз лифофаи ягонаи `{"error":{code,...}}`. #>
function Get-ErrorCode($Result) {
    if ($null -eq $Result.json) { return "" }
    if ($null -eq $Result.json.error) { return "" }
    return "$($Result.json.error.code)"
}

<# Кӯтоҳ: дархости муваффақ ё FAIL-и фаҳмо. #>
function Expect-Ok {
    param([string]$Name, [string]$Method, [string]$Url, [hashtable]$Headers, $Body = $null)
    $result = Invoke-Api -Method $Method -Url $Url -Headers $Headers -Body $Body
    if ($result.status -ge 200 -and $result.status -lt 300) {
        Pass $Name
        return $result.json
    }
    Fail "${Name}: HTTP $($result.status) code=$(Get-ErrorCode $result)"
    return $null
}

<# Кӯтоҳ: ҳолати ИНТИЗОРШАВАНДАИ хато бо коди муайян. #>
function Expect-Error {
    param(
        [string]$Name, [string]$Method, [string]$Url, [hashtable]$Headers,
        $Body = $null, [int]$Status, [string[]]$Codes = @()
    )
    $result = Invoke-Api -Method $Method -Url $Url -Headers $Headers -Body $Body
    if ($result.status -ne $Status) {
        Fail "${Name}: интизор HTTP $Status, гирифта шуд $($result.status)"
        return
    }
    $code = Get-ErrorCode $result
    if ($Codes.Count -gt 0 -and $Codes -notcontains $code) {
        Fail "${Name}: интизор коди [$($Codes -join ', ')], гирифта шуд «$code»"
        return
    }
    Pass "$Name (HTTP $Status, code=$code)"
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

<# Сатрҳои рӯйхатро бо URL-и додашуда мегирад (барои ҷустуҷӯи маркерӣ). #>
function Get-MarkerRows([string]$Url) {
    $res = Invoke-Api -Method "GET" -Url $Url -Headers $script:H
    if ($res.status -ne 200 -or $null -eq $res.json) { return @() }
    return @($res.json.results)
}

<# ID-ҳои феҳрист + ID-ҳои аз ҷустуҷӯ ёфтшуда, бе такрор. #>
function Merge-SmokeIds([string]$Kind, $Rows) {
    $ids = @($script:Created[$Kind]) + @(@($Rows) | ForEach-Object { "$($_.id)" })
    return @($ids | Where-Object { $_ } | Select-Object -Unique)
}

<# Сабаби бохт барои mark-lost — аз луғат, як бор. #>
function Get-LostReasonId {
    if ($script:LostReasonId) { return $script:LostReasonId }
    $reasons = Invoke-Api -Method "GET" -Url "$Api/crm/lost-reasons/?page_size=5" -Headers $script:H
    if ($reasons.status -eq 200 -and $reasons.json.results.Count -ge 1) {
        $script:LostReasonId = "$($reasons.json.results[0].id)"
    }
    return $script:LostReasonId
}

<#
Як объектро ба ҳолати тоза мерасонад. IDEMPOTENT аз рӯи сохт:

    GET -> 404 = аллакай нест = муваффақ
        -> аллакай тоза (IsClean) = муваффақ, амал НАМЕРАВАД
        -> вагарна амал (Invoke) -> 2xx = муваффақ
        -> дар ғайри ин ҳолат GET-и такрорӣ: агар ҳоло тоза бошад (пойга бо
           иҷрои параллел ё retry) — муваффақ, вагарна CLEANUP-FAIL.

Ҳар нокомӣ exit-и скриптро ғайрисифр мекунад — тозакунии «нимкора» пинҳон
намешавад.
#>
function Clear-SmokeObject {
    param(
        [string]$Label,
        [string]$Id,
        [string]$DetailUrl,
        [scriptblock]$IsClean,
        [scriptblock]$Action
    )
    $row = Invoke-Api -Method "GET" -Url $DetailUrl -Headers $script:H
    if ($row.status -eq 404) { Write-CleanupOk "$Label $Id аллакай нест (404)"; return }
    if ($row.status -ne 200) {
        Write-CleanupFail "$Label ${Id}: хондан нашуд (HTTP $($row.status) code=$(Get-ErrorCode $row))"
        return
    }
    if (& $IsClean $row.json) {
        Write-CleanupOk "$Label $Id аллакай тоза (ҳолат=$($row.json.status))"
        return
    }
    $act = & $Action $row.json
    if ($null -eq $act) {
        # API барои ин навъ амали тозакунӣ надорад (масалан, export job) —
        # ин нокомӣ нест, вале ошкоро қайд мешавад.
        Write-CleanupOk "$Label ${Id}: API амали тозакунӣ надорад (ҳолат=$($row.json.status)) — гузашта шуд"
        return
    }
    if ($act.status -ge 200 -and $act.status -lt 300) {
        Write-CleanupOk "$Label $Id тоза шуд"
        return
    }
    $again = Invoke-Api -Method "GET" -Url $DetailUrl -Headers $script:H
    if ($again.status -eq 404 -or ($again.status -eq 200 -and (& $IsClean $again.json))) {
        Write-CleanupOk "$Label $Id тоза шуд (амал такрорӣ буд: HTTP $($act.status))"
        return
    }
    Write-CleanupFail "$Label ${Id}: амал нашуд (HTTP $($act.status) code=$(Get-ErrorCode $act))"
}

<#
Санҷиши боқимонда: пас аз тозакунӣ бо ҶУСТУҶӮИ API тасдиқ мекунад, ки ягон
объекти ФАЪОЛ бо маркери run намондааст. «Фаъол» = ҳолати ғайрихотимавӣ.
Контакт/замимаи бойгонишуда аз рӯйхат ПИНҲОН аст, бинобар ин ҳар сатри
ёфтшудаи онҳо худ аз худ боқимонда аст. Lead-и converted/lost, deal-и lost,
намоиши completed қасдан «тоза» ҳисоб мешаванд: DELETE дар домен нест ва
таърих нигоҳ дошта мешавад.
#>
function Test-SmokeResidue {
    $residue = @()
    foreach ($contactRow in (Get-MarkerRows "$Api/crm/contacts/?search=$RunMarker&page_size=100")) {
        $residue += "contact $($contactRow.id) (дар рӯйхат монд — бойгонӣ нашудааст)"
    }
    foreach ($leadRow in (Get-MarkerRows "$Api/crm/leads/?search=$RunMarker&page_size=100")) {
        if ("$($leadRow.status)" -notin @("lost", "converted", "unqualified", "archived")) {
            $residue += "lead $($leadRow.id) (ҳолат=$($leadRow.status))"
        }
    }
    foreach ($oppRow in (Get-MarkerRows "$Api/crm/opportunities/?search=$RunMarker&page_size=100")) {
        if ("$($oppRow.status)" -notin @("won", "lost", "cancelled", "archived")) {
            $residue += "opportunity $($oppRow.id) (ҳолат=$($oppRow.status))"
        }
    }
    foreach ($intRow in (Get-MarkerRows "$Api/crm/unit-interests/?search=$RunMarker&page_size=100")) {
        if (($intRow.is_active -ne $false) -and ("$($intRow.interest_level)" -ne "rejected")) {
            $residue += "unit-interest $($intRow.id) (level=$($intRow.interest_level))"
        }
    }
    foreach ($actRow in (Get-MarkerRows "$Api/crm/activities/?search=$RunMarker&page_size=100")) {
        if ("$($actRow.status)" -notin @("completed", "cancelled", "missed")) {
            $residue += "activity $($actRow.id) (ҳолат=$($actRow.status))"
        }
    }
    foreach ($showRow in (Get-MarkerRows "$Api/crm/showings/?search=$RunMarker&page_size=100")) {
        if ("$($showRow.status)" -notin @("completed", "cancelled", "no_show")) {
            $residue += "showing $($showRow.id) (ҳолат=$($showRow.status))"
        }
    }
    foreach ($resRow in (Get-MarkerRows "$Api/reservations/?search=$RunMarker&page_size=100")) {
        if ("$($resRow.status)" -notin @("released", "cancelled", "converted_to_contract")) {
            $residue += "reservation $($resRow.id) (ҳолат=$($resRow.status))"
        }
    }
    # Замима ва import job майдони search надоранд — рӯйхат мустақиман аз рӯи
    # маркер дар title/original_filename полоида мешавад (танҳо сатрҳои ҳамин run).
    foreach ($attRow in (Get-MarkerRows "$Api/crm/attachments/?page_size=100")) {
        if ("$($attRow.title)" -like "*$RunMarker*") {
            $residue += "attachment $($attRow.id) (дар рӯйхат монд — бойгонӣ нашудааст)"
        }
    }
    foreach ($impRow in (Get-MarkerRows "$Api/crm/imports/?page_size=100")) {
        if ("$($impRow.original_filename)" -like "*$RunMarker*" -and
            "$($impRow.status)" -notin @("completed", "completed_with_errors", "failed", "cancelled", "expired")) {
            $residue += "import $($impRow.id) (ҳолат=$($impRow.status))"
        }
    }
    return @($residue)
}

<#
Тозакунии пурраи run бо тартиби бехатари вобастагӣ:

    банд -> намоиш -> фаъолият -> таваҷҷуҳ -> deal -> lead -> тамос
    -> замима -> import job (-> export job: API бекоркунӣ надорад).

Аввал банд озод мешавад, вагарна объект (unit) «reserved» мемонд ва иҷрои
навбатии smoke объекти дастрас намеёфт. Таваҷҷуҳ пеш аз deal рад мешавад
(reject парчами is_primary-ро низ хомӯш мекунад), deal пеш аз lead баста
мешавад, тамос дар охири занҷири CRM бойгонӣ мешавад — то ки ҳеҷ амал ба
объекти аллакай бойгонишуда такя накунад.

ТАНҲО ID-ҳои феҳристи ҳамин run + сатрҳои бо маркери ҳамин run ёфтшуда.
#>
function Invoke-SmokeCleanup {
    Write-Host ""
    Write-Host "Тозакунӣ (RunMarker=$RunMarker)..." -ForegroundColor Cyan

    if ($null -eq $script:H) {
        $total = 0
        foreach ($kind in $script:Created.Keys) { $total += @($script:Created[$kind]).Count }
        if ($total -gt 0) {
            Write-CleanupFail "session нест, вале $total объект сабт шудааст — тоза карда намешавад"
        } else {
            Write-CleanupOk "то login чизе сохта нашудааст — тозакунӣ лозим нест"
        }
        return
    }

    $cleanupReason = "smoke cleanup $RunMarker"

    # --- 1. Бандҳо -----------------------------------------------------------
    $rows = @(Get-MarkerRows "$Api/reservations/?search=$RunMarker&page_size=100")
    foreach ($oid in (Merge-SmokeIds "reservation" $rows)) {
        Clear-SmokeObject -Label "reservation" -Id $oid -DetailUrl "$Api/reservations/$oid/" `
            -IsClean { param($j) "$($j.status)" -in @("released", "cancelled", "converted_to_contract") } `
            -Action {
                param($j)
                if ("$($j.status)" -in @("pending", "active", "confirmed")) {
                    return Invoke-Api -Method "POST" -Url "$Api/reservations/$($j.id)/release/" -Headers $script:H `
                        -Body @{ reason = $cleanupReason; expected_version = $j.row_version }
                }
                # draft/expired бо release пӯшида намешаванд — cancel меравад.
                return Invoke-Api -Method "POST" -Url "$Api/reservations/$($j.id)/cancel/" -Headers $script:H `
                    -Body @{ reason = $cleanupReason; expected_version = $j.row_version }
            }
    }

    # --- 2. Намоишҳо ---------------------------------------------------------
    $rows = @(Get-MarkerRows "$Api/crm/showings/?search=$RunMarker&page_size=100")
    foreach ($oid in (Merge-SmokeIds "showing" $rows)) {
        Clear-SmokeObject -Label "showing" -Id $oid -DetailUrl "$Api/crm/showings/$oid/" `
            -IsClean { param($j) "$($j.status)" -in @("completed", "cancelled", "no_show") } `
            -Action {
                param($j)
                return Invoke-Api -Method "POST" -Url "$Api/crm/showings/$($j.id)/cancel/" -Headers $script:H `
                    -Body @{ reason = $cleanupReason; expected_version = $j.row_version }
            }
    }

    # --- 3. Фаъолиятҳо -------------------------------------------------------
    $rows = @(Get-MarkerRows "$Api/crm/activities/?search=$RunMarker&page_size=100")
    foreach ($oid in (Merge-SmokeIds "activity" $rows)) {
        Clear-SmokeObject -Label "activity" -Id $oid -DetailUrl "$Api/crm/activities/$oid/" `
            -IsClean { param($j) "$($j.status)" -in @("completed", "cancelled", "missed") } `
            -Action {
                param($j)
                return Invoke-Api -Method "POST" -Url "$Api/crm/activities/$($j.id)/cancel/" -Headers $script:H `
                    -Body @{ reason = $cleanupReason; expected_version = $j.row_version }
            }
    }

    # --- 4. Таваҷҷуҳҳо -------------------------------------------------------
    $rows = @(Get-MarkerRows "$Api/crm/unit-interests/?search=$RunMarker&page_size=100")
    foreach ($oid in (Merge-SmokeIds "interest" $rows)) {
        Clear-SmokeObject -Label "unit-interest" -Id $oid -DetailUrl "$Api/crm/unit-interests/$oid/" `
            -IsClean { param($j) ($j.is_active -eq $false) -or ("$($j.interest_level)" -eq "rejected") } `
            -Action {
                param($j)
                return Invoke-Api -Method "POST" -Url "$Api/crm/unit-interests/$($j.id)/reject/" -Headers $script:H `
                    -Body @{ reason = $cleanupReason; expected_version = $j.row_version }
            }
    }

    # --- 5. Deal-ҳо (mark-lost — ягона роҳи хотимавии API) -------------------
    $rows = @(Get-MarkerRows "$Api/crm/opportunities/?search=$RunMarker&page_size=100")
    foreach ($oid in (Merge-SmokeIds "opportunity" $rows)) {
        Clear-SmokeObject -Label "opportunity" -Id $oid -DetailUrl "$Api/crm/opportunities/$oid/" `
            -IsClean { param($j) "$($j.status)" -in @("won", "lost", "cancelled", "archived") } `
            -Action {
                param($j)
                $lostReason = Get-LostReasonId
                if (-not $lostReason) { return @{ status = 0; body = "луғати lost-reasons холӣ аст"; json = $null } }
                return Invoke-Api -Method "POST" -Url "$Api/crm/opportunities/$($j.id)/mark-lost/" -Headers $script:H `
                    -Body @{
                        reason = $cleanupReason; lost_reason = $lostReason
                        lost_comment = $cleanupReason; expected_version = $j.row_version
                    }
            }
    }

    # --- 6. Lead-ҳо (converted/lost терминалӣ; боқӣ -> lost) -----------------
    $rows = @(Get-MarkerRows "$Api/crm/leads/?search=$RunMarker&page_size=100")
    foreach ($oid in (Merge-SmokeIds "lead" $rows)) {
        Clear-SmokeObject -Label "lead" -Id $oid -DetailUrl "$Api/crm/leads/$oid/" `
            -IsClean { param($j) "$($j.status)" -in @("lost", "converted", "unqualified", "archived") } `
            -Action {
                param($j)
                return Invoke-Api -Method "POST" -Url "$Api/crm/leads/$($j.id)/change-status/" -Headers $script:H `
                    -Body @{ to_status = "lost"; reason = $cleanupReason; expected_version = $j.row_version }
            }
    }

    # --- 7. Тамосҳо (аз ҷумла контактҳое, ки job-и воридот сохтааст) ---------
    $rows = @(Get-MarkerRows "$Api/crm/contacts/?search=$RunMarker&page_size=100")
    foreach ($oid in (Merge-SmokeIds "contact" $rows)) {
        Clear-SmokeObject -Label "contact" -Id $oid -DetailUrl "$Api/crm/contacts/$oid/" `
            -IsClean { param($j) ($null -ne $j.archived_at) -or ($j.is_active -eq $false) } `
            -Action {
                param($j)
                return Invoke-Api -Method "POST" -Url "$Api/crm/contacts/$($j.id)/archive/" -Headers $script:H `
                    -Body @{ reason = $cleanupReason; expected_version = $j.row_version }
            }
    }

    # --- 8. Замимаҳо ---------------------------------------------------------
    $rows = @(Get-MarkerRows "$Api/crm/attachments/?page_size=100") |
        Where-Object { "$($_.title)" -like "*$RunMarker*" }
    foreach ($oid in (Merge-SmokeIds "attachment" $rows)) {
        Clear-SmokeObject -Label "attachment" -Id $oid -DetailUrl "$Api/crm/attachments/$oid/" `
            -IsClean { param($j) $null -ne $j.archived_at } `
            -Action {
                param($j)
                return Invoke-Api -Method "POST" -Url "$Api/crm/attachments/$($j.id)/archive/" -Headers $script:H `
                    -Body @{ reason = $cleanupReason; expected_version = $j.row_version }
            }
    }

    # --- 9. Job-ҳои воридот (cancel танҳо то оғози коркард кор мекунад) ------
    $rows = @(Get-MarkerRows "$Api/crm/imports/?page_size=100") |
        Where-Object { "$($_.original_filename)" -like "*$RunMarker*" }
    foreach ($oid in (Merge-SmokeIds "import" $rows)) {
        Clear-SmokeObject -Label "import-job" -Id $oid -DetailUrl "$Api/crm/imports/$oid/" `
            -IsClean { param($j) "$($j.status)" -in @("completed", "completed_with_errors", "failed", "cancelled", "expired") } `
            -Action {
                param($j)
                return Invoke-Api -Method "POST" -Url "$Api/crm/imports/$($j.id)/cancel/" -Headers $script:H `
                    -Body @{ reason = $cleanupReason }
            }
    }

    # --- 10. Job-ҳои содирот — API бекоркунӣ НАДОРАД -------------------------
    # Job-и хурди smoke дар чанд сония худаш ба ҳолати хотимавӣ мерасад; ин ҷо
    # танҳо интизор карда, ҳолат тафтиш мешавад. Дар CleanupOnly job-и содирот
    # маркер надорад (API майдони матни озод намедиҳад) — танҳо феҳристи run.
    foreach ($oid in (Merge-SmokeIds "export" @())) {
        $exportRow = $null
        for ($tick = 0; $tick -lt 20; $tick++) {
            $poll = Invoke-Api -Method "GET" -Url "$Api/crm/exports/$oid/" -Headers $script:H
            if ($poll.status -eq 404) { $exportRow = $null; break }
            if ($poll.status -ne 200) { Start-Sleep -Milliseconds 500; continue }
            $exportRow = $poll.json
            if ("$($exportRow.status)" -in @("completed", "failed", "expired")) { break }
            Start-Sleep -Milliseconds 500
        }
        if ($null -eq $exportRow) {
            Write-CleanupOk "export-job $oid аллакай нест (404)"
        } elseif ("$($exportRow.status)" -in @("completed", "failed", "expired")) {
            Write-CleanupOk "export-job $oid дар ҳолати хотимавӣ ($($exportRow.status)); API бекоркунӣ надорад"
        } else {
            Write-CleanupFail "export-job ${oid}: дар 10s ба ҳолати хотимавӣ нарасид (ҳолат=$($exportRow.status))"
        }
    }

    # --- Санҷиши боқимонда ---------------------------------------------------
    $left = Test-SmokeResidue
    if ($left.Count -eq 0) {
        Write-Host "      cleanup: 0 объекти фаъол бо маркери $RunMarker монд" -ForegroundColor Green
    } else {
        foreach ($item in $left) { Write-CleanupFail "боқимонда: $item" }
    }
}

<#
Login + select-company барои режими -CleanupOnly. Токен чоп намешавад.
Дар ҷараёни муқаррарӣ ин корро худи қадамҳои 2–4 мекунанд.
#>
function Connect-SmokeSession {
    $auth = Invoke-Api -Method "POST" -Url "$Api/auth/login/" -Body @{ identifier = $Email; password = $Password }
    if ($auth.status -ne 200 -or -not $auth.json.access) { throw "SMOKE_ABORT::login: HTTP $($auth.status)" }
    $cid = "$($auth.json.companies[0].id)"
    if (-not $cid) { throw "SMOKE_ABORT::login: корбар узви ягон ширкат нест" }
    $scoped = Invoke-Api -Method "POST" -Url "$Api/auth/select-company/" `
        -Headers @{ Authorization = "Bearer $($auth.json.access)" } -Body @{ company_id = $cid }
    if ($scoped.status -ne 200) { throw "SMOKE_ABORT::select-company: HTTP $($scoped.status)" }
    $script:H = @{ Authorization = "Bearer $($scoped.json.access)"; "X-Company-ID" = $cid }
    Pass "login + select-company (session барои cleanup)"
}

# =============================================================================
# Оғоз
# =============================================================================

Write-Host ""
Write-Host "BuildHub Phase-3 (Sales CRM) smoke -> $Base" -ForegroundColor Cyan
Write-Host "RunMarker=$RunMarker" -ForegroundColor Cyan
Write-Host ""

if ($CleanupOnly) {
    # Режими танҳо-тозакунӣ: барои run-и қаблан нимкора монда. ТАНҲО dev/test.
    if (([Uri]$Base).Host -notin @("localhost", "127.0.0.1")) {
        Write-Host "ОГОҲӢ: -CleanupOnly танҳо барои муҳити dev/test пешбинӣ шудааст (host=$(([Uri]$Base).Host))." -ForegroundColor Yellow
    }
    try {
        Connect-SmokeSession
        Invoke-SmokeCleanup
    } catch {
        $message = "$_"
        if ($message -notlike "SMOKE_ABORT*") { Fail "cleanup-only: $message" }
        $script:CleanupFail = $true
    }
    Write-Host ""
    if ($script:Fail -ne 0 -or $script:CleanupFail) {
        Write-Host "PHASE-3 SMOKE (cleanup-only): FAIL" -ForegroundColor Red
        exit 1
    }
    Write-Host "PHASE-3 SMOKE (cleanup-only): PASS (marker=$RunMarker)" -ForegroundColor Green
    exit 0
}

# Тамоми ҷараён дар try меравад: finally тозакуниро ҲАМЕША иҷро мекунад —
# ҳам дар PASS, ҳам дар Abort, ҳам дар fault injection, ҳам дар хатои
# ғайричашмдошт. Ин аст маънои «транзаксионӣ» барои smoke.
try {

# --- 1. Саломатии стек -------------------------------------------------------
foreach ($path in @("/health/live/", "/health/ready/")) {
    $health = Invoke-Api -Method "GET" -Url "$Api$path"
    if ($health.status -eq 200) { Pass "health $path -> 200" } else { Fail "health $path -> $($health.status)" }
}
Invoke-StepGate 1

# --- 2. Воридшавӣ ------------------------------------------------------------
# Токен ҲЕҶ ГОҲ чоп намешавад — на дар PASS, на дар Info.
$login = Invoke-Api -Method "POST" -Url "$Api/auth/login/" -Body @{ identifier = $Email; password = $Password }
if ($login.status -ne 200 -or -not $login.json.access) { Abort "login: HTTP $($login.status)" }
Pass "login ($Email)"
$unscoped = "$($login.json.access)"
$companyId = "$($login.json.companies[0].id)"
$companyName = "$($login.json.companies[0].name)"
if (-not $companyId) { Abort "login: корбар узви ягон ширкат нест" }
Invoke-StepGate 2

# --- 3. Изолятсияи tenant бо токени то `select-company` ----------------------
# *** ЧАРО ИН ҶО 403 ИНТИЗОР НАМЕШАВАД ***
# Токени то `select-company` даъвои `company_id` надорад. Вале
# `resolve_request_tenant` (`apps/common/exceptions`-и ҳамсоя,
# `apps/common/tenancy.py`) қасдан як истиснои ошкоро дорад: агар корбар
# ФАҚАТ ЯК узвияти фаъол дошта бошад, ҳамон ширкат интихоб мешавад. Корбари
# demo маҳз чунин аст, бинобар ин 200 рафтори ДУРУСТ аст ва интизории 403
# танҳо ҳамин истиснои ҳуҷҷатнокшударо инкор мекард.
#
# Кафолати ВОҚЕӢ, ки ин ҷо санҷида мешавад, дигар аст ва қавитар: токени
# беҳудуд ҳеҷ гоҳ маълумоти ширкати БЕГОНАро намедиҳад — на худ аз худ, на бо
# сарлавҳаи `X-Company-ID`-и сохта. Ҳарду роҳ бояд маҳз ҳамон маҷмӯаи сатрҳоро
# диҳанд, ки токени ҳудуддор медиҳад.
$unscopedHeaders = @{ Authorization = "Bearer $unscoped" }
$unscopedRead = Invoke-Api -Method "GET" -Url "$Api/crm/contacts/?page_size=1" -Headers $unscopedHeaders
if ($unscopedRead.status -ne 200) {
    Fail "токени беҳудуд: интизор HTTP 200 (як узвияти фаъол), гирифта шуд $($unscopedRead.status)"
} else {
    Pass "токени беҳудуд ба ширкати ЯГОНАИ худи корбар ҳал мешавад"
}
$unscopedSpoof = Invoke-Api -Method "GET" -Url "$Api/crm/contacts/?page_size=1" `
    -Headers @{ Authorization = "Bearer $unscoped"; "X-Company-ID" = "00000000-0000-4000-8000-000000000000" }
if ($unscopedSpoof.status -in @(403, 404)) {
    Pass "токени беҳудуд + X-Company-ID-и бегона рад шуд (HTTP $($unscopedSpoof.status))"
} elseif ($unscopedSpoof.status -eq 200 -and $unscopedRead.status -eq 200 `
        -and $unscopedSpoof.json.count -eq $unscopedRead.json.count) {
    Pass "токени беҳудуд + X-Company-ID-и бегона ширкатро иваз намекунад"
} else {
    Fail "изолятсия: сарлавҳаи бегона натиҷаро тағйир дод (HTTP $($unscopedSpoof.status), сатрҳо=$($unscopedSpoof.json.count) ба ҷои $($unscopedRead.json.count))"
}
Invoke-StepGate 3

# --- 4. Интихоби ширкат ------------------------------------------------------
$selected = Invoke-Api -Method "POST" -Url "$Api/auth/select-company/" `
    -Headers @{ Authorization = "Bearer $unscoped" } -Body @{ company_id = $companyId }
if ($selected.status -ne 200) { Abort "select-company: HTTP $($selected.status)" }
Pass "select-company ($companyName)"
$access = "$($selected.json.access)"
# $script:H — то охири скрипт ва дар cleanup истифода мешавад.
$H = @{ Authorization = "Bearer $access"; "X-Company-ID" = $companyId }
$script:H = $H
Invoke-StepGate 4

# --- 5. Дархости беном 401 медиҳад ------------------------------------------
Expect-Error -Name "/crm/contacts/ бе токен -> 401" -Method "GET" -Url "$Api/crm/contacts/" `
    -Headers @{} -Status 401
Invoke-StepGate 5

# --- 6. Изолятсия: сарлавҳаи бегона ширкатро иваз карда НАМЕТАВОНАД ---------
$spoof = @{ Authorization = "Bearer $access"; "X-Company-ID" = "00000000-0000-4000-8000-000000000000" }
$spoofed = Invoke-Api -Method "GET" -Url "$Api/crm/contacts/?page_size=1" -Headers $spoof
$honest = Invoke-Api -Method "GET" -Url "$Api/crm/contacts/?page_size=1" -Headers $H
if ($spoofed.status -eq 200 -and $honest.status -eq 200 -and $spoofed.json.count -eq $honest.json.count) {
    Pass "сарлавҳаи X-Company-ID-и бегона ширкатро иваз намекунад"
} elseif ($spoofed.status -in @(403, 404)) {
    Pass "сарлавҳаи X-Company-ID-и бегона рад шуд (HTTP $($spoofed.status))"
} else {
    Fail "изолятсияи tenant: ҷавоби ғайричашмдошт HTTP $($spoofed.status)"
}
Invoke-StepGate 6

# --- 7. Мета ва луғатҳо ------------------------------------------------------
$enums = Expect-Ok "meta/enums" "GET" "$Api/crm/meta/enums/" $H
$stages = Expect-Ok "deal-stages" "GET" "$Api/crm/deal-stages/?page_size=100" $H
$sources = Expect-Ok "lead-sources" "GET" "$Api/crm/lead-sources/?page_size=100" $H
$types = Expect-Ok "activity-types" "GET" "$Api/crm/activity-types/?page_size=100" $H
if (-not $stages -or $stages.count -lt 1) { Abort "луғати марҳилаҳои deal холӣ аст" }
Info "марҳилаҳо=$($stages.count) сарчашмаҳо=$($sources.count) навъҳо=$($types.count)"

function Get-Stage([string]$Code) {
    return ($stages.results | Where-Object { $_.code -eq $Code } | Select-Object -First 1)
}
Invoke-StepGate 7

# --- 8. Маълумоти demo ҳозир аст ---------------------------------------------
$demoLead = Invoke-Api -Method "GET" -Url "$Api/crm/leads/?search=DEMO-LEAD-001&page_size=5" -Headers $H
if ($demoLead.status -eq 200 -and $demoLead.json.count -ge 1) {
    Pass "маркери устувори demo DEMO-LEAD-001 ёфт шуд"
} else {
    Fail "маълумоти demo нест — «seed_sales_crm --demo» иҷро шудааст?"
}
$demoRes = Invoke-Api -Method "GET" -Url "$Api/reservations/?search=RES-DEMO-001&page_size=5" -Headers $H
if ($demoRes.status -eq 200 -and $demoRes.json.count -ge 1) {
    Pass "банди demo RES-DEMO-001 ёфт шуд"
} else {
    Fail "банди demo RES-DEMO-001 нест"
}
Invoke-StepGate 8

# --- 9. Объектҳои дастрас (Phase 2) -----------------------------------------
$units = Invoke-Api -Method "GET" -Url "$Api/units/?status=available&page_size=20&ordering=number" -Headers $H
if ($units.status -ne 200 -or $units.json.results.Count -lt 4) {
    Abort "камтар аз 4 объекти «available» — «seed_property_inventory --demo» иҷро шудааст?"
}
$unitA = $units.json.results[0]
$unitB = $units.json.results[1]
$unitC = $units.json.results[2]
Pass "инвентар: $($units.json.count) объекти дастрас"
Invoke-StepGate 9

# --- 10. Аъзои ширкат (барои таъинот) ---------------------------------------
$members = Invoke-Api -Method "GET" -Url "$Api/memberships/?page_size=50" -Headers $H
if ($members.status -ne 200 -or $members.json.results.Count -lt 1) { Abort "ширкат узви фаъол надорад" }
$assignee = ($members.json.results | Where-Object { $_.status -eq "active" } | Select-Object -First 1)
if (-not $assignee) { Abort "узви ФАЪОЛ ёфт нашуд" }
Invoke-StepGate 10

# --- 11. Сохтани тамос -------------------------------------------------------
# Почта дар домени RFC 6761 ва телефон дар диапазони demo — ҳеҷ маълумоти
# ҳақиқӣ сохта намешавад ва ҳеҷ кадоме дар лог чоп намешавад.
# Маркери run дар `last_name` меравад: ҷустуҷӯи контакт маҳз аз рӯи ном
# (`filter_search` -> `last_name__icontains`) кор мекунад — ҳамин ба cleanup
# имкон медиҳад контактҳои run-ро (аз ҷумла воридшудаҳоро) дақиқ ёбад.
#
# *** ЧАРО РАҚАМҲО АЗ `Get-PhoneNumber` МЕОЯНД ***
# Формат «+992» + 9 рақам аст, яъне баъд аз «+9929» ҳамагӣ 8 рақам ҷой дорад.
# Пештар он ҷо `yyMMddHH` меистод — яъне ҳамаи иҷроҳои ЯК СОАТ ҳамон рақамро
# мегирифтанд ва иҷрои дуюм ҳатман `409 duplicate_contact` мехӯрд. Ҳоло
# `ddHHmmss` истифода мешавад (дар як рӯз такрор намешавад) ва ҳар рақами
# минбаъда бо як зиёд мешавад — бо `D8` то ҳашт рақам пур карда мешавад,
# вагарна рӯзи 01..09 сатри кӯтоҳ медод ва формат вайрон мешуд.
$PhoneBase = [int]$Suffix.Substring(4, 8)
function Get-PhoneNumber([int]$Offset) {
    return "+9929" + ("{0:D8}" -f ($PhoneBase + $Offset))
}
$phoneA = Get-PhoneNumber 0
$phoneB = Get-PhoneNumber 1
$contactA = Expect-Ok "сохтани тамос" "POST" "$Api/crm/contacts/" $H @{
    contact_type = "person"; first_name = "Смоук"; last_name = "Тест-$RunMarker"
    primary_phone = $phoneA; email = "smoke.$Suffix@example.test"
    personal_data_consent = $true; city = "Душанбе"
}
if (-not $contactA) { Abort "бе тамос давом додан мумкин нест" }
Register-SmokeId "contact" $contactA.id
Info "тамос: $($contactA.display_name)"
Invoke-StepGate 11

# --- 12. Огоҳии дубликат -----------------------------------------------------
Expect-Error -Name "тамоси такрорӣ -> 409 duplicate_contact" -Method "POST" -Url "$Api/crm/contacts/" `
    -Headers $H -Body @{
        contact_type = "person"; first_name = "Дубл"; last_name = "Такрор$Suffix"
        primary_phone = $phoneA; personal_data_consent = $true
    } -Status 409 -Codes @("duplicate_contact")
Invoke-StepGate 12

# --- 13. Сохтани lead --------------------------------------------------------
$leadBody = @{
    contact = $contactA.id; title = "Смоук-дархости $RunMarker"
    priority = "high"; temperature = "hot"; currency = "TJS"
    estimated_budget_min = "200000.00"; estimated_budget_max = "420000.00"
}
if ($sources -and $sources.results.Count -gt 0) { $leadBody["source"] = $sources.results[0].id }
$lead = Expect-Ok "сохтани lead" "POST" "$Api/crm/leads/" $H $leadBody
if (-not $lead) { Abort "бе lead давом додан мумкин нест" }
Register-SmokeId "lead" $lead.id
Invoke-StepGate 13

# --- 14. Таъини масъул (new -> assigned) ------------------------------------
$lead = Expect-Ok "таъини lead" "POST" "$Api/crm/leads/$($lead.id)/assign/" $H @{
    assigned_to = $assignee.user.id; reason = "smoke: таъин"; expected_version = $lead.row_version
}
if (-not $lead) { Abort "таъини lead нашуд" }
if ($lead.status -ne "assigned") { Fail "баъди таъин ҳолат бояд «assigned» бошад, ҳаст «$($lead.status)»" }
Invoke-StepGate 14

# --- 15. Тамос ва тасдиқи сифат ---------------------------------------------
$lead = Expect-Ok "lead -> contacted" "POST" "$Api/crm/leads/$($lead.id)/change-status/" $H @{
    to_status = "contacted"; reason = "smoke: тамос гирифта шуд"; expected_version = $lead.row_version
}
if (-not $lead) { Abort "гузариш ба contacted нашуд" }
$lead = Expect-Ok "lead -> qualified" "POST" "$Api/crm/leads/$($lead.id)/change-status/" $H @{
    to_status = "qualified"; reason = "smoke: сифат тасдиқ шуд"; expected_version = $lead.row_version
}
if (-not $lead) { Abort "гузариш ба qualified нашуд" }
Invoke-StepGate 15

# --- 16. allowed-actions манбаи ягонаи ҳақиқат аст ---------------------------
$leadActions = Expect-Ok "lead allowed-actions" "GET" "$Api/crm/leads/$($lead.id)/allowed-actions/" $H
if ($leadActions -and $leadActions.actions -contains "convert") {
    Pass "сервер амали «convert»-ро мекушояд"
} else {
    Fail "баъди qualified сервер бояд «convert»-ро иҷозат диҳад"
}
Invoke-StepGate 16

# --- 17. Мутобиқати объект ---------------------------------------------------
$match = Expect-Ok "match-units" "POST" "$Api/crm/leads/$($lead.id)/match-units/" $H @{ limit = 10 }
if ($match -and $match.results.Count -gt 0) {
    Info "мувофиқат: $($match.count) объект, холи беҳтарин=$($match.results[0].score)"
} else {
    Fail "match-units ҳеҷ объект наёфт"
}
Invoke-StepGate 17

# --- 18. Табдил ба deal ------------------------------------------------------
# *** ЛИФОФАИ ҶАВОБ ***
# `convert` deal-ро дар калиди `opportunity` бармегардонад (ҳамон тавре, ки
# `unit-interests` дар калиди `unit_interest`). Хондани `.id`-и бевосита
# ХОМӮШОНА `$null` медод: қадамҳои минбаъда ба `/opportunities//` мезаданд ва
# филтри `?opportunity=` БЕ қимат мерафт — яъне ҳамаи таваҷҷуҳҳои ширкат
# бармегаштанд ва санҷиши «як deal — як объекти асосӣ» дурӯғ мешуд.
$convert = Expect-Ok "табдили lead -> deal" "POST" "$Api/crm/leads/$($lead.id)/convert/" $H @{
    title = "Смоук-deal $RunMarker"; estimated_value = "380000.00"
    probability_percent = 40; reason = "smoke: табдил"; expected_version = $lead.row_version
}
if (-not $convert) { Abort "табдил нашуд" }
$deal = if ($convert.opportunity) { $convert.opportunity } else { $convert }
if (-not $deal.id) { Abort "табдил: ҷавоб ID-и deal надорад" }
Register-SmokeId "opportunity" $deal.id
# Марҳила дар ҷавоб ҳамчун ID меояд — номи хондашаванда аз ЛУҒАТ гирифта
# мешавад, ҳамон тавре, ки худи саҳифа мекунад.
$dealStageName = ($stages.results | Where-Object { $_.id -eq $deal.stage } | Select-Object -First 1).name
Info "deal: $($deal.title) марҳила=$dealStageName"

Expect-Error -Name "табдили такрорӣ рад мешавад" -Method "POST" `
    -Url "$Api/crm/leads/$($lead.id)/convert/" -Headers $H `
    -Body @{ expected_version = 999999 } -Status 409
Invoke-StepGate 18

# --- 19. Таваҷҷуҳ ба объект --------------------------------------------------
$interestA = Expect-Ok "сохтани таваҷҷуҳ (объекти 1)" "POST" "$Api/crm/unit-interests/" $H @{
    contact = $contactA.id; unit = $unitA.id; lead = $lead.id; opportunity = $deal.id
    interest_level = "interested"; note = "smoke ${RunMarker}: таваҷҷуҳи аввал"
}
$interestB = Expect-Ok "сохтани таваҷҷуҳ (объекти 2)" "POST" "$Api/crm/unit-interests/" $H @{
    contact = $contactA.id; unit = $unitB.id; lead = $lead.id; opportunity = $deal.id
    interest_level = "shortlisted"; note = "smoke ${RunMarker}: таваҷҷуҳи дуюм"
}
if (-not $interestA -or -not $interestB) { Abort "таваҷҷуҳ сохта нашуд" }
# Ҷавоби POST метавонад сатрро дар калиди ҳамном барад (сатр + огоҳиҳо).
$interestAId = if ($interestA.unit_interest) { $interestA.unit_interest.id } else { $interestA.id }
$interestBId = if ($interestB.unit_interest) { $interestB.unit_interest.id } else { $interestB.id }
$interestBVersion = if ($interestB.unit_interest) { $interestB.unit_interest.row_version } else { $interestB.row_version }
Register-SmokeId "interest" $interestAId
Register-SmokeId "interest" $interestBId

Expect-Error -Name "таваҷҷуҳи такрорӣ ба ҳамон объект рад мешавад" -Method "POST" `
    -Url "$Api/crm/unit-interests/" -Headers $H -Body @{
        contact = $contactA.id; unit = $unitA.id; opportunity = $deal.id
    } -Status 409 -Codes @("duplicate_unit_interest")
Invoke-StepGate 19

# --- 20. Объекти асосии deal -------------------------------------------------
$primary = Expect-Ok "объекти асосӣ" "POST" "$Api/crm/unit-interests/$interestBId/make-primary/" $H @{
    reason = "smoke: объекти асосӣ"; expected_version = $interestBVersion
}
$interests = Invoke-Api -Method "GET" -Url "$Api/crm/unit-interests/?opportunity=$($deal.id)&page_size=20" -Headers $H
if ($interests.status -eq 200) {
    $primaries = @($interests.json.results | Where-Object { $_.is_primary })
    if ($primaries.Count -eq 1) {
        Pass "инварианти «як deal — як объекти асосӣ» риоя мешавад"
    } else {
        Fail "объекти асосӣ бояд маҳз 1 бошад, ҳаст $($primaries.Count)"
    }
}
Invoke-StepGate 20

# --- 21. Марҳилаи deal: ҳаракати ДУРУСТ --------------------------------------
$deal = Invoke-Api -Method "GET" -Url "$Api/crm/opportunities/$($deal.id)/" -Headers $H
if ($deal.status -ne 200) { Abort "deal хонда нашуд" }
$deal = $deal.json
$unitSelection = Get-Stage "unit_selection"
if ($unitSelection) {
    $moved = Expect-Ok "марҳила -> unit_selection" "POST" "$Api/crm/opportunities/$($deal.id)/change-stage/" $H @{
        to_stage = $unitSelection.id; reason = "smoke: объект интихоб шуд"; expected_version = $deal.row_version
    }
    if ($moved) { $deal = $moved }
}
Invoke-StepGate 21

# --- 22. Марҳилаи deal: ҳаракати НОДУРУСТ ------------------------------------
$won = Get-Stage "won"
if ($won) {
    Expect-Error -Name "марҳилаи хотимавӣ бо change-stage рад мешавад" -Method "POST" `
        -Url "$Api/crm/opportunities/$($deal.id)/change-stage/" -Headers $H `
        -Body @{ to_stage = $won.id; reason = "smoke"; expected_version = $deal.row_version } `
        -Status 409 -Codes @("invalid_deal_stage_transition")
}
Invoke-StepGate 22

# --- 23. Фаъолият (занги ба нақша гирифташуда) -------------------------------
# Фаъолият ҳам объекти run аст: маркер дар `subject` меравад (search_fields-и
# API маҳз subject-ро дар бар мегирад) ва cleanup онро cancel мекунад.
# `allow_overlap = true` — бархӯрди тақвим бо фаъолиятҳои demo хатои
# интизорнашаванда надиҳад.
$activityStart = (Get-Date).ToUniversalTime().AddDays(1).AddHours(3).ToString("yyyy-MM-ddTHH:mm:ssZ")
$activityEnd = (Get-Date).ToUniversalTime().AddDays(1).AddHours(4).ToString("yyyy-MM-ddTHH:mm:ssZ")
if ($types -and $types.results.Count -ge 1) {
    $activityResp = Expect-Ok "сохтани фаъолият" "POST" "$Api/crm/activities/" $H @{
        activity_type = $types.results[0].id; contact = $contactA.id
        lead = $lead.id; opportunity = $deal.id
        subject = "smoke ${RunMarker}: занги санҷишӣ"
        scheduled_start = $activityStart; scheduled_end = $activityEnd
        allow_overlap = $true
    }
    if ($activityResp) {
        $activityRow = if ($activityResp.activity) { $activityResp.activity } else { $activityResp }
        Register-SmokeId "activity" $activityRow.id
        if ("$($activityRow.status)" -ne "planned") {
            Fail "фаъолияти нав бояд «planned» бошад, ҳаст «$($activityRow.status)»"
        } else {
            Pass "фаъолият дар ҳолати «planned» сохта шуд"
        }
    }
} else {
    Fail "луғати навъҳои фаъолият холӣ аст — фаъолият сохта нашуд"
}
Invoke-StepGate 23

# --- 24. Намоиш: таъин -> тасдиқ -> анҷом ------------------------------------
$start = (Get-Date).ToUniversalTime().AddDays(1).ToString("yyyy-MM-ddTHH:mm:ssZ")
$end = (Get-Date).ToUniversalTime().AddDays(1).AddHours(1).ToString("yyyy-MM-ddTHH:mm:ssZ")
$showing = Expect-Ok "таъини намоиш" "POST" "$Api/crm/showings/" $H @{
    contact = $contactA.id; unit = $unitA.id; lead = $lead.id; opportunity = $deal.id
    scheduled_start = $start; scheduled_end = $end
    meeting_location = "Дафтари фурӯш"; agent_comment = "smoke ${RunMarker}: намоиш"
}
if ($showing) {
    Register-SmokeId "showing" $showing.id
    $showing = Expect-Ok "тасдиқи намоиш" "POST" "$Api/crm/showings/$($showing.id)/confirm/" $H @{
        reason = "smoke: тасдиқ"; expected_version = $showing.row_version
    }
}
if ($showing) {
    $showing = Expect-Ok "анҷоми намоиш" "POST" "$Api/crm/showings/$($showing.id)/complete/" $H @{
        outcome = "Муштарӣ объектро дид"; expected_version = $showing.row_version
    }
    if ($showing -and $showing.status -ne "completed") {
        Fail "баъди анҷом ҳолат бояд «completed» бошад, ҳаст «$($showing.status)»"
    }
}
Invoke-StepGate 24

# --- 25. Банд: hold ----------------------------------------------------------
$unitFresh = Invoke-Api -Method "GET" -Url "$Api/units/$($unitC.id)/" -Headers $H
if ($unitFresh.status -ne 200) { Abort "объекти банд хонда нашуд" }
$hold = Expect-Ok "банди муваққатӣ (hold)" "POST" "$Api/reservations/holds/" $H @{
    unit = $unitC.id; contact = $contactA.id; lead = $lead.id; opportunity = $deal.id
    duration_hours = 24; comment = "smoke ${RunMarker}: банди муваққатӣ"
    expected_version = $unitFresh.json.row_version
}
if (-not $hold) { Abort "банд сохта нашуд" }
Register-SmokeId "reservation" $hold.id
Info "банд: $($hold.reservation_number)"
Invoke-StepGate 25

# --- 26. Ихтилофи банди дуюм -------------------------------------------------
$contactB = Expect-Ok "тамоси дуюм (барои ихтилоф)" "POST" "$Api/crm/contacts/" $H @{
    contact_type = "person"; first_name = "Смоук"; last_name = "Рақиб-$RunMarker"
    primary_phone = $phoneB; personal_data_consent = $true
}
if ($contactB) {
    Register-SmokeId "contact" $contactB.id
    $unitAfterHold = Invoke-Api -Method "GET" -Url "$Api/units/$($unitC.id)/" -Headers $H
    Expect-Error -Name "банди дуюм ба ҳамон объект рад мешавад" -Method "POST" `
        -Url "$Api/reservations/holds/" -Headers $H -Body @{
            unit = $unitC.id; contact = $contactB.id; duration_hours = 24
            expected_version = $unitAfterHold.json.row_version
        } -Status 409 -Codes @("unit_already_reserved", "reservation_conflict")
}
Invoke-StepGate 26

# --- 27. Тасдиқи банд --------------------------------------------------------
$confirmed = Expect-Ok "тасдиқи банд" "POST" "$Api/reservations/$($hold.id)/confirm/" $H @{
    reason = "smoke: тасдиқ"; expected_version = $hold.row_version
}
if ($confirmed) {
    if ($confirmed.status -eq "confirmed") { Pass "банд ба ҳолати «confirmed» гузашт" }
    else { Fail "банд бояд «confirmed» бошад, ҳаст «$($confirmed.status)»" }
    # *** ЧАРО ТАКРОР ХАТО НЕСТ, БАЛКИ ИДЕМПОТЕНТ АСТ ***
    # `confirm_reservation` (`apps/reservations/services.py`) ҳолати бандро ПЕШ
    # аз `expected_version` месанҷад ва банди аллакай тасдиқшударо бе хато
    # бармегардонад. Ин ҳимояи бошууронаи домен аз пахши дукаратаи тугма ва аз
    # retry-и шабака аст: 409 ба ҷои он корбари бегуноҳро метарсонд, зеро
    # тасдиқи АВВАЛ version-ро аллакай боло бурдааст. Интизории 409 ҳолатеро
    # мепурсид, ки маҳсулот қасдан намедиҳад.
    # Кафолати ВОҚЕӢ ин ҷо санҷида мешавад: такрор ҲЕҶ ЧИЗРО тағйир намедиҳад —
    # на ҳолат, на версия.
    $repeat = Invoke-Api -Method "POST" -Url "$Api/reservations/$($hold.id)/confirm/" -Headers $H `
        -Body @{ reason = "smoke: такрор"; expected_version = $confirmed.row_version }
    if ($repeat.status -ne 200) {
        Fail "тасдиқи такрорӣ: интизор HTTP 200 (идемпотентӣ), гирифта шуд $($repeat.status) code=$(Get-ErrorCode $repeat)"
    } elseif ($repeat.json.status -ne "confirmed") {
        Fail "тасдиқи такрорӣ ҳолатро иваз кард: «$($repeat.json.status)»"
    } elseif ($repeat.json.row_version -ne $confirmed.row_version) {
        Fail "тасдиқи такрорӣ версияро боло бурд: $($confirmed.row_version) -> $($repeat.json.row_version)"
    } else {
        Pass "тасдиқи такрорӣ идемпотент аст (ҳолат ва версия тағйир наёфт)"
    }
}
Invoke-StepGate 27

# --- 28. Ихтилофи версия (optimistic locking) --------------------------------
# `expected_version = 1` дидаву дониста КӮҲНА аст: deal аллакай чанд бор тағйир
# ёфтааст, бинобар ин сервер бояд 409 диҳад ва ҲЕҶ ЧИЗ нанависад.
$showingStage = Get-Stage "showing"
if ($showingStage) {
    Expect-Error -Name "expected_version-и кӯҳна -> 409 stale_version" -Method "POST" `
        -Url "$Api/crm/opportunities/$($deal.id)/change-stage/" -Headers $H `
        -Body @{ to_stage = $showingStage.id; reason = "smoke"; expected_version = 1 } `
        -Status 409 -Codes @("stale_version")
    # Санҷиш ба ID-и марҳила баста мешавад, на ба `stage_code`: сериализатори
    # ТАФСИЛОТ `stage_code` надорад (он танҳо дар РӮЙХАТ ҳаст), бинобар ин
    # муқоисаи қаблӣ ҳамеша рост мебаромад ва дар асл ҳеҷ чизро намесанҷид.
    $unchanged = Invoke-Api -Method "GET" -Url "$Api/crm/opportunities/$($deal.id)/" -Headers $H
    if ($unchanged.status -ne 200) {
        Fail "пас аз пешниҳоди кӯҳна deal хонда нашуд (HTTP $($unchanged.status))"
    } elseif ($unchanged.json.stage -eq $showingStage.id) {
        Fail "пешниҳоди кӯҳна марҳиларо тағйир дод — optimistic locking кор намекунад"
    } elseif ($unchanged.json.row_version -ne $deal.row_version) {
        Fail "пешниҳоди кӯҳна версияро боло бурд: $($deal.row_version) -> $($unchanged.json.row_version)"
    } else {
        Pass "пешниҳоди кӯҳна ҳеҷ чиз нанавишт (марҳила ва версия бетағйир)"
    }
} else {
    Fail "марҳилаи системавии «showing» дар луғат нест"
}
Invoke-StepGate 28

# --- 29. Лентаи рӯйдодҳо -----------------------------------------------------
$timeline = Expect-Ok "timeline (lead)" "GET" "$Api/crm/timeline/?lead=$($lead.id)&page_size=50" $H
if ($timeline) {
    $eventTypes = @($timeline.results | ForEach-Object { $_.event_type })
    if ($eventTypes -contains "lead.converted") {
        Pass "timeline рӯйдоди «lead.converted»-ро дорад"
    } else {
        Fail "timeline рӯйдоди табдилро надорад (навъҳо: $($eventTypes -join ', '))"
    }
}
Invoke-StepGate 29

# --- 30. Таҳлил --------------------------------------------------------------
$summary = Expect-Ok "analytics/summary" "GET" "$Api/crm/analytics/summary/" $H
$funnel = Expect-Ok "analytics/funnel" "GET" "$Api/crm/analytics/funnel/" $H
$from = (Get-Date).ToUniversalTime().AddDays(-30).ToString("yyyy-MM-ddTHH:mm:ssZ")
$filtered = Expect-Ok "analytics бо филтри давра" "GET" "$Api/crm/analytics/summary/?date_from=$from" $H
if ($summary -and $filtered) { Pass "филтри analytics қабул шуд" }
Invoke-StepGate 30

# --- 31. Замима: боркунӣ ва боргирӣ -----------------------------------------
# *** ЧАРО PDF, НА .txt ***
# `services_attachments.ALLOWED_BY_ATTACHMENT_TYPE` барои навъи `other` маҷмӯи
# «расм + PDF/office»-ро иҷозат медиҳад ва `text/plain` дар ҳеҷ як маҷмӯа нест:
# сервер онро бо 415 `file_type_not_allowed` рад мекунад. Ин қоидаи ДОМЕН аст —
# замимаи CRM ҳуҷҷати муштарӣ аст. Ғайр аз MIME худи extension низ санҷида
# мешавад (ҳимоя аз extension spoofing), бинобар ин ҳарду бояд мувофиқ бошанд.
$fileBody = @(
    "%PDF-1.4"
    "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj"
    "2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj"
    "trailer<</Root 1 0 R>>"
    "% smoke $RunMarker"
    "%%EOF"
) -join "`n"
$fileBytes = [System.Text.Encoding]::UTF8.GetBytes($fileBody)
$upload = Expect-Ok "замима: request-upload" "POST" "$Api/crm/attachments/request-upload/" $H @{
    attachment_type = "other"; filename = "smoke-$RunMarker.pdf"; content_type = "application/pdf"
    size = $fileBytes.Length; contact = $contactA.id; title = "Smoke $RunMarker"
}
if ($upload) {
    Register-SmokeId "attachment" $upload.attachment.id
    Info "presigned PUT -> $(Hide-Query $upload.upload.url)"
    # Сарлавҳаҳо аз худи ҷавоб гирифта мешаванд: имзои presigned маҳз ба онҳо
    # баста аст ва тахмин кардани `Content-Type` имзоро мешиканад.
    # `Content-Type` бояд ҶУДО дода шавад — PS 5.1 онро дар `-Headers` рад
    # мекунад («use the appropriate property instead»).
    $putHeaders = @{}
    $putContentType = "application/pdf"
    if ($upload.upload.headers) {
        foreach ($header in $upload.upload.headers.PSObject.Properties) {
            if ($header.Name -ieq "Content-Type") { $putContentType = "$($header.Value)" }
            else { $putHeaders[$header.Name] = "$($header.Value)" }
        }
    }
    $put = Invoke-Api -Method $upload.upload.method -Url $upload.upload.url `
        -Headers $putHeaders -Body $fileBody -ContentType $putContentType
    if ($put.status -ge 200 -and $put.status -lt 300) {
        Pass "замима: PUT ба анбор ($($put.status))"
        $done = Expect-Ok "замима: complete" "POST" "$Api/crm/attachments/$($upload.attachment.id)/complete/" $H @{
            expected_version = $upload.attachment.row_version
        }
        if ($done) {
            $link = Expect-Ok "замима: download-url" "POST" "$Api/crm/attachments/$($upload.attachment.id)/download-url/" $H @{}
            if ($link) {
                Info "истиноди боргирӣ -> $(Hide-Query $link.url) (мӯҳлат $($link.expires_in)s)"
                $fetched = Invoke-Api -Method "GET" -Url $link.url -Headers @{}
                if ($fetched.status -eq 200 -and $fetched.body -eq $fileBody) {
                    Pass "замима: боргирӣ мазмуни аслиро баргардонд"
                } else {
                    Fail "замима: боргирӣ мазмуни дигар дод (HTTP $($fetched.status))"
                }
            }
        }
    } else {
        # `status = 0` = дархост умуман нарафт (DNS/пайваст). Сабаби маъмул:
        # URL-и presigned ба host-и ДАРУНИИ docker (`minio:9000`) ишора мекунад,
        # ки аз мошини host ҳал намешавад. Ин камбудии танзимот аст, на код —
        # барои ҳамин host ошкоро номбар мешавад (query ҳанӯз пинҳон).
        # ЭЗОҲ: номи тағйирёбанда набояд `$host` бошад — он дар PowerShell
        # тағйирёбандаи автоматии ТАНҲОХОНДАШАВАНДА аст.
        $storageHost = try { ([Uri]$upload.upload.url).Host } catch { "<номаълум>" }
        Fail "замима: PUT ба анбор -> $($put.status) (host=$storageHost; агар аз мошини host ҳал нашавад, MINIO_PUBLIC_ENDPOINT-ро тафтиш кунед)"
    }
}
Invoke-StepGate 31

# --- 32. Воридот: боркунӣ -> пешнамоиш -> тасдиқ -----------------------------
# Маркер ҳам дар номи файл, ҳам дар насаби сатрҳои воридшаванда меравад: маҳз
# бо ҳамин cleanup контактҳоеро, ки JOB дар сервер месозад (на худи скрипт),
# тавассути ҷустуҷӯи ном ёфта бойгонӣ мекунад.
$importPhone1 = Get-PhoneNumber 2
$importPhone2 = Get-PhoneNumber 3
$csv = "first_name,last_name,primary_phone,email,city`r`n" +
       "Смоук,Ворид1-$RunMarker,$importPhone1,imp1.$Suffix@example.test,Душанбе`r`n" +
       "Смоук,Ворид2-$RunMarker,$importPhone2,imp2.$Suffix@example.test,Хуҷанд`r`n"
$boundary = [System.Guid]::NewGuid().ToString()
$LF = "`r`n"
$multipart = (
    "--$boundary",
    "Content-Disposition: form-data; name=`"target`"$LF",
    "contacts",
    "--$boundary",
    "Content-Disposition: form-data; name=`"file`"; filename=`"smoke-$RunMarker.csv`"",
    "Content-Type: text/csv$LF",
    $csv,
    "--$boundary--$LF"
) -join $LF
$job = Invoke-Api -Method "POST" -Url "$Api/crm/imports/" -Headers $H `
    -Body $multipart -ContentType "multipart/form-data; boundary=$boundary"
if ($job.status -eq 201) {
    # *** НОМИ МАЙДОНҲО ***
    # `CRMImportJobSerializer` майдонҳои `total_rows`/`created`/`skipped`/
    # `failed` медиҳад. Скрипт пештар `valid_rows` ва `created_rows`-ро мехонд —
    # чунин майдонҳо дар API УМУМАН нестанд, бинобар ин онҳо ҳамеша `$null`
    # мешуданд ва санҷиши «то тасдиқ ҳеҷ сатр сохта нашуд» ҳамеша дурӯғ
    # меафтод (`$null -ne 0` дар PowerShell ҳамеша рост аст).
    Pass "воридот: боркунӣ (сатрҳо=$($job.json.total_rows), ҳолат=$($job.json.status))"
    $jobId = $job.json.id
    Register-SmokeId "import" $jobId
    if ($job.json.created -ne 0) { Fail "воридот то тасдиқ набояд сатр созад (created=$($job.json.created))" }
    else { Pass "воридот то тасдиқ ҳеҷ сатр насохт" }

    # *** ҚАДАМИ ПЕШНАМОИШ ГУМ ШУДА БУД ***
    # Боркунӣ job-ро дар ҳолати `uploaded` мемонад; маҳз `preview` 10 сатри
    # аввал, таҳлили дубликат ва mapping-и пешниҳодшударо месозад ва job-ро ба
    # `ready` мебарорад. `confirm` ТАНҲО аз `ready` кор мекунад
    # (`confirm_import` -> `ImportNotReady`), бинобар ин бе ин қадам тасдиқ
    # ҳамеша 409 мегирифт. Устоди интерфейс маҳз ҳамин занҷирро иҷро мекунад.
    $preview = Invoke-Api -Method "POST" -Url "$Api/crm/imports/$jobId/preview/" -Headers $H -Body @{}
    if ($preview.status -ne 200) {
        Fail "воридот: пешнамоиш -> HTTP $($preview.status) code=$(Get-ErrorCode $preview)"
        $ready = $job.json
    } else {
        $ready = $preview.json
    }
    if ($ready.status -ne "ready") {
        Fail "воридот: job ба ҳолати «ready» нарасид (ҳолат=$($ready.status), эзоҳ=$($ready.error_note))"
    } else {
        # Пешнамоиш бояд САТРҲОи воқеиро диҳад — вагарна корбар кӯр-кӯрона
        # тасдиқ мекард.
        $previewRows = @($ready.preview.rows)
        if ($previewRows.Count -lt 1) {
            Fail "воридот: пешнамоиш ҳеҷ сатр надод"
        } else {
            Pass "воридот: пешнамоиш тайёр аст (ҳолат=ready, сатрҳои намоиш=$($previewRows.Count))"
        }
        $confirmImport = Invoke-Api -Method "POST" -Url "$Api/crm/imports/$jobId/confirm/" -Headers $H `
            -Body @{ duplicate_strategy = "skip" }
        if ($confirmImport.status -ge 200 -and $confirmImport.status -lt 300) {
            Pass "воридот: тасдиқ фиристода шуд"
            # `confirm` танҳо вазифаро ба навбат мегузорад — ҳолати ВОҚЕӢ пурсида мешавад.
            $final = $null
            for ($i = 0; $i -lt 40; $i++) {
                Start-Sleep -Milliseconds 500
                $poll = Invoke-Api -Method "GET" -Url "$Api/crm/imports/$jobId/" -Headers $H
                if ($poll.status -ne 200) { continue }
                $final = $poll.json
                if ($final.status -in @("completed", "completed_with_errors", "failed", "cancelled", "expired")) { break }
            }
            if ($final -and $final.status -in @("completed", "completed_with_errors") -and $final.created -ge 2) {
                Pass "воридот: анҷом ёфт (ҳолат=$($final.status), сохта шуд=$($final.created))"
            } else {
                Fail "воридот анҷом наёфт (ҳолат=$($final.status), сохта шуд=$($final.created))"
            }
        } else {
            Fail "воридот: тасдиқ -> HTTP $($confirmImport.status) code=$(Get-ErrorCode $confirmImport)"
        }
    }
} else {
    Fail "воридот: боркунӣ -> HTTP $($job.status) code=$(Get-ErrorCode $job)"
}
Invoke-StepGate 32

# --- 33. Содирот -------------------------------------------------------------
# Job-и содирот ЯГОНА объектест, ки маркер гирифта наметавонад: API майдони
# матни озод намедиҳад (`target`/`format`/`filters`). ID-и он танҳо дар
# феҳристи хотиравии run сабт мешавад.
$export = Expect-Ok "содирот: сохтани job" "POST" "$Api/crm/exports/" $H @{
    target = "contacts"; format = "csv"; filters = @{}
}
if ($export) {
    Register-SmokeId "export" $export.id
    $exportFinal = $null
    for ($i = 0; $i -lt 40; $i++) {
        Start-Sleep -Milliseconds 500
        $poll = Invoke-Api -Method "GET" -Url "$Api/crm/exports/$($export.id)/" -Headers $H
        if ($poll.status -ne 200) { continue }
        $exportFinal = $poll.json
        if ($exportFinal.status -in @("completed", "failed", "cancelled")) { break }
    }
    if ($exportFinal -and $exportFinal.status -eq "completed") {
        Pass "содирот: анҷом ёфт (файл=$($exportFinal.result_filename), ҳаҷм=$($exportFinal.result_size))"
        $exportLink = Expect-Ok "содирот: download-url" "POST" "$Api/crm/exports/$($export.id)/download-url/" $H @{}
        if ($exportLink) {
            Info "истиноди содирот -> $(Hide-Query $exportLink.url) (мӯҳлат $($exportLink.expires_in)s)"
            $csvDownload = Invoke-Api -Method "GET" -Url $exportLink.url -Headers @{}
            if ($csvDownload.status -eq 200 -and $csvDownload.body.Length -gt 0) {
                Pass "содирот: файл боргирӣ шуд ($($csvDownload.body.Length) байт)"
            } else {
                Fail "содирот: боргирӣ нашуд (HTTP $($csvDownload.status))"
            }
        }
    } else {
        Fail "содирот анҷом наёфт (ҳолат=$($exportFinal.status))"
    }
}
Invoke-StepGate 33

# --- 34. Рӯйдоди WebSocket ---------------------------------------------------
# Handshake сарлавҳаи `Authorization` қабул намекунад. Роҳи асосӣ акнун
# ticket-и якдафъаина аст (`POST /notifications/ws-ticket/` -> `?ticket=`):
# JWT-и дарозумр дигар ҳеҷ гоҳ ба query ва access log-и nginx намеравад
# (`apps/authentication/channels_auth.py`). Ticket то навишти log аллакай
# атомӣ сӯхта мешавад, TTL<=60s — дар лог мондани он безарар аст.
try {
    $ticketResp = Expect-Ok "ws-ticket" "POST" "$Api/notifications/ws-ticket/" $H @{}
    if (-not $ticketResp.ticket) {
        Fail "ws-ticket гирифта нашуд (ҷавоб бе ticket)"
    }
    $wsTicket = $ticketResp.ticket
    $ws = New-Object System.Net.WebSockets.ClientWebSocket
    # Сарлавҳаи Origin ҲАТМИСТ: ASGI бо `AllowedHostsOriginValidator` печонида
    # шудааст ва handshake-и бе Origin-ро дар танзимоти production
    # (DJANGO_ALLOWED_HOSTS-и мушаххас) рад мекунад — маҳз ҳамин фарқ смоуки
    # 8091-ро мешикаст, дар ҳоле ки dev (`ALLOWED_HOSTS=["*"]`) мегузашт.
    # Браузер Origin-ро ҳамеша мефиристад; ин ҷо ҳамон рафтори браузер тақлид
    # мешавад, на сусткунии санҷиши сервер.
    $ws.Options.SetRequestHeader("Origin", $BaseUrl)
    $cts = New-Object System.Threading.CancellationTokenSource
    $cts.CancelAfter(15000)
    $wsUri = [Uri]("$WsBase/ws/notifications/?ticket=$wsTicket")
    Info "WebSocket -> $WsBase/ws/notifications/ (бо ticket-и якдафъаина)"
    $ws.ConnectAsync($wsUri, $cts.Token).Wait(15000) | Out-Null
    if ($ws.State -ne [System.Net.WebSockets.WebSocketState]::Open) {
        Fail "WebSocket пайваст нашуд (ҳолат=$($ws.State))"
    } else {
        $buffer = New-Object byte[] 8192
        $segment = New-Object System.ArraySegment[byte] -ArgumentList @(, $buffer)
        $receive = $ws.ReceiveAsync($segment, $cts.Token)
        if ($receive.Wait(15000)) {
            $text = [System.Text.Encoding]::UTF8.GetString($buffer, 0, $receive.Result.Count)
            if ($text -match "connection.ready") {
                Pass "WebSocket: «connection.ready» гирифта шуд"
            } else {
                Pass "WebSocket: паём гирифта шуд ($($receive.Result.Count) байт)"
            }
        } else {
            Fail "WebSocket: дар 15 сония ягон паём наомад"
        }
        $ws.CloseAsync([System.Net.WebSockets.WebSocketCloseStatus]::NormalClosure, "smoke", $cts.Token).Wait(5000) | Out-Null
    }
} catch {
    Fail "WebSocket: $($_.Exception.Message)"
}
Invoke-StepGate 34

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
}

# --- Ҷамъбаст ----------------------------------------------------------------
Write-Host ""
if ($script:CleanupFail) {
    Write-Host "CLEANUP: FAIL — боқимонда ё амали ноком дар боло номбар шудааст" -ForegroundColor Red
}
if ($script:Fail -ne 0 -or $script:CleanupFail) {
    Write-Host "PHASE-3 SMOKE: FAIL ($($script:Passed) қадам гузашт; cleanup=$(if ($script:CleanupFail) { 'FAIL' } else { 'OK' }); marker=$RunMarker)" -ForegroundColor Red
    exit 1
}
Write-Host "PHASE-3 SMOKE: PASS ($($script:Passed) қадам; cleanup OK; marker=$RunMarker)" -ForegroundColor Green
exit 0
