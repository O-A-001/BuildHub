# Phase 5 — Ҳисоботи амният

**Шоха:** `feat/phase-5-construction-management`

Phase 5 ягон механизми нави амниятӣ ихтироъ НАКАРД — он қарордодҳои санҷидашудаи
Phase 1–4-ро такрор мекунад. Ин ҳисобот исбот мекунад, ки ҳар қоида ба ҳамаи 51
модел ва 155 path / 212 operation татбиқ шудааст.

---

## 1. Изолятсияи tenant

* Ҳар модели асосӣ аз `InventoryModel` (`apps/common/domain.py:23`) мерос мегирад
  → `TenantOwnedModel` (`company` FK) + `for_company` queryset.
* Ҳар viewset `TenantScopedViewSetMixin` (`apps/common/mixins.py:34`) дорад —
  `get_object()` объекти tenant-и дигарро НАМЕЁБАД, бинобар ин cross-tenant худ ба
  худ **404 `not_found`** мешавад (на 403, ки мавҷудиятро фош мекунад).
* `company_id` immutable аст (`apps/common/models.py:217`) — тағйирро худи модел рад мекунад.
* Далел: `test_construction_*.py` — UUID-и бегона → 404 `not_found`.

## 2. Иҷозат (7 permission)

`apps/permissions/constants.py:460–502`:
`construction.view` · `manage` · `plan` · `assign` · `approve` · `archive` ·
`template_manage`. Гурӯҳҳои private (`_CONSTRUCTION_VIEW/WORK/PLAN`, `:889`) бо
`_merge()` ба `ROLE_TEMPLATES` васл.

* Дар viewset: `required_permissions = {action: perm}`; гейт `HasPermission`
  (`apps/common/permissions_drf.py:42`) → 403 + `details.required_permission`.
* **Fail-open манъ:** гейти routing (банди 3, `test_construction_routing.py:85`)
  месанҷад, ки ҲАР амали навишт иҷозати ошкоро дорад. Он ду камбудии зиндаро
  гирифт: `milestones` PUT-и бе иҷозат ва action-и номувофиқ дар `progress`.

## 3. Optimistic locking (муҳофизат аз конкурентнокӣ)

Ҳар mutation `expected_version` мехоҳад; занҷир `lock_and_check`
(`apps/common/versioning.py:73`) → `StaleVersion` (409) бо
`details.current_version`. Набудани версия → 400 `expected_version_required`.
Далел: `test_construction_tasks.py` ва ғ. (нусхаи кӯҳна → 409).

## 4. Файлҳо — ҳама private

`FileObject(TenantOwnedModel)` `is_private=True` пешфарз (`apps/files/models.py:16`).
`documents/` ва attachment-ҳо: `initiate_upload` (MIME allowlist + ҳадди андоза)
→ `complete_upload` (идемпотент) → `download_url` (presigned, TTL аз
`FILE_SIGNED_URL_TTL`). Калид ҳеҷ гоҳ номи файли аслиро надорад:
`companies/<uuid>/<category>/<uuid4>`. §14.6/§17.7-и супориш — ҳама файл private.

## 5. Audit (append-only)

`audit.record(...)` (`apps/audit/services.py:27`) дар viewset тавассути `_record()`.
`AuditEvent.save()` ҳангоми update `AuditImmutableError` мепартояд, `delete()`
ҳамеша (`apps/audit/models.py:67,72`). `ConstructionStatusHistory` низ append-only
(намунаи `_AppendOnlyModel`).

## 6. Realtime auth

* Рӯйдоди `construction.event` дар канали `company.<company_id>` пахш мешавад —
  ҳамон канали изолятсияшуда, ки inventory истифода мебарад
  (`apps/notifications/consumers.py:15`). Корбари tenant-и дигар обуна шуда наметавонад.
* Auth: ТАНҲО ticket (`apps/notifications/ws_tickets.py`, TTL 60s, sha256, истеъмоли
  атомӣ). `?token=` deprecated ва барнамегардад.
* Далел: `test_construction_realtime.py` — 25 рӯйдод, изолятсияи tenant.

## 7. Хулосаи амниятӣ

| Сатҳ | Ҳолат |
|---|---|
| Cross-tenant (404) | PASS — mixin |
| Fail-open иҷозат | ПЕШГИРИШУДА — гейти routing |
| Stale write | PASS — 409 |
| Файли оммавӣ фош | НЕСТ — ҳама private + presigned |
| Audit тағйирёбанда | НЕСТ — append-only |
| WS token-и кӯҳна | НЕСТ — танҳо ticket |
| production CVE | 0 (`pip-audit -r requirements/base.txt`, `npm audit --omit=dev`) |

Осебпазирии dev-only (vitest API server) — ниг. HANDOFF §carryover; production 0.
