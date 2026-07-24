# Workflow: Project Progress (Прогресси лоиҳа — прогресси марҳила/вазифа, baseline, ошкори таъхир)

> **Ҷойгоҳ:** Ин ҳуҷҷат **workflow** (ҷараёни корӣ) аст, на модели домен. Модели маълумот,
> инвариантҳо ва қоидаҳои соҳавӣ дар домени [`../03-domains/construction.md`](../03-domains/construction.md)
> ва [`../03-domains/tasks-daily-reports.md`](../03-domains/tasks-daily-reports.md) зиндагӣ мекунанд;
> ин ҷо **пайдарпаии амалҳо, гузаришҳо ва масъулиятҳо**-ро аз оғози ченкунии прогресс то
> навсозии dashboard тавсиф мекунем. Такрор намекунем — **link** мекунем.
>
> **Марҳила:** Домени `construction` ба **Phase 2 — Operations** тааллуқ дорад (**НЕ дар MVP /
> Phase 1 = Core**). Ниг. [`../02-product/modules.md`](../02-product/modules.md#43-construction-future--operations-phase)
> ва [`../12-roadmap/roadmap.md`](../12-roadmap/master-roadmap.md). Ин ҷараён **ҳозир** сабт мешавад,
> то истилоҳ ва рафтор устувор монад.
>
> **Истилоҳ — сарчашмаи ягона:** [`../GLOSSARY.md`](../GLOSSARY.md) (§6 «Иҷрои лоиҳа / сохтмон»).
> Assumptions → [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md); Open Questions → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md);
> Decisions → [`../DECISIONS.md`](../DECISIONS.md) + [`../14-decisions/`](../14-decisions/).

> **Фарқи ҳатмии истилоҳӣ (аз GLOSSARY):**
> - **Project (амволӣ)** ≠ **ProjectStage (сохтмонӣ, interval)** ≠ **Milestone (нуқтаи як лаҳза)**.
> - **Task (construction, воҳиди WBS)** ≠ **Activity (CRM follow-up)** ≠ **Task (operations/наряд)**.
> - **Progress** = фоизи иҷро (0–100); **Baseline** = нусхаи тасдиқшудаи график (snapshot);
>   **Forecast** = санаи пешбинишудаи ҷорӣ; **Actual** = санаи воқеӣ.
> - **Evidence (далел)** = Media/ҳуҷҷат, ки ProgressUpdate-ро дастгирӣ мекунад.

---

## 1. Purpose (Ҳадаф)

Ҷараёни **Project Progress** ҷавобгӯ аст барои:

1. **Гирифтани прогресс** — чӣ гуна фоизи иҷро дар сатҳи **Task-и барг (leaf)** ворид мешавад:
   дастӣ (manual %), аз checklist, ё аз миқдор (`qty_done / qty_planned`).
2. **Roll-up (ҷамъбасти ҳосилшуда, derived)** — чӣ тавр прогресс аз Task → WorkPackage →
   ProjectStage → Building/Project **вазндор** ҳисоб ва cache мешавад.
3. **Baseline** — қулф кардани нусхаи тасдиқшудаи график ва муқоисаи **plan vs forecast vs actual**.
4. **Delay detection (ошкори таъхир)** — муайян кардани `at_risk` / `overdue` / `slipping` ва
   паҳншавии таъхир бо dependency (FS/SS/FF/SF + lag).
5. **Evidence & approval** — далел (фото/ҳуҷҷат), тасдиқи ProgressUpdate ва **immutability**-и
   баъд аз тасдиқ (сторно, на таҳрири хомӯш).
6. **Dashboards & alerts** — навсозии реалӣ (Channels), notification-ҳо ва metric-ҳо.

## 2. Scope (Доира)

**Дар доира:** ворид/тасдиқи ProgressUpdate; ҳисоби roll-up; baseline snapshot ва variance;
delay-detection job; evidence-gating; emitи event-ҳо ва dashboard refresh.

**Берун аз доира (link, на такрор):** модели WBS ва field catalog → [`../03-domains/construction.md`](../03-domains/construction.md);
DailyReport lifecycle → [`../03-domains/tasks-daily-reports.md`](../03-domains/tasks-daily-reports.md);
approval engine → [`../03-domains/approvals.md`](../03-domains/approvals.md); Building.construction_stage
sync → [`../03-domains/properties.md`](../03-domains/properties.md); фурӯш/нарх (progress
**таъсир намекунад** — Decision D-8).

