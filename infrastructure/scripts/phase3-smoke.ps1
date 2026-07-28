<#
BuildHub — smoke-и Phase 3 (Sales CRM) бар зидди stack-и ЗИНДА.

Скрипт тамоми занҷири фурӯшро аз аввал то охир мегузаронад:

    login -> select-company -> изолятсияи tenant -> луғатҳо
          -> тамос -> дубликат -> lead -> таъин -> тасдиқи сифат -> табдил
          -> мутобиқати объект -> таваҷҷуҳ -> объекти асосӣ
          -> марҳилаи deal (дуруст ва нодуруст)
          -> намоиш (таъин -> тасдиқ -> анҷом)
          -> банд (hold -> ихтилофи дуюм -> тасдиқ)
          -> timeline -> analytics
          -> замима (боркунӣ/боргирӣ) -> воридот -> содирот
          -> ихтилофи версия (409) -> рӯйдоди WebSocket
          -> тозакунӣ

Пешниёз (stack бархоста ва sid иҷрошуда):
    docker compose up -d
    docker compose exec backend python manage.py seed_foundation --demo
    docker compose exec backend python manage.py seed_property_inventory --demo
    docker compose exec backend python manage.py seed_sales_crm --demo

Истифода:
    powershell -ExecutionPolicy Bypass -File infrastructure/scripts/phase3-smoke.ps1
    powershell -ExecutionPolicy Bypass -File infrastructure/scripts/phase3-smoke.ps1 -Port 8081

МАХФИЯТ. Скрипт ҲЕҶ ГОҲ чоп намекунад: токени дастрасӣ/навсозӣ, URL-и пурраи
presigned (имзо дар query аст), почта ва телефони контакт. Ҳар URL-и берунӣ
пеш аз чоп бо `Hide-Query` бурида мешавад.

