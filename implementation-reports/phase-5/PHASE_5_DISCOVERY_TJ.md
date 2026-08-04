# Phase 5 — Discovery ва қарордоди домен

**Сана:** 2026-08-03 · **Шоха:** `feat/phase-5-construction-management`
**Baseline:** `origin/main` = `b816822ff31399cfe953ea66d7c4023a30b2577c`,
tag-и Phase 4 `phase-4-public-sales-website-complete` → `70bf96a`, working tree тоза.

> Ин ҳуҷҷат ПЕШ аз ягон сатри код навишта шудааст. Мақсади он як чиз аст:
> Phase 5 набояд чизеро аз нав ихтироъ кунад, ки Phase 1–4 аллакай доранд.

---

## 1. Бозёфти муҳимтарин: `ConstructionStage` АЛЛАКАЙ ВУҶУД ДОРАД

`backend/apps/projects/models.py:93` — модели `ConstructionStage(TenantOwnedModel, VersionedModel)`
бо `project`, `name`, `code`, `sequence`, `planned/actual_start/end_date`,
`progress_percent` (check 0–100), `status` (5 ҳолат), `responsible_user`.
Views: `backend/apps/projects/stage_views.py`; router: `construction-stages`.

**Қарор.** Phase 5 модели «phase»-и нав НАМЕСОЗАД. `WorkBreakdownNode`-и нав
ба `ConstructionStage` ҳамчун lifecycle-и сатҳи БОЛО истинод мекунад
(`stage` FK, nullable), ва зинанизоми амиқтар (work package → task) дар
дарахти нав меравад. Ин талаботи §7-и супориш аст: «Existing Project/
Building/Floor models-ро duplicate накун».

---

## 2. Қарордоди tenancy (ҲАТМӢ барои ҳар модели Phase 5)

| Ҷузъ | Ҷой | Қоида барои Phase 5 |
|---|---|---|
| Базаи модел | `apps/common/domain.py:23` `InventoryModel` | Ҳар модели асосии Phase 5 аз ин мерос мегирад — он `TenantOwnedModel` + `VersionedModel` + `created_by/updated_by/archived_at` аст |
| Company immutable | `apps/common/models.py:217` | Тағйири `company_id` худи модел рад мекунад — ҳеҷ санҷиши иловагӣ лозим нест |
| Queryset | `TenantQuerySet.for_company` `models.py:55` | Ҳеҷ гоҳ `Model.objects.filter(company=...)`-и дастӣ; ҳамеша `for_company()` |
| View | `TenantScopedViewSetMixin` `apps/common/mixins.py:34` | Cross-tenant худ ба худ 404 мешавад — сабаби ин ки `get_object()` объектро дар queryset намеёбад |
| Таърих | `_AppendOnlyModel` `apps/properties/models.py:527` | Ҳар `*StatusHistory`-и Phase 5 аз ҳамин намуна |

---

## 3. Қарордоди optimistic locking

Ҳеҷ вариант нест — ҳамон занҷир:

```python
expected = self.get_expected_version()                 # versioning.py:108
with transaction.atomic():
    obj = self.locked_instance(expected_version=expected)   # select_for_update + санҷиш
    ...                                                 # тағйир
    obj.row_version += 1
    obj.save(update_fields=[...])
    self._record("action", obj, old=..., new=...)       # audit
```

* парсер: `parse_expected_version` — `apps/common/versioning.py:42`
  (калидҳо `expected_version`/`row_version`; набудан → 400 `expected_version_required`)
* қулф+санҷиш: `lock_and_check` — `versioning.py:73` → `StaleVersion` (409) бо
  `details.current_version`
* намунаи КОМИЛ: `apps/projects/views.py:83-108`, `apps/properties/services.py:250-310`

---

## 4. Қарордоди хатоҳо

Коди нав ДУ файл ва СЕ ҷой мехоҳад:

1. `apps/common/api/errors.py` — `ErrorCode.X = "x"`;
2. ҳамон файл — `DEFAULT_HTTP_STATUS[ErrorCode.X] = 409`;
3. `apps/common/exceptions.py` — `class XError(AppError)`.

Envelope: `{"error": {code, message, details, request_id}}` —
`apps/common/api/exception_handler.py:32`.

---

## 5. Қарордоди иҷозатҳо