---

## 3. Actors (Иштироккунандагон)

| Actor | Нақш дар ҷараён | Scope (аз [`../02-product/user-roles.md`](../02-product/user-roles.md)) |
|---|---|---|
| **Foreman / Прораб (site_foreman)** | Прогресс, actual date, checklist, Media-и барг ворид мекунад; submit барои тасдиқ | `project` (тайиншуда) |
| **Site Manager / Роҳбари объект (site_manager)** | ProgressUpdate-ро тасдиқ/рад мекунад; baseline пешниҳод | `project`/`branch` |
| **Project Manager / ПМ (project_manager)** | Baseline тасдиқ; график ва dependency идора; delay триаж | `project`/`branch` |
| **PMO / Construction Director** | Portfolio dashboard, cross-project variance | `company` |
| **QA / Инспектор (qa_inspector)** | Inspection→ Progress-gate (агар inspection-ро талаб кунад) | `project` |
| **System (Celery Beat/worker)** | Roll-up recompute, delay-scan, forecast, alert dispatch | system |
| **Read-only (client/investor)** | Тавассути [Customer Portal] прогресси public-safe мебинад | `own` |

Permission-ҳои дақиқ → §8 ва [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).

---

## 4. Trigger (Оғозгар)

Ҷараён метавонад аз якчанд манбаъ оғоз ёбад:

1. **Manual (дастӣ):** Foreman дар Task-и барг `POST /api/v1/construction/tasks/{id}/progress`
   мефиристад (%, санаи actual, checklist, Media).
2. **DailyReport-derived:** ҳангоми тасдиқи **DailyReport** — агар он қаторҳои "task X → 20% иҷро"
   дошта бошад — ProgressUpdate-и draft эҷод мешавад (ниг. [`../03-domains/tasks-daily-reports.md`](../03-domains/tasks-daily-reports.md)).
3. **Inspection-passed:** тасдиқи **Inspection** метавонад Task-ро ба `100%`/`done` расонад
   (агар gate фаъол бошад).
4. **Scheduled (Celery Beat):** ҳар `PROGRESS_ROLLUP_INTERVAL` (Assumption A-PP-1: пешфарз
   ҳар 15 дақ + on-write) → recompute roll-up; ҳар шаб `delay-scan` → at_risk/overdue.
5. **Baseline action:** ПМ `POST …/baseline` барои қулфи нусха.

---

## 5. Preconditions (Пешшартҳо)

- **Tenant scope:** ҳар сатр `company_id` дорад; middleware + `TenantScopedManager` фаъол;
  cross-tenant дастрасӣ **манъи қатъӣ** (ниг. [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md)).
- Task/WorkPackage/ProjectStage-и мавҷуд бо ҳолати **фаъол** (на `cancelled`/`archived`).
- Actor узви Company аст ва ба ин Project **membership + scope** дорад.
- Барои roll-up: ҳадди ақал як Task-и барг мавҷуд; вазнҳо (`weight`) муайян (пешфарз баробар).
- Барои delay detection: Task санаҳои `planned_start/planned_finish` ва (агар baseline фаъол)
  `baseline_finish` дорад.
- Барои evidence-gate: агар `requires_evidence=true`, ҳадди ақал 1 Media-и валид пайваст.

---

## 6. Steps (Қадамҳо — рақамгузорӣ)

### 6.A Ворид кардани прогресси барг (leaf ProgressUpdate)

1. **Client → API:** `POST /api/v1/construction/tasks/{task_id}/progress` бо `Idempotency-Key`
   (unsafe repeatable op) ва бадан:
   ```json
   {
     "progress_pct": 40,
     "actual_start": "2026-07-20",
     "actual_finish": null,
     "qty_done": 120, "qty_unit": "m2",
     "checklist": [{"item_id": "c1", "done": true}],
     "media_ids": ["med_01H...", "med_02H..."],
     "note": "Плита 1 ва 2 рехта шуд",
     "reported_at": "2026-07-24T09:10:00+05:00",
     "row_version": 7
   }
   ```
2. **Validation** (§9): монотоникӣ, ҳудуд, evidence-gate, санаҳо.
3. **Draft ProgressUpdate** сабт мешавад (`status=submitted` агар approval лозим, вагарна
   `applied`). `row_version`-и Task бо **optimistic locking** санҷида мешавад (§11).
