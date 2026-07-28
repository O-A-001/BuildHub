# Phase 3 — Тарҳи домен: моделҳо ва инвариантҳо

> Ҳуҷҷати маълумотномавии қабати модел. Ҳамаи рақамҳо аз худи код шумурда
> шудаанд: `backend/apps/crm/models.py` (1394 сатр),
> `backend/apps/reservations/models.py` (290 сатр), инчунин модулҳои
> ҳамроҳи `attachment_models.py`, `export_models.py`, `import_models.py`.

Шоха: `feat/phase-3-frontend-integration`
Гейтҳо: 1698 тест сабз; mypy тоза (245 файл); `makemigrations --check` тоза;
инвариантҳои асосӣ дар PostgreSQL-и воқеӣ низ санҷида шудаанд (CI сабз дар
baseline `632efaa`), на танҳо дар SQLite.

---

## 1. Харитаи моделҳо

25 модели конкретӣ дар ду app.

### `apps/crm` — 22 модел

| Қабат | Моделҳо | Асос |
|-------|---------|------|
| Луғатҳо (4) | `LeadSource`, `LostReason`, `ActivityType`, `DealStage` | `_DictionaryModel` (глобалӣ ё аз они ширкат) |
| Ташкилӣ (1) | `SalesTeam` | `TenantOwnedModel` |
| Контакт (3) | `CRMContact`, `ContactPhone`, `ContactEmail` | `TenantOwnedModel` (+ `VersionedModel` барои контакт) |
| Қубури фурӯш (3) | `Lead`, `Opportunity`, `UnitInterest` | `TenantOwnedModel` + `VersionedModel` |
| Фаъолият (3) | `CRMActivity`, `CRMNote`, `PropertyShowing` | `TenantOwnedModel` + `VersionedModel` |
| Таърих (6) | `LeadStatusHistory`, `OpportunityStageHistory`, `UnitInterestHistory`, `CRMActivityHistory`, `ShowingStatusHistory` (+ `ReservationStatusHistory` дар app-и ҳамсоя) | `_CRMHistoryModel` → `_AppendOnlyModel` |
| Файл/ҷараён (3) | `CRMAttachment`, `CRMExportJob`, `CRMImportJob` | модулҳои алоҳида, аз `models.py` re-export |

### `apps/reservations` — 3 модел

| Модел | Таъинот |
|-------|---------|
| `Reservation` | Банди объект: soft hold ё reservation-и тасдиқшуда |
| `ReservationStatusHistory` | Таърихи append-only-и гузаришҳо |
| `ReservationNumberSequence` | Ҳисобкунаки рақам — як сатр ба ҳар (ширкат, сол) |

Самти вобастагӣ ЯКТАРАФА аст: `reservations → crm/properties`. Барои ҳамин
`CRMActivity`/`CRMNote` ба ҷои FK ба reservation майдони `reservation_id`
(UUID + index) доранд — FK-и муқобил вобастагии даврии app-ҳо ва
migration-ҳоро месохт; ягонагии истинод дар қабати service тафтиш мешавад.

---

## 2. Constraint-ҳо дар сатҳи база

| Файл | Unique (қисмӣ) | Check | Ҷамъ |
|------|---------------:|------:|-----:|
| `apps/crm/models.py` | 20 | 23 | 43 |
| `apps/crm/attachment_models.py` | 0 | 1 | 1 |
| `apps/crm/import_models.py` | 0 | 1 | 1 |
| `apps/reservations/models.py` | 3 | 5 | 8 |
| **Ҷамъ** | **23** | **30** | **53** |

Фалсафа: ҳар инварианте, ки вайроншавияш маълумотро хароб мекунад, дар
САТҲИ БАЗА баста мешавад — санҷиши Python танҳо барои хатои тозаи корбар
аст, на муҳофизи ягона.

---

## 3. Инвариантҳои асосӣ

### 3.1 Луғатҳо: ду partial unique ба ҳар кадом

