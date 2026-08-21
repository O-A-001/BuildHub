# Phase 11 — Платформаи SaaS: бақайдгирӣ, онбординг, обуна ва биллинг

**Apps:** `backend/apps/subscriptions` · `backend/apps/platform_admin` ·
`backend/apps/companies` (signup + онбординг) ·
**API:** `/api/v1/signup/**`, `/api/v1/onboarding/**`, `/api/v1/plans/**`,
`/api/v1/subscriptions/**`, `/api/v1/billing/**`, `/api/v1/usage/**`,
`/api/v1/platform/**` (**49 роҳ**) ·
**UI:** `/signup`, `/onboarding`, `/settings/billing/**`, `/settings/usage`
(dashboard) ва `super-admin` (**14 саҳифа**)

## 1. Чӣ ҳал мекунад

То Phase 10 BuildHub як ERP-и бисёр-tenant буд, ки tenant-и онро ДАСТӢ
(`seed_foundation`, `provision_company`) месохтанд. Phase 11 онро ба
**маҳсулоти худхизматӣ** табдил медиҳад: меҳмон худаш сабти ном мекунад, план
интихоб мекунад, trial мегирад, ҳудуд ва имкониятҳои план ба ӯ татбиқ
мешаванд, ҳисобнома мебарояд, пул сабт мешавад ва оператори платформа тамоми
инро аз панели ҶУДО мебинад.

```
меҳмон
  │  POST /api/v1/signup/            (ЯК транзаксия)
  ▼
User ─► provision_company ─► Company + Branch + Membership(owner) + Subscription
  │                                   │
  │                                   ├─► _align_subscription(plan)   → status=trial
  │                                   ├─► CompanyOnboarding(in_progress)
  │                                   └─► OTPChallenge(email_verification)
  ▼
/onboarding   8 қадам, ҳар кадом бо completion_check-и ВОҚЕӢ
  ▼
обуна ─────────────────────────────────────────────────────────────────┐
  │  services_entitlements  →  has_feature / require_capacity / consume_slot
  │        ▲                          ▲                                │
  │        │                          │                                │
  │  feature_registry (14)      limit_registry (6, бо resolver)        │
  ▼                                                                    │
tasks_billing (7 задача) → trial_ending → expired → invoice → past_due │
  │                                        → grace_period → suspended  │
  ▼                                                                    │
services_billing: BINV-2026-000001 → payment → amount_paid = Σ(succeeded)
  │                                                                    │
  ▼                                                                    ▼
/api/v1/platform/**  (занҷири ЮДОИ авторизатсия: узвият + 2FA + platform.*)
  dashboard · companies · suspend/reactivate · support-sessions · plans · billing
```

## 2. Ҳаҷм

> **Сутуни «Имрӯз» 19 августи 2026 ченкарда шуд.** Сутуни «Ҳангоми Phase 11»
> сабти таърихист ва тағйир дода намешавад; фарқ натиҷаи фазаҳои 12–18 аст,
> ки ҳамон домени SaaS-ро васеъ карданд.

| Ченак | Ҳангоми Phase 11 | Имрӯз (19.08.2026) |
|---|---|---|
| Моделҳо | **15** (`subscriptions` 11 · `platform_admin` 3 · `companies.CompanyOnboarding` 1) | **16** (`platform_admin` акнун 4 — `TaskFailure`-и Phase 17) |
| Мигратсияҳо | **5** (`subscriptions` 0001–0003, `platform_admin` 0001, `companies` 0004) | **10** дар ҳамон се апп (`subscriptions` 4 · `platform_admin` 2 · `companies` 4) |
| Роҳҳои API | **49** (`subscriptions` 19 · `platform_admin` 23 · signup 3 · onboarding 4) | **63** (`subscriptions` 21 · `platform_admin` 35 · signup 3 · onboarding 4) |
| Тестҳои backend | **299** дар **14** файл | **456** дар **20** файл (`tests/test_saas_*`, `tests/test_platform_*`) |
| Имкониятҳо (features) | **14** | **14** — бетағйир |
| Ҳудудҳо (limits) | **6** | **6** — бетағйир (`apps/subscriptions/limit_registry.py:62`) |
| Иҷозатҳои tenant | **6** | **6** — бетағйир |
| Иҷозатҳои платформа | **10** дар **3** нақш | **12** — `platform.operations_view`-и Phase 17 ва `platform.operations_manage` (ҷудоии хониш/навишт, `billing` онро надорад) илова шуданд (`apps/platform_admin/constants.py`) |
| Задачаҳои Celery | **7** (ҳамаашон дар beat) | **8** (ҳамаашон дар beat, `apps/subscriptions/tasks_billing.py`) |
| Кодҳои хато | **37** (25 SaaS + 12 платформа) | **41** дар блокҳои `# --- Phase 11* ---`-и `apps/common/api/errors.py`; бо иловаҳои баъдии ҳамон домен (Phase 17 provider, W2-C/W2-D) — **48** |
| Саҳифаҳои UI | **14** (signup 1 · onboarding 1 · settings 4 · super-admin 8) | **23** (signup 1 · onboarding 1 · settings 4 · super-admin **17**) |