4. **Media** аз temp → пайваст ба ProgressUpdate (authorization ПЕШ аз signed URL —
   ниг. [`../04-architecture/file-storage.md`](../04-architecture/file-storage.md)).
5. **Emit** `construction.progress.submitted` (§7).

### 6.B Approval (тасдиқ)

6. Site Manager `POST …/progress/{id}/approve` ё `/reject` бо `reason`. Ниг. approval policy
   дар [`../03-domains/approvals.md`](../03-domains/approvals.md). Агар thresholdи авто-approve
   (масалан ≤ қаблӣ, бе қафопарӣ) — қадами 6 худкор.
7. **Ҳангоми approve:** ProgressUpdate → `applied`; `Task.progress_pct`, `Task.actual_*`
   навсозӣ; сабт **immutable** мешавад. **Ҳангоми reject:** → `rejected`, ба Task таъсир намекунад.
8. **Emit** `construction.progress.approved|rejected`.

### 6.C Roll-up (ҳосилшуда, derived)

9. Applied шудани барг → **enqueue** `recompute_rollup(task_id)` (debounced) — ё on-write
   inline агар дарахт хурд. Формула (§ «Data & formulas»):
   `WP.progress = Σ(child.progress × child.weight) / Σ(child.weight)`; ҳамин тавр то
   ProjectStage → Building → Project.
10. Натиҷа ба майдонҳои **denormalized cache** (`*_progress_cached`, `rollup_computed_at`)
    навишта мешавад; агар тағйир ≥ `EPSILON` → **emit** `construction.rollup.updated`.
11. **Building.construction_stage** тавассути event нав мешавад (D-8) — ин ҷараён ба
    `Unit.status`/фурӯш **даст намерасонад**.

### 6.D Baseline (қулфи нусха)

12. ПМ `POST /api/v1/construction/projects/{id}/baseline` бо `label`, `note`. Пеш-шарт:
    ҳамаи Task санаҳои planned доранд; график валид (бе cycle дар dependency).
13. **BaselineSnapshot** (immutable) сабт: барои ҳар элемент `baseline_start/finish/weight`.
    Танҳо **як baseline фаъол**; кӯҳна → `superseded` (append-only, сторнои консептуалӣ).
14. **Emit** `construction.baseline.set`.

### 6.E Delay detection (ошкори таъхир)

15. Beat job `delay-scan` (ё on-write) ҳар Task-и фаъолро месанҷад:
    - `overdue` агар `today > forecast_finish` ва `progress < 100`.
    - `at_risk` агар `required_rate > achievable_rate` (slack ≤ threshold).
    - `slipping` агар `forecast_finish > baseline_finish + tolerance` (default 0).
16. **Forecast** аз `progress` ва `rate` ҳисоб (ниг. формула); dependency паҳн мекунад
    (FS/SS/FF/SF + lag) → таъхири downstream.
17. Ҳолати `delay_state` навсозӣ; ҳангоми **гузариш** (масалан `on_track → at_risk`) →
    **emit** `construction.delay.detected` + notification (§7, [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md)).

### 6.F Dashboards & realtime

18. `rollup.updated`/`delay.detected` → WebSocket push ба ҳуҷраи `project:{id}` (ниг.
    [`../04-architecture/realtime-architecture.md`](../04-architecture/realtime-architecture.md) ва
    [`../06-api/websocket-events.md`](../06-api/websocket-events.md)).
19. Dashboard `GET /api/v1/construction/projects/{id}/progress-summary` metric-ҳои cache-шударо
    бармегардонад (S-curve: planned vs actual, %, overdue count, at-risk list). Reports →
    [`../02-product/reports-catalog.md`](../02-product/reports-catalog.md).

---

## Data & formulas (кӯтоҳ — барои фаҳмонидан)

**Roll-up (вазндор):**
```
node.progress = Σ(child.progress × child.weight) / Σ(child.weight)      # weight пешфарз = 1
node.progress = clamp(round(value, 2), 0, 100)
```
**Forecast finish (оддӣ, линейӣ):**
```
rate            = progress_pct / max(days_elapsed, 1)          # %/рӯз
remaining_days  = (100 - progress_pct) / max(rate, ε)
forecast_finish = today + remaining_days
```
**Variance (нисбат ба baseline):**
```
schedule_variance_days = forecast_finish - baseline_finish     # + = таъхир
```
> Ин формулаҳо **soddaшуда**-анд (бе EVM тамом). EVM (PV/EV/AC, SPI/CPI) — **Open Question
> OQ-PP-2** барои Phase 2.5.