`apps/permissions/constants.py:12` — `PERMISSIONS: list[tuple[code, module, action, risk, description]]`.
Гурӯҳҳои private (`_INVENTORY_FULL` ва монанди он, `:809-820`) бо `_merge()` ба
`ROLE_TEMPLATES` (`:829`) васл мешаванд.

Иҷозатҳои Phase 5 (§10.5-и супориш):
`construction.view` · `construction.manage` · `construction.plan` ·
`construction.assign` · `construction.approve` · `construction.archive` ·
`construction.template_manage`.

Дар viewset: `required_permissions = {"list": ..., "create": ...}` — namunа
`apps/projects/views.py:32`. Гейт: `HasPermission` — `apps/common/permissions_drf.py:42`.

---

## 6. Қарордоди audit

`audit.record(...)` — `apps/audit/services.py:27`. Append-only дар худи модел
кафолат дода мешавад: `AuditEvent.save()` ҳангоми update `AuditImmutableError`
мепартояд, `delete()` ҳамеша мепартояд (`apps/audit/models.py:67,72`).
Дар viewset ёридиҳанда `_record()` — `apps/common/inventory_views.py:71`.

---

## 7. Қарордоди файлҳо

`FileObject(TenantOwnedModel)` — `apps/files/models.py:16`, `is_private=True` пешфарз.
`initiate_upload` (MIME allowlist + маҳдудияти андоза) → `complete_upload`
(идемпотент) → `download_url` (`presign_download`, TTL аз `FILE_SIGNED_URL_TTL`).
Калид ҳеҷ гоҳ номи файли аслиро надорад: `companies/<uuid>/<category>/<uuid4>`.

Намунаи домен: `apps/crm/services_attachments.py` — ҷадвали қатъии MIME↔extension.
**Ҳамаи файлҳои Phase 5 private мебошанд** (§14.6, §17.7-и супориш).

---

## 8. Қарордоди realtime

* Гурӯҳи корбар: `user.<user_id>`; гурӯҳи ширкат: `company.<company_id>` —
  `apps/notifications/consumers.py:15`.
* Event-и домен: намунаи `broadcast_inventory` — `apps/properties/events.py:14`.
  **Phase 5 маҳз ҳамин намунаро такрор мекунад** (`construction.event`).
* Auth: ТАНҲО ticket — `apps/notifications/ws_tickets.py` (TTL 60s, sha256,
  истеъмоли атомӣ), endpoint `POST /api/v1/notifications/ws-ticket/`.
  `?token=` deprecated ва барнамегардад.

---

## 9. Қарордоди Celery

`@shared_task(name="apps.<app>.tasks.<name>", queue="maintenance")`.
Ҷадвал: `CELERY_BEAT_SCHEDULE` — `config/settings/base.py:187`.

**Доми маълум:** task-и дар модули ғайри `tasks.py` (масалан `tasks_progress.py`)
ба worker сабт НАМЕШАВАД. Ҳатман дар `tasks.py`-и ҳамон app ошкоро import шавад
ва ба `EXPECTED_TASKS`-и `backend/tests/test_celery_task_registry.py:24` илова
гардад. Маҳз ҳамин камбудӣ дар Phase 3 job-ҳоро дар `processing` мехобонд.

---

## 10. Қарордоди frontend

| Ҷузъ | Ҷой | Қоида |
|---|---|---|
| API client | `packages/api-client/src/index.ts:120` | Домени нав: файл → `create<Domain>Api` → майдон дар `ApiClient` → adapter дар constructor. Тести `index.test.ts` мавҷудияти ҳар доменро ва набудани factory-и ЯТИМро талаб мекунад |
| i18n | `packages/i18n/src/index.ts:1458` `DOMAIN_DICTIONARIES` | Реестр аз ДИСК санҷида мешавад (`import.meta.glob`) — фаромӯш кардани сабт тестро СУРХ мекунад |
| 409 | `app/features/crm/shared/errors.ts:122` | `isStaleVersionError` танҳо `code === "stale_version"`; диалог `CrmVersionConflictDialog`; hook `useCrmMutation({onStale})` |
| Иҷозат | `packages/permissions/src/index.tsx:9` | `useHasPermission` / `<PermissionGate>` |
| Типҳо | `packages/types/src/index.ts:1230` | Папкаи `src/construction/` + як сатри `export *` |

Намунаи саҳифаи пурра: `app/(protected)/crm/contacts/page.tsx` — гейти иҷозат,
`useCrmError`, ва ҳолатҳои loading/error/empty/filtered ҳама ба ҷадвал дода
мешаванд.