## 3. Меъмории «REUSE, на дубликат»

Phase 11 қабати нав месозад, вале ҳеҷ пойдевори мавҷударо такрор намекунад.

| Чӣ лозим буд | Аз куҷо гирифта шуд (такрор НАШУД) |
|---|---|
| Модели план ва обуна | `subscriptions.Plan`/`Subscription`-и Phase 1 — **васеъ** шуданд (нарх, давра, trial, grace, `over_limit_*`), на аз нав сохта |
| Сохтани tenant | `companies.services.provision_company` — `signup` онро даъват мекунад ва ҳеҷ сатри provisioning-ро нусхабардорӣ намекунад |
| Хомӯш кардани муштарӣ | `Company.status = suspended` + дарвозаи мавҷудаи `apps/common/tenancy.py` — **ҳеҷ санҷиши нав** |
| Изолятсияи tenant | `TenantOwnedModel` + `for_company` — ҳамон қоида барои ҳар ҷадвали нав |
| Қулфи оптимистӣ | `VersionedModel.row_version` (Phase 4) — `change_plan` онро мегирад |
| Аудит | `apps/audit.services.record` — ҳеҷ журнали дуюм |
| Огоҳинома | `apps/notifications` + `permission_holder_ids`-и Phase 6 |
| Пул | `apps/common/utils/money.to_money` — `float` дар ҳеҷ ҷои биллинг нест |
| Даъвати корбар | `memberships.services.create_invitation`/`accept_invitation` |
| Рамзи тасдиқи email | `authentication.services.request_otp` (`purpose`-и нав, на ҷараёни нав) |
| 2FA-и платформа | `authentication.TOTPDevice` — панели платформа моделаки худро НАСОХТ |
| RBAC-и дохилӣ | `apps/permissions` — 4 коди нав илова шуд, реестр иваз нашуд |

**Он чи ҚАСДАН reuse НАШУД** ва чаро:

* `apps/finance` ва `apps/portal` ҳисобномаҳои ХУДРО доранд, вале
  `BillingInvoice` ҷадвали ҷудост — пули МО ба дафтари муҳосибии муштарӣ
  дохил намешавад (§10, ниг. §7 поён);
* `procurement.services_sequences.allocate_number` tenant-scoped аст —
  ҳисобномаи платформа рақами ГЛОБАЛӢ мехоҳад;
* `apps/permissions` реестри платформаро НАГИРИФТ — вагарна нақши дохилӣ
  метавонист иҷозати платформавӣ гирад (эскалатсияи имтиёз);
* `HasActiveCompany` барои `/platform/**` истифода НАШУД — super admin ҳеҷ
  ширкате надорад ва набояд дошта бошад.

## 4. Entitlement engine — реестрҳо дар КОД

**14 имконият** (`feature_registry.FEATURE_CODES`):
`crm` · `construction` · `procurement` · `warehouse` · `equipment` ·
`finance` · `workforce` · `executive` · `customer_portal` · `public_website` ·
`custom_domain` · `api_access` · `exports` · `advanced_analytics`.

### `advanced_analytics` — қарори v1

Барои v1 `advanced_analytics` имконияти **пулакӣ** аст: `starter` баста,
`professional`, `business` ва `enterprise` фаъол. Ин дар каталоги план
(`Plan.entitlements`) нигоҳ дошта мешавад, на дар код ва на дар UI.

Дарвоза синф аст, на декоратор — `permissions_saas.RequiresAdvancedAnalytics`.
Сабаб: декоратор ба методи мушаххас часпида мешавад ва зерсинфе, ки `get`-ро
бознависӣ мекунад, онро ХОМӮШОНА гум мекунад; синф бо `permission_classes`
мерос мегирад. Он ба ҳафт пойгоҳи analytics васл шудааст (crm, construction,
warehouse, procurement, finance, workforce, equipment).

`tests/test_advanced_analytics_entitlement.py` гейти СИНФӢ аст: он
`get_resolver()`-ро мегардад ва ҲАР роҳеро, ки `analytics` дорад, талаб
мекунад, ки дарвоза дошта бошад. Роҳи нави analytics бе дарвоза тестро сурх
мекунад. Ягона истисно `/api/v1/platform/analytics/` аст (super admin ширкат
надорад), ва он дар `EXEMPT_ANALYTICS_ROUTES` ошкоро номбар шудааст, бо
санҷиши кӯҳнашавӣ.

Ченкунии зинда дар як ҳисоб, ҳамон ҳафт роҳ, танҳо план иваз шуд:

