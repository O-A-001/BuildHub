# Phase 3 — ҳолати воқеии кор

> **Phase 3 ҳанӯз АНҶОМ НАЁФТААСТ.** Ин ҳисобот маҳз он чиро сабт мекунад, ки
> сохта ва санҷида шудааст, ва он чиро, ки ҳанӯз намерасад. Ҳеҷ банде PASS
> навишта нашудааст, ки далели воқеӣ надошта бошад.

Шоха: `feat/phase-3-sales-crm` · HEAD `effdbce` · 3 commit
Baseline: tag `phase-2-property-inventory-complete` → `8c9ce36` (ламс нашуд)

---

## 1. Он чи АНҶОМ ЁФТ ва санҷида шуд

### Гейтҳои иҷрошуда

```
pytest                    556 passed   (аз 352 — 204 тести нав)
mypy apps                 Success, 192 файл (блоккунанда)
ruff check / format       тоза, 246 файл
makemigrations --check    No changes detected
spectacular --validate    exit 0, «unable to guess» = 0
manage.py check           no issues
```

Инварианти асосӣ дар PostgreSQL-и ВОҚЕӢ низ санҷида шуд, на танҳо дар SQLite.

### 3A — Моделҳои домен · **PASS**

19 модел дар ду app: `apps/crm` (16) ва `apps/reservations` (3).

Луғатҳо (`LeadSource`, `LostReason`, `ActivityType`, `DealStage`) бо `company`-и
nullable барои сабтҳои глобалӣ. Барои ҳар яке **ду** partial unique constraint —
яке барои `company IS NULL`, дигаре барои `company IS NOT NULL`. Ин дарси
Phase 2 аст: `NULL != NULL` дар SQL, бинобар ин як constraint кофӣ нест.

49 constraint ҳамагӣ: 18 unique-и шартӣ ва 31 check.

| Файл | Далел |
|------|-------|
| `apps/crm/models.py` (1227 сатр) | 16 модел |
| `apps/reservations/models.py` (292 сатр) | 3 модел |
| `tests/test_reservation_constraints.py` | 7 тест — маҳз constraint-и база, на service |

### 3H — Reservation ва hold-и concurrency-safe · **PASS**

Ин қисми аз ҳама муҳимтарин ва аз ҳама сахттар санҷидашуда: **47 тест**.

**Инварианти сатҳи база:**

```python
UniqueConstraint(
    fields=["unit"],
    condition=Q(status__in=ACTIVE_RESERVATION_STATUSES, deleted_at__isnull=True),
    name="uq_reservation_active_unit",
)
```

Санҷиши сатҳи Python ин мусобиқаро намепӯшонад: ду transaction-и ҳамзамон ҳарду
ҷадвали холӣ мебинанд ва ҳарду менависанд. `IntegrityError` ба
`unit_already_reserved` (409) map мешавад — ин ҳимояи охирин баъди санҷиши
service аст.

**Муҳимтарин муҳофиз:** пеш аз баргардонидани ҳолати `Unit` санҷида мешавад, ки
МАҲЗ ҳамин банд ҳанӯз соҳиби банди фаъоли он объект аст. Бе ин санҷиш банди
кӯҳна метавонист банди НАВРО озод кунад.

**Ҳолати `Unit` ҳеҷ гоҳ мустақим гузошта намешавад** — танҳо тавассути
`properties.services.change_unit_status(...)`, бинобар ин матритсаи гузариш,
таърих ва audit-и Phase 2 эҳтиром мешаванд. Signal-и пинҳонӣ истифода нашуд.

`expire_reservations` идемпотент ва race-safe аст
(`select_for_update(skip_locked=True)`), ҳар 5 дақиқа дар queue-и `maintenance`.

Рақами банд аз ҳисобкунаки алоҳида бо қулф меояд, на аз `count() + 1`.

### 3B — Contacts, duplicate ва merge · **PASS**

**51 тест.** Нормализатсияи телефон ва email; сохтани дубликат → 409
`duplicate_contact` бо ID-и мавҷуда; `merge` ҳамаи пайвандҳоро мекӯчонад ва
source-ро **архив** мекунад (soft), бо қулфи ҳарду ва `expected_version`.

Маълумоти ҳассос (телефон, email, санад, қайдҳо) дар рӯйхат намебарояд ва дар
detail бе иҷозати `crm_contact.view_sensitive` ниқоб мешавад.

### 3C — Leads · **PASS**

**Матритсаи гузариш дар service authoritative аст.** `status` дар write
serializer умуман НЕСТ, бинобар ин `PATCH`-и оддӣ онро тағйир дода наметавонад.
Reason барои `unqualified`, `lost` ва `reopen` ҳатмист.

Conversion **идемпотент**: такрори он ЯК `Opportunity` медиҳад — ҳам дар service
ва ҳам бо constraint-и `uq_opportunity_lead`.

### 3D — Opportunities ва pipeline · **PASS**

Талаботи ҳар stage дар server санҷида мешавад, на дар frontend.
`ready_for_contract` бе банди **ТАСДИҚШУДА** рад мешавад; хато рӯйхати дақиқи он
чи намерасадро бармегардонад (`missing_stage_requirements`).

`mark_won` reason ВА `external_reference` талаб мекунад, зеро дар Phase 3
шартнома ва пардохт сохта намешавад — ин танҳо қайди беруна аст.