`company IS NULL` = сатри глобалӣ. Дар SQL `NULL != NULL`, бинобар ин як
`UniqueConstraint(["company", "code"])` сатрҳои глобалиро ҳимоя намекунад.
Ҳар 4 луғат ду constraint-и қисмӣ дорад (масалан
`uq_lead_source_global_code` + `uq_lead_source_company_code`) — дарси
Phase 2 (`UnitType`), ки ҳам дар PostgreSQL ҳам дар SQLite якхела кор мекунад.

`DealStage` илова: марҳилаҳои `is_system=True` ҳатто аз коди дохилӣ ҳазф
намешаванд (`delete()` истисно мепартояд) — конверсия, mark-won/lost ва
ҳисобот ба онҳо такя мекунанд.

### 3.2 Контакт: нормализатсия + ягонагии қисмӣ

`primary_phone`/`email` дар шакли НОРМАЛИЗАТСИЯшуда нигоҳ дошта мешаванд
(телефон — танҳо рақам, email — ҳарфи хурд), бинобар ин
`uq_crm_contact_company_phone`/`uq_crm_contact_company_email` ду формати
навишти як рақамро як сатр мешуморанд. Constraint-ҳо қисмӣанд: сатрҳои холӣ
якдигарро банд намекунанд. Шакли намоишӣ дар `ContactPhone.phone_display` /
`ContactEmail.email_display` ҷудо аст; барои як контакт танҳо ЯК телефон ва
ЯК email-и асосӣ (`uq_contact_phone_primary`, `uq_contact_email_primary`).

`document_reference` танҳо истиноди ниқобпӯшидаи санад аст — нусхаи пурра ба
`files.FileObject` бо иҷозати ҷудогона меравад (data minimisation).

### 3.3 Lead: доираҳо бо CheckConstraint

Талаботи муштарӣ ҳамчун доира (`*_min`/`*_max`) нигоҳ дошта мешавад ва
дурустиаш дар БАЗА кафолат дода мешавад: 5 constraint-и `min <= max`
(буҷа, масоҳат, нарх, хона, ошёна), 6 constraint-и ғайриманфӣ ва
`ck_lead_score_range` (0..100). Ҳатто воридоти оммавӣ доираи чаппа сохта
наметавонад. `status` дар write serializer умуман нест — гузариш танҳо аз
матритсаи service.

### 3.4 Конверсияи идемпотент: `uq_opportunity_lead`

Як `Lead` → танҳо ЯК `Opportunity`. Constraint қисмист
(`deleted_at IS NULL AND lead IS NOT NULL`): дархости такрорӣ ё ду
«convert»-и ҳамзамон сатри дуюмро бо `IntegrityError` рад мекунанд ва
service ҳамон deal-и мавҷударо бармегардонад. 8 CheckConstraint-и иловагӣ:
probability 0..100, тахфифи фоизӣ 0..100, ҳамаи маблағҳо ғайриманфӣ.

### 3.5 UnitInterest: ду ягонагии қисмӣ + snapshot

- `uq_unit_interest_primary` — дар як deal танҳо ЯК объекти асосии фаъол;
- `uq_unit_interest_opp_unit` — ҳамон объект дар як deal ду бори фаъол
  намешавад (радшуда/нестшуда ҳисоб намешавад).

`price_snapshot`/`unit_snapshot` шароити ба муштарӣ гуфташударо «мунҷамид»
мекунанд — тағйири нархи объект пешниҳоди кӯҳнаро гум намекунад.

### 3.6 Таърихи append-only: `_CRMHistoryModel`

Ҳамаи 6 ҷадвали таърих аз як асос ирс мегиранд, ки худ аз
`_AppendOnlyModel`-и Phase 2 меояд: **танҳо INSERT — UPDATE/DELETE дар сатҳи
модел манъ аст**. Майдонҳои умумӣ дар ҳама ҷо якхелаанд
(`from_status`/`to_status`, `reason`, `source`, `metadata`, `actor_role`,
`changed_by`, `version_before`/`version_after`) — ҳисоботи муштараки CRM
ҳамаи таърихро бо ЯК номи майдон мехонад. `version_before/after` сабтро бо
optimistic locking мувофиқа мекунад. Ҷадвали ҷудогона (на JSON дар худи
сатр) лозим аст, зеро субъектҳо тағйирёбандаанд: «кай ва чаро вохӯрӣ бекор
шуд» маҳз он чизест, ки дар баҳси баъдӣ лозим мешавад.

