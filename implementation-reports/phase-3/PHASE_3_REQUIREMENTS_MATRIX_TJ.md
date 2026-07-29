# Phase 3 — Матритсаи ниҳоии талабот (Sales CRM)

Қоида ҳамон қоидаи Phase 1–2 аст: ҳеҷ банд бе далели воқеӣ (файл, тест ё
фармони иҷрошуда) PASS намегирад. Ҳамаи рақамҳои ин ҳуҷҷат ё аз гейтҳои
воқеан давондашуда омадаанд, ё бевосита аз repo ҳисоб карда шудаанд.

Доираи супориш аз [`PHASE_3_DISCOVERY_TJ.md`](./PHASE_3_DISCOVERY_TJ.md)
(матритсаи 3A–3R) ва roadmap-и меъморӣ
(`archi/12-roadmap/phase-3-crm.md`) гирифта шудааст.

Се қимат то merge ба `main` кушода мемонанд ва дар банди «Тасдиқи ниҳоӣ»
дақиқ ишора шудаанд (MAIN_SHA / MAIN_RUN / TAG) — ба ғайр аз онҳо ҳеҷ
банди номаълум нест.

## Хулосаи ҳолат

| Соҳа | Бандҳо | PASS |
|------|:------:|:----:|
| Backend (3A–3N) | 14 | 14 |
| Frontend (3O) | 1 | 1 |
| Тестҳо (3P) | 1 | 1 |
| OpenAPI (3Q) | 1 | 1 |
| Амалиёт (3R) | 1 | 1 |
| **Ҳамагӣ** | **18** | **18** |

Бандҳои расман берун аз доира дар боби охирин — онҳо MISSING нестанд,
балки **қасдан сохта нашудаанд**.

## Гейтҳои воқеан давондашуда

```
Backend
  pytest                       1717 тест сабз (coverage 91%, 0 skip)
  mypy apps                    Success, 246 файл (блоккунанда)
  ruff check / format          тоза
  makemigrations --check       No changes detected
  spectacular --validate       exit 0 — 0 огоҳӣ / 0 хато (буд: 58 огоҳӣ)
  PostgreSQL suite             ҳамон 1717 тест сабз дар PostgreSQL-и воқеӣ
  pip-audit                    0 CVE

Frontend
  build                        71 route (42 статикӣ, 29 динамикӣ), аз он 36 route-и CRM
  component-тестҳо             1153 тест дар 68 файл
  тестҳои пакетҳо              95 тест (api-client 49 + i18n 46)
  typecheck                    0 хато
  lint                         0 хато / 0 огоҳӣ
  npm audit (prod, high)       0
  i18n                         2030 калиди crm.* × tg/ru/en (ҷамъ 2441 дар як забон)

E2E
  Playwright пурра: 103 тест / 29 файл — 103 passed (checker: 0 failed/flaky/skipped)
  e2e/crm: 75 тест / 17 файл (seed-contract 5, ui-acceptance 12); @slow-ci: 13
  CRM пурра бо CPU 20×: 75/75 (48.1m), 0 flaky, 0 retry
  phase3-smoke.ps1: PASS ×2 — 68 қадам (8081); PASS дар prod-like (8091)
```

## Матритсаи талабот — Backend

