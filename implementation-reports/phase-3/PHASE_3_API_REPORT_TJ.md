# Phase 3 — Ҳисоботи API: CRM ва Reservations

> Ҳуҷҷати маълумотномавии қарордодҳои API. Ҳамаи рақамҳо аз
> `backend/openapi.yaml` (25 596 сатр, ки худи `spectacular` тавлид кардааст)
> ва аз коди `backend/apps/` шумурда шудаанд — на аз ёддошт.

Шоха: `fix/phase-3-final-acceptance`
Санҷиши схема: `spectacular --validate` — **0 огоҳӣ / 0 хато** (нуқтаи оғоз 58 огоҳӣ буд).

---

## 1. Миқёс

| Домен | Path-ҳо | Амалиёт (GET/POST/PATCH) |
|-------|--------:|-------------------------:|
| `/api/v1/crm/**` | 89 | 114 |
| `/api/v1/reservations/**` | 9 | 10 |
| **Ҷамъ (Phase 3)** | **98** | **124** |
| **Тамоми API (ҳамаи фазаҳо)** | **202** | **277** |

Ба замми доменҳои CRM, Phase 3 як endpoint-и нави notifications овард:
`POST /api/v1/notifications/ws-ticket/` (бахши 2.13).

Дар тамоми API `DELETE`-и сахт вуҷуд надорад — ҳазф ҳамеша soft аст
(`archive`/`restore` ё ҳолати хотимавӣ), мутобиқи қарордоди Phase 1-2.

---

## 2. Рӯйхати пурраи endpoint-ҳо

### 2.1 Contacts

| Endpoint | Методҳо | Таъинот |
|----------|---------|---------|
| `/api/v1/crm/contacts/` | GET, POST | Рӯйхат + сохтан (дубликат → 409 `duplicate_contact` бо ID-и мавҷуда) |
| `/api/v1/crm/contacts/{id}/` | GET, PATCH | Detail + навсозӣ (`expected_version` ҳатмист) |
| `/api/v1/crm/contacts/{id}/archive/` | POST | Бойгонии soft |
| `/api/v1/crm/contacts/{id}/restore/` | POST | Барқарорсозӣ |
| `/api/v1/crm/contacts/{id}/duplicates/` | GET | Ҷустуҷӯи дубликатҳо бо шакли нормализатсияшуда |
| `/api/v1/crm/contacts/{id}/merge/` | POST | Муттаҳидсозӣ: пайвандҳо мекӯчанд, source архив мешавад |

### 2.2 Leads

| Endpoint | Методҳо | Таъинот |
|----------|---------|---------|
| `/api/v1/crm/leads/` | GET, POST | Рӯйхат + сохтан (`status` дар write serializer НЕСТ — ҳамеша `new` оғоз мешавад) |
| `/api/v1/crm/leads/{id}/` | GET, PATCH | Detail + навсозии майдонҳои муқаррарӣ |
| `/api/v1/crm/leads/{id}/allowed-actions/` | GET | Амалҳои иҷозатдодашуда барои frontend |
| `/api/v1/crm/leads/{id}/assign/` | POST | Таъини масъул |
| `/api/v1/crm/leads/{id}/change-status/` | POST | Гузариши ҳолат аз рӯи матритсаи service |
| `/api/v1/crm/leads/{id}/convert/` | POST | Конверсия ба deal — идемпотент (як lead → як deal) |
| `/api/v1/crm/leads/{id}/reopen/` | POST | Аз нав кушодан (reason ҳатмист) |
| `/api/v1/crm/leads/{id}/match-units/` | POST | Matching-и детерминистии объектҳо |
| `/api/v1/crm/leads/{id}/history/` | GET | Таърихи append-only-и гузаришҳо |

### 2.3 Opportunities (deals)

| Endpoint | Методҳо | Таъинот |
|----------|---------|---------|
| `/api/v1/crm/opportunities/` | GET, POST | Рӯйхат + сохтан |
| `/api/v1/crm/opportunities/{id}/` | GET, PATCH | Detail + навсозӣ |
| `/api/v1/crm/opportunities/{id}/allowed-actions/` | GET | Амалҳои иҷозатдодашуда |
| `/api/v1/crm/opportunities/{id}/assign/` | POST | Таъини масъул/даста |
| `/api/v1/crm/opportunities/{id}/change-stage/` | POST | Ҳаракати марҳила; талаботи stage дар server санҷида мешавад |
| `/api/v1/crm/opportunities/{id}/mark-won/` | POST | Ғалаба — reason ВА `external_reference` ҳатмӣ |
| `/api/v1/crm/opportunities/{id}/mark-lost/` | POST | Мағлубият — reason ҳатмӣ |
| `/api/v1/crm/opportunities/{id}/history/` | GET | Таърихи марҳила/ҳолат |