`CRMHistorySource` қимати ҷудогонаи `showing` дорад: сабти худкори ҷараёни
намоиш аз интихоби бошууронаи агент фарқ карда мешавад, вагарна ҳар намоиш
омори «интихоби дастӣ»-ро варам мекард.

### 3.7 CRMNote: ревизия ба ҷои таҳрир

Ёддошт ҳеҷ гоҳ дар ҷои худ таҳрир намешавад — `revise` сатри НАВ месозад,
ки бо `supersedes` ба кӯҳна ишора мекунад. `uq_crm_note_current_revision`
(қисмӣ: `is_current=True, supersedes IS NOT NULL, deleted_at IS NULL`)
кафолат медиҳад, ки як сатр ду вориси ҷорӣ надорад — ду `revise`-и ҳамзамон
шохаи дуюм сохта наметавонанд. `ck_crm_note_has_link`: ёддошти «беватан»
намешавад (контакт, lead, deal ё reservation — ҳадди ақал якто).

### 3.8 CRMActivity ва PropertyShowing

- `ck_crm_activity_has_link` — фаъолият бе ягон пайванд сохта намешавад;
- `ck_crm_activity_time_order` / `ck_showing_time_order` —
  `scheduled_end >= scheduled_start` дар сатҳи база;
- `reminder_sent_at`/`overdue_marked_at` — idempotency барои job-ҳои Celery:
  ёддиҳонӣ як бор фиристода мешавад, тамғаи «мӯҳлат гузашт» такрор намешавад.

### 3.9 Reservation: инварианти як банди фаъол

Инварианти марказии Phase 3 — дар САТҲИ БАЗА:

```python
UniqueConstraint(
    fields=["unit"],
    condition=Q(status__in=ACTIVE_RESERVATION_STATUSES, deleted_at__isnull=True),
    name="uq_reservation_active_unit",
)
```

Чаро на танҳо дар Python: ду transaction-и ҳамзамон ҳарду ҳамон `SELECT`-ро
иҷро мекунанд, ҳарду «холӣ» мебинанд ва ҳарду `INSERT` мекунанд — объект ду
бор фурӯхта мешавад. Танҳо unique index-и база инро мебандад: сатри дуюм
`IntegrityError` мегирад ва service онро ба 409 `unit_already_reserved`
табдил медиҳад.

`ACTIVE_RESERVATION_STATUSES = ("pending", "active", "confirmed")` —
`pending` ҚАСДАН банднигоҳдоранда аст (дархости қабулшуда объектро аз
муштарии дигар мепӯшад, вагарна double-booking), `draft` бошад сабти
нимкораи агент аст ва банд намекунад. Constraint қисмист, то таърихи дарози
бандҳои хотимаёфта объектро банд накунад — ва дар PostgreSQL/SQLite якхела
кор мекунад (бар хилофи `nulls_distinct`, ки танҳо PostgreSQL 15+ дорад).

Инвариантҳои иловагӣ:

- `uq_reservation_company_number` — рақами банд дар доираи ширкат ягона;
- `ck_reservation_hold_window` — `hold_expires_at > hold_started_at`;
- 4 CheckConstraint-и ғайриманфии пул (base/discount/final/deposit);
- `expected_unit_version` — optimistic locking-и БАЙНИҶАДВАЛӢ: `row_version`-и
  `Unit`, ки клиент ҳангоми банд дида буд;
- ҳолати `Unit` ҳеҷ гоҳ мустақим гузошта намешавад — танҳо тавассути
  `properties.services.change_unit_status(...)`, то матритсаи гузариш ва
  audit-и Phase 2 эҳтиром шаванд.

