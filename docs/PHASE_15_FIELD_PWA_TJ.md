# Phase 15 — BuildHub Field: барномаи саҳроии офлайн

**Apps:** `backend/apps/field` (нав) · `backend/apps/construction` (филтр ва
идемпотентӣ) · `backend/apps/equipment`, `backend/apps/warehouse` (замимаҳо) ·
**API:** `/api/v1/field/today/` (**1 роҳ**) + 6 роҳи нави замима ·
**UI:** `frontend/apps/dashboard/app/(field)/field/**` (**17 саҳифа**, PWA)

> Ин ҳуҷҷат **19 августи 2026** аз рӯи КОД ва таърихи git навишта шуд, зеро
> Phase 15 ҳангоми иҷро ҳуҷҷат нагирифт. Ҳар рақам дар код тасдиқ шудааст;
> ҷои файл:сатр дар қавс аст. Commit-ҳо: `4025805`, `4398107`, `543ddcc`
> (шохаи `feat/phase-15-field-pwa`, merge `db79e4b`) ва `f3e5d1e` аз Phase 18.

## 1. Чӣ ҳал мекунад

Дар майдони сохтмон интернет ноустувор аст. То Phase 15 корманд бояд ҳамон
dashboard-и калонро дар телефон мекушод — ва ҳар кори ӯ ҳангоми қатъи алоқа
гум мешуд.

Phase 15 **модели нав НАМЕСОЗАД**. Он ду чиз медиҳад:

1. як endpoint-и ҷамъбастӣ (`/field/today/`), ки рӯзи кориро дар **як**
   дархост меорад — то телефон даҳҳо дархост назанад;
2. навбати клиентии амалҳо (outbox), ки бехатарии он дар **сервер** аст:
   `Idempotency-Key` + `expected_version`.

## 2. Backend — `apps/field` барқасдан хурд аст

Барнома **6 файл, ~949 сатр** дорад ва **ҳеҷ модел, ҳеҷ мигратсия, ҳеҷ
вазифаи Celery** надорад (санҷиши директория). Ҳама чиз аз доменҳои мавҷуда
хонда мешавад.

| Файл | Мазмун |
|---|---|
| `apps.py` | `FieldConfig`; сабт дар `config/settings/base.py:100` |
| `urls.py` | ЯГОНА роҳ: `path("today/", FieldTodayView.as_view())` |
| `views.py` | `FieldTodayView` — танҳо `GET`/`HEAD`/`OPTIONS` |
| `serializers.py` | 14 serializer ТАНҲО барои OpenAPI, бе валидатсия |
| `services_today.py` | тамоми мантиқ (651 сатр) |

Роҳ дар `apps/common/api/urls_v1.py:73` васл шудааст.

**Дарвоза дар view:** `permission_classes = [HasPermission]`,
`throttle_scope = ThrottleScope.FIELD_TODAY` (`views.py:73-81`).
Scope дар `apps/common/throttling.py:248`, ҳад
`"field_today": 60/min` (`config/settings/base.py:1309`).

### Реестри 8 бахш

`SECTIONS` (`services_today.py:591-600`) ҳар бахшро бо **иҷозати воқеӣ** ва
**имконияти план** ҷуфт мекунад:

| бахш | иҷозат | имконият |
|---|---|---|
| `shift` | `workforce.view_attendance` | `Feature.WORKFORCE` |
| `tasks` · `inspections` · `defects` | `construction.view` | `Feature.CONSTRUCTION` |
| `deliveries` | `warehouse.view` | `Feature.WAREHOUSE` |
| `equipment` | `warehouse.view` | `Feature.EQUIPMENT` |
| `notifications` | `notification.view` | — |
| `approvals` | `approval.inbox_view` | — |

Қарори калидӣ: агар иҷозат ё имконият нарасад, бахш аз ҷавоб **тамоман
бароварда мешавад** ва 403 намедиҳад (`build_today`, сикли `:643-649`).
Дар телефон 403-и қисман экрани нимшикаста медод.

Буҷети запрос ҳамвор аст: як `authz.permission_codes(membership)` (`:627`) ва
як `entitlements.get_subscription(company)` (`:628`) барои ҳамаи бахшҳо.
Гейт: `tests/test_field_today.py::test_query_budget_is_flat` (`:698`).

## 3. Офлайн — навбат дар клиент, кафолат дар сервер

**Ҳеҷ endpoint-и sync вуҷуд надорад.** Ин қарори қасдан аст: як API-и sync
матритсаи гузаришҳои серверро ба клиент такрор мекард.

### Тарафи сервер

Декоратори `idempotent(scope, *, required=False)`
(`apps/common/idempotency.py:37`) ба шаш роҳи навиштани домен гузошта шуд —
`construction_task_mutate` (`views_task.py:96`), `construction_defect_mutate`
(`views_defect.py:70`), `construction_inspection_mutate` (`views_inspection.py:77`),
`construction_daily_report_mutate` (`views_daily.py:63`),
`construction_progress_mutate` (`views_progress.py:80`),
`construction_document_decide` (`views_document.py:83`).