---

## 7. States & Events

### 7.1 ProgressUpdate — state machine

| State | Маъно | Гузариши иҷозатдодашуда |
|---|---|---|
| `draft` | сохта, ирсол нашуда (масалан аз DailyReport) | → `submitted`, `discarded` |
| `submitted` | интизори тасдиқ | → `approved`, `rejected`, `cancelled` |
| `approved`/`applied` | ба Task татбиқшуда, **immutable** | → (танҳо `reversed` тавассути сторно) |
| `rejected` | рад, ба Task таъсир накард | → (терминал; нав submit лозим) |
| `reversed` | бо reversal бекор (correction) | терминал |
| `discarded`/`cancelled` | партофта пеш аз татбиқ | терминал |

> **Immutability:** сабти `applied` таҳрир **намешавад**; ислоҳ = ProgressUpdate-и нави
> reversal (`delta` манфӣ) + сабти нав. Ledger-like (мутобиқи қарори умумии Money/ledger).

### 7.2 Task/Node `delay_state` (ҳосилшуда)

`on_track` → `at_risk` → `overdue`; ё `on_track` → `slipping` (нисбат ба baseline). Барқарор
шуданаш имконпазир (`overdue → on_track` пас аз catch-up). Ин **derived**, дастӣ гузошта намешавад.

### 7.3 Baseline: `active` → `superseded` (append-only).

### 7.4 Events (domain events — ниг. [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md))

| Event | Кай | Payload (ядро) | Consumer |
|---|---|---|---|
| `construction.progress.submitted` | 6.A | task_id, update_id, pct, actor | approvals, audit |
| `construction.progress.approved` | 6.B | update_id, task_id, applied_pct | rollup, notifications, audit |
| `construction.progress.rejected` | 6.B | update_id, reason | notifications, audit |
| `construction.progress.reversed` | reversal | update_id, ref_update_id, delta | rollup, audit |
| `construction.rollup.updated` | 6.C | node_type, node_id, old_pct, new_pct | realtime, properties (stage), analytics |
| `construction.baseline.set` | 6.D | project_id, baseline_id, label | audit, analytics |
| `construction.delay.detected` | 6.E | node_id, from_state, to_state, variance_days | notifications, realtime, dashboard |

> **Outbox/transactional:** event-ҳо тавассути **outbox** (дар як транзаксия бо навиштани DB)
> emit мешаванд, то at-least-once бошад (ниг. event-architecture). Consumer-ҳо idempotent (§11).

---

## 8. Permissions (Иҷозатҳо)

Формат `domain.action` — сарчашма [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).

| Permission | Кӣ (пешфарз) | Scope |
|---|---|---|
| `construction.progress.report` | foreman, site_manager, PM | `project` (тайиншуда) |
| `construction.progress.approve` | site_manager, PM | `project`/`branch` |
| `construction.progress.reverse` | PM, PMO | `project`/`branch` |
| `construction.baseline.manage` | PM, PMO | `project`/`branch` |
| `construction.progress.view` | ҳамаи нақшҳои construction | `project` |
| `construction.progress.view_public` | client/investor (portal) | `own` (public-safe فақат) |

Қоидаҳо: **report ≠ approve** ҷудо (segregation of duties); шахс наметавонад ProgressUpdate-и
худро тасдиқ кунад агар `SELF_APPROVE=false` (Assumption A-PP-3, пешфарз false). Cross-project
дастрасӣ манъ агар scope-и membership иҷозат надиҳад.

---

## 9. Validation (Санҷиш)

