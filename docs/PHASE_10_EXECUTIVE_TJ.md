# Phase 10 — Маркази назорати роҳбарият, портфел, хатар ва аналитика

**App:** `backend/apps/executive` · **API:** `/api/v1/executive/` (59 роҳ) ·
**UI:** `/executive/**` (26 саҳифа)

## 1. Чӣ ҳал мекунад

CEO як саҳифа мекушояд ва фавран мебинад: кадом лоиҳа сурх аст ва ЧАРО, чанд
пул рафт ва чанд мемонад, кадом хатар назорат намешавад, имрӯз чӣ қарор талаб
мекунад. Ҳеҷ Excel, ҳеҷ занг ба шӯъбаҳо.

```
Phase 1–9 (домен)                  Phase 10 (қабати идоракунӣ)
─────────────────────────          ──────────────────────────────────
crm.analytics_crm         ─┐
finance.services_analytics ├─→  services_engine.project_kpi_rows
construction.services_*    │     (ЯК сатр ба ҳар лоиҳа, 25 пурсиш)
procurement.services_*     │              │
warehouse.services_*       │              ├─→ services_health   (6 ченак)
workforce.services_*       │              ├─→ services_kpi      (53 KPI)
portal.services_payment    │              ├─→ services_risk     (матритса 5×5)
properties (Unit)         ─┘              ├─→ services_alert    (19 метрика)
                                          ├─→ services_sections (8 бахш)
                                          ├─→ services_trends   (12 ченак)
                                          ├─→ services_reports  (8 ҳисобот)
                                          └─→ services_search   (9 навъ)
                                                     │
                                          /api/v1/executive/**  →  /executive/**
```

## 2. Меъмории «ҳеҷ дубликат»

Phase 10 ҲЕҶ рақами худро ҳисоб намекунад. Ҳар домен манбаи ҳақиқати ХУДРО
дорад ва Марказ маҳз ҳамонро даъват мекунад:

| Домен | Манбаи ҳақиқат (reuse мешавад) |
|---|---|
| Фурӯш ва lead | `crm.analytics_crm` |
| Буҷет, EAC/VAC, ӯҳдадорӣ | `finance.services_analytics` |
| Пешрафт ва қафомонӣ | `construction.models_progress.ProgressSnapshot` (аз `services_rollup`) |
| Ҷадвал, марра, вазифа | `construction.models_schedule`, `construction.services_analytics` |
| Нуқс ва санҷиш | `construction.services_analytics` (`OPEN_DEFECT_STATUSES`, `DECIDED_INSPECTION_STATUSES`) |
| Талабот ва фармоиши харид | `procurement.services_analytics` (`OPEN_PR_STATUSES`, `OVERDUE_PO_STATUSES`) |
| Анбор ва захира | `warehouse.services_analytics` |
| Кормандон ва ҳозирӣ | `workforce.services_analytics` |
| Квартираҳо | `properties.Unit` |
| Қарзи муштарӣ | `portal.services_payment.company_receivables_summary` |
| Супоридан ва кафолат | `portal.models_handover`, `portal.models_warranty` |

Агар остонаи домен фардо иваз шавад, Марказ худ ба худ рақами навро мегирад —
ҳеҷ ҷои дуюм барои навсозӣ нест.

## 3. Scope-и лоиҳа — «аввал филтр, сипас ҷамъбандӣ»

`MembershipScope.ScopeType.PROJECT` дар модел ҳаст, вале дар ТАМОМИ система
ҳеҷ ҷо татбиқ нашудааст: `resource_type`/`resource_id` ғайр аз миграцияҳо
хонда намешаванд ва ҳеҷ раванди корӣ чунин сатр намесозад. Такя ба он scope-и
«ҳамеша холӣ» медод — яъне дарвозаи хомӯшона кушода. `Project` низ на майдони
`manager` дорад ва на `branch`.

Ягона ҷадвале, ки воқеан мегӯяд «ин корбар ба ин лоиҳа тааллуқ дорад»,
`construction.ConstructionRoleAssignment` аст — маҳз ҳамон ҷадвале, ки мудири
лоиҳа/прораб/муҳандис аз он ҷо таъин мешаванд.

`authz.accessible_project_ids(membership)`:

| Ҳолат | Натиҷа |
|---|---|
| узвияти ғайрифаъол ё `None` | `()` — ҳеҷ лоиҳа |
| `executive.view_company` (аз ҷумла `owner`) | `None` — тамоми ширкат |
| бе `executive.view` | `PermissionDenied` |
| вагарна | `tuple` аз `ConstructionRoleAssignment` |

**`None` ва `()` ду чизи ГУНОГУНАНД.** `()` маънои «ҳеҷ лоиҳа» дорад ва бояд
ба ҷамъбандии СИФР оварад, на ба «филтр нест → ҳама сатр». Маҳз ин фарқият
хатари асосии ҳар қабати scope аст: як `if not project_ids:`-и бепарво тамоми
ширкатро ба корбари бе лоиҳа мекушояд. Барои ҳамин танҳо `project_scope_q`
`None`-ро ҳамчун «бе филтр» мефаҳмад.

**Қоида:** scope ПЕШ АЗ ҷамъбандӣ гузошта мешавад. Ҳеҷ ҷамъи «умумиширкатӣ»
ҳисоб намешавад, то баъд бурида шавад — вагарна кэш, тренд ва ҳисобот
рақами бегонаро нигоҳ медоштанд.

## 4. Реестри KPI ва ҳадафҳо

* **53 KPI** дар **13 домен**: `sales`, `inventory`, `construction`,
  `schedule`, `finance`, `cash`, `procurement`, `warehouse`, `workforce`,
  `quality`, `customers`, `handover`, `risk`.
* Ҳар KPI: `code`, `name_key` (i18n, на матни тайёр), `domain`, `unit`
  (`count|percent|currency|days|hours|ratio`), `direction`, `source_domain`.
* `direction`: `higher_is_better` · `lower_is_better` · `target_range` ·
  `informational`.

`ExecutiveKPITarget` — ҳадафи як KPI дар доираи ширкат, лоиҳа ё портфел.
Зинанизом: ҳадафи **лоиҳа** аз ҳадафи **ширкат** болотар аст
(`services_kpi.resolve_target`); ҳадафи бе лоиҳа пешфарзи тамоми ширкат аст.

`services_kpi.target_status` → `good` · `warning` · `critical` · `no_target`.
Ба KPI-и `informational` ҳадаф гузоштан **манъ** аст (422) — «чанд квартира
дар захира ҳаст» ҳадаф надорад, он ҳолат аст.

## 5. Саломатии лоиҳа — 6 ченаки мустақил

Ҳеҷ score-и black-box нест. Саломатӣ аз ШАШ ченаки мустақил ҷамъ мешавад; ҳар
ченак ҳолати ХУДРО, ҶАЗОи худро ва САБАБИ МОШИНИИ худро (`reason_key`) медиҳад.
Ҳар остона константаи номдори `services_health` аст — ҳеҷ рақами ҷодугарӣ дар
дохили `if`.

| Ченак | `warning` | `critical` |
|---|---|---|
| `schedule` | қафомонӣ ≥ **7** рӯзи корӣ ё инҳироф ≤ **−5.00** банд | қафомонӣ ≥ **30** рӯз ё инҳироф ≤ **−15.00** банд |
| `cost` | `VAC/буҷет` ≤ **−0.02** ё истифода ≥ **90%** | `VAC/буҷет` ≤ **−0.10** ё истифода ≥ **100%** |
| `quality` | ≥ **1** нуқси критикӣ, ё ≥ **5** мӯҳлатгузашта, ё pass rate ≤ **0.90** | ≥ **3** нуқси критикӣ, ё ≥ **15** мӯҳлатгузашта, ё pass rate ≤ **0.70** |
| `procurement` | ≥ **1** фармоиши мӯҳлатгузашта | ≥ **5** фармоиши мӯҳлатгузашта |
| `workforce` | ҳиссаи ҳозирӣ ≤ **0.70** | ҳиссаи ҳозирӣ ≤ **0.40** |
| `customer` | ҳиссаи қарзи мӯҳлатгузашта ≥ **0.10** | ҳиссаи қарз ≥ **0.30** |