```
starter        7/7 → 403 feature_not_available
professional   7/7 → 200
```

UI ҳеҷ рамзи планро сахт наменависад — `packages/types` танҳо номи
имконият дорад ва `packages/i18n` тарҷумаи онро; худи қарор аз
`entitlement_snapshot` меояд.

**6 ҳудуд** (`limit_registry.LIMIT_CODES`), ҳар кадом бо `resolver`:

| Калид | Воҳид | Манбаи ҳақиқат |
|---|---|---|
| `users` | count | `Membership` (ФАҚАТ `member_type=staff`) |
| `projects` | count | `Project` бе `archived` |
| `units` | count | `Unit` бе `archived` |
| `storage_bytes` | bytes | `Σ FileObject.size` (`ready`/`uploaded`) |
| `api_requests_month` | count | `CompanyUsage` (`counter_backed=True`) |
| `custom_domains` | count | `CompanyDomain(custom)` бе `disabled` |

**API-и марказӣ** (`services_entitlements`) — ягона дари ҳар савол:

```
has_feature / require_feature          — имконият (ҳаст/нест)
get_limit / get_usage                  — рақам ва истифодаи ҷорӣ
can_consume                            — санҷиши МУЛОИМ (UI)
require_capacity / consume_slot        — санҷиши САХТ (роҳи навиштан)
entitlement_snapshot                   — ҳамааш якҷоя барои UI
```

**Чаро `if plan_code == "professional"` МАНЪ аст.** Муқоисаи мустақим
мантиқи нархномаро ба даҳҳо файл пош медиҳад: плани нав илова кардан ба
`grep -r "professional"`-и тамоми repo табдил меёбад ва ҳар ҷои фаромӯшшуда ё
имконияти ройгон, ё дарвозаи нодуруст пӯшида медиҳад. Бо реестр плани нав як
сатри JSON аст.

**Фарқи `None` ва `0`:** `None` = БЕМАҲДУДИЯТ (`enterprise`), `0` = тамоман
манъ (`custom_domains` дар планҳои поёнӣ). Омехта кардани онҳо ё ҳамаро
мебаст, ё ҳамаро мекушод.

**Fail-closed:** ширкати бе обуна ҳеҷ имконият ва ҳеҷ ҷой намегирад.

## 5. Ҳудудҳо ва race-safety

Ду сатҳи санҷиш, қасдан ҷудо:

| Функсия | Қулф | Барои чӣ |
|---|---|---|
| `can_consume` | нест | UI («тугмаро хомӯш кун») |
| `require_capacity` | нест | роҳҳои хондан/тайёрӣ |
| `consume_slot` | `select_for_update` | роҳи ВОҚЕИИ навиштан |

Тартиби `consume_slot` шарти дурустист:

1. сатри обунаро ҚУЛФ мекунад (`.order_by()`-и холӣ — эҳтиёти PostgreSQL);
2. **ТАНҲО ПАС аз он** resolver-ро иҷро мекунад;
3. агар ҷой набошад → `plan_limit_reached` (409) ва транзаксия бекор;
4. counter-и намоишро нав мекунад.

Тартиби баръакс (шумориш → қулф) ду дархости ҳамзамонро ҳарду мегузаронд.

`details`-и ЯГОНА барои ҳамаи ҳудудҳо — қарордоди UI:

```json
{"resource": "projects", "current": 3, "limit": 3, "upgrade_required": true}
```

**`CompanyUsage` кэш аст, на манбаи ҳақиқат.** Ҳақиқат дар ҷадвалҳои домен
аст; counter метавонад аз он дур шавад (мигратсия, ҳазфи берун аз сервис,
задачаи афтода) ва як counter-и пастшуда маънои «фурӯхтани ҷои нест»-ро
дорад. Истиснои ошкор `api_requests_month` аст — он ҳодисаи HTTP аст ва дар
ҳеҷ ҷадвали домен ҳақиқат надорад.

## 6. Ҳаёти обуна

**7 ҳолат:** `trial` · `active` · `past_due` · `grace_period` · `suspended` ·
`cancelled` · `expired`.

**Матритсаи гузариш** (`ALLOWED_TRANSITIONS` — ЯГОНА роҳи навиштани `status`):

| Аз | Ба |
|---|---|
| `trial` | `active`, `past_due`, `expired`, `cancelled` |
| `active` | `past_due`, `cancelled`, `expired`, `suspended` |
| `past_due` | `active`, `grace_period`, `suspended`, `cancelled`, `expired` |
| `grace_period` | `active`, `suspended`, `expired`, `cancelled` |
| `suspended` | `active`, `cancelled`, `expired` |
| `cancelled` | `active` |
| `expired` | `active` |

```
trial ──► active ──► past_due ──► grace_period ──► suspended
  │         │                          │              │
  │         └──────────► cancelled ◄───┴──────────────┘
  └──► expired ──────────► active (реактиватсия)
```

