# Phase 5 — Ҳисоботи API

**Шоха:** `feat/phase-5-construction-management`
**Prefix:** ҳама зери `/api/v1/construction/` · **Реестр:** `apps/construction/urls.py`.

Ҳамаи endpoint-ҳо `IsAuthenticated` + `TenantScopedViewSetMixin` доранд, бинобар
ин cross-tenant худ ба худ **404 `not_found`** мешавад. Ҳар mutation
`expected_version` мехоҳад (409 `stale_version` бо `details.current_version`).
Иҷозат тавассути `required_permissions = {action: perm}` (гейти `HasPermission`).

**Ҷамъбаст:** 155 path / 212 operation (OpenAPI) · 9 analytics · 17 router + роҳҳои project-scoped ва
schedule-и собит.

---

## 1. Тартиби роҳҳо (қарори меъморӣ)

Роҳҳои СОБИТ (analytics, timeline, schedule, project-scoped) ПЕШ аз
`DefaultRouter` меистанд — вагарна router сегменти собитро ҳамчун `pk` мегирад
(маҳз ин доми Phase 4-ро `filter-options` меафтонд). Ниг. `urls.py:11`.

---

## 2. WBS, локатсия, шаблон (5.1)

| Method | Path | Permission | Мақсад |
|---|---|---|---|
| GET/POST | `wbs/` | view / plan | Рӯйхат ва сохти гиреҳи WBS |
| PATCH/DELETE | `wbs/<id>/` | plan / archive | Таҳрир, архив |
| GET/POST | `projects/<uuid>/wbs/` | view / plan | Дарахти WBS-и лоиҳа |
| POST | `projects/<uuid>/wbs/reorder/` | plan | Тартибдиҳии дубора (cycle-safe) |
| CRUD | `locations/` | view / plan | `ConstructionLocation` (як реф ба ҳама сатҳҳо) |
| CRUD | `templates/` | view / template_manage | Шаблони WBS |

## 3. Ҷадвал, милстон, вобастагӣ (5.2)

| Method | Path | Permission |
|---|---|---|
| CRUD | `schedules/`, `schedule-entries/` | view / plan |
| CRUD | `milestones/` | view / plan (status тавассути `change-status`, на PUT) |
| CRUD | `dependencies/` | view / plan (FS/SS/FF/SF) |
| CRUD | `baselines/` | view / plan |
| GET | `.../critical_path/` (`SCHEDULE_URLPATTERNS`) | view — critical path |

## 4. Вазифаҳо (5.3)

| Method | Path | Permission |
|---|---|---|
| CRUD | `tasks/` | view / manage / assign |
| POST | `tasks/<id>/change-status/` | manage — гардиши ҳолат |
| — | assignee / checklist / comment / attachment / follower | mixin-ҳои task |

## 5. Ҳисоботи рӯзона (5.4)

`daily-reports/` — CRUD (view / manage). Celery
`find_missing_daily_reports` набудани онро меёбад.

## 6. Пешрафт (5.5)

| Method | Path | Permission |
|---|---|---|
| CRUD | `progress-updates/`, `measurements/`, `progress-evidence/` | view / manage |
| GET | `projects/<uuid>/progress/` | view (rollup) |
| GET/POST | `projects/<uuid>/progress/snapshots/` | view / manage |

> `ProjectProgressViewSet` қасдан `retrieve` НАДОРАД — рӯйхати лоиҳаҳо дар
> `apps.projects` аст. Номи action бояд АЙНАН бо метод мувофиқ бошад, вагарна
> `spectacular` `AttributeError` медиҳад (гейти routing ин камбудиро гирифт).

## 7. Санҷиш ва сифат (5.6)

`inspection-templates/`, `inspections/`, `certificates/` — CRUD; тасдиқ
`construction.approve`.

## 8. Нуқсҳо (5.7)

`defects/` — CRUD; гардиш open → in_progress → resolved → verified/closed.

## 9. Ҳуҷҷатҳо (5.8)

`documents/`, `transmittals/` — CRUD; ҳама файл **private**
(`FileObject.is_private=True`), download тавассути presigned URL.

---

## 10. Analytics (9 endpoint) — `views_analytics.py`

| Path | Мазмун |
|---|---|
| `analytics/summary/` | Хулосаи умумӣ |
| `analytics/progress/` | Пешрафт |
| `analytics/schedule/` | Ҷадвал (SPI, тахир) |
| `analytics/tasks/` | Вазифаҳо |
| `analytics/daily-reports/` | Ҳисоботи рӯзона |
| `analytics/inspections/` | Санҷишҳо |
| `analytics/defects/` | Нуқсҳо |
| `analytics/documents/` | Ҳуҷҷатҳо |
| `timeline/` | Timeline-и рӯйдодҳо |

Ҳамаашон `GET`, permission `construction.view`, кэши TTL
(`CONSTRUCTION_ANALYTICS_CACHE_TTL`); task-и `refresh_construction_analytics_cache`
онро нав мекунад.

---

## 11. Тасдиқи қарордод

* Гейти routing (`tests/test_construction_routing.py`) месанҷад, ки ҳар роҳ ҳал
  мешавад, ҳар action дар view вуҷуд дорад ва ҳар навишт иҷозат дорад.
* `manage.py spectacular --validate` — **Errors 0** (пас аз ислоҳи routing gap).
* Изолятсия: `test_construction_*` — UUID-и бегона → 404 `not_found`.