### 2.4 Unit interests

| Endpoint | Методҳо | Таъинот |
|----------|---------|---------|
| `/api/v1/crm/unit-interests/` | GET, POST | Рӯйхат + сохтан (такрор дар як deal → 409 `duplicate_unit_interest`) |
| `/api/v1/crm/unit-interests/{id}/` | GET, PATCH | Detail + навсозӣ |
| `/api/v1/crm/unit-interests/{id}/allowed-actions/` | GET | Амалҳои иҷозатдодашуда |
| `/api/v1/crm/unit-interests/{id}/make-primary/` | POST | Объекти асосии deal (дар як deal танҳо ЯК асосӣ) |
| `/api/v1/crm/unit-interests/{id}/reject/` | POST | Радкунӣ бо сабаб |
| `/api/v1/crm/unit-interests/{id}/restore/` | POST | Барқарорсозӣ |
| `/api/v1/crm/unit-interests/{id}/history/` | GET | Таърихи append-only |

### 2.5 Activities ва Notes

| Endpoint | Методҳо | Таъинот |
|----------|---------|---------|
| `/api/v1/crm/activities/` | GET, POST | Рӯйхат + сохтан (ҳадди ақал як пайванд ҳатмист) |
| `/api/v1/crm/activities/{id}/` | GET, PATCH | Detail + навсозӣ |
| `/api/v1/crm/activities/{id}/allowed-actions/` | GET | Амалҳои иҷозатдодашуда |
| `/api/v1/crm/activities/{id}/complete/` | POST | Анҷом бо outcome |
| `/api/v1/crm/activities/{id}/cancel/` | POST | Бекоркунӣ |
| `/api/v1/crm/activities/{id}/reopen/` | POST | Аз нав кушодан |
| `/api/v1/crm/activities/{id}/reschedule/` | POST | Кӯчонидани вақт (бархӯрди ҷадвал → 409) |
| `/api/v1/crm/activities/{id}/history/` | GET | Таърихи гузаришҳо |
| `/api/v1/crm/notes/` | GET, POST | Рӯйхат + сохтан |
| `/api/v1/crm/notes/{id}/` | GET | Танҳо хондан — ёддошт дар ҷои худ таҳрир НАМЕШАВАД |
| `/api/v1/crm/notes/{id}/allowed-actions/` | GET | Амалҳои иҷозатдодашуда |
| `/api/v1/crm/notes/{id}/revise/` | POST | Ревизияи нав (танҳо аз сатри ҷорӣ; вагарна 400 `note_not_current`) |
| `/api/v1/crm/notes/{id}/archive/` | POST | Бойгонии soft |

### 2.6 Showings

| Endpoint | Методҳо | Таъинот |
|----------|---------|---------|
| `/api/v1/crm/showings/` | GET, POST | Рӯйхат + банақшагирӣ |
| `/api/v1/crm/showings/{id}/` | GET, PATCH | Detail + навсозӣ |
| `/api/v1/crm/showings/{id}/allowed-actions/` | GET | Амалҳои иҷозатдодашуда |
| `/api/v1/crm/showings/{id}/confirm/` | POST | Тасдиқ |
| `/api/v1/crm/showings/{id}/complete/` | POST | Анҷом (таъсири паҳлӯӣ: interest бо source=`showing`) |
| `/api/v1/crm/showings/{id}/cancel/` | POST | Бекоркунӣ |
| `/api/v1/crm/showings/{id}/mark-no-show/` | POST | Мизоҷ наомад |
| `/api/v1/crm/showings/{id}/reschedule/` | POST | Кӯчонидани вақт |
| `/api/v1/crm/showings/{id}/history/` | GET | Таърихи гузаришҳо |

### 2.7 Луғатҳо ва дастаҳо