`LIVE_STATUSES = (trial, active, grace_period)` — маҳз онҳо дастрасии кориро
медиҳанд. `grace_period` қасдан ҳамин ҷост: маънои он маҳз «корбар ҳанӯз кор
мекунад» мебошад, вале `grace_until` шумурда мешавад (пешфарз **7** рӯз).

`expired` ≠ `cancelled`: якум натиҷаи СОАТ, дуюм қарори КОРБАР — ҳисоботи
churn ҳарду-ро ҷудо мехонад.

`cancel_at_period_end` ва `status=cancelled` **ду чизи гуногунанд**: аввалӣ
парчам аст ва обуна ҲОЗИР кор мекунад.

**Downgrade бо дарвоза (§12).** Маълумот ҲЕҶ ГОҲ нест намешавад. Се роҳ:

1. ҳазфи худкор — **манъ**;
2. рад — `downgrade_usage_exceeded` (409) бо `details.over_limits`
   (рафтори ПЕШФАРЗ);
3. иҷозати ошкор — `?force=true` бо `subscription.change`: план иваз
   мешавад, ҳамаи маълумот мемонад, обуна `over_limit_since`/
   `over_limit_resources` мегирад. Ҳеҷ манъи нав лозим НЕСТ — `consume_slot`
   аллакай `current + 1 > limit`-ро мебинад.

Роҳи сеюм маҳз барои он ҳаст, ки роҳи дуюм танҳо метавонад муштарии
камбудпулро дар плани гарон дар дом нигоҳ дорад.

**Пропоратсия НЕСТ** ва ин дар ҷавоби preview ошкоро эълон мешавад
(`"proration": "none"`, `"effective": "immediate"`): entitlement фавран иваз
мешавад, пул аз давраи ОЯНДА гирифта мешавад.

**Се қабати идемпотентӣ дар `change_plan`:** `Idempotency-Key` (шабака) →
`select_for_update` (навбат) → `expected_version` (`saas_stale_version`, 409).

## 7. Биллинг

**§10: се ҷараёни пули комилан ҷудо.**

| Ҷараён | Апп | Пули кӣ |
|---|---|---|
| пудратчӣ ↔ таъминотчӣ | `apps/finance` | муштарӣ |
| ширкат ↔ харидори квартира | `apps/portal` | муштарӣ |
| **BuildHub ↔ ширкат** | `apps/subscriptions` | **МО** |

Омехтани онҳо чор чизро якбора мешикаст: ҳисобномаи мо ба ҳисоботи молиявии
муштарӣ дохил мешуд; рақамгузорӣ tenant-scoped мешуд; ҳар қоидаи нави
муҳосибии муштарӣ ба ҳуҷҷати мо мерасид; ҳазфи tenant ҳуҷҷати даромади моро
мебурд.

**Рақами ГЛОБАЛӢ:** `BINV-2026-000001` (`BillingSequence` бе `company`, бо
`select_for_update`, плюс `unique=True` дар сатҳи база). Сӯрохи рақамӣ
безарар аст, такрор — не.

**`amount_due` майдон НЕСТ** — `total - amount_paid` ҳамеша ҳисоб мешавад.
**`amount_paid` ҲЕҶ ГОҲ `+=` нест** — ҳамеша `Sum` аз пардохтҳои `succeeded`
(`recalculate_invoice_paid` зери қулф). `+=` ҳангоми retry-и webhook маблағро
дучанд мекард.

**6 ҳолати ҳисобнома:** `draft` · `open` · `paid` · `past_due` · `void` ·
`refunded`. `open` ≠ `past_due` (мӯҳлат ҳанӯз нагузаштааст); `void` ≠
`refunded` (пул наомада буд ↔ пул баргардонида шуд).

**4 ҳолати пардохт:** `pending` · `succeeded` · `failed` · `refunded`.

**Provider abstraction.** `BillingProvider` як `Protocol` аст; ягона татбиқ
`ManualProvider` мебошад ва он ошкоро `is_demo = True` дорад — ин парчам дар
ҶАВОБИ API низ намоён аст. Provider-и «истеҳсолии» қалбакӣ ҚАСДАН сохта
нашуд: он рӯзе ба prod мебаромад ва ҳисобномаҳоро бе пули воқеӣ «пардохтшуда»
эълон мекард.

**Webhook — replay protection дар САТҲИ БАЗА:**

1. имзо (`HMAC-SHA256`, `compare_digest`, fail-closed) → нодуруст: ҳодиса бо
   `signature_verified=False` САБТ мешавад ва 400 бармегардад;
2. сатри `BillingWebhookEvent` **ПЕШ аз коркард** сохта мешавад —
   `uq_billing_webhook_external` такрорро ба ҷавоби 200-и идемпотентӣ табдил
   медиҳад;
3. пардохт бо `uq_billing_payment_external` қабати дуюми ҳимоя мегирад.