| Қоида | Тафсил | Хатои (envelope) |
|---|---|---|
| Ҳудуди % | `0 ≤ progress_pct ≤ 100`, қадам ≥ 0.01 | `422 validation_error` |
| Монотоникӣ | `new_pct ≥ current_pct` (ба ақиб танҳо тавассути reversal) | `409 progress_regression` |
| Барг танҳо | Progress-и дастӣ **фақат** ба Task-и барг; node-и derived read-only | `409 not_a_leaf` |
| Санаҳо | `actual_start ≤ actual_finish ≤ today`; санаи оянда манъ | `422 invalid_date` |
| Finish=100 | `actual_finish` танҳо вақте `progress_pct==100` (ё баръакс лозим) | `422 finish_requires_100` |
| Evidence-gate | агар `requires_evidence`, ≥1 Media-и валид ва тасдиқшуда | `422 evidence_required` |
| Checklist gate | агар `checklist_required`, ҳамаи item-и ҳатмӣ `done` барои 100% | `422 checklist_incomplete` |
| Qty | `0 ≤ qty_done ≤ qty_planned` (агар қаллоб) | `422 qty_out_of_range` |
| Baseline pre | бе cycle дар dependency; ҳамаи Task санаи planned доранд | `409 baseline_invalid_graph` |
| Weight | `weight > 0`; Σ вазни фарзандон > 0 | `422 invalid_weight` |
| Tenant | `company_id` мувофиқи scope; cross-tenant | `403 forbidden` (лог CRITICAL) |

Error envelope ва рамзҳо → [`../06-api/errors.md`](../06-api/errors.md).

---

## 10. Edge cases (Ҳолатҳои канорӣ)

- **Ду foreman дар як Task ҳамзамон** → optimistic lock (`row_version`) яктоаш `409 conflict`
  мегирад; retry бо version-и нав (§11).
- **DailyReport ва manual ба як Task** → ду ProgressUpdate-и алоҳида; охирини applied ғолиб
  вале **монотоникӣ** нигоҳ дошта мешавад (регресс манъ).
- **Task бе фарзанд вале node-и volod** → weight-и падар аз ин барг; агар ҳамаи фарзанд ҳазф →
  падар read-only 0% (Open Question OQ-PP-3: рафтори dangling parent).
- **Дубора кушодани Task-и 100%** → танҳо тавассути reversal (сабаб ҳатмӣ); event `reversed`.
- **Baseline пас аз оғози кор** → иҷозат, вале variance аз санаи baseline; огоҳии "late baseline".
- **Санаи actual пеш аз planned start** → иҷозат (кор пеш оғоз шуд), вале `schedule_variance`
  манфӣ (ahead).
- **Delay flap (пас-пеш at_risk↔on_track)** → hysteresis/tolerance то spamи notification нашавад.
- **Media ҳанӯз upload нашуда** → ProgressUpdate `submitted` вале gate то Media валид approve-ро
  боз медорад (Assumption A-PP-4).
- **Project archived** → навиштан манъ (`409 project_locked`), хондан мемонад.

---

## 11. Failure / Rollback + Idempotency / Concurrency

**Idempotency:** POST-и ProgressUpdate `Idempotency-Key` талаб мекунад; такрори ҳамон калид
ҳамон натиҷаро бармегардонад (бе update-и дубора). Ниг. [`../06-api/errors.md`](../06-api/errors.md)
ва қарори умумии Idempotency-Key.

**Concurrency:**
- Task-и барг: **optimistic locking** (`row_version`) — write бо version-и кӯҳна `409`.
- Roll-up recompute: **serialized per node** (advisory lock/`SELECT FOR UPDATE` дар node-и падар)
  то навиштани ҳамзамони cache race накунад.
- Baseline set: транзаксия бо `SELECT FOR UPDATE` дар Project; фақат як `active`.

**Failure & rollback:**
| Хато | Рафтор |
|---|---|
| DB error ҳангоми apply | транзаксия rollback; ProgressUpdate `submitted` мемонад; retry |
| Roll-up job fail | Celery retry (backoff); cache stale-flag; dashboard "stale" нишон медиҳад |
| Event publish fail | outbox нигоҳ медорад, relay retry (at-least-once); consumer idempotent |
| Media orphan | temp Media бе пайваст → nightly cleanup job |
| Partial roll-up (нимкора) | recompute idempotent аст — аз нав пурра ҳисоб мекунад (no partial state) |
| Reversal нодуруст | reversal худаш ProgressUpdate аст → бо reversal-и дигар ислоҳ (append-only) |

**Recompute idempotency:** roll-up **pure function** аз ҳолати фарзандон аст — иҷрои такрорӣ
ҳамон натиҷа; бехавф барои retry/replay.

---

## 12. Audit (Аудит)

Ҳар амали навишт ба **append-only `audit_log`** сабт мешавад (ниг. қарори умумӣ Audit ва
[`../03-domains/audit.md`](../03-domains/audit.md)):