ФАЙЛ БО UTF-8 BOM нигоҳ дошта мешавад: PowerShell 5.1 бе BOM матни кириллӣ ва
тоҷикиро вайрон мехонад.
#>
param(
    [int]$Port = 0,
    [string]$Email = "owner@demo.buildhub.local",
    [string]$Password = "DemoOwner!2026"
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

if ($Port -eq 0) { $Port = [int](Get-EnvValue "BUILDHUB_NGINX_PORT" "8081") }
$Base = "http://127.0.0.1:$Port"
$Api = "$Base/api/v1"
$WsBase = "ws://127.0.0.1:$Port"

$script:Fail = 0
$script:Passed = 0
$Suffix = (Get-Date -Format "yyMMddHHmmss")

function Pass([string]$Message) {
    Write-Host "PASS  $Message" -ForegroundColor Green
    $script:Passed++
}
function Fail([string]$Message) {
    Write-Host "FAIL  $Message" -ForegroundColor Red
    $script:Fail = 1
}
function Info([string]$Message) { Write-Host "      $Message" -ForegroundColor DarkGray }

function Abort([string]$Message) {
    Fail $Message
    Write-Host ""
    Write-Host "PHASE-3 SMOKE: FAIL (қадами ҳатмӣ нашуд)" -ForegroundColor Red
    exit 1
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
        $content = "$($response.Content)"
    } catch {
        $webResponse = $_.Exception.Response
        if ($null -eq $webResponse) {
            return @{ status = 0; body = "$($_.Exception.Message)"; json = $null }
        }
        $stream = $webResponse.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::UTF8)
        $content = $reader.ReadToEnd()
        $reader.Close()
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

Write-Host ""
Write-Host "BuildHub Phase-3 (Sales CRM) smoke -> $Base" -ForegroundColor Cyan
Write-Host ""

# --- 1. Саломатии стек -------------------------------------------------------
foreach ($path in @("/health/live/", "/health/ready/")) {
    $health = Invoke-Api -Method "GET" -Url "$Api$path"
    if ($health.status -eq 200) { Pass "health $path -> 200" } else { Fail "health $path -> $($health.status)" }
}

# --- 2. Воридшавӣ ------------------------------------------------------------
# Токен ҲЕҶ ГОҲ чоп намешавад — на дар PASS, на дар Info.
$login = Invoke-Api -Method "POST" -Url "$Api/auth/login/" -Body @{ identifier = $Email; password = $Password }
if ($login.status -ne 200 -or -not $login.json.access) { Abort "login: HTTP $($login.status)" }
Pass "login ($Email)"
$unscoped = "$($login.json.access)"
$companyId = "$($login.json.companies[0].id)"
$companyName = "$($login.json.companies[0].name)"
if (-not $companyId) { Abort "login: корбар узви ягон ширкат нест" }

# --- 3. Изолятсияи tenant: токени БЕҲУДУД набояд ба CRM дастрасӣ диҳад -------
# Ҳудуди ширкат аз ТОКЕН меояд (`_company_id_from_token`), на аз сарлавҳа.
# Бинобар ин токени то `select-company` набояд маълумоти CRM-ро кушояд.
Expect-Error -Name "токени беҳудуд ба /crm/contacts/ дастрасӣ надорад" `
    -Method "GET" -Url "$Api/crm/contacts/" -Headers @{ Authorization = "Bearer $unscoped" } `
    -Status 403 -Codes @("company_required", "permission_denied")

# --- 4. Интихоби ширкат ------------------------------------------------------
$selected = Invoke-Api -Method "POST" -Url "$Api/auth/select-company/" `
    -Headers @{ Authorization = "Bearer $unscoped" } -Body @{ company_id = $companyId }
if ($selected.status -ne 200) { Abort "select-company: HTTP $($selected.status)" }
Pass "select-company ($companyName)"
$access = "$($selected.json.access)"
$H = @{ Authorization = "Bearer $access"; "X-Company-ID" = $companyId }

# --- 5. Дархости беном 401 медиҳад ------------------------------------------
Expect-Error -Name "/crm/contacts/ бе токен -> 401" -Method "GET" -Url "$Api/crm/contacts/" `
    -Headers @{} -Status 401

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

# --- 9. Объектҳои дастрас (Phase 2) -----------------------------------------
$units = Invoke-Api -Method "GET" -Url "$Api/units/?status=available&page_size=20&ordering=number" -Headers $H
if ($units.status -ne 200 -or $units.json.results.Count -lt 4) {
    Abort "камтар аз 4 объекти «available» — «seed_property_inventory --demo» иҷро шудааст?"
}
$unitA = $units.json.results[0]
$unitB = $units.json.results[1]
$unitC = $units.json.results[2]
Pass "инвентар: $($units.json.count) объекти дастрас"

# --- 10. Аъзои ширкат (барои таъинот) ---------------------------------------
$members = Invoke-Api -Method "GET" -Url "$Api/memberships/?page_size=50" -Headers $H
if ($members.status -ne 200 -or $members.json.results.Count -lt 1) { Abort "ширкат узви фаъол надорад" }
$assignee = ($members.json.results | Where-Object { $_.status -eq "active" } | Select-Object -First 1)
if (-not $assignee) { Abort "узви ФАЪОЛ ёфт нашуд" }

# --- 11. Сохтани тамос -------------------------------------------------------
# Почта дар домени RFC 6761 ва телефон дар диапазони demo — ҳеҷ маълумоти
# ҳақиқӣ сохта намешавад ва ҳеҷ кадоме дар лог чоп намешавад.
$phoneA = "+9929" + $Suffix.Substring(0, 8)
$phoneB = "+9929" + ([string]([int]$Suffix.Substring(0, 8) + 1))
$contactA = Expect-Ok "сохтани тамос" "POST" "$Api/crm/contacts/" $H @{
    contact_type = "person"; first_name = "Смоук"; last_name = "Тест$Suffix"
    primary_phone = $phoneA; email = "smoke.$Suffix@example.test"
    personal_data_consent = $true; city = "Душанбе"
}
if (-not $contactA) { Abort "бе тамос давом додан мумкин нест" }
Info "тамос: $($contactA.display_name)"

# --- 12. Огоҳии дубликат -----------------------------------------------------
Expect-Error -Name "тамоси такрорӣ -> 409 duplicate_contact" -Method "POST" -Url "$Api/crm/contacts/" `
    -Headers $H -Body @{
        contact_type = "person"; first_name = "Дубл"; last_name = "Такрор$Suffix"
        primary_phone = $phoneA; personal_data_consent = $true
    } -Status 409 -Codes @("duplicate_contact")

# --- 13. Сохтани lead --------------------------------------------------------
$leadBody = @{
    contact = $contactA.id; title = "Смоук-дархости $Suffix"
    priority = "high"; temperature = "hot"; currency = "TJS"
    estimated_budget_min = "200000.00"; estimated_budget_max = "420000.00"
}
if ($sources -and $sources.results.Count -gt 0) { $leadBody["source"] = $sources.results[0].id }
$lead = Expect-Ok "сохтани lead" "POST" "$Api/crm/leads/" $H $leadBody
if (-not $lead) { Abort "бе lead давом додан мумкин нест" }

# --- 14. Таъини масъул (new -> assigned) ------------------------------------
$lead = Expect-Ok "таъини lead" "POST" "$Api/crm/leads/$($lead.id)/assign/" $H @{
    assigned_to = $assignee.user.id; reason = "smoke: таъин"; expected_version = $lead.row_version
}
if (-not $lead) { Abort "таъини lead нашуд" }
if ($lead.status -ne "assigned") { Fail "баъди таъин ҳолат бояд «assigned» бошад, ҳаст «$($lead.status)»" }

# --- 15. Тамос ва тасдиқи сифат ---------------------------------------------
$lead = Expect-Ok "lead -> contacted" "POST" "$Api/crm/leads/$($lead.id)/change-status/" $H @{
    to_status = "contacted"; reason = "smoke: тамос гирифта шуд"; expected_version = $lead.row_version
}
if (-not $lead) { Abort "гузариш ба contacted нашуд" }
$lead = Expect-Ok "lead -> qualified" "POST" "$Api/crm/leads/$($lead.id)/change-status/" $H @{
    to_status = "qualified"; reason = "smoke: сифат тасдиқ шуд"; expected_version = $lead.row_version
}
if (-not $lead) { Abort "гузариш ба qualified нашуд" }

# --- 16. allowed-actions манбаи ягонаи ҳақиқат аст ---------------------------
$leadActions = Expect-Ok "lead allowed-actions" "GET" "$Api/crm/leads/$($lead.id)/allowed-actions/" $H
if ($leadActions -and $leadActions.actions -contains "convert") {
    Pass "сервер амали «convert»-ро мекушояд"
} else {
    Fail "баъди qualified сервер бояд «convert»-ро иҷозат диҳад"
}

# --- 17. Мутобиқати объект ---------------------------------------------------
$match = Expect-Ok "match-units" "POST" "$Api/crm/leads/$($lead.id)/match-units/" $H @{ limit = 10 }
if ($match -and $match.results.Count -gt 0) {
    Info "мувофиқат: $($match.count) объект, холи беҳтарин=$($match.results[0].score)"
} else {
    Fail "match-units ҳеҷ объект наёфт"
}

# --- 18. Табдил ба deal ------------------------------------------------------
$deal = Expect-Ok "табдили lead -> deal" "POST" "$Api/crm/leads/$($lead.id)/convert/" $H @{
    title = "Смоук-deal $Suffix"; estimated_value = "380000.00"
    probability_percent = 40; reason = "smoke: табдил"; expected_version = $lead.row_version
}
if (-not $deal) { Abort "табдил нашуд" }
Info "deal: $($deal.title) марҳила=$($deal.stage_code)"

Expect-Error -Name "табдили такрорӣ рад мешавад" -Method "POST" `
    -Url "$Api/crm/leads/$($lead.id)/convert/" -Headers $H `
    -Body @{ expected_version = 999999 } -Status 409

# --- 19. Таваҷҷуҳ ба объект --------------------------------------------------
$interestA = Expect-Ok "сохтани таваҷҷуҳ (объекти 1)" "POST" "$Api/crm/unit-interests/" $H @{
    contact = $contactA.id; unit = $unitA.id; lead = $lead.id; opportunity = $deal.id
    interest_level = "interested"; note = "smoke: таваҷҷуҳи аввал"
}
$interestB = Expect-Ok "сохтани таваҷҷуҳ (объекти 2)" "POST" "$Api/crm/unit-interests/" $H @{
    contact = $contactA.id; unit = $unitB.id; lead = $lead.id; opportunity = $deal.id
    interest_level = "shortlisted"; note = "smoke: таваҷҷуҳи дуюм"
}
if (-not $interestA -or -not $interestB) { Abort "таваҷҷуҳ сохта нашуд" }
# Ҷавоби POST метавонад сатрро дар калиди ҳамном барад (сатр + огоҳиҳо).
$interestBId = if ($interestB.unit_interest) { $interestB.unit_interest.id } else { $interestB.id }
$interestBVersion = if ($interestB.unit_interest) { $interestB.unit_interest.row_version } else { $interestB.row_version }

Expect-Error -Name "таваҷҷуҳи такрорӣ ба ҳамон объект рад мешавад" -Method "POST" `
    -Url "$Api/crm/unit-interests/" -Headers $H -Body @{
        contact = $contactA.id; unit = $unitA.id; opportunity = $deal.id
    } -Status 409 -Codes @("duplicate_unit_interest")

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

# --- 22. Марҳилаи deal: ҳаракати НОДУРУСТ ------------------------------------
$won = Get-Stage "won"
if ($won) {
    Expect-Error -Name "марҳилаи хотимавӣ бо change-stage рад мешавад" -Method "POST" `
        -Url "$Api/crm/opportunities/$($deal.id)/change-stage/" -Headers $H `
        -Body @{ to_stage = $won.id; reason = "smoke"; expected_version = $deal.row_version } `
        -Status 409 -Codes @("invalid_deal_stage_transition")
}

# --- 23. Намоиш: таъин -> тасдиқ -> анҷом ------------------------------------
$start = (Get-Date).ToUniversalTime().AddDays(1).ToString("yyyy-MM-ddTHH:mm:ssZ")
$end = (Get-Date).ToUniversalTime().AddDays(1).AddHours(1).ToString("yyyy-MM-ddTHH:mm:ssZ")
$showing = Expect-Ok "таъини намоиш" "POST" "$Api/crm/showings/" $H @{
    contact = $contactA.id; unit = $unitA.id; lead = $lead.id; opportunity = $deal.id
    scheduled_start = $start; scheduled_end = $end
    meeting_location = "Дафтари фурӯш"; agent_comment = "smoke: намоиш"
}
if ($showing) {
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

# --- 24. Банд: hold ----------------------------------------------------------
$unitFresh = Invoke-Api -Method "GET" -Url "$Api/units/$($unitC.id)/" -Headers $H
if ($unitFresh.status -ne 200) { Abort "объекти банд хонда нашуд" }
$hold = Expect-Ok "банди муваққатӣ (hold)" "POST" "$Api/reservations/holds/" $H @{
    unit = $unitC.id; contact = $contactA.id; lead = $lead.id; opportunity = $deal.id
    duration_hours = 24; comment = "smoke: банди муваққатӣ"
    expected_version = $unitFresh.json.row_version
}
if (-not $hold) { Abort "банд сохта нашуд" }
Info "банд: $($hold.reservation_number)"

# --- 25. Ихтилофи банди дуюм -------------------------------------------------
$contactB = Expect-Ok "тамоси дуюм (барои ихтилоф)" "POST" "$Api/crm/contacts/" $H @{
    contact_type = "person"; first_name = "Смоук"; last_name = "Рақиб$Suffix"
    primary_phone = $phoneB; personal_data_consent = $true
}
if ($contactB) {
    $unitAfterHold = Invoke-Api -Method "GET" -Url "$Api/units/$($unitC.id)/" -Headers $H
    Expect-Error -Name "банди дуюм ба ҳамон объект рад мешавад" -Method "POST" `
        -Url "$Api/reservations/holds/" -Headers $H -Body @{
            unit = $unitC.id; contact = $contactB.id; duration_hours = 24
            expected_version = $unitAfterHold.json.row_version
        } -Status 409 -Codes @("unit_already_reserved", "reservation_conflict")
}

# --- 26. Тасдиқи банд --------------------------------------------------------
$confirmed = Expect-Ok "тасдиқи банд" "POST" "$Api/reservations/$($hold.id)/confirm/" $H @{
    reason = "smoke: тасдиқ"; expected_version = $hold.row_version
}
if ($confirmed) {
    if ($confirmed.status -eq "confirmed") { Pass "банд ба ҳолати «confirmed» гузашт" }
    else { Fail "банд бояд «confirmed» бошад, ҳаст «$($confirmed.status)»" }
    Expect-Error -Name "тасдиқи такрорӣ рад мешавад" -Method "POST" `
        -Url "$Api/reservations/$($hold.id)/confirm/" -Headers $H `
        -Body @{ reason = "smoke"; expected_version = $confirmed.row_version } `
        -Status 409 -Codes @("reservation_already_confirmed", "reservation_not_active")
}

# --- 27. Ихтилофи версия (optimistic locking) --------------------------------
# `expected_version = 1` дидаву дониста КӮҲНА аст: deal аллакай чанд бор тағйир
# ёфтааст, бинобар ин сервер бояд 409 диҳад ва ҲЕҶ ЧИЗ нанависад.
$showingStage = Get-Stage "showing"
if ($showingStage) {
    Expect-Error -Name "expected_version-и кӯҳна -> 409 stale_version" -Method "POST" `
        -Url "$Api/crm/opportunities/$($deal.id)/change-stage/" -Headers $H `
        -Body @{ to_stage = $showingStage.id; reason = "smoke"; expected_version = 1 } `
        -Status 409 -Codes @("stale_version")
    $unchanged = Invoke-Api -Method "GET" -Url "$Api/crm/opportunities/$($deal.id)/" -Headers $H
    if ($unchanged.status -eq 200 -and $unchanged.json.stage_code -ne "showing") {
        Pass "пешниҳоди кӯҳна ҳеҷ чиз нанавишт"
    } else {
        Fail "пешниҳоди кӯҳна марҳиларо тағйир дод — optimistic locking кор намекунад"
    }
} else {
    Fail "марҳилаи системавии «showing» дар луғат нест"
}

# --- 28. Лентаи рӯйдодҳо -----------------------------------------------------
$timeline = Expect-Ok "timeline (lead)" "GET" "$Api/crm/timeline/?lead=$($lead.id)&page_size=50" $H
if ($timeline) {
    $eventTypes = @($timeline.results | ForEach-Object { $_.event_type })
    if ($eventTypes -contains "lead.converted") {
        Pass "timeline рӯйдоди «lead.converted»-ро дорад"
    } else {
        Fail "timeline рӯйдоди табдилро надорад (навъҳо: $($eventTypes -join ', '))"
    }
}

# --- 29. Таҳлил --------------------------------------------------------------
$summary = Expect-Ok "analytics/summary" "GET" "$Api/crm/analytics/summary/" $H
$funnel = Expect-Ok "analytics/funnel" "GET" "$Api/crm/analytics/funnel/" $H
$from = (Get-Date).ToUniversalTime().AddDays(-30).ToString("yyyy-MM-ddTHH:mm:ssZ")
$filtered = Expect-Ok "analytics бо филтри давра" "GET" "$Api/crm/analytics/summary/?date_from=$from" $H
if ($summary -and $filtered) { Pass "филтри analytics қабул шуд" }

# --- 30. Замима: боркунӣ ва боргирӣ -----------------------------------------
$fileBody = "BuildHub smoke attachment $Suffix"
$fileBytes = [System.Text.Encoding]::UTF8.GetBytes($fileBody)
$upload = Expect-Ok "замима: request-upload" "POST" "$Api/crm/attachments/request-upload/" $H @{
    attachment_type = "other"; filename = "smoke-$Suffix.txt"; content_type = "text/plain"
    size = $fileBytes.Length; contact = $contactA.id; title = "Smoke"
}
if ($upload) {
    Info "presigned PUT -> $(Hide-Query $upload.upload.url)"
    # Сарлавҳаҳо аз худи ҷавоб гирифта мешаванд: имзои presigned маҳз ба онҳо
    # баста аст ва тахмин кардани `Content-Type` имзоро мешиканад.
    # `Content-Type` бояд ҶУДО дода шавад — PS 5.1 онро дар `-Headers` рад
    # мекунад («use the appropriate property instead»).
    $putHeaders = @{}
    $putContentType = "text/plain"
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

# --- 31. Воридот: боркунӣ -> пешнамоиш -> тасдиқ -----------------------------
$importPhone1 = "+99290000" + $Suffix.Substring(6, 4)
$importPhone2 = "+99290001" + $Suffix.Substring(6, 4)
$csv = "first_name,last_name,primary_phone,email,city`r`n" +
       "Смоук,Ворид1$Suffix,$importPhone1,imp1.$Suffix@example.test,Душанбе`r`n" +
       "Смоук,Ворид2$Suffix,$importPhone2,imp2.$Suffix@example.test,Хуҷанд`r`n"
$boundary = [System.Guid]::NewGuid().ToString()
$LF = "`r`n"
$multipart = (
    "--$boundary",
    "Content-Disposition: form-data; name=`"target`"$LF",
    "contacts",
    "--$boundary",
    "Content-Disposition: form-data; name=`"file`"; filename=`"smoke-contacts.csv`"",
    "Content-Type: text/csv$LF",
    $csv,
    "--$boundary--$LF"
) -join $LF
$job = Invoke-Api -Method "POST" -Url "$Api/crm/imports/" -Headers $H `
    -Body $multipart -ContentType "multipart/form-data; boundary=$boundary"
if ($job.status -eq 201) {
    Pass "воридот: боркунӣ (сатрҳо=$($job.json.total_rows), дуруст=$($job.json.valid_rows))"
    $jobId = $job.json.id
    if ($job.json.created_rows -ne 0) { Fail "воридот то тасдиқ набояд сатр созад" }
    else { Pass "воридот то тасдиқ ҳеҷ сатр насохт" }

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
        if ($final -and $final.status -in @("completed", "completed_with_errors") -and $final.created_rows -ge 2) {
            Pass "воридот: анҷом ёфт (ҳолат=$($final.status), сохта шуд=$($final.created_rows))"
        } else {
            Fail "воридот анҷом наёфт (ҳолат=$($final.status), сохта шуд=$($final.created_rows))"
        }
    } else {
        Fail "воридот: тасдиқ -> HTTP $($confirmImport.status)"
    }
} else {
    Fail "воридот: боркунӣ -> HTTP $($job.status) code=$(Get-ErrorCode $job)"
}

# --- 32. Содирот -------------------------------------------------------------
$export = Expect-Ok "содирот: сохтани job" "POST" "$Api/crm/exports/" $H @{
    target = "contacts"; format = "csv"; filters = @{}
}
if ($export) {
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

# --- 33. Рӯйдоди WebSocket ---------------------------------------------------
# Handshake сарлавҳаи `Authorization` қабул намекунад, бинобар ин токен дар
# query меравад (`apps/authentication/channels_auth.py`). Токен ҲЕҶ ГОҲ чоп
# намешавад — дар лог танҳо роҳ дида мешавад.
try {
    $ws = New-Object System.Net.WebSockets.ClientWebSocket
    $cts = New-Object System.Threading.CancellationTokenSource
    $cts.CancelAfter(15000)
    $wsUri = [Uri]("$WsBase/ws/notifications/?token=$access")
    Info "WebSocket -> $WsBase/ws/notifications/ (токен пинҳон)"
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

# --- 34. Тозакунӣ ------------------------------------------------------------
# Тартиб муҳим аст: аввал банд озод мешавад, вагарна объект дар ҳолати
# `reserved` мемонад ва иҷрои навбатии smoke объекти дастрас намеёфт.
Write-Host ""
Write-Host "Тозакунӣ..." -ForegroundColor Cyan
$latest = Invoke-Api -Method "GET" -Url "$Api/reservations/$($hold.id)/" -Headers $H
if ($latest.status -eq 200 -and $latest.json.status -notin @("released", "cancelled")) {
    $released = Invoke-Api -Method "POST" -Url "$Api/reservations/$($hold.id)/release/" -Headers $H `
        -Body @{ reason = "smoke cleanup"; expected_version = $latest.json.row_version }
    if ($released.status -ge 200 -and $released.status -lt 300) { Pass "тозакунӣ: банд озод шуд" }
    else { Info "тозакунӣ: банд озод нашуд (HTTP $($released.status)) — дастӣ тафтиш кунед" }
}
foreach ($id in @($contactA.id, $(if ($contactB) { $contactB.id } else { $null }))) {
    if (-not $id) { continue }
    $row = Invoke-Api -Method "GET" -Url "$Api/crm/contacts/$id/" -Headers $H
    if ($row.status -ne 200) { continue }
    $archived = Invoke-Api -Method "POST" -Url "$Api/crm/contacts/$id/archive/" -Headers $H `
        -Body @{ reason = "smoke cleanup"; expected_version = $row.json.row_version }
    if ($archived.status -ge 200 -and $archived.status -lt 300) { Info "тозакунӣ: тамос бойгонӣ шуд" }
}

# --- Ҷамъбаст ----------------------------------------------------------------
Write-Host ""
if ($script:Fail -ne 0) {
    Write-Host "PHASE-3 SMOKE: FAIL ($($script:Passed) қадам гузашт)" -ForegroundColor Red
    exit 1
}
Write-Host "PHASE-3 SMOKE: PASS ($($script:Passed) қадам)" -ForegroundColor Green
exit 0