`scrub_payload` калидҳои `signature`/`secret`/`token`/… -ро аз журнал
мебарорад: журнали доимӣ набояд ба анбори секрет табдил ёбад.

**Ҳисобнома барои чоп HTML аст** (`@media print`) — ҳамон қарори Phase 9.

## 8. Панели платформа

**Занҷири ҶУДОИ авторизатсия.** `HasActiveCompany` истифода НАШУД: он
контексти ширкатро талаб мекунад, дар ҳоле ки super admin ҳеҷ ширкате
надорад. Мерос гирифтан аз он ду роҳи бад мемонд — ба super admin узвияти
сохта додан, ё дар дарвозаи ~300 endpoint-и дохилӣ истисно кушодан.

`IsPlatformStaff` → `HasPlatformPermission` → `ReadOnlyPlatformPermission`:

| Шарт | Хато |
|---|---|
| аутентификатсия | `authentication_required` (401) |
| узвияти ЗИНДАи платформа | **`not_found` (404, НЕ 403)** |
| 2FA-и тасдиқшуда | `platform_mfa_required` (403) |
| коди эълоншуда набошад | `permission_denied` (fail-CLOSED) |
| `platform.access` набошад | `platform_access_denied` |

**Чаро 404, на 403.** Мавҷудияти `/api/v1/platform/**` набояд ба корбари
оддӣ маълум шавад: 403 ба скрипт мегӯяд «ин ҷо чизе ҳаст, давом деҳ».

**Чаро 2FA ҳатмист.** Панел ба ҳамаи муштариён дастрасӣ дорад; парол барои он
кофӣ нест. Талабот МАҲЗ ба `/platform/**` дахл дорад ва login-и муқаррариро
намешиканад.

**MRR/ARR — таърифи дақиқ:**

```
subscription_monthly_amount = annual_price / 12   (агар billing_period=annual)
                            = monthly_price       (вагарна)
MRR = Σ subscription_monthly_amount  бо status ∈ {active, grace_period}
ARR = MRR × 12                       (ҲАМЕША аз MRR, на аз нархи солона)
```

`trial` ба MRR ДОХИЛ НЕСТ — trial даромад нест ва рақамро дар ҳафтаи аввали
ҳар кампания сунъӣ дучанд мекард. `past_due` низ не («пул наомад» ҳолати
воқеии нагирифтани маблағ аст), вале `grace_period` ҳаст (шартнома амал
мекунад). Гирдкунӣ ба сатҳи ҲАР обуна, на ба ҷамъи охирин.

Ҳар queryset дар `services_dashboard` ошкоро `all_objects` менависад — ин
ягона апп аст, ки ҚАСДАН cross-tenant кор мекунад ва ин истисно бояд дар
review намоён бошад. `.alive()` ҳамеша ҳаст.

## 9. Боздоштани ширкат (§18)

**Дарвозаи ЯГОНА.** `apps/common/tenancy.py` аллакай дар ҳар дархост
`if not company.is_active: raise CompanyInactive()` мегӯяд, ва
`Company.is_active` маънои `status == active`-ро дорад. Барои хомӯш кардани
ширкат ҳеҷ санҷиши нав лозим НЕСТ — кофист, ки `status` ба `suspended` равад
ва тамоми `/api/v1/**` худ ба худ пӯшида шавад. Ҳар қулфи дуюм ду манбаи
ҳақиқат месохт.

**Маълумот ҲАРГИЗ ҳазф намешавад:** ҳеҷ сатр, ҳеҷ файл, ҳатто ҳеҷ
`UserSession` бекор карда намешавад — муштарӣ пас аз пардохт бояд ҳамон лаҳза
ҳамон маълумотро бинад.

`CompanySuspension` ҷадвали **append-only**-и таърих аст (на як майдони
`suspended_at`): саволи воқеӣ «чанд бор ва барои чӣ?» мебошад. Сабаб дар
сатҳи БАЗА ҳатмист (`CheckConstraint`), аудит `severity="critical"` мегирад,
ҳолати пешина дар `metadata` мемонад.

## 10. Сессияи дастгирӣ (impersonation, §19)

Токен `user_id`-и ҲАДАФРО мебарад ва `act_sub` super admin-и воқеиро — вагарна
садҳо `request.user`-и мавҷуда бояд аз нав навишта мешуданд ва як ҷои
фаромӯшшуда маълумоти super admin-ро дар ҳисоби муштарӣ нишон медод.

| Қоида | Қимат |
|---|---|
| `read_only` | **пешфарз `True`** — сессияи навиштанӣ ошкоро талаб карда мешавад ва `platform.impersonate_write` мехоҳад |
| TTL | пешфарз **30** дақиқа, ҳадди боло **60** |
| сабаб | **ҲАТМӢ** (`CheckConstraint` дар база) |
| аудит | `severity="critical"`, ҳар амали дарунӣ `source="impersonation"` + `metadata.acting_user_id` |