- `actor, company, branch, role, action, entity_type, entity_id, old, new, reason, request_id,
  ip, user_agent, ts, source`.
- Амалҳои сабтшаванда: `progress.submit/approve/reject/reverse`, `baseline.set/supersede`,
  `delay.state_change` (source=system), `evidence.attach`.
- `reason` **ҳатмӣ** барои `reject` ва `reverse`.
- ProgressUpdate-и applied ва BaselineSnapshot **immutable** — таърих аз худи сабтҳо + audit_log
  барқароршаванда (нусхаи қаблӣ дар `old`).
- Delay-scan-и системӣ бо `source=system`, `actor=system` сабт мешавад (барои forensics).

---

## 13. Acceptance criteria (Меъёрҳои қабул)

1. Foreman прогресси барг бо Idempotency-Key ворид карда метавонад; такрори калид сабти дубора
   намекунад.
2. Регресси % (ба ақиб) бе reversal **манъ** (`409 progress_regression`); reversal сабаб талаб мекунад.
3. Approve → Task навсозӣ + `applied` immutable; reject → бе таъсир; ҳарду audit доранд.
4. Roll-up **вазндор** дуруст (Σ weight); тағйир ≥ EPSILON `rollup.updated` emit мекунад; recompute
   idempotent (иҷрои дубора натиҷаро тағйир намедиҳад).
5. Baseline фақат яктои `active`; кӯҳна `superseded`; variance нисбат ба baseline ҳисоб мешавад.
6. Delay-scan `on_track/at_risk/overdue/slipping`-ро дуруст муайян ва **фақат ҳангоми гузариш**
   notification/event медиҳад (hysteresis, бе spam).
7. Evidence-gate: бе Media-и валид Task-и `requires_evidence` approve намешавад.
8. Progress-и construction **ба Unit.status/фурӯш таъсир намекунад** (D-8); танҳо
   `Building.construction_stage` тавассути event нав мешавад.
9. Cross-tenant/cross-project write бо scope-и нокифоя `403` ва CRITICAL log.
10. Dashboard S-curve (planned vs actual), overdue count ва at-risk list-ро аз cache бармегардонад;
    realtime push ба `project:{id}` кор мекунад.

---

## Cross-links (Пайвандҳо)

- Модели домен → [`../03-domains/construction.md`](../03-domains/construction.md)
- DailyReport → [`../03-domains/tasks-daily-reports.md`](../03-domains/tasks-daily-reports.md)
- Approvals → [`../03-domains/approvals.md`](../03-domains/approvals.md) · Audit → [`../03-domains/audit.md`](../03-domains/audit.md)
- Amvol/hierarchy → [`../03-domains/properties.md`](../03-domains/properties.md)
- Events → [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md) · WS → [`../06-api/websocket-events.md`](../06-api/websocket-events.md)
- Realtime → [`../04-architecture/realtime-architecture.md`](../04-architecture/realtime-architecture.md) · Jobs → [`../04-architecture/background-jobs.md`](../04-architecture/background-jobs.md)
- Files → [`../04-architecture/file-storage.md`](../04-architecture/file-storage.md) · Multi-tenancy → [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md)
- Permissions → [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md) · Roles → [`../02-product/user-roles.md`](../02-product/user-roles.md)
- Notifications → [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md) · Reports → [`../02-product/reports-catalog.md`](../02-product/reports-catalog.md)
- Errors → [`../06-api/errors.md`](../06-api/errors.md) · Endpoints → [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md)

## Open questions (Ин ҷараён)

- **OQ-PP-1:** Оё авто-approve threshold (масалан прогресси хурд ≤ 5% бе Media) лозим? → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)
- **OQ-PP-2:** EVM (SPI/CPI, PV/EV/AC) дар кадом марҳила? (Phase 2.5?)
- **OQ-PP-3:** Рафтори "dangling parent" (node-и derived бе фарзанди фаъол).
- **Assumption A-PP-1:** roll-up ҳар 15 дақ + on-write (санҷиши performance лозим).
- **Assumption A-PP-3:** `SELF_APPROVE=false` пешфарз. **A-PP-4:** evidence approve-ро боз медорад.

> Ҳамаи assumption/OQ бояд ба [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md)/[`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md) кӯчонида шаванд.