Pass rate танҳо аз **5** санҷиши ҳалшуда ба боло ба ҳисоб меравад
(`QUALITY_PASS_RATE_MIN_SAMPLE`) — ду санҷиш «сифати лоиҳа» нест. Сурати
пешрафти аз **14** рӯз кӯҳнатар (`SCHEDULE_SNAPSHOT_STALE_DAYS`) ҷазо
намедиҳад, вале «сабз» ҳам намешавад: он `unknown` мегирад.

**Сиёсати ҷамъбандӣ:**

1. Агар ягон ченаки **ҲАТМӢ** (`CRITICAL_DIMENSIONS = {schedule, cost,
   quality}`) `critical` бошад → лоиҳа `critical`. Ҳеҷ ҷамъбасти хубе
   қафомонии 60-рӯзаро намепӯшонад.
2. Вагарна аз рӯи ҶАМЪИ ҷазо (`good/unknown`=0, `warning`=1, `critical`=3):
   `≥3` → `at_risk`, `≥1` → `watch`, вагарна `healthy`.

Таъминот, қувваи корӣ ва муштарӣ **ҷазо медиҳанд, вале ҳукм намекунанд** —
набудани як бригада муваққатӣ лоиҳаро вайрон намекунад, вале се моҳ қафомонӣ
мекунад.

**Ченаки бе маълумот** `unknown` мегирад ва ҶАЗО НАМЕДИҲАД — вагарна ҳамаи
лоиҳаҳои нав дар мизи корӣ сурх мешуданд ва ранг маънои худро гум мекард.

**Override (§138):** `ProjectHealthOverride` ҳолати ҳисобшударо ҲЕҶ ГОҲ
бознависӣ намекунад. Ҷавоб ҳар дуро дар бар мегирад — `status` (қарори дастӣ)
ва `system_status` (ҳисоб) — ва `system_status` ҳеҷ гоҳ пинҳон намешавад.
Override-и мӯҳлатгузашта (`expires_at < now`) ҳамчун набуда ҳисоб мешавад.

## 6. Портфел

`ProjectPortfolio` + `ProjectPortfolioMembership` — маҷмӯаи **буридашаванда**,
на дарахти якхела: як лоиҳа метавонад ҳамзамон дар «Манзилӣ» ва «Тиҷоратӣ»
бошад. Ҳолатҳо: `active` · `paused` · `completed` · `archived`.

`portfolio_project_ids(portfolio, scope_ids=...)` ҳамеша буриши
(портфел ∩ scope)-ро медиҳад; `scope_ids=()` → натиҷа ҳамеша `()`.

Илова кардани лоиҳаи ширкати дигар → `PORTFOLIO_MEMBERSHIP_INVALID` (422), на
404: дархосткунанда портфели ХУДРО таҳрир мекунад ва хатои ӯ дар вуруд аст.
Сатри нарм ҳазфшуда **эҳё** мешавад, на дубора сохта.

## 7. Хатарҳо

`exposure = probability × impact`, ҳарду `1..5` → матритсаи **5×5** (25 хона,
ҳамеша ҳар 25 бармегардад, ҳатто холӣ).

| `exposure` | Сатҳ |
|---|---|
| 1–4 | `low` |
| 5–9 | `medium` |
| 10–15 | `high` |
| 16–25 | `critical` |

**Матритсаи гузариш** (`transition_risk` — ЯГОНА роҳи ивази `status`):

```
identified → assessing → mitigating → monitoring → accepted → closed
     └──────────┴───────────┴────────────┴────────────┘ → cancelled
```

`closed` ва `cancelled` ниҳоӣ мебошанд. `accepted`, `closed`, `cancelled`
**САБАБ талаб мекунанд** — пас аз шаш моҳ ҳеҷ кас намедонад, чаро хатари
`critical` қабул шуд.

`assess_risk` ҳар се сатрро дар ЯК транзаксия менависад: `RiskAssessment`
(таърих) + `RiskReview` (кӣ чиро иваз кард) + сатри ҷорӣ. Хатари БАСТА
баҳогузорӣ қабул намекунад.

**Хатари худкор (§53/§54)** — чор қоидаи детерминистӣ бо остонаҳои номдор:

| Қоида | Остона | P×I |
|---|---|---|
| `schedule_delay` | қафомонӣ > 14 рӯз | 4×4 |
| `cost_overrun` | `VAC/буҷет` < −0.05 | 4×5 |
| `quality_critical_defects` | > 3 нуқси критикӣ | 3×5 |
| `procurement_overdue_orders` | > 3 фармоиши мӯҳлатгузашта | 3×4 |

`suggest_system_risks` **идемпотентӣ** аст: калиди `(project_id, rule_code)`
дар як пурсиш хонда мешавад ва `uq_executive_risk_system_rule` ду иҷрои
ҲАМЗАМОНро низ мебандад. Қарор ҳамеша аз ОДАМ аст — система хатарро
`identified` мемонад, on review/accept/close намекунад.

`visibility="restricted"` танҳо бо `executive.view_sensitive` дида мешавад.

## 8. Огоҳиҳо

**Реестри сафед — ҳеҷ `eval`.** Қоида ифодаи дилхоҳ қабул намекунад: он
`metric` · `operator` · `threshold` аст, ки дар он `metric` ТАНҲО коди
**19 метрикаи** `alert_metrics.ALERT_METRICS` шуда метавонад ва `operator`
яке аз `gt` · `gte` · `lt` · `lte` · `eq`.

`severity`: `info` · `warning` · `high` · `critical`.
`category`: 11 адад (`schedule`…`system`).

**Fingerprint ва дедупликатсия:** `fingerprint = f(company_id, project_id,
rule_code, source_key)`. Ҳамон шароит сатри дуюм намесозад, балки
`occurrence_count`-ро мебардорад ва `last_seen_at`-ро нав мекунад. Огоҳии
ДАСТӢ низ ҳамон қоидаро дорад.

**Ҳалли худкор:** агар шароит бартараф шавад ва қоида `auto_resolve` дошта
бошад → огоҳӣ `resolved`. Агар надошта бошад → `ready_for_review=True` (одам
худаш мебандад). `cooldown_hours` пас аз ҲАЛ кор мекунад: метрикаи марзӣ, ки
дар атрофи остона меларзад, ҳар соат огоҳии нав намесозад.

**Матритсаи гузариш:**

```
open → acknowledged → in_progress → resolved
  └──────────┴─────────────┴──────→ dismissed
```

`resolved` ва `dismissed` роҳи баргашт надоранд.

**Inbox** (`/api/v1/executive/inbox/`) огоҳиҳо, хатарҳои барраситалаб ва
**тасдиқҳои интизориро** аз доменҳои Phase 6–9 дар як рӯйхат ҷамъ мекунад —
CEO набояд ҳашт саҳифаро гардад.

Огоҳӣ **бе истиноди манбаъ манъ аст** (§132): `source_type`/`source_id`
ҳатмист, вагарна огоҳии «мурда» дар як ҳафта нодида гирифта мешавад. Дар
`detail` танҳо рақам ва код меравад — ҳеҷ PII.

## 9. Аналитика, тренд ва сурат

**8 бахши аналитикӣ** (`/dashboard/<section>/`): `sales`, `finance`,
`construction`, `procurement`, `warehouse`, `workforce`, `quality`,
`customers` — ҳар кадом иҷозати худро дорад.

**Тренд** — **12 ченак** дар `TREND_METRICS`. Ҳар ченак `row_field`-и сатри
`services_engine` аст, бинобар ин тренд ва мизи корӣ ҳеҷ гоҳ ду рақами
гуногун намедиҳанд.

**Чаро сурат (`ExecutiveSnapshot`):** таърихи «дирӯз чӣ буд» дар домен
нигоҳ дошта намешавад — буҷет таҳрир мешавад, нуқс баста мешавад, PO иваз
мешавад. Бе сурат графики тренд ҳар бор таърихи БОЗНАВИСШУДА нишон медод.
`capture_executive_snapshots` рӯзе як маротиба ЯК сатри ширкат + ЯК сатр ба
ҳар лоиҳа менависад.

Сатри рӯзи **ГУЗАШТА бознависӣ НАМЕШАВАД** — ҳисоботи бастаи моҳи гузашта
набояд аз иҷрои имрӯзаи вазифа тағйир ёбад. Сатри рӯзи ҶОРӢ навсозӣ мешавад.
Холигии рӯзи гумшуда пур кардан иҷозат аст, БОЗНАВИСӢ — не.