**Ҳатто дар сессияи навиштанӣ манъ аст:** `/auth/password`, `/auth/2fa`,
`/auth/totp`, `/auth/sessions`, `/auth/logout-all`, `transfer-owner`,
`/subscriptions/`, `/billing/`, `/payments/`, `/security/` — ҳар чизе, ки
дастрасии ДОИМӢ медиҳад ё ПУЛ ҳаракат мекунонад. Хондан манъ НЕСТ.

Токени impersonation ба худи `/platform/**` роҳ надорад — вагарна занҷири
«ман худам ба худам ҳуқуқ додам» пайдо мешуд.

## 11. Вақти МАҲАЛЛИИ ширкат (§33)

`timezone.localdate()` ба саволи «имрӯз кадом рӯз аст?» бо минтақаи
ГЛОБАЛИИ сервер ҷавоб медиҳад. Дар SaaS ин ҷавоб ғалат аст: ширкати
`Pacific/Auckland` ва ширкати `America/Los_Angeles` 21 соат фарқ доранд.
Задачаи «trial-ҳои имрӯз тамомшударо пӯш» бо вақти сервер обунаи ширкати
амрикоиро ЯК РӮЗ ПЕШ аз мӯҳлат мебаст — яъне муштарӣ пули пардохтаашро
намегирифт.

Аз ин рӯ ҳар ҷои `apps/subscriptions`, ки «рӯз» ҳисоб мекунад, аз
`company_time.company_localdate(company)` ва `company_day_bounds(company, day)`
мегузарад; `timezone.localdate()`-и хом дар `tasks_billing` МАНЪ аст.
Минтақаи нодуруст хато НАМЕПАРТОЯД (fallback ба `settings.TIME_ZONE`) — як
сатри вайрон набояд коркарди ҳамаи ширкатҳои дигарро бандад.

**7 задачаи даврӣ** маҳз ба ҳамин такя мекунанд: `expire_trials`,
`notify_trials_ending`, `generate_recurring_invoices`, `notify_invoices_due`,
`process_past_due`, `capture_usage_snapshots`, `reconcile_storage_usage`.

## 12. Иҷозатҳо

**Tenant (6)** — `apps/permissions/constants.py`:

| Код | Хатар | Кӣ мегирад |
|---|---|---|
| `subscription.view` | low | `_MANAGER` (director, sales_director, …) |
| `subscription.manage` | high | `owner` (`*`) |
| `subscription.change` | high | **ТАНҲО `owner`** — дар ҳеҷ шаблони нақш нест |
| `billing.view` | low | `_BILLING_VIEW` (accountant, cashier, …) |
| `billing.manage` | high | `_BILLING_MANAGE` |
| `usage.view` | low | `_BILLING_VIEW` |

**Платформа (10 код, 3 нақш)** — `apps/platform_admin/constants.py`:

| Нақш | Кодҳо |
|---|---|
| `super_admin` | ҳамаи **10** |
| `support` | `access`, `company_view`, `impersonate`, `audit_view`, `usage_view` (**5**) |
| `billing` | `access`, `company_view`, `billing_manage`, `plan_manage`, `usage_view` (**5**) |

Кодҳо: `platform.access` · `company_view` · `company_manage` ·
`company_suspend` · `impersonate` · `impersonate_write` · `billing_manage` ·
`plan_manage` · `audit_view` · `usage_view`.

`support` ҳақи `company_suspend` НАДОРАД (боздоштан амали ТИҶОРАТист);
`billing` ҳақи `impersonate` НАДОРАД (кори молиявӣ вуруд ба ҳисобро талаб
намекунад). Реестр СОБИТ дар код аст — ҳеҷ роҳи «илова кардани иҷозат аз UI».

## 13. Маълумоти намоишӣ

```
python manage.py seed_saas_demo --demo
```

Вобастагӣ: **ҳеҷ**. Агар каталоги план набошад, фармон худаш `seed_plans`-ро
даъват мекунад. Дар Windows пеш аз иҷро: `set PYTHONIOENCODING=utf-8`.

| Ширкат | План | Обуна | Чаро маҳз ҳамин |
|---|---|---|---|
| `saas-demo-a` | `professional` | `active` | истифодаи муқаррарӣ: ҳисобномаи пардохтшуда + кушода + бекоршуда, онбординг **баста** |
| `saas-demo-b` | `trial` | `trial` | дақиқан **3 рӯз** мондааст — баннер, `notify_trials_ending`, саҳифаи интихоби план |
| `saas-demo-c` | `starter` | `active` | ҳудуди лоиҳа **3/3 ПУР** — сохтани лоиҳаи нав ВОҚЕАН **409** медиҳад |
| `saas-demo-d` | `professional` | `past_due` | ҳисобномаи мӯҳлатгузашта + пардохти **ноком** |
| `saas-demo-e` | `starter` | `suspended` | боздошта аз панели платформа бо сабаб (`suspend_company`) |