| Endpoint | Методҳо | Таъинот |
|----------|---------|---------|
| `/api/v1/crm/lead-sources/` + `{id}/` | GET, POST / GET, PATCH | Манбаъҳои lead (глобалӣ + аз они ширкат) |
| `/api/v1/crm/lost-reasons/` + `{id}/` | GET, POST / GET, PATCH | Сабабҳои гумшавӣ |
| `/api/v1/crm/activity-types/` + `{id}/` | GET, POST / GET, PATCH | Навъҳои фаъолият (code-и маҳдуд) |
| `/api/v1/crm/deal-stages/` + `{id}/` | GET, POST / GET, PATCH | Марҳилаҳои pipeline (`is_system` ҳазфнашаванда) |
| `/api/v1/crm/sales-teams/` + `{id}/` | GET, POST / GET, PATCH | Дастаҳои фурӯш |

### 2.8 Meta ва Timeline

| Endpoint | Методҳо | Таъинот |
|----------|---------|---------|
| `/api/v1/crm/meta/enums/` | GET | Ҳамаи enum-ҳои CRM бо тарҷума — сарчашмаи ягонаи матни намоиш |
| `/api/v1/crm/meta/statuses/` | GET | Харитаи ҳолатҳо/гузаришҳо барои frontend |
| `/api/v1/crm/timeline/` | GET | Хронологияи муттаҳидаи субъект (фаъолият + ёддошт + таърих) |

### 2.9 Analytics (8 endpoint)

| Endpoint | Таъинот |
|----------|---------|
| `/api/v1/crm/analytics/summary/` | Ҷамъбасти умумӣ |
| `/api/v1/crm/analytics/funnel/` | Funnel — аз ТАЪРИХи воқеӣ, на аз ҳолати ҷорӣ |
| `/api/v1/crm/analytics/pipeline/` | Арзиши pipeline аз рӯи марҳилаҳо |
| `/api/v1/crm/analytics/sources/` | Самаранокии манбаъҳо |
| `/api/v1/crm/analytics/agents/` | Нишондиҳандаҳои агентҳо |
| `/api/v1/crm/analytics/activities/` | Омори фаъолият |
| `/api/v1/crm/analytics/showings/` | Омори намоишҳо |
| `/api/v1/crm/analytics/reservations/` | Омори бандҳо |

Ҳамааш танҳо GET.

### 2.10 Attachments (presigned MinIO)

| Endpoint | Методҳо | Таъинот |
|----------|---------|---------|
| `/api/v1/crm/attachments/request-upload/` | POST | Дархости presigned URL |
| `/api/v1/crm/attachments/{id}/complete/` | POST | Тасдиқи анҷоми боркунӣ |
| `/api/v1/crm/attachments/` + `{id}/` | GET / GET | Рӯйхат + detail |
| `/api/v1/crm/attachments/{id}/download-url/` | POST | Presigned URL-и боргирӣ |
| `/api/v1/crm/attachments/{id}/archive/` + `restore/` | POST | Бойгонӣ/барқарорсозӣ |

### 2.11 Imports ва Exports

| Endpoint | Методҳо | Таъинот |
|----------|---------|---------|
| `/api/v1/crm/imports/` | GET, POST | CSV/XLSX; ҳадаф: contacts, leads |
| `/api/v1/crm/imports/{id}/preview/` | POST | Пешнамоиш пеш аз тасдиқ |
| `/api/v1/crm/imports/{id}/confirm/` | POST | Оғози коркард (4 стратегияи дубликат: `skip`, `update_existing`, `merge`, `error`; `create_duplicate` ҚАСДАН нест) |
| `/api/v1/crm/imports/{id}/cancel/` | POST | Бекоркунӣ |
| `/api/v1/crm/imports/{id}/errors/` | GET | Файли хатоҳо |
| `/api/v1/crm/imports/{id}/` | GET | Ҳолат/пешравии job |
| `/api/v1/crm/exports/` | GET, POST | 6 навъи ҳадаф: contacts, leads, opportunities, activities, showings, reservations; ҳимояи formula injection |
| `/api/v1/crm/exports/{id}/` | GET | Ҳолати job |
| `/api/v1/crm/exports/{id}/download-url/` | POST | Presigned URL-и натиҷа |

### 2.12 Reservations

| Endpoint | Методҳо | Таъинот |
|----------|---------|---------|
| `/api/v1/reservations/` | GET, POST | Рӯйхат + сохтан |
| `/api/v1/reservations/holds/` | POST | Soft hold-и concurrency-safe |
| `/api/v1/reservations/{id}/` | GET | Detail (навсозии озод нест — танҳо action-ҳо) |
| `/api/v1/reservations/{id}/confirm/` | POST | Тасдиқи банд |
| `/api/v1/reservations/{id}/extend/` | POST | Дарозкунии мӯҳлат (банди аллакай тасдиқшуда → 409 `reservation_already_confirmed`) |
| `/api/v1/reservations/{id}/cancel/` | POST | Бекоркунӣ |
| `/api/v1/reservations/{id}/release/` | POST | Озодкунии объект |
| `/api/v1/reservations/{id}/allowed-actions/` | GET | Ҳолат + амалҳои иҷозатдодашуда |
| `/api/v1/reservations/{id}/history/` | GET | Таърихи append-only |

