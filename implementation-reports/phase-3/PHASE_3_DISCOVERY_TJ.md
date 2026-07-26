# Phase 3 — Discovery ва таҳлили камбудиҳо

Нуқтаи оғоз: tag `phase-2-property-inventory-complete` → `8c9ce36`, working tree
тоза, `main` синхрон, migration drift нест, CI-и `main` 6/6 сабз.

Шоха: `feat/phase-3-sales-crm`.

---

## 1. Инфрасохтори мавҷуда, ки Phase 3 БОЯД истифода барад

Ҳеҷ яке аз инҳо аз нав сохта намешавад.

| Ҷузъ | Ҷой | Чӣ медиҳад |
|------|-----|-----------|
| `TenantOwnedModel` | `apps/common/models.py` | `company` FK, `TenantManager.for_company()`, тағйирнопазирии tenant ҳангоми `save()` |
| `VersionedModel` | `apps/common/models.py` | `row_version` барои optimistic locking |
| `SoftDeleteModel` | `apps/common/models.py` | `deleted_at`/`deleted_by`; manager-и `objects` танҳо зиндаҳоро медиҳад |
| `_AppendOnlyModel` | `apps/properties/models.py` | INSERT-и якдафъаина; UPDATE ва DELETE-и instance манъ |
| `parse_expected_version` · `lock_and_check` · `LockedVersionMixin` | `apps/common/versioning.py` | `expected_version`-и ҲАТМӢ, санҷиш дар дохили қулф |
| `TenantScopedViewSetMixin` | `apps/common/mixins.py` | scoping-и худкори queryset |
| `TenantPrimaryKeyRelatedField` | `apps/common/serializers.py` | FK-и cross-tenant дар validation рад мешавад |
| `HasPermission` + `required_permissions` | `apps/common/permissions_drf.py` | RBAC дар ҲАР action, аз ҷумла `HEAD` |
| `audit.record(...)` | `apps/audit/services.py` | сабти тағйирнопазир бо `old_values`/`new_values`, `severity`, `source` |
| `notifications.notify(...)` | `apps/notifications/services.py` | огоҳинома + push-и realtime |
| `ErrorCode` + `AppError` | `apps/common/api/errors.py` · `exceptions.py` | конверти ягонаи хато (55 код) |
| `ScopedRateThrottle` + `throttle_scope_map` | `apps/common/throttling.py` | throttle-и per-action |
| Channels + гурӯҳи `company.{id}` | `apps/notifications/consumers.py` | WebSocket бо изолятсияи tenant |
| Celery (`default`/`notifications`/`files`/`maintenance`) | `config/celery.py` | task-ҳои фонӣ |
| MinIO хусусӣ + presigned | `apps/files/` | боркунии файл |
| `IdempotencyRecord` | `apps/common/models.py` | муҳофизат аз такрори амал |

### Конвенсияҳои frontend

| Ҷузъ | Ҷой |
|------|-----|
| Типҳо | `frontend/packages/types` |
| API client | `frontend/packages/api-client` |
| Auth (cookie-и HttpOnly) | `frontend/packages/auth` |
| i18n (tg/ru/en, баробарии калидҳо тестшуда) | `frontend/packages/i18n` + луғати модул |
| Саҳифабандӣ + ҳолат дар URL | `app/components/Pagination.tsx` · `useQueryState.ts` |
| Route-ҳо | `app/(protected)/...` |
| Тестҳо | vitest + RTL (`test:components`), Playwright (`e2e/`) |

### Дарсҳои Phase 2, ки дар Phase 3 такрор намешаванд

1. **`ports: []` дар Compose no-op аст** — `!reset []` лозим.
2. **Ҷавоби кӯҳна натиҷаи навро мешӯяд** — ҳар рӯйхати frontend бояд
   муҳофизи навбати дархост (`requestSeq`) дошта бошад.
3. **Race-и hydration** — саҳифаҳои интерактивӣ `data-hydrated` мегузоранд.
4. **`NULL != NULL` дар SQL** — partial unique constraint барои ҳар комбинатсияи
   NULL алоҳида лозим аст.
5. **Version бояд дар ДОХИЛИ қулф санҷида шавад**, на пеш аз он.
6. **Smoke метавонад false PASS диҳад** — ҳар қадам натиҷаи воқеиро тасдиқ кунад.

---

## 2. Қарори меъморӣ

### Сарҳади app

```
apps/crm/            contacts · leads · opportunities · activities · showings
                     unit interests · sales teams · луғатҳо · аналитика
apps/reservations/   Reservation ва мантиқи қулфи объект
```

**Чаро `reservations` ҷудост:** ин ягона модулест, ки ҳолати `Unit`-ро тағйир
медиҳад ва инварианти сатҳи базаро нигоҳ медорад (як reservation-и фаъол барои
як Unit). Ҷудо будан ин масъулиятро равшан мекунад ва имкон медиҳад Phase 4
(шартнома) ба `reservations` такя кунад, бе он ки тамоми CRM-ро кашад.