---

## 11. Қарордоди тестҳо

* `backend/tests/conftest.py` — `make_company` → `(company, owner, membership)`,
  `api`, `auth_client(user, company)`.
* Изолятсия: `test_tenant_isolation.py` — UUID-и бегона ҳатман **404 `not_found`**.
* Concurrency: `test_concurrency_hardening.py:34` — нусхаи кӯҳнаи хотира →
  `StaleVersion`; сатҳи API — `test_crm_activities.py:862`.
* Иҷозат: `test_permissions.py:29` — 403 + `details.required_permission`.
* E2E: `frontend/e2e/support/` — маълумот тавассути API сохта мешавад, на
  fixture-и файлӣ; `@slow-ci` тег дар НОМИ тест.

---

## 12. Модели домени Phase 5 — қарори зинанизом

```
Project (мавҷуда)
  └── ConstructionStage (МАВҶУДА — сатҳи боло, ламс намешавад)
        └── WorkBreakdownNode (НАВ, дарахти self-referencing)
              type: phase | category | work_package | milestone_group
              └── ConstructionTask (НАВ)
```

Локатсия ҳамчун модели ҶУДОГОНА (`ConstructionLocation`) сохта мешавад, то
ҳар кор ба яке аз инҳо пайваст шавад: project · building · block · entrance ·
floor · unit · zone-и озод. Ин аз FK-и парокандаи nullable дар ҳар модел
беҳтар аст, зеро валидатсияи «ҳамон project» дар ЯК ҷой мемонад.

---

## 13. Қарори carryover §3.2 — вобастагиҳои dev

**Иҷрошуда:** `brace-expansion` (high, DoS) бо `npm audit fix` ислоҳ шуд —
non-breaking, 6 → 5 осебпазирӣ.

**Кӯшиши воқеии migration ба vitest 4** карда шуд ва бо далел РАД гардид:

```
package.json → vitest 4.1.10 → npm install → тестҳо
пакетҳо (api-client 53, i18n 148)      → PASS
component (dashboard + public-site)    → FAIL, даҳҳо файл
  Error: Failed to parse source for import analysis …
         If you use tsconfig.json, make sure to not set jsx to preserve
  RolldownError: Parse failure
```

Сабаб: vitest 4 pipeline-и трансформро аз esbuild ба **Rolldown/oxc** иваз
кардааст. `tsconfig.base.json:7` `"jsx": "preserve"` дорад ва ин барои Next.js
ҲАТМИСТ. Ду override (`esbuild.jsx`, `oxc.jsx`) кор накарданд.

**Қарор:** vitest дар `2.1.8` мемонад. Асос:

1. Хатар dev-only аст: advisory-ҳо талаб мекунанд, ки Vitest API/UI server
   гӯш кунад ва корбар сайти зарароварро кушояд. Дар CI vitest headless ва бе
   API server кор мекунад.
2. Audit-и production 0 CVE аст (ҳам `pip-audit -r requirements/base.txt`, ҳам
   `npm audit --omit=dev`).
3. Нархи migration — шикастани инфрасохтори тест барои **2531** тести
   component дар оғози бузургтарин фазаи лоиҳа.

Ин ХОМӮШОНА нодида гирифтан НЕСТ: қарор бо далели амалӣ сабт шуд, гейтҳо
тағйир наёфтанд, ва бозбинӣ ба Phase 6 гузошта мешавад (он ҷо migration
метавонад ҳамчун кори мустақил бо буҷети худ иҷро шавад).

**`pytest` 8.3.4 → 9.0.3** низ semver-major аст ва ба `pytest-django`/
`pytest-cov` таъсир мерасонад; ҳамон асос, ҳамон қарор, бозбинӣ дар Phase 6.

---

## 14. Ҳадафҳои performance (§25)

Ҳадафи асосӣ: **ҳеҷ N+1**. Ҳар endpoint-и рӯйхат бо `select_related`/
`prefetch_related` ва бо тести буҷети query пӯшонида мешавад — намунаи
мавҷуда: `backend/tests/test_apartments_performance.py` (`EXPLAIN (ANALYZE,
BUFFERS)` + `pg_indexes`), ва он ки `ANALYZE` пас аз сохтани dataset ҲАТМИСТ
(бе он planner нақшаи фалокатбор мегирад — таҷрибаи Phase 4.5).