| # | Талабот | Ҳолат | Далел |
|---|---------|-------|-------|
| 3A | Луғатҳо: `LeadSource`, `LostReason`, `ActivityType`, `DealStage` + meta | **PASS** | `apps/crm/views_dictionaries.py` (4 ViewSet-и луғат), `apps/crm/meta.py`, `apps/crm/filters_dictionaries.py`; `test_crm_dictionaries.py` |
| 3B | `CRMContact` + нормализатсияи телефон/email + duplicate + merge | **PASS** | `apps/crm/services_contacts.py`, `apps/crm/normalizers.py`; `test_crm_contacts.py` (duplicate → 409, merge бо кӯчонидани пайвандҳо) |
| 3C | `Lead` + матритсаи гузариш + таърих + conversion-и идемпотент | **PASS** | `apps/crm/services_leads.py` (`assign_lead` дар сатри 348); `test_crm_leads.py`; conversion такрорӣ ЯК `Opportunity` медиҳад (`uq_opportunity_lead`) |
| 3D | `Opportunity` + stage-ҳо + талаботи ҳар stage дар server | **PASS** | `apps/crm/services_opportunities.py`; `test_crm_opportunities.py`; `ready_for_contract` бе банди тасдиқшуда рад мешавад (`missing_stage_requirements`) |
| 3E | `UnitInterest` + matching-и шарҳдодашаванда | **PASS** | `apps/crm/matching.py`: `DEFAULT_WEIGHTS` (сатри 65, вазнҳо 30/20/15/10/10/15), `MATCH_THRESHOLD = Decimal("0.8")` (сатри 80); детерминистӣ; `test_crm_matching.py`, `test_crm_unit_interests.py` |
| 3F | `CRMActivity` + `CRMNote` + timeline-и ягона | **PASS** | `apps/crm/services_activities.py`, `services_notes.py`, `timeline.py`; `test_crm_activities.py`, `test_crm_notes.py`, `test_crm_timeline.py` |
| 3G | `PropertyShowing` + ёддиҳонӣ | **PASS** | `apps/crm/services_showings.py`, `apps/crm/tasks.py`; `test_crm_showings.py`, `test_crm_reminders.py` |
| 3H | `Reservation`: hold-и concurrency-safe + expiry | **PASS** | Инварианти САТҲИ БАЗА `uq_reservation_active_unit` (`apps/reservations/models.py`, сатри 171) — як банди фаъол ба ҳар объект; `expire_reservations` дар beat (`config/settings/base.py`, сатри 207); `test_reservations.py`, `test_reservation_constraints.py`, `test_reservations_coverage.py` |
| 3I | `SalesTeam` + таъинот | **PASS** | `SalesTeamViewSet` (`apps/crm/views_dictionaries.py`, сатри 273; route дар `urls_dictionaries.py`, сатри 27); таъиноти дастӣ — `services_leads.py::assign_lead` бо огоҳинома; тестҳо дар `test_crm_dictionaries.py` |
| 3J | Замимаҳои CRM (MinIO хусусӣ + presigned) | **PASS** | `apps/crm/services_attachments.py` болои pipeline-и мавҷудаи `apps/files`; `test_crm_attachments.py` |
| 3K | Воридот (CSV/XLSX) ва содирот | **PASS** | `services_imports.py` (4 стратегияи дубликат, checkpoint-и retry), `services_exports.py` (6 навъ; ҳимояи formula injection — сатри 118 ва минбаъд); `tasks_imports.py`/`tasks_exports.py` дар autodiscovery (камбудии воқеӣ баста шуд); `test_crm_imports.py`, `test_crm_exports.py`, `test_celery_task_registry.py` |
| 3L | Огоҳинома ва realtime | **PASS** | `notifications.notify(...)` дар ҳамаи service-ҳои CRM (contacts, leads, opportunities, activities, notes, showings, interests, imports) ва `apps/reservations/services.py`; realtime дар frontend ба токени session васл (commit `c4e6500`) |
| 3M | Аналитика: funnel · pipeline · source · agent · reservation | **PASS** | `apps/crm/analytics_crm.py` (funnel аз ТАЪРИХ, на аз ҳолати ҷорӣ), 8 endpoint дар `urls_analytics.py`; `test_crm_analytics.py`; performance: `test_crm_analytics_performance.py` — 21 тест, баробарии шумораи query дар dataset-и хурд ва калон ([`PHASE_3D_ANALYTICS_TJ.md`](./PHASE_3D_ANALYTICS_TJ.md)) |
| 3N | RBAC: иҷозатҳои нави CRM бе escalation | **PASS** | `apps/permissions/constants.py`: 147 иҷозати умумӣ, аз он 71 иҷозати `crm_*`/`reservation*` (аз repo ҳисобшуда); тақсимоти нақшҳо: `sales_agent` hold месозад, вале тасдиқ намекунад |

## Матритсаи талабот — Frontend, тестҳо, амалиёт

| # | Талабот | Ҳолат | Далел |
|---|---------|-------|-------|
| 3O | Frontend: route-ҳои CRM + i18n-и се забон | **PASS** | 36 route-и CRM дар `app/(protected)/crm/**` (аз repo ҳисобшуда: 36 `page.tsx`); build: 71 route умумӣ (42 статикӣ, 29 динамикӣ); i18n 2030 калиди `crm.*` × tg/ru/en (ҷамъ 2441 дар як забон); ҳеҷ mock, ҳеҷ fetch-и мустақим, ҳеҷ enum-и хом, ҳеҷ матни сахткодшуда |
| 3P | Тестҳо: backend · PostgreSQL · component · E2E | **PASS** | 1717 тести backend (coverage 91%, 0 skip) сабз дар SQLite ВА PostgreSQL; 1153 тести component (68 файл) + 95 тести пакет; Playwright пурра 103/103 (29 файл); e2e/crm 75 тест (17 файл), бо CPU 20× — 75/75, 0 flaky |
| 3Q | OpenAPI бе огоҳӣ | **PASS** | `spectacular --validate` — 0 огоҳӣ / 0 хато (буд 58 огоҳӣ): `ENUM_NAME_OVERRIDES` бо 22 номи маънодор (`config/settings/base.py`, сатри 492), `AllowedActionItem` муттаҳид, 4 type hint ислоҳ, 5 параметри audit-events ҳуҷҷатнок (commit `148f03c`) |
| 3R | Docker · smoke · CI | **PASS** | `infrastructure/scripts/phase3-smoke.ps1`; CI 6 job: `backend`, `backend-tests-postgres`, `frontend`, `frontend-e2e`, `production-smoke`, `docker-build` (`.github/workflows/ci.yml`, сатрҳои 13/45/58/87/165/233); ба `frontend-e2e` қадами `seed_sales_crm --demo` илова шуд (сатри 118) — бе он 15 spec-и CRM хомӯшона мегузаштанд |