Ҷавоби тренд ҳамеша `source` дорад: `snapshot` (таърих ҳаст) ё `live`
(ҳанӯз сурат нест — як нуқтаи имрӯза). Ин ҚАСДАН ошкор аст, то UI
«графики холӣ»-ро аз «маълумот нест»-и воқеӣ фарқ кунад.

Сурат бо `system_query` ҳисоб мешавад — бе корбар ва бо ҲАМАИ иҷозатҳо:
вагарна корбари дорои `view_financial` фардо графики бе буҷет медид, зеро
вазифаро корбари бе он иҷозат ба кор андохта буд.

## 10. Ҳисоботҳо ва ҷустуҷӯ

**8 ҳисобот** (`executive-summary`, `portfolio-review`, `project-health`,
`sales-inventory`, `finance`, `construction`, `risk`, `customer-handover`) дар
ду формат: `csv` ва `xlsx`.

**Баррасии ҳафтагӣ** (`/review/`) — 9 бахш: `overview`, `portfolio_health`,
`financial`, `sales`, `delivery`, `quality`, `supply_chain`, `people`,
`risks_and_actions`.

**Ҷустуҷӯ** (`/search/`) — **9 навъ**: `project`, `customer`, `unit`,
`supplier`, `worker`, `contract`, `po`, `invoice`, `risk`. Ҳадди 5 сатр ба
ҳар навъ, 50 ҳамагӣ.

**Авторизатсия АВВАЛ.** Ҳар навъ иҷозати худро дорад ва ҳар навъи ба лоиҳа
баста бо `accessible_project_ids` БУРИДА мешавад — ПЕШ АЗ пурсиш, на баъд аз
он. **Ҳеҷ PII** дар натиҷа намебарояд: телефон, email ва суроға дар ҷавоби
ҷустуҷӯ вуҷуд надоранд.

## 11. Иҷозатҳо (14)

| Гурӯҳ | Кодҳо |
|---|---|
| Дарвоза | `executive.view` |
| Доира | `executive.view_company` (тамоми ширкат — аз ҳама хатарноктарин) |
| Хониши домен | `view_portfolio`, `view_sales`, `view_financial`, `view_operations`, `view_workforce`, `view_customers` |
| Махсус | `view_sensitive` (хатари `restricted`), `export` |
| Идора | `manage_targets`, `manage_portfolio`, `manage_risks`, `manage_alerts` |

Нақшҳо: `director`/`sales_director` — пурра (аз ҷумла `view_company`);
`project_manager` — `view`+`view_portfolio`+`view_operations`+`view_sales`+
`view_workforce`, **бе** `view_company` ва **бе** рақамҳои молиявӣ, яъне танҳо
лоиҳаҳои таъиноти худро мебинад; `accountant`/`cashier` — `view` +
`view_financial` + `export`, вале портфел ва хатарро идора намекунанд.

Ченаки бе иҷозат `unknown` мешавад ва ҷазо намедиҳад — вагарна саломатии
ҳамон лоиҳа ба ду корбар ду хел менамуд ва ин худаш ништи маълумот мешуд.

## 12. Кэш

`executive_cache_key(query, part)`; TTL пешфарз **60** сония
(`CONSTRUCTION_ANALYTICS_CACHE_TTL`).

Ба калид мераванд: `part`, `CACHE_VERSION`, `today`, `date_from`, `date_to`,
`project_ids` (ё `*`), `portfolio_id`, `project_id` ва **набори иҷозат**.
`company_id` алоҳида мемонад, боқӣ `sha256` мешавад.

**Чаро набори иҷозат дар калид аст:** ҷавоби муҳаррик аз рӯи иҷозат ФАРҚ
мекунад (майдонҳои молиявӣ маскировка мешаванд). Бе иҷозат дар калид, корбари
бе `view_financial` метавонист ҷавоби кэшшудаи роҳбарро бо тамоми буҷет гирад.

**Чаро `now` дар калид НЕСТ:** он дар ҳар дархост нав аст ва кэшро бемаъно
мекард. Ба ҷои он `today` меравад — марзи «мӯҳлат гузашт» рӯзона иваз мешавад.

## 13. Маълумоти намоишӣ

```
python manage.py seed_executive --demo
```

