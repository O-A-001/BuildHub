# BuildHub — меъморӣ

Ҳуҷҷатҳои муфассали тарҳи аслӣ дар папкаи [`archi/`](../archi/) мемонанд
(vision, домен, API, workflow, амният, ADR-ҳо). Ин файл ҷамъбасти амалиест:
система чӣ тавр воқеан сохта шудааст ва кадом қоидаҳо вайрон нашаванд.

## 1. Тасвири умумӣ

```
                    ┌──────────── nginx (8081) ────────────┐
   браузер ────────▶│ /api,/ws,/admin,/storage → backend    │
                    │ /c/…               → public-site      │
                    │ боқӣ               → dashboard        │
                    └───────────────────────────────────────┘
                                    │
        ┌───────────────────────────┼────────────────────────────┐
        ▼                           ▼                            ▼
   Django + DRF               Next.js 15 (App Router)      PostgreSQL
   + Channels (WS)            dashboard / public-site      Redis (кэш+брокер)
   + Celery (worker/beat)     packages: types, api-client, MinIO (файлҳо)
                              i18n, auth, permissions, ui  Mailpit (почта)
```

**Modular monolith:** як лоиҳаи Django бо **29 app**. App-ҳо тавассути сервисҳо
муошират мекунанд, на тавассути модели ҳамдигар.

## 2. Multi-tenancy

* Як база, як schema; **ҳар сатр `company_id` дорад** (`TenantOwnedModel`).
* `TenantScopedViewSetMixin` queryset-ро худкор филтр мекунад. Дархост ба
  объекти tenant-и дигар **404** мегирад (на 403) — то мавҷудият ошкор нашавад.
* FK-и байни tenant-ҳо дар сатҳи serializer рад мешавад.
* Контексти ширкат аз token/сарлавҳа меояд ва дар миёнафзор ҳал мешавад.

## 3. Қоидаҳои маҳкам (инвариантҳо)

Инҳо дар вақти рушд ҳамеша риоя шаванд:

| Қоида | Ҷои татбиқ |
|---|---|
| Пул ва миқдор — `Decimal`, ҳеҷ гоҳ `float` | моделҳо, serializer-ҳо |
| Мутатсияи муҳим `expected_version` талаб мекунад | `apps/common/versioning.py` |
| Санҷиши version **дар транзаксия, пас аз `select_for_update()`** | `lock_and_check` |
| Пеш аз `select_for_update()` ҳатман `order_by()`-и холӣ | `lock_and_check` (ниг. поён) |
| Аудит танҳо илова мешавад | `apps/audit` |
| Захира танҳо тавассути `StockMovement` тағйир меёбад | `apps/warehouse/services_stock.py` |
| Ҳаракати пост-шуда тағйирнопазир; ислоҳ = reversal | ҳамон ҷо |
| `on_hand >= 0`, `reserved <= on_hand` | `CheckConstraint` дар DB |
| Ҷамъҳои ҳуҷҷат танҳо дар сервер ҳисоб мешаванд | `services_orders.py` |
| Файлҳо private; дастрасӣ танҳо бо URL-и имзошуда | `apps/files` |
| WebSocket танҳо бо ticket-и якдафъаина | `apps/notifications` |
| Ҳар app файли `tasks.py`-и re-export дорад | ҳар app |

### Чаро `order_by()` пеш аз қулф

Агар `Meta.ordering` аз рӯи ХУДИ FK бошад (`"project"`, на `"project_id"`),
Django барои тартибдиҳӣ JOIN илова мекунад. FK-и nullable = LEFT OUTER JOIN, ва
PostgreSQL `SELECT ... FOR UPDATE`-ро бо чунин join **рад мекунад**. SQLite
`FOR UPDATE`-ро тамоман нодида мегирад, бинобар ин камбудӣ маҳаллӣ ноаён аст.
Гейт: `backend/tests/test_versioning_lock_sql.py`.

## 4. Backend

```
backend/
├── apps/
│   ├── common/          домени базавӣ, versioning, idempotency, хатоҳо, mixin-ҳо
│   ├── accounts, companies, memberships, permissions, audit, authentication
│   ├── files, notifications, subscriptions, health
│   ├── projects, properties, reservations       (Phase 2)
│   ├── crm, public_site                         (Phase 3–4)
│   ├── construction                             (Phase 5)
│   ├── procurement, warehouse, equipment        (Phase 6)
│   ├── finance                                  (Phase 7)
│   ├── workforce                                (Phase 8)
│   ├── portal                                   (Phase 9)
│   ├── executive                                (Phase 10)
│   ├── platform_admin                           (Phase 11)
│   ├── integrations                             (Phase 12)
│   ├── documents                                (Phase 13)
│   ├── field                                    (Phase 15)
│   └── compliance                               (Phase 17)
├── config/              settings (base/local/test/prod), urls, celery, asgi
├── tests/               257 файли тест + tests/manual (performance)
└── requirements/
```

**Хатоҳо:** конверти ягона
`{error: {code, message, details, request_id}}`. Коди нав дар се ҷой сабт
мешавад: `ErrorCode`, `DEFAULT_HTTP_STATUS`, синфи exception.

**Иҷозатҳо:** рӯйхати ягона дар `apps/permissions/constants.py`; нақшҳо аз
рӯйхатҳо ҷамъ мешаванд. Ҷудоии вазифа дар нақшҳо кодгузорӣ шудааст (масалан
менеҷери харид `procurement.approve` надорад).

**Celery:** `queue="maintenance"`; ҷадвал дар `CELERY_BEAT_SCHEDULE`. Ҳисобҳои
сана ҳамеша аз `moment`-и додашуда мераванд (марзи нимашаби Душанбе).

## 5. Frontend

```
frontend/
├── apps/dashboard/      барномаи асосӣ (App Router, feature-based)
│   └── app/(protected)/<домен>/…   саҳифаҳо
│   └── app/features/<домен>/…      hook, компонент, доимӣ
├── apps/public-site/    сайти оммавии tenant-ҳо (23 саҳифа)
├── apps/customer-portal (26 саҳифа), super-admin (17 саҳифа)
├── packages/types       типҳо (пул/миқдор ҳамчун `string`)
├── packages/api-client  як клиенти typed; ҳар домен зермодул
├── packages/i18n        tg/ru/en, реестри DOMAIN_DICTIONARIES
├── packages/auth, permissions, ui
└── e2e/  core (сабук) + manual (регрессия) + support (фикстура)
```

Қоидаҳо: `raw fetch` манъ — танҳо `api-client`; матни hardcoded манъ — танҳо
`t("…")`; `expected_version` дар мутатсияҳо typed-ҳатмист; ҳолатҳои
loading/empty/error/forbidden/404/409 дар ҳар саҳифа.

## 6. Маълумот ва инфрасохтор

* **PostgreSQL** — манбаи ягонаи ҳақиқат. Migration = коди сарчашма, squash манъ.
* **Redis** — кэши аналитика ва брокери Celery.
* **MinIO** — файлҳо; ҳама private, дастрасӣ бо URL-и имзошудаи муваққатӣ.
* **nginx** — вуруди ягона, тақсим аз рӯи роҳ, интиқоли WebSocket.
* **Mailpit** — почтаи муҳити рушд.

Compose-ҳо: `docker-compose.yml` (рушд), `.prod.yml` (истеҳсолӣ),
`.prod.test.yml` (санҷиши stack-и prod-like), `.test.yml` (PostgreSQL барои
тест), `.tools.yml` (кушодани DB/Redis ба host).