### 3N — RBAC · **PASS (қисми амалишуда)**

55 иҷозати нав (ҳамагӣ 131). Тақсимот бе escalation, санҷида шуд:

| Нақш | `confirm` | `override_conflict` | `merge` | `mark_won` |
|------|:---------:|:-------------------:|:-------:|:----------:|
| `sales_agent` | — | — | — | — |
| `sales_manager` | ✓ | — | ✓ | ✓ |
| `branch_manager` | ✓ | — | ✓ | ✓ |
| `director` | ✓ | ✓ | ✓ | ✓ |
| `owner` | `*` (ҳама 131) | | | |

`sales_agent` hold сохта метавонад, вале тасдиқ карда наметавонад.

### Камбудии ВОҚЕИИ пеш аз Phase 3 мавҷуда, ки ошкор ва ислоҳ шуд

`config/celery.py` `app.conf.beat_schedule`-ро бо даст менавишт ва қимати аз
`settings` омадаро **пахш мекард**. Яъне ҳар сабти нав дар
`CELERY_BEAT_SCHEDULE` хомӯшона нодида гирифта мешуд — ҷадвали даврӣ ба назар
танзимшуда менамуд, вале кор намекард.

Ҳоло ҷадвал танҳо дар `base.py` аст ва `celery.py` онро тавассути
`config_from_object` мехонад. Санҷиши runtime 4 сабтро тасдиқ мекунад.

### Endpoint-ҳо

53 роҳи API васл шуд: `/api/v1/crm/contacts/*`, `/api/v1/crm/leads/*`,
`/api/v1/crm/opportunities/*`, `/api/v1/reservations/*` — бо `allowed-actions`
ва `history` барои ҳар кадоме.

13 коди нави хато бо конверти стандартӣ.

---

## 2. Он чи ҳанӯз НАМЕРАСАД

Ин рӯйхат пурра ва дақиқ аст. Ҳеҷ яке аз инҳо оғоз нашудааст.

### Backend

| Банд | Ҳолат |
|------|-------|
| 3E — `UnitInterest` ва matching-и шарҳдодашаванда | **MISSING** |
| 3F — `CRMActivity`, `CRMNote`, timeline | **MISSING** (модел ҳаст, service/API нест) |
| 3G — `PropertyShowing` ва ёддиҳонӣ | **MISSING** (модел ҳаст, service/API нест) |
| 3I — `SalesTeam` API ва таъиноти оммавӣ | **MISSING** (модел ҳаст) |
| 3J — Замимаҳои CRM (MinIO) | **MISSING** |
| 3K — Воридот ва содироти CSV/XLSX | **MISSING** |
| 3L — Огоҳиномаҳо ва WebSocket-и CRM | **QISMAN** (reservation event ҳаст; рӯйдодҳои дигар нестанд) |
| 3M — Аналитика (funnel, pipeline, source, agent, reservation) | **MISSING** |
| Луғатҳо: API ва seed | **MISSING** (модел ҳаст) |
| `seed_sales_crm --demo` | **MISSING** |
| Тестҳои concurrency дар PostgreSQL (§24, 12 сенария) | **QISMAN** (constraint санҷида шуд; 12 сенарияи пурра не) |

### Frontend

| Банд | Ҳолат |
|------|-------|
| ~30 route-и CRM | **MISSING** |
| Типҳо ва API client | **MISSING** |
| i18n-и tg/ru/en барои CRM | **MISSING** |
| Тестҳои component | **MISSING** |
| Playwright (22 сенария) | **MISSING** |

### Амалиёт

| Банд | Ҳолат |
|------|-------|
| `infrastructure/scripts/phase3-smoke.ps1` | **MISSING** |
| Гейтҳои Phase 3 дар CI | **MISSING** |
| CI-и remote дар шоха | **ИҶРО НАШУДА** |
| 12 ҳисоботи §48 | **QISMAN** (discovery ва ҳамин ҳисобот ҳастанд) |

---

## 3. Ҳукм

Тибқи меъёри анҷоми §53, **Phase 3 анҷом наёфтааст**. Сабабҳои мушаххас:

- matching-и объектҳо нест;
- фаъолият, вохӯрӣ ва timeline API надоранд;
- аналитика нест;
- воридот/содирот нест;
- frontend-и CRM тамоман нест;
- тестҳои component ва E2E нестанд;
- `phase3-smoke.ps1` нест;
- CI-и remote дар шоха иҷро нашудааст.

Он чи сохта шуд, **асоси боэътимоди домен** аст: моделҳо, инварианти банд дар
сатҳи база, се домени асосии service бо 204 тести нав, RBAC бе escalation ва
гейтҳои сабз. Кори минбаъда метавонад бевосита аз ҳамин ҷо давом кунад.

## 4. Қадами навбатии тавсияшаванда

1. `UnitInterest` + matching (аз он pipeline ва reservation вобастаанд).
2. Фаъолият, вохӯрӣ ва timeline.
3. Луғатҳо API + `seed_sales_crm --demo` (бе seed frontend ва E2E маълумот
   надоранд).
4. Аналитика.
5. Frontend: типҳо → API client → route-ҳо → i18n → тестҳо.
6. `phase3-smoke.ps1`, гейтҳои CI ва сабз кардани remote.