Вобастагӣ: `seed_foundation --demo` → `seed_property_inventory` →
`seed_sales_crm` → `seed_project_finance` → `seed_workforce` → `seed_portal`.

Фармон қабати идоракуниро месозад ва маълумоти домении PRJ-DEMO-ро **такрор
намекунад**. Барои он ки фарқи саломатӣ дида шавад, се лоиҳаи иловагӣ бо
маълумоти ҳадди ақали домен сохта мешавад:

| Лоиҳа | Ҳолат | Чаро |
|---|---|---|
| `PRJ-DEMO-A` «Боғи Шифо» | `healthy` | пешрафт **+2** банд аз нақша, буҷет 40% истифода, ҳеҷ нуқс, қистҳо саривақт |
| `PRJ-DEMO-B` «Маркази Сафед» | `at_risk` | қафомонии ~20 рӯз, инҳироф **−8** банд, буҷет **94%**, 1 PO-и мӯҳлатгузашта, 2 қисти мӯҳлатгузашта → ҷамъи ҷазо 4 |
| `PRJ-DEMO-C` «Шаҳраки Наврӯз» | `critical` | қафомонии ~70 рӯз, инҳироф **−28** банд, буҷет **130%**, **4** нуқси критикӣ, **5** PO-и мӯҳлатгузашта, бригадаи бе ҳозирӣ, 5 қисти мӯҳлатгузашта |

Инчунин сохта мешавад: **2 портфел** · **12 ҳадафи KPI** · **12 хатари дастӣ +
5 худкор** (аз ҷумла `critical` ва `restricted`, бо чора ва баррасӣ) ·
**8 қоидаи огоҳӣ** → **16 огоҳии воқеӣ аз `evaluate_rules` + 2 дастӣ**
(қисме `acknowledged`/`resolved`) · **3 saved view** · **61 рӯз × 5 сатр = 305
сурат** барои графики тренд.

Ҳисоби санҷиши scope (§159):

```
pm@demo.buildhub.local / DemoManager!2026   (нақши project_manager)
```

Ӯ `ConstructionRoleAssignment` танҳо ба `PRJ-DEMO-B` дорад — дар `/executive`
лоиҳаҳои A ва C-ро НАМЕБИНАД (§154).

Дар Windows пеш аз иҷро: `set PYTHONIOENCODING=utf-8`.

## 14. Маҳдудиятҳои маълум

1. **PDF нест.** Содирот `csv`/`xlsx` аст; барои чоп саҳифаи HTML истифода
   мешавад. Генератори PDF вобастагии нави сангин меовард.
2. **Ҳеҷ AI/ML-и пешгӯӣ нест.** Ҳама ҳисобҳо детерминистӣ ва шарҳдиҳанда
   мебошанд — ҳеҷ «пешгӯии анҷоми лоиҳа»-и модели омӯзонидашуда.
3. **BI-и берунӣ (Power BI/Metabase) васл нашудааст** — connector ва схемаи
   ситора берун аз доира мебошанд.
4. **Realtime дар UI-и executive нест.** Backend рӯйдод мефиристад
   (`apps/executive/events.py`), вале саҳифаҳо ба WebSocket обуна намешаванд —
   ҳамон маҳдудияти Phase 6/7/8.
5. **Scope-и лоиҳа ба `ConstructionRoleAssignment` баста аст.** Агар лоиҳа
   ягон нақши сохтмонӣ надошта бошад, мудир онро НАМЕБИНАД — ҳатто агар
   воқеан масъули он бошад.
6. **Баъзе блокҳо барои scope-и чандлоиҳа `available:false` медиҳанд**
   (`REASON_SCOPE_NOT_EXPRESSIBLE`): пурсише, ки филтри лоиҳаро ифода карда
   наметавонад, ҚАСДАН рад мешавад, на «тахминан» ҷавоб медиҳад.
7. **Арзиши анбор аз `average_cost` меояд** ва барои сатрҳои бе арзиш умуман
   ҳисоб намешавад — ҷамъи анбор аз ҳақиқат пасттар шуда метавонад.
8. **Сурат рӯзона аст.** Тренди дохилирӯзӣ вуҷуд надорад; ҳадди камтарини
   қадами график як рӯз аст.