`required=False` қасдан аст: мизоҷони мавҷуда бе калид кор мекунанд.
Такрор бо ҳамон калид ҷавоби кӯҳнаро бармегардонад; ҳамон калид бо payload-и
ДИГАР → **409**.

Дом, ки дар ҳамин фаза баста шуд: ҷавоб бояд аз `jsonable`/`safe_json`
гузарад, зеро `@idempotent` тани ҷавобро дар `JSONField` менависад ва
`UUID`-и хом `json.dumps`-ро мешиканад — амал муваффақ мешуд, вале **такрори**
он 500 медод (`views_task.py:251`, `views_defect.py:235`, `views_progress.py:159`,
`views_daily.py:138`).

Филтрҳои нави сахт: `apps/construction/filters_field.py` (298 сатр) — 5
FilterSet бо `StrictBooleanFilter`/`ChoiceInFilter`; қимати нодуруст → **400**,
ҳеҷ гоҳ рӯйхати хомӯшона холӣ.

### Тарафи клиент — `outbox.ts` (886 сатр)

`frontend/apps/dashboard/app/features/field/shared/outbox.ts`

* Анбор: **`localStorage`**, калиди `bh.field.outbox.v1` (`:158`).
  **IndexedDB қасдан истифода намешавад** (сабаб дар `:27-40`).
* `OutboxEntry.id` як UUID аст ва ҳамзамон се вазифа дорад: калиди навбат,
  сарлавҳаи `Idempotency-Key` ва калиди React (`:227-235`).
* `expectedVersion: number | null` (`:245`) — версияи кэшшудаи сатр.
* Амалҳо: `task.comment`, `task.checklistComplete`, `task.progress`,
  `task.transition` (`:91-96`). **`task.transition` дар офлайн МАНЪ аст**
  (`OFFLINE_SAFE_ACTIONS`, `:118-122`) — `OfflineActionBlockedError`.
* Ҳолатҳо: `queued | syncing | synced | failed | conflict` (`:218`).
* **Ҳалли ихтилоф:** `classifyOutboxFailure` (`:452`) — 409 → `conflict`;
  408/425/429/5xx → `transient`; дигар 4xx → `domain`; хатои шабака →
  `transient`. Дар ҳолати `conflict` навбат **МЕИСТАД** ва ҳеҷ гоҳ хомӯшона
  рӯи кори каси дигар наменависад (`:492-497`).
* Такрор: то 5 кӯшиш, backoff 4с → 5 дақ (`:186-203`). Нигоҳдорӣ: TTL 3 рӯз,
  ҳадди 60 сатр; `pruneOutbox` (`:341`) ҳеҷ гоҳ сатри `queued`-ро намепартояд.
* Тахлия сахт **пай дар пай** аст (`runOutbox`, `:628`) — параллелӣ 409-и
  сохта тавлид мекард.
* Барқарорсозӣ пас аз афтиши таб: сатри дар `syncing` мондагӣ ҳамчун `queued`
  хонда мешавад (`:300-310`) ва аз нав фиристода мешавад — бехатарӣ пурра ба
  `Idempotency-Key`-и сервер такя мекунад.

## 4. PWA

| Ҷузъ | Роҳ |
|---|---|
| Манифест | `frontend/apps/dashboard/public/manifest.json` |
| Service Worker | `frontend/apps/dashboard/public/sw.js` (304 сатр) |
| Сабти SW | `app/features/field/shared/serviceWorker.ts` |

`manifest.json`: `id`/`scope` = `/field/`, `start_url` = `/field/today`,
`display: standalone`, `orientation: portrait`, `lang: tg`. Манифест ТАНҲО
дар гурӯҳи `(field)` пайваст мешавад (`app/(field)/layout.tsx:17-42`), на дар
layout-и решагӣ.

**Қоидаи кэши SW (`sw.js`).** Пеш аз ҳама рӯйхати сиёҳи PII:
`bhflIsPrivatePath` (`:94-111`) — `/api/`, `/ws/`, `/media/`, `/storage/`,
`/admin/`, `/_next/data/`, `/_next/image` ҲЕҶ ГОҲ кэш намешаванд. Сипас
`bhflCacheMode` (`:143-170`): пешфарз **`network-only`**; `cache-first` танҳо
барои `/_next/static/`, `/icons/`, манифест ва favicon; `network-first` барои
навигатсия дар `/field`. Санҷиши PII ДУ БОР татбиқ мешавад — ҳангоми дархост
ва боз ҳангоми навиштан ба кэш (`bhflPutInCache`, `:178`).

## 5. Камера дар nginx

`Permissions-Policy` пеш аз ин `camera=()` дошт — яъне се экрани мавҷуди
Phase 5 бо `capture=environment` хомӯшона кор намекарданд. Ҳоло:

```
add_header Permissions-Policy "camera=(self), microphone=(), geolocation=(self), payment=()" always;
```