Ҳар ширкат: соҳиб + 1–2 ҳамкори тавассути **даъватномаи воқеӣ**,
`BillingProfile`, 1–3 ҳисобнома, пардохтҳо, `CompanyUsage` + суратҳои рӯзонаи
`UsageSnapshot` (то графики `/settings/usage` холӣ набошад).

Ҳисобҳо (**танҳо dev/QA**):

```
owner-a@demo.buildhub.local … owner-e@demo.buildhub.local  / DemoSaas!2026
platform@demo.buildhub.local   (super_admin)  \
support@demo.buildhub.local    (support)       >  / DemoPlatform!2026
billing@demo.buildhub.local    (billing)      /
```

`IsPlatformStaff` дастгоҳи TOTP-и ТАСДИҚШУДАро талаб мекунад, бинобар ин сид
сирри **собит** мегузорад ва **коди ҷории 2FA-ро дар вуруди фармон чоп
мекунад**. Ин ошкоро хатари амниятист ва фармон онро дар ҳамон вуруд эълон
мекунад: дар муҳити муштарак ё истеҳсолӣ `seed_saas_demo` **иҷро нашавад**.

Фармон дар як транзаксия ва **идемпотентӣ** аст: маркер `saas-demo-a`; иҷрои
дуюм «гузашт» мегӯяд ва ҳеҷ чиз наменависад. Ҳама чиз аз сервисҳои ВОҚЕӢ
мегузарад (`signup`, `provision_company`, `start_trial`, `activate`,
`mark_past_due`, `suspend`, `create_invoice`, `record_payment`,
`consume_slot`, `capture_usage_snapshot`, `create_invitation`,
`grant_membership`, `suspend_company`, `complete_step`/`finish`).

## 14. Маҳдудиятҳои маълум

> **САБТИ ТАЪРИХӢ (ҳолати рӯзи Phase 11).** Он бандҳое, ки баъдтар баста
> шуданд, бо `→ **ПӮШИДА ШУД**` ва далели `файл:сатр` қайд шудаанд
> (санҷиши 19 августи 2026). Матни аслӣ хат зада шуд, вале нест нашуд.

1. **PDF нест.** Ҳисобнома HTML-и барои чоп аст (`@media print`); браузер
   онро ба PDF табдил медиҳад. Генератори сервер вобастагии сангин ва
   шрифтҳои кириллиро меовард.
2. ~~**Provider-и воқеии пардохт нест.** Ягона татбиқ `ManualProvider` бо
   `is_demo = True` мебошад ва он дар ҷавоби API низ намоён аст;
   `create_checkout` ҳеҷ `checkout_url` намедиҳад, балки дастури боҷи бонкӣ
   бармегардонад. `cancel_subscription`/`change_plan` `no-op`-анд.~~
   → **ПӮШИДА ШУД дар Phase 17:**
   `backend/apps/subscriptions/billing_stripe.py:95` `class StripeProvider`,
   `is_demo = False` (сатри 105) — Stripe Checkout-и мизбонӣ бо санҷиши
   имзои webhook ва роҳи баргардонидани пул. Провайдер танҳо бо калиди
   танзимшуда дар реестр пайдо мешавад; `ManualProvider` захиравӣ мемонад.
3. **CSP-и nginx шлюзи берунаро МЕБАНДАД.** `infrastructure/nginx/nginx.conf`
   `connect-src 'self'` ва `Permissions-Policy: … payment=()` мегузорад —
   барои Stripe/Paddle ҳарду бояд ошкоро тағйир ёбанд.
4. ~~**Калидҳои API сохта нашудаанд.** Ҳеҷ модели `ApiKey`, ҳеҷ роҳи
   `/api-keys/` ва ҳеҷ аутентификатсияи бо калид вуҷуд надорад —
   `services_api_access` танҳо ДАРВОЗАИ тайёр аст (§25).~~
   → **ПӮШИДА ШУД дар Phase 12:** `apps/integrations/models_api_key.py:57`
   `class ApiKey`, роҳ `router.register("api-keys", ApiKeyViewSet, …)`
   (`apps/integrations/urls.py:21`) ва аутентификатсияи `ApiKeyAuthentication`.
   Ниг. [PHASE_12_INTEGRATIONS_TJ.md](./PHASE_12_INTEGRATIONS_TJ.md).