### 2.13 WS-ticket (notifications)

| Endpoint | Методҳо | Таъинот |
|----------|---------|---------|
| `/api/v1/notifications/ws-ticket/` | POST | Ticket-и якдафъаинаи handshake-и WebSocket (схемаи `WsTicket`): TTL ≤ 60s, дар cache танҳо sha256-и ticket, consume-и атомӣ, истифодаи такрорӣ → 403 |

Сабаб: токени access дар `?token=`-и handshake ба nginx access log ихроҷ
мешуд (исботшуда). Fallback-и `?token=` deprecated аст ва танҳо то
муҳоҷирати пурраи клиентҳо мемонад; тафсилот дар
`PHASE_3_SECURITY_REPORT_TJ.md` (бахши 2а).

---

## 3. Қарордодҳои умумӣ

### 3.1 Envelope-и хато

Ҳар хато дар ҳамаи endpoint-ҳо ЯК шакл дорад
(`apps/common/api/exception_handler.py`):

```json
{
  "error": {
    "code": "stale_version",
    "message": "…",
    "details": null,
    "request_id": "…"
  }
}
```

- `code` — рақами мошинхон аз реестри `apps/common/api/errors.py`
  (`ErrorCode`); frontend танҳо ба ҳамин такя мекунад, на ба матн.
- `details` барои `validation_error` МАССИВ аст:
  `[{field, code, message, params?}]`.
- `request_id` дар ҷавоб ҳам дар header-и `X-Request-ID` такрор мешавад.

Кодҳои хатои Phase 3 бо статуси HTTP-и онҳо:

| Код | HTTP | Домен |
|-----|-----:|-------|
| `invalid_lead_transition` | 409 | leads |
| `lead_already_converted` | 409 | leads |
| `invalid_deal_stage_transition` | 409 | opportunities |
| `missing_stage_requirements` | 422 | opportunities — рӯйхати дақиқи он чи намерасад бармегардад |
| `duplicate_unit_interest` | 409 | unit-interests |
| `invalid_activity_transition` | 409 | activities |
| `activity_schedule_conflict` | 409 | activities |
| `note_not_current` | 400 | notes |
| `unit_not_available` | 409 | reservations |
| `unit_already_reserved` | 409 | reservations — аз `IntegrityError`-и инварианти база |
| `reservation_expired` | 409 | reservations |
| `reservation_conflict` | 409 | reservations |
| `reservation_not_active` | 409 | reservations |
| `reservation_already_confirmed` | 409 | reservations — аз `extend_hold` (`services.py:943`): дароз кардани банди тасдиқшуда; худи `confirm`-и такрорӣ идемпотент 200 медиҳад (тести дуҷониба: `test_reservations_confirm_code.py`) |
| `invalid_hold_duration` | 400 | reservations |

Аз Phase-ҳои пешина мерос: `duplicate_contact` (409),
`contact_merge_conflict` (409), `stale_version` (409),
`expected_version_required` (400), `invalid_expected_version` (400).

### 3.2 Optimistic locking — `expected_version`

Ҳар амали тағйирдиҳанда (`PATCH` ва ҳамаи action-ҳои POST-и субъектҳои
versioned) майдони ҲАТМИИ `expected_version` дорад — дар `openapi.yaml` ин
майдон 83 маротиба вомехӯрад. Қоида:

- Клиент `row_version`-и хондаашро мефиристад.
- Агар version кӯҳна бошад → 409 `stale_version`; фиристода нашавад →
  400 `expected_version_required`.
- Ҳар ҷавоби субъект (list ва detail) `row_version`-ро дар бар мегирад, то
  клиент ҳамеша қимати навро дошта бошад.

### 3.3 Қарордоди `allowed-actions`

7 субъект endpoint-и `{id}/allowed-actions/` доранд: leads, opportunities,
activities, notes, showings, unit-interests, reservations. Сарчашмаи ягонаи
қоидаҳо барои frontend — тугмаҳо аз ҳамин ҷавоб сохта мешаванд, на аз
if-ҳои такрории клиент. Шакли як амал (`AllowedActionItem`, дар схема
муттаҳидшуда):