## Инвариантҳои калидӣ, ки дар САТҲИ БАЗА ё server муҳофизат мешаванд

| Инвариант | Механизм | Тест |
|-----------|----------|------|
| Як банди фаъол ба ҳар объект | `uq_reservation_active_unit` — partial unique дар PostgreSQL | `test_reservation_constraints.py` |
| Conversion-и такрории lead → ЯК deal | `uq_opportunity_lead` + санҷиши идемпотентӣ дар service | `test_crm_leads.py` |
| Ҳолати `Unit` танҳо тавассути `properties.services.change_unit_status` | ҳеҷ навиштани мустақим аз CRM/reservations | тестҳои reservations |
| Талаботи stage дар server, на дар frontend | `services_opportunities.py` | `test_crm_opportunities.py` |
| Formula injection дар содирот | пешванди `'` барои `= + - @` | `test_crm_exports.py` |
| Ҳар task-и Celery воқеан ба қайд гирифта шудааст | муҳофизи registry | `test_celery_task_registry.py` |

## Расман берун аз доира — қасдан сохта нашуд

Инҳо MISSING нестанд: тибқи `archi/12-roadmap/phase-3-crm.md` (§3) ва
доираи иҷрошудаи 3A–3R онҳо ба фазаҳои дигар ё future тааллуқ доранд.

| Банд | Асос | Ишора дар код |
|------|------|----------------|
| Шартнома (Contract) | домени алоҳида; CRM то `mark_won` мерасад | маҳз барои ҳамин `mark_won` reason ВА `external_reference` талаб мекунад |
| Пардохт (Payment) | домени молия, фазаи алоҳида | — |
| Портали муштарӣ (Customer Portal) | танҳо пас аз шартнома маъно дорад | — |
| Формаи оммавии intake (public web-form) | вобаста ба app-и `public-website`, ки вуҷуд надорад; дар доираи 3A–3R набуд | lead-ҳо дастӣ ва тавассути import ворид мешаванд |
| Auto-assignment (round-robin / load-based) ва SLA sweep | блоки автоматизатсия қасдан ба оянда монда шуд; таъиноти дастӣ ҳаст | `services_leads.py::assign_lead` |
| AI / predictive lead scoring | future (`archi/13-future/`) | — |
| Кампанияҳои оммавии email/SMS | future | — |
| Интегратсияи Meta/Google Ads API | future; ҳоло танҳо сарчашмаи дастӣ | `LeadSource` |
| Telephony / CTI | future; ҳоло сабти дастии занг | `CRMActivity` |
| Custom-field builder-и no-code | future | — |

## Тасдиқи ниҳоӣ

Ҳамаи гейтҳо сабзанд; ду қимати пештар интизорӣ пур шудаанд. Се қимати
боқимонда пас аз merge ба `main` ворид мешаванд:

| Қимат | Ҳолат |
|-------|-------|
| ID-и run-и охирини CI дар шоха (6/6) | 30362715176 (sha 9f128f3, 6/6 success) |
| Натиҷаи throttled/smoke | CRM пурра бо CPU 20×: 75/75 (48.1m, 0 flaky); smoke PASS — 68 қадам, ду иҷрои пайдарпай (8081) + PASS дар prod-like (8091) |
| SHA-и merge дар main | (пас аз merge ба main ворид мешавад: MAIN_SHA) |
| Run-и CI дар main (6/6) | (пас аз merge ба main ворид мешавад: MAIN_RUN) |
| Tag-и фаза | (пас аз merge ба main ворид мешавад: TAG) |

## Хулоса

**Ҳар 18 банди доираи Phase 3 — PASS**, ҳар кадоме бо файл, тест ё рақами
аз repo ҳисобшуда. Он чи сохта нашудааст, на фаромӯш, балки расман берун
аз доира аст ва дар ҷадвали боло бо асос сабт шудааст.

Тафсилоти иҷро, фармонҳо ва маҳдудиятҳо дар
[`PHASE_3_HANDOFF_TJ.md`](./PHASE_3_HANDOFF_TJ.md).