5. ~~**`RequiresFeature` ба view-ҳои модулҳои мавҷуда ВАСЛ НАШУДААСТ.** Синф ва
   декоратор навишта ва тест шудаанд, вале гузоштани дарвоза дар ҳамон мавҷ
   API-и муштариёни мавҷударо мебаст. Ҳамин тавр `consume_slot`/
   `require_capacity` низ ҳанӯз дар роҳи сохтани лоиҳа/квартира даъват
   намешаванд — дарвозаи ҳад ҳоло дар қабати сервис ҳаст, на дар view.~~
   → **ПӮШИДА ШУД.** `permission_classes = [HasPermission, RequiresFeature]`
   дар **160** ҷои `backend/apps/**/views*.py`
   (`construction/views_analytics.py:142,291` · `construction/views_daily.py:77` ·
   `construction/views_defect.py:149` · `crm/views_analytics.py:53` ва ғ.).
   `consume_slot` акнун маҳз дар роҳи НАВИШТАН аст:
   `projects/views.py:101` · `properties/views.py:725` ·
   `properties/bulk.py:107` · `properties/import_units.py:261` ·
   `memberships/services.py:213`.
6. ~~**Саҳифаҳои платформа барои план, обуна ва ҳисобнома ҳанӯз нестанд.**
   Endpoint-ҳо ҳастанд (`/platform/plans/**`, `/platform/subscriptions/`,
   `/platform/invoices/`, `/platform/payments/`, `/platform/billing/summary/`),
   вале дар `super-admin` танҳо 8 саҳифа сохта шудааст: dashboard,
   companies, company detail, members, support-sessions, audit, login, root.~~
   → **ПӮШИДА ШУД.** `frontend/apps/super-admin/app/` акнун **17 саҳифа**
   дорад; ба ҳашти аслӣ иловаҳои зерин омаданд: `(platform)/plans/page.tsx`,
   `plans/new/page.tsx`, `plans/[planId]/page.tsx`, `subscriptions/page.tsx`,
   `invoices/page.tsx`, `payments/page.tsx`, `usage/page.tsx`,
   `analytics/page.tsx`, `operations/page.tsx`.
7. **Пропоратсия (proration) нест.** Ивази план entitlement-ро фавран
   медиҳад, вале пул аз давраи ОЯНДА гирифта мешавад; credit note вуҷуд
   надорад. Ҷавоби preview инро ошкоро мегӯяд (`"proration": "none"`).
8. **Валютаи ягона дар амал.** `SUPPORTED_CURRENCIES` санҷида мешавад, вале
   ҳеҷ табдили курс ва ҳеҷ snapshot-и курс нест — ҳамон маҳдудияти Phase 7.
9. **`BlocksImpersonatedWrites` ба `DEFAULT_PERMISSION_CLASSES` илова
   нашудааст** (он файл соҳиби дигар дошт). Ҳимоя ҳоло аз қабати
   аутентификатсия меояд (`authn_hooks.verify_support_session`), синф қабати
   дуюми ошкор мемонад.
10. ~~**Scope-и throttle-и платформа дар `settings` нест.** Чор scope эълон
    шудаанд (`platform_read`/`write`/`suspend`/`impersonate`), вале то
    илова шудани онҳо ба `DEFAULT_THROTTLE_RATES` rate-и эҳтиётии
    fail-closed кор мекунад.~~
    → **ПӮШИДА ШУД.** Ҳар чор дар
    `backend/config/settings/base.py:1257-1260`: `platform_read` 120/min,
    `platform_write` 30/min, `platform_suspend` 10/min,
    `platform_impersonate` 5/min (ҳама аз `env`, бо ҳамин пешфарзҳо).
    Банди 9 (`BlocksImpersonatedWrites`) ҲАНӮЗ кушода аст.
11. **Мактуб ва SMS-и воқеӣ нест** (console/Mailpit) — ҳамон маҳдудияти
    Phase 9.
12. **Суратҳои истифода рӯзонаанд** ва resolver-ҳо таърихро намедонанд:
    сурати рӯзи гузашта ҳолати ЛАҲЗАИ гирифтани онро нигоҳ медорад, на
    таърихи барқароршударо. Дар сид ин маънои онро дорад, ки танҳо
    `api_requests_month` дар график воқеан меафзояд.
13. ~~**Ҳазфи ҳисоби ширкат (account deletion / GDPR export) нест.**
    Боздоштан ҳаст, ҳазфи бебозгашт ва содироти маълумоти шахсӣ — не.~~
    → **ПӮШИДА ШУД дар Phase 17:** барномаи `backend/apps/compliance/` —
    `services_export.py`, `services_deletion.py`, `registry_export.py`,
    `registry_anonymize.py`, `tasks.py`; роҳҳо дар `apps/compliance/urls.py`
    (васл: `apps/common/api/urls_v1.py:76`); иҷозатҳо
    `compliance.export_company`/`export_user`/`request_deletion`
    (`apps/permissions/constants.py:1207-1222`); ду вазифаи beat дар
    `config/settings/base.py:779-793`.
    Ниг. [PHASE_17_PLATFORM_OPERATIONS_TJ.md](./PHASE_17_PLATFORM_OPERATIONS_TJ.md).