### 3.10 Рақами банд: ҳисобкунак бо қулф

`ReservationNumberSequence` (як сатр ба ҳар ширкат+сол,
`uq_reservation_sequence_year`) бо `select_for_update()` хонда мешавад —
на `count() + 1`, ки дар рақобат ду банд бо як рақам месохт ва баъди ҳазф
рақами истифодашударо аз нав медод. Ҳар рақам маҳз як бор дода мешавад.

### 3.11 Қулфи оптимистӣ дар тамоми домен

Ҳамаи субъектҳои тағйирёбанда (`CRMContact`, `Lead`, `Opportunity`,
`UnitInterest`, `CRMActivity`, `CRMNote`, `PropertyShowing`, `Reservation`,
`CRMAttachment`, `CRMExportJob`, `CRMImportJob`) `VersionedModel`-анд:
`row_version` дар ҳар навсозӣ меафзояд, ҳар амали тағйирдиҳандаи API
`expected_version`-и ҳатмӣ дорад (қарордоди пурра дар
`PHASE_3_API_REPORT_TJ.md`, §3.2).

### 3.12 Matching-и детерминистӣ (`apps/crm/matching.py`)

Формула: `score = round(Σ(ratio_i · weight_i) / Σ(weight_i) · 100)`.

| Омил | Вазни пешфарз |
|------|--------------:|
| `price` | 30 |
| `area` | 20 |
| `rooms` | 15 |
| `project` | 10 |
| `floor` | 10 |
| `features` | 15 |

Константаҳо: `MATCH_THRESHOLD = 0.8` (аз ин боло омил «мувофиқ»),
`RANGE_TOLERANCE = 0.25` (25% таҳаммул берун аз доираи дархостшуда),
`ROOM_PENALTY = 0.25` (ҷарима ба ҳар ҳуҷраи фарқ). Ҳамааш `Decimal`, на
float. `FACTOR_ORDER` собит аст — ҷавоби API байтбабайт такроршаванда.
Вазнҳои фармоишӣ аз `normalize_weights` мегузаранд: калиди номаълум,
қимати ғайрирақамӣ/манфӣ ва ҷамъи сифр — ҳама хатои тозаи validation.

### 3.13 Import/Export/Attachment

- `CRMImportJob`: `ck_crm_import_progress_range` (0..100); 4 стратегияи
  дубликат (`skip`, `update_existing`, `merge`, `error`) —
  `create_duplicate` ҚАСДАН вуҷуд надорад, то воридоти оммавӣ пойгоҳро бо
  нусхаҳо ифлос накунад; checkpoint-и retry.
- `CRMExportJob`: 6 ҳадаф (contacts, leads, opportunities, activities,
  showings, reservations), ҳимояи formula injection.
- `CRMAttachment`: `ck_crm_attachment_exactly_one_link` — замима МАҲЗ ба як
  субъект пайваст мешавад, на ба ҳеҷ ва на ба чанд.

---

## 4. Қоидаҳои умумии қабат

| Қоида | Татбиқ |
|-------|--------|
| Пул ҳамеша `Decimal` + тамғаи `currency` | ҳамаи майдонҳои нарх/буҷа/пешпардохт |
| Вақт ҳамеша timezone-aware | `DateTimeField` + `USE_TZ` |
| Ҳазф ҳамеша soft | `deleted_at` дар `TenantOwnedModel`; constraint-ҳо қисмӣ, то бойгонӣ ҷои сатрро озод кунад |
| Ҷудокунии tenant | ҳар субъект `company` FK + индексҳои таркибии `["company", …]` |
| Таърих — далел | append-only, бе API-и таҳрир |

Ин тарҳ бо 1698 тести backend (аз ҷумла тестҳои махсуси constraint-и база
дар PostgreSQL-и воқеӣ) ва mutation test-ҳои майдонҳои намоишӣ муҳофизат
мешавад; регрессияҳои воқеан ёфташуда ва басташуда дар
`PHASE_3_PROGRESS_TJ.md` сабт шудаанд.