дар **ҳар ду** блоки `server`: `infrastructure/nginx/nginx.conf:279` ва `:668`.
`microphone` ва `payment` баста мемонанд.

## 6. Тестҳо

**Backend** (`backend/tests/`): `test_field_today.py` — **27** тест;
`test_construction_field.py` — **38**; `test_equipment_downtime_attachments.py`
— **14**; `test_warehouse_receiving_attachments.py` — **16**.
Тестҳои муҳим: `test_query_budget_is_flat`,
`test_field_feature_gate_matches_requires_feature` (`:603`),
`test_no_row_from_another_company_leaks` (`:635`),
`test_deliveries_scope_never_falls_back_to_the_whole_company` (`:451`).

**Frontend:** `app/features/field/__tests__/` — **16 файл, 217 тест**.

**E2E (Playwright):** `frontend/e2e/manual/field/` — 3 spec, **19 тест**
(`offline-outbox.spec.ts` 6, `offline-security.spec.ts` 5, `pwa.spec.ts` 8).
⚠️ Инҳо дар давиши ПЕШФАРЗ дохил НЕСТАНД:
`frontend/playwright.config.ts:116` `testIgnore` `**/manual/**`-ро мебандад,
агар `E2E_MANUAL` гузошта нашуда бошад.

## 7. Кодҳои хато

**Phase 15 ҳеҷ коди нави хато сабт накард** (`grep -c "FIELD_"` дар
`apps/common/api/errors.py` → **0**). Он кодҳои мавҷударо истифода мебарад:
`VALIDATION_ERROR`, `CONFLICT`, `EXPECTED_VERSION_REQUIRED`,
`INVALID_EXPECTED_VERSION`, `STALE_VERSION`, `IDEMPOTENCY_KEY_CONFLICT`,
`TASK_STALE_VERSION`.

Реестри хатои саҳро танҳо дар КЛИЕНТ аст:
`frontend/packages/i18n/src/field/errors.ts` — 10 код × 3 забон.

## 8. Кори иловагии backend берун аз `apps/field`

Ду мигратсия ва ду модели замима, ки маҳз барои саҳро сохта шуданд:

* `apps/equipment/migrations/0002_w15_field_attachments.py` →
  `EquipmentDowntimeAttachment`
* `apps/warehouse/migrations/0008_w15_field_attachments.py` →
  `GoodsReceiptAttachment`

Ҳарду ба реестри Phase 13 ворид шуданд — маҳз онҳо `DOCUMENT_KINDS`-ро аз
25 ба **27** расониданд.

Роҳҳои нав: `equipment/downtimes/{pk}/attachments/` (+ `complete/`,
`download-url/`) ва `warehouse/goods-receipts/{pk}/attachments/` (ҳамон се).

**`id`-и файл қасдан дар ҷавоби замима нест** — вагарна мизоҷ метавонист
дарвозаи доменро тавассути `/api/v1/files/{id}/download-url/`-и умумӣ давр
занад.

## 9. Маҳдудиятҳои маълум (ҳолати 19 августи 2026)

1. **Сурат дар офлайн кор намекунад.** Танҳо метаданҳои амал дар навбат
   меафтад, ҳеҷ байт (`shared/media.tsx:43-50`). Сабаб: квотаи ~5 МБ-и
   `localStorage` ва мӯҳлати presigned-URL.
2. **Гузариши ҳолат дар офлайн умуман навбат намегирад** (`outbox.ts:103-113`)
   — ҷудо кардани гузаришҳои бозгашташаванда матритсаи серверро дар клиент
   такрор мекард.
3. **Вуруд дар офлайн ғайриимкон аст**, ҳатто сессияи фаъол бе шабака аз нав
   кушода намешавад: `access` танҳо дар хотираи модул зиндагӣ мекунад
   (`shared/primitives.tsx:230-252`).
4. **Service Worker дархостҳои офлайнро такрор карда наметавонад**
   (`public/sw.js:32-53`) — SW ба token-и саҳифа дастрасӣ надорад ва
   навсозии токен аз SW ду соҳиби сессия месохт.
5. **`workforce.self_attendance` иҷозати сабтшуда бе ягон view ва бе ягон
   нақш аст** (`apps/permissions/constants.py:1181`). View-ҳо ҳамоно
   `workforce.manage_attendance` талаб мекунанд.
6. **`warehouse_manager`/`hr_manager` `/field/today/`-ро кушода наметавонанд**
   — `construction.view` надоранд (`apps/field/views.py:14-16`, ҳамчун қарзи
   ошкор эълоншуда).
7. **`feature_allowed` мантиқи `gate_feature`-ро такрор мекунад**
   (`services_today.py:187-189`) — қарзи ошкор, бо тест муҳофизатшуда.
8. **Иваз кардани ширкат дар PWA нест** (`app/(field)/field/login/page.tsx:57`).
9. **`geolocation=(self)` дар nginx кушода шуд, вале ҳеҷ функсияи GPS ваъда
   дода намешавад** — backend ягон майдони координата/радиус/geofence
   надорад (`nginx.conf:275-278`).