### Ҷиҳати вобастагӣ

```
reservations  ──>  properties (танҳо тавассути service)
reservations  ──>  crm        (FK: contact, opportunity)
crm           ──>  properties (matching, unit interest)

properties    ──X  crm            ҲЕҶ ГОҲ
properties    ──X  reservations   ҲЕҶ ГОҲ
```

`properties` тағйир НАМЕЁБАД. `reservations` ҳолати `Unit`-ро танҳо тавассути
`properties.services.change_unit_status(...)` мегузорад, ки аллакай:

- `expected_version`-ро дар дохили `transaction.atomic()` месанҷад;
- матритсаи гузаришро эҳтиром мекунад;
- `UnitStatusHistory` месозад;
- audit ва рӯйдоди WebSocket медиҳад.

Signal-и пинҳонӣ барои гузариши business-critical истифода намешавад.

---

## 3. Матритсаи талабот (ҳолат дар оғоз)

| # | Талабот | Ҳолат |
|---|---------|-------|
| 3A | Луғатҳо: `LeadSource`, `LostReason`, `ActivityType`, `DealStage` | MISSING |
| 3B | `CRMContact` + телефон/email + duplicate + merge | MISSING |
| 3C | `Lead` + матритсаи гузариш + таърих + conversion | MISSING |
| 3D | `Opportunity` + stage-ҳо + талаботи ҳар stage + таърих | MISSING |
| 3E | `UnitInterest` + matching-и шарҳдодашаванда | MISSING |
| 3F | `CRMActivity` + `CRMNote` + timeline | MISSING |
| 3G | `PropertyShowing` + ёддиҳонӣ | MISSING |
| 3H | `Reservation` + hold-и concurrency-safe + expiry | MISSING |
| 3I | `SalesTeam` + таъинот | MISSING |
| 3J | Замимаҳои CRM (MinIO хусусӣ) | MISSING |
| 3K | Воридот ва содирот | MISSING |
| 3L | Огоҳинома ва realtime | MISSING |
| 3M | Аналитика (funnel · pipeline · source · agent · reservation) | MISSING |
| 3N | RBAC: ~45 иҷозати нав | MISSING |
| 3O | Frontend: ~30 route + i18n-и се забон | MISSING |
| 3P | Тестҳо: backend · PostgreSQL · component · E2E | MISSING |
| 3Q | OpenAPI бе огоҳӣ | MISSING |
| 3R | Docker · smoke · CI | MISSING |

---

## 4. Хатарҳо ва чораҳо

| Хатар | Чора |
|-------|------|
| Ду agent як Unit-ро ҳамзамон hold мекунанд | Partial unique constraint дар база + `select_for_update()` дар service + тести concurrency дар PostgreSQL |
| Reservation-и кӯҳна reservation-и навро release мекунад | Пеш аз баргардонидани ҳолати Unit санҷида мешавад, ки маҳз ҳамин reservation **соҳиби** hold-и фаъол аст |
| Expiry ва confirm ҳамзамон | Ҳарду дар `transaction.atomic()` бо `select_for_update()`; натиҷа детерминистӣ |
| Conversion-и такрории lead | Санҷиши idempotent + пайванди ягона аз `Lead` ба `Opportunity` |
| Рақами reservation такрор мешавад | Ҳисобкунаки сатҳи база бо қулф, на `count() + 1` |
| Маълумоти шахсӣ дар audit ва WebSocket | Ниқобкунӣ: телефон, email ва санади шахсият ба `safe_json` намераванд; payload-и рӯйдод минималӣ |
| Formula injection дар CSV/XLSX | Пешванди `'` барои `= + - @` (мисли Phase 2) |
| Аналитика N+1 медиҳад | Aggregate-и PostgreSQL + тести шумораи query |
| Ҷавоби кӯҳна дар Kanban | `requestSeq` дар ҳар рӯйхат ва дар pipeline |
| Overlap-и showing барои як agent | Огоҳӣ дар service (на манъ), то реалияти корӣ шиканад нашавад |

---

## 5. Меъёри қабул

Ҳар банд бояд дошта бошад: файли амалисозӣ, тест бо ном, фармони иҷро, натиҷаи
воқеӣ ва иҷозати дахлдор.

```
ruff format --check / ruff check     тоза
mypy apps                            exit 0 (блоккунанда)
makemigrations --check               тоза
pytest --cov                         ҳама сабз
spectacular --validate               exit 0, 0 огоҳӣ
pip-audit / npm audit                0 CVE
PostgreSQL suite                     ҳама сабз
frontend typecheck/lint/build        тоза
component + Playwright               ҳама сабз
phase3-smoke.ps1                     PASS
CI-и remote                          ҳама job сабз
```

`PARTIAL`, `MISSING` ва `BROKEN` дар ҳисоботи ниҳоӣ бояд ба сифр расанд.