```json
{
  "action": "confirm",
  "requires_reason": false,
  "required_permission": "reservation.confirm"
}
```

Ҳар се майдон ҳатмист. Ҷавоби reservations илова бар ин ҳолати заминаро
медиҳад: `status`, `row_version`, `hold_expires_at`, `is_expired`,
`is_active_hold` — то frontend ҳисоби мӯҳлатро худаш такрор накунад.

### 3.4 Майдонҳои намоишии рӯйхат

Serializer-ҳои рӯйхат UUID-и хало намедиҳанд: 7 serializer майдонҳои
намоишии `*_name` / `*_number` гирифтанд (масалан дар `LeadListSerializer`:
`contact_name`, `source_name`, `assigned_to_name`, `team_name`,
`preferred_project_name`; дар рӯйхати reservation: `contact_name`,
`unit_number`, `project_name`, `agent_name`). Қарордод:

- ҳамаашон **read-only** ва ба қарордоди навишт дахл надоранд;
- манбаъҳо дар view `select_related` шудаанд — арзиш **сифр query-и иловагӣ**
  (буҷети query бо тест муҳофизат мешавад; mutation test 10/10);
- номи корбар ҳамеша аз ЯК татбиқ — `user_display_name` дар
  `apps/common/serializers.py` (корбари беном дигар сатри холӣ намедиҳад);
- `status`/`priority`/`temperature` қасдан КОД мемонанд — тарҷумаашон танҳо
  аз `/api/v1/crm/meta/enums/` меояд, то матни намоиш дар ду ҷо такрор нашавад.

### 3.5 Endpoint-ҳои history

6 субъект endpoint-и `{id}/history/` доранд (leads, opportunities,
activities, showings, unit-interests, reservations). Ҳамаашон аз як асоси
append-only (`_CRMHistoryModel`) render мешаванд, бинобар ин шакли сатр дар
ҳама ҷо якхела аст: `from_status`/`to_status`, `reason`, `source`,
`metadata`, `actor_role`, `version_before`/`version_after`, `changed_by`,
`created_at`. Таърих танҳо хонда мешавад — API-и навишт/таҳрир надорад.

---

## 4. Ислоҳоти схемаи OpenAPI (58 огоҳӣ → 0)

| Ислоҳ | Тафсил |
|-------|--------|
| `ENUM_NAME_OVERRIDES` | 22 номи маънодор дар `config/settings/base.py` — ба ҷои `Status123Enum`-ҳои тавлидӣ: `LeadStatusEnum`, `OpportunityStatusEnum`, `ActivityStatusEnum`, `ShowingStatusEnum`, `ReservationStatusEnum`, `CRMImportJobStatusEnum`, `CRMHistorySourceEnum`, `CRMExportTargetEnum`, `CRMImportTargetEnum`, `ContactLanguageEnum` ва ғ. |
| `AllowedActionItem` | Схемаи як амал муттаҳид шуд — ҳамаи 7 endpoint-и allowed-actions ба ЯК component ишора мекунанд |
| Type hint-ҳо | 4 type hint ислоҳ — дигар «unable to guess»-и spectacular нест |
| audit-events | 5 параметри query-и `/api/v1/audit-events/` ниҳоят ҳуҷҷатнок шуданд |

Натиҷа: `spectacular --validate` — exit 0, **0 огоҳӣ / 0 хато**. Ин маънои
онро дорад, ки client-и тавлидшавандаи frontend бе тахмин кор мекунад.

---

## 5. Тасдиқи ниҳоӣ

Гейтҳои воқеан давондашуда: backend 1717 тест сабз (SQLite ВА PostgreSQL,
coverage 91%, 0 skip); mypy тоза (246 файл); ruff тоза;
`makemigrations --check` тоза; OpenAPI 0 огоҳӣ (202 path / 277 амалиёт);
E2E: Playwright пурра 103/103 (аз он 75 тести CRM), CRM-и пурра бо CPU 20×
— 75/75, 0 flaky.

- ID-и run-и охирини CI дар шоха: 30362715176 (sha 9f128f3, 6/6 success)
- Натиҷаи throttled/production-smoke: CRM 75/75 бо CPU 20× (48.1m, 0 flaky);
  smoke PASS — 68 қадам, ду иҷрои пайдарпай (8081) + PASS дар муҳити
  production-like (8091)
