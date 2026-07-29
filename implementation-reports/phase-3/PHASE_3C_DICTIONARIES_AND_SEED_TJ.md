# Phase 3C — Луғатҳо, meta ва seed-и demo

Ҳамаи рақамҳо аз иҷрои воқеии фармонҳо гирифта шудаанд.

## Ҳолати гейтҳо

| Гейт | Натиҷа |
|------|--------|
| Тестҳо (SQLite) | **1303 сабз** (1075 → 1301 → +2 тести autocommit) |
| PostgreSQL (тестҳои банд + autocommit) | сабз; suite-и пурраи навбатӣ дар CI |
| `mypy apps` | Success, 224 файл |
| `ruff` | тоза |
| `makemigrations --check` | No changes detected |
| `spectacular --validate` | exit 0, «unable to guess» = 0 |
| Docker images | аз нав build шуданд (backend, worker, beat) |
| Seed дар stack-и зинда | **PASS** — ду маротиба |
| API-ҳо дар stack-и зинда | **PASS** |

## 1. API-и луғатҳо

Панҷ ViewSet: `lead-sources`, `lost-reasons`, `deal-stages`, `sales-teams`,
`activity-types`. `DELETE` нест (405) — ғайрифаъолкунӣ бо `is_active=False`.

Қоидаҳои асосӣ, ҳар яке бо тест:

- **Сатри глобалӣ** (`company IS NULL`) таҳрир намешавад — `validation_error`,
  на `permission_denied`: масъала дар иҷозат нест, ҳатто owner онро тағйир
  дода наметавонад. Ҷавоб роҳи ҳалро нишон медиҳад: сатри ширкатии худро бо
  ҳамон код созед (override).
- **`is_system=True`**: `code` тағйирнопазир, ғайрифаъолкунӣ манъ; танҳо
  майдонҳои намоишӣ (name, description, color, icon, sort_order) озоданд.
  Танҳо тағйири ВОҚЕӢ рад мешавад — payload-и пурра бо қимати бетағйир мегузарад.
- **Ғайрифаъол** дар рӯйхати пешфарз нест (бо `?include_inactive=true` ҳаст),
  вале дар retrieve/PATCH ҳамеша дастрас — вагарна сатри хомӯшшуда 404 медод
  ва барқарораш ғайриимкон мешуд.
- Такрори `code` → 409 (санҷиши ошкоро + IntegrityError ҳамчун ҳимояи охирин).
- `SalesTeam`: узв/роҳбар/лоиҳаи cross-tenant → `cross_tenant_reference`.

## 2. Meta endpoints

`GET /crm/meta/enums/` (18 enum) ва `GET /crm/meta/statuses/` (6 домен) —
frontend enum-ро hardcode намекунад.

Қимат аз ХУДИ модел (`Model.Status.choices`) гирифта мешавад. Тест харитаи
МУСТАҚИЛ дорад — вагарна «худашро бо худаш» муқоиса мекард ва ҳеҷ гоҳ намеафтод.

## 3. Иҷозатҳо

6 коди нав: `crm_settings.view` + 5 `manage_*`. `sales_agent` танҳо view;
ҳамаи manage ба `sales_manager` ва боло. Кодҳои меросии `crm_dictionary.*`
нигоҳ дошта шуданд (аллакай seed шудаанд; хориҷ кардан RolePermission-и
мавҷударо мешикаст).

## 4. `seed_sales_crm --demo`

Иҷрои воқеӣ дар stack-и зинда:

```
Demo CRM ready for 'demo': activities=50, activity_types=9, contacts=50,
deal_stages=12, lead_sources=10, leads=60, lost_reasons=8, notes=20,
opportunities=35, reservations=15, sales_teams=3, showings=25, unit_interests=80
```

**Idempotency дар stack-и зинда санҷида шуд**: иҷрои дуюм — ҳамон шумораҳо,
ҳамон шиносаҳо (`RES-DEMO-001`...), сифр дубликати банди фаъол дар як Unit.

Хусусиятҳо:

- ҳар сабт маркери demo дорад (email `@example.test`, `DEMO-LEAD-*`,
  `RES-DEMO-*`) — `--reset-demo` танҳо онҳоро тоза мекунад;
- `--reset-demo` дар production манъ (`ALLOW_DEMO_RESET` дар production.py
  ба False мустаҳкам);
- ба инвентари ВОҚЕИИ Phase 2 пайваст — Unit-и сохта нест; инварианти
  «як объект — як банди фаъол» риоя мешавад;
- занҷирҳои пурраи Contact → Lead → Opportunity → UnitInterest → Showing →
  Reservation; opportunity дар ҳар stage; VIP, blacklisted, қайди хусусӣ,
  lead-и бе assignee, deal-и stale;
- луғатҳо аз они ШИРКАТ сохта мешаванд, на глобалӣ — то reset онҳоро тоза
  карда тавонад.

## 5. Санҷиши stack-и зинда (баъди rebuild-и Docker)

```
migrate                       -> crm.0003, crm.0004, reservations.0001-0002 OK
help seed_sales_crm           -> фармон мавҷуд
seed (иҷрои 1)                -> ҳамаи шумораҳо
seed (иҷрои 2)                -> айнан ҳамон шумораҳо, ҳамон шиносаҳо
логҳои backend/worker/beat    -> тоза (0 Traceback/ERROR)
Celery registered             -> ҳар 4 task-и нав
beat_schedule (runtime)       -> 7 сабт

GET /crm/lead-sources/        -> 200, count=10
GET /crm/lost-reasons/        -> 200, count=8
GET /crm/deal-stages/         -> 200, count=12
GET /crm/sales-teams/         -> 200, count=3
GET /crm/activity-types/      -> 200, count=9
GET /crm/meta/enums/          -> 200, 18 enum
GET /crm/meta/statuses/       -> 200, 6 домен
GET /crm/contacts|leads|opportunities|reservations -> 200, 50/60/35/15

беном                          -> 401
owner create lead-source       -> 201
PATCH сатри системавӣ (code)   -> 400 (рад)
деактиватсияи системавӣ        -> 400 (рад)
PATCH color-и системавӣ        -> 200
DELETE                         -> 405
```

## 6. Камбудии ҶИДДИИ Phase 2, ки E2E ошкор кард

Ҳангоми тасдиқи CI логи backend нишон дод:

```
apps/projects/views.py:67 archive
  → TransactionManagementError: select_for_update cannot be used
    outside of a transaction  → 500
```

`archive`/`restore`-и **Project ва Building** қулфи сатрро БЕ
`transaction.atomic()` мегирифтанд. Чор ҷои шикаста.

**Чаро ҳеҷ тест инро намегирифт:** pytest ҳар тестро худаш дар transaction
мепечонад, бинобар ин қулф «тасодуфан» ҳамеша дар дохили transaction буд.
Дар SQLite бошад `select_for_update` умуман no-op аст. Танҳо runtime-и воқеӣ
(autocommit + PostgreSQL) мешиканад — маҳз ҳамон 500, ки як тести E2E-ро афтонд.

**Ислоҳ:** чор action дар transaction печонида шуданд.

**Муҳофизи регрессия:** `tests/test_archive_autocommit.py` бо
`django_db(transaction=True)` — рафтори autocommit-и воқеиро тақлид мекунад.
Исбот шуд, ки тест бе ислоҳ дар PostgreSQL маҳз бо ҳамон хато МЕАФТАД ва бо
ислоҳ мегузарад — тести холӣ нест.

## 7. Қарорҳои қайдшуда

- Луғатҳо `TenantOwnedModel` нестанд (company nullable барои сатри глобалӣ),
  бинобар ин scoping ошкоро дар `dictionary_queryset()` аст; натиҷа ҳамон:
  сатри ширкати дигар 404.
- `include_inactive` танҳо ба `list` дахл дорад.
- FK-ҳои навишти SalesTeam queryset-и маҳдуднашуда доранд, то ID-и ширкати
  дигар `cross_tenant_reference` (400) диҳад, на «вуҷуд надорад» (ҳамон
  қарордоди interests).
