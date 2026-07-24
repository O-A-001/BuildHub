# CRM — Lead Management (домени CRM/Воронка)

> Домени CRM қисми **BuildHub Core (Phase 1 / MVP)** аст. Ин ҳуҷҷат танҳо марҳилаи
> **пеш аз Client/Customer** (яъне идоракунии **Lead** ва воронкаи фурӯш)-ро тавсиф мекунад.
> Табдили Lead → Client дар [`./clients.md`](./clients.md), Booking/Contract/Sale дар
> [`./bookings.md`](./bookings.md) ва [`./contracts.md`](./contracts.md) сабт мешаванд.
>
> Истилоҳот — сарчашмаи ягона: [`../GLOSSARY.md`](../GLOSSARY.md).
> **Lead ≠ Client ≠ Customer** (фарқ ҳатмист, ниг. §Definitions).

---

## 1. Purpose (Ҳадаф)

Домени CRM **воронкаи фурӯш**-ро (sales pipeline) барои ҳар як **Company (ширкат)**
идора мекунад: аз лаҳзаи пайдо шудани як **контакти потенсиалӣ (Lead)** то лаҳзае
ки ӯ ба **Client** табдил меёбад ё **гум мешавад (Lost)**.

Вазифаҳои асосӣ:

- Сабт ва нигоҳдории Lead-ҳо аз ҳама каналҳо (сайт, зангҳо, Excel import, реклама).
- Роҳбарии Lead дар марҳилаҳои воронка (**New → … → Won/Lost**).
- Тақсими Lead ба менеҷерон (assignment — авто/дастӣ).
- Пешгирӣ ва ҳалли такрор (duplicate detection & merge).
- Назорати саривақтии кор бо Lead (**SLA / follow-up**, overdue).
- Баҳодиҳии сифати Lead (lead scoring).
- Аналитикаи манбаъ (source analytics) барои ROI-и маркетинг.
- Идоракунии **розигии маълумот (consent)** мутобиқи талаботи ҳифзи маълумот.

Активиятҳо (зангҳо, вохӯриҳо, вазифаҳо) дар домени ҷудогона тасвир мешаванд:
[`./activities.md`](./crm.md). Ин ҷо танҳо интерфейси байниҳамдигарӣ (SLA,
last_activity_at) зикр мешавад.

---

## 2. Scope (Доира)

### Дар доира (In scope, MVP)
- Entity: `Lead`, `LeadPipeline`, `LeadStage`, `LeadStatusHistory`, `LostReason`,
  `LeadSource`, `LeadScoreRule`, `LeadAssignmentRule`, `LeadDuplicateLink`,
  `LeadConsent`.
- Pipeline stages ва гузаришҳо (transitions).
- Assignment (round-robin, load-based, manual, reassignment).
- Duplicate detection (phone/email/normalized) ва merge.
- SLA/overdue follow-up ва escalation.
- Lead scoring (rule-based, деривативи каталкулятсияшаванда).
- Source analytics (aggregation барои [`../02-product/reports-catalog.md`](../02-product/reports-catalog.md)).
- Consent capture (marketing/processing).

### Берун аз доира (Out of scope)
- **AI lead scoring / predictive** — future, ниг. [`../13-future/`](../13-future/).
- Client/Customer lifecycle → [`./clients.md`](./clients.md).
- Booking, Discount approval, Contract, Payment → домени фурӯш/молия.
- Email/SMS кампанияҳои маркетингӣ (bulk outbound campaign engine) — future.
- Интеграцияи мустақим бо реклама (Meta/Google Ads API) — future; MVP танҳо
  UTM/manual source.

---

## 3. Actors (Иштироккунандагон)

Нақшҳо ва salоҳиятҳо — сарчашмаи ягона: [`../02-product/user-roles.md`](../02-product/user-roles.md).
Ин ҷо танҳо муносибати онҳо ба CRM.

| Actor | Scope | Кор бо CRM |
|---|---|---|
| **Sales Manager (менеҷери фурӯш)** | own-record / project | Lead-и худро мебинад, кор мекунад, stage мегузаронад, activity сабт мекунад. |
| **Sales Head / Team Lead** | branch / project | Ҳамаи Lead-ҳои шӯъба, reassignment, назорати SLA, воронка. |
| **Company Admin** | company | Танзими pipeline, stages, lost reasons, assignment rules, score rules. |
| **Marketing** | company (read+source) | Source analytics, консент, UTM; одатан edit-и Lead надорад. |
| **Super Admin (platform)** | cross-tenant (танҳо оператсионӣ) | Ҳеҷ гоҳ маълумоти Lead-и tenant-ро намебинад ба ғайр аз support explicit; ниг. [`../08-security/threat-model.md`](../08-security/threat-model.md). |
| **System / Celery** | company (impersonation-free) | Auto-assignment, SLA sweep, score recompute, dedupe scan. `actor=system`. |
| **Public visitor** | — | Танҳо форма мефиристад → Lead месозад (unauthenticated intake, rate-limited). |

> **Multi-tenancy:** ҳар як сатр `company_id` дорад; cross-tenant query = **CRITICAL**
> манъи қатъӣ (ниг. [`../DECISIONS.md`](../DECISIONS.md) — tenant isolation). Ҳамаи
> query-ҳо аз tenant-scoped manager мегузаранд.

---

## 4. Definitions (Таърифҳо)

Танҳо ба CRM хос; таърифи пурра дар [`../GLOSSARY.md`](../GLOSSARY.md).

- **Lead** — контакти потенсиалӣ дар воронка, **ҳанӯз тасдиқ/сабт нашуда** (unqualified
  ё in-progress). Lead **ба Unit-и мушаххас вобаста нест** (метавонад interest дошта
  бошад, вале booking нею). Lead **Client нест**.
- **Client** — субъекти сабтшуда (шахс/ташкилот). Lead → Client табдил меёбад
  (convert) вақте ки qualification тамом ва мо ӯро расмӣ сабт мекунем.
  Ниг. [`./clients.md`](./clients.md).
- **Customer** — Client-е ки portal access дорад (харид/брон кард). Ба CRM дахл надорад.
- **Pipeline (воронка)** — маҷмӯи тартибдодашудаи Stage-ҳо, ки як Company истифода мебарад.
- **Stage (марҳила)** — ҳолати Lead дар воронка (New, Contacted, …).
- **Lost reason (сабаби гумшавӣ)** — сабаби рамзгузошташудаи гум шудани Lead.
- **Assignment** — таъиншавии Lead ба як менеҷер (owner).
- **SLA** — вақти максималии иҷозатдодашуда барои аввалин тамос / follow-up-и навбатӣ.
- **Lead score** — рақами 0–100, ки эҳтимоли конверсияро нишон медиҳад (rule-based).
- **Consent (розигӣ)** — иҷозати сабтшудаи субъект барои коркард/маркетинг.

---

## 5. Business rules (Қоидаҳои корӣ)

> Reference-и умумӣ: [`../02-product/business-rules.md`](../02-product/business-rules.md).
> Инвариантҳои сатҳи маълумот: [`../05-data/invariants.md`](../05-data/invariants.md).

**BR-CRM-01.** Ҳар Lead ҳатман ба як **Company** тааллуқ дорад (`company_id NOT NULL`).
Cross-tenant дидан/тағйир манъ.

**BR-CRM-02.** Ҳар Lead ҳатман як **Stage**-и ҷорӣ дорад (`stage_id NOT NULL`). Аввалин
stage ҳангоми сохтан = stage-и `is_default_entry=true`-и pipeline-и default.

**BR-CRM-03.** Гузариши stage танҳо тибқи гузаришҳои иҷозатдодашуда (§7 state table).
Гузариши "гумкардаи" марҳила иҷозат аст (масалан New → Qualified), вале ба
**терминалӣ** (Won/Lost) танҳо тибқи қоида.

**BR-CRM-04.** `Won` танҳо ҳамроҳи **convert to Client** рух медиҳад (атомӣ). Lead-и
`Won` бидуни `client_id` = инвариант вайрон (ниг. [`../05-data/invariants.md`](../05-data/invariants.md)).

**BR-CRM-05.** `Lost` **ҳатман** `lost_reason_id` талаб мекунад (`NOT NULL` дар ҳолати Lost).

**BR-CRM-06.** Lead-и терминалӣ (Won/Lost) **immutable барои stage** аст; барои дубора
кор кардан бояд **reopen** карда шавад (transition алоҳида, audit-шаванда).

**BR-CRM-07.** Ҳар Lead **ҳадди ниҳоят як owner (assigned_to)** дорад дар як вақт.
Owner=NULL = "unassigned" (дар pool). Reassignment таърих сабт мекунад.

**BR-CRM-08.** Duplicate: дар як Company, Lead-и **фаъол (non-terminal)** бо ҳамон
`phone_normalized` **ё** `email_normalized` = эҳтимоли такрор → flag/merge (§ Duplicate).

**BR-CRM-09.** SLA: ҳар Lead-и фаъол `next_action_at` дорад. Агар `next_action_at < now`
ва Lead кушода → **overdue**; escalation тибқи қоида.

**BR-CRM-10.** Score аз рӯи `LeadScoreRule`-ҳо ҳисоб мешавад; **on write** (event-driven)
ва **nightly recompute** (Celery Beat). Score ҳеҷ гоҳ дастӣ set намешавад (танҳо override
бо reason — Open Question OQ-3).

**BR-CRM-11.** Consent: агар субъект барои marketing розигӣ **надода бошад**, ягон
контакти marketing (bulk) манъ; тамоси direct sales (1:1) аз рӯи legitimate interest
иҷозат (Assumption A-CRM-2, санҷиши ҳуқуқӣ лозим).

**BR-CRM-12.** Public intake (форма аз сайт) → Lead бо `source=website`, `status=New`,
`assigned_to=NULL`; auto-assignment баъдан кор мекунад. Rate-limit + anti-spam ҳатмӣ.

---

## 6. Data model (Модели маълумот)

> Каталоги пурраи entity → [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md).
> Ин ҷо танҳо field-ҳои асосӣ ва enum-ҳо (developer-usable). Ҳамаи PK — `UUID`.
> Ҳамаи jadal `company_id UUID FK→Company NOT NULL` + `created_at/updated_at` доранд
> (дар зер такрор намешавад).

### 6.1 `Lead`

| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `company_id` | FK Company | tenant scope |
| `first_name` | varchar(100) | яке аз (name/phone) ҳатмӣ |
| `last_name` | varchar(100) null | |
| `display_name` | varchar(200) | derived (для UI) |
| `phone` | varchar(32) null | E.164 preferred |
| `phone_normalized` | varchar(32) null | digits-only, +992… (dedupe key) |
| `email` | varchar(254) null | |
| `email_normalized` | varchar(254) null | lower+trim (dedupe key) |
| `pipeline_id` | FK LeadPipeline | |
| `stage_id` | FK LeadStage | current stage (BR-CRM-02) |
| `status` | enum `LeadStatus` | derived category (ниг. §7) |
| `source_id` | FK LeadSource null | канал |
| `utm` | JSONB null | `{source,medium,campaign,term,content}` |
| `interest` | JSONB null | `{project_id?, unit_type?, rooms?, budget_min?, budget_max?, currency}` |
| `assigned_to` | FK User null | owner (BR-CRM-07) |
| `assigned_at` | timestamptz null | |
| `score` | smallint 0–100 | derived (BR-CRM-10) |
| `score_band` | enum `ScoreBand` | hot/warm/cold (derived) |
| `next_action_at` | timestamptz null | SLA anchor (BR-CRM-09) |
| `last_activity_at` | timestamptz null | аз [`./activities.md`](./crm.md) |
| `first_contacted_at` | timestamptz null | first response SLA |
| `lost_reason_id` | FK LostReason null | ҳатмӣ дар Lost (BR-CRM-05) |
| `lost_comment` | text null | |
| `client_id` | FK Client null | пас аз convert (BR-CRM-04) |
| `converted_at` | timestamptz null | |
| `is_duplicate_of` | FK Lead null | пас аз merge (survivor) |
| `merged_at` | timestamptz null | |
| `row_version` | int | optimistic locking |
| `created_by` | FK User null | null = public/system |
| `tags` | text[] | free tags |

**Индексҳо (муҳим):**
`(company_id, stage_id)`, `(company_id, assigned_to, status)`,
`(company_id, phone_normalized) WHERE phone_normalized IS NOT NULL`,
`(company_id, email_normalized) WHERE email_normalized IS NOT NULL`,
`(company_id, next_action_at) WHERE status NOT IN ('won','lost')`,
`(company_id, source_id, created_at)` (source analytics).

### 6.2 `LeadPipeline` / `LeadStage`

Company метавонад якчанд pipeline дошта бошад (масалан "Sales", "Reselling").
MVP: як pipeline-и default кофист, вале модел бисёрро дастгирӣ мекунад.

`LeadStage`:

| Field | Type | Notes |
|---|---|---|
| `id` | UUID | |
| `pipeline_id` | FK | |
| `code` | varchar(50) | machine code (`new`, `contacted`,…) |
| `name` | varchar(100) | UI (localized ниг. §14) |
| `order` | smallint | тартиб дар воронка |
| `status_category` | enum `LeadStatus` | mapping stage→category |
| `is_default_entry` | bool | нуқтаи вуруд |
| `is_terminal` | bool | Won/Lost |
| `sla_hours` | smallint null | SLA-и ин stage (§SLA) |
| `probability` | smallint 0–100 | барои forecast (weighted pipeline) |
| `is_active` | bool | soft-disable |

### 6.3 `LostReason`

| Field | Type | Notes |
|---|---|---|
| `code` | varchar(50) | |
| `name` | varchar(120) | localized |
| `category` | enum `LostCategory` | price/timing/product/competitor/no_response/not_qualified/duplicate/other |
| `requires_comment` | bool | масалан `other` → true |
| `is_active` | bool | |

### 6.4 `LeadStatusHistory` (append-only)

Ҳар транзисия сабт: `lead_id, from_stage_id, to_stage_id, from_status, to_status,
changed_by (or system), reason, request_id, created_at`. Append-only, edit/delete манъ.
Ин ба [`../05-data/status-transitions.md`](../05-data/status-transitions.md) мувофиқ ва
паралели `audit_log` (§16).

### 6.5 `LeadSource`

| Field | Type | Notes |
|---|---|---|
| `code` | varchar(50) | website/call/walk_in/referral/instagram/facebook/billboard/import/partner/other |
| `name` | varchar(120) | localized |
| `category` | enum `SourceCategory` | online/offline/referral/paid/organic |
| `cost_model` | enum null | none/monthly_budget (барои CPL, future-lite) |
| `is_active` | bool | |

### 6.6 `LeadScoreRule`

Rule-based, декларативӣ (JSON шарт), ба Company хос (§Lead scoring).

| Field | Type | Notes |
|---|---|---|
| `code` | varchar(50) | |
| `description` | varchar(200) | |
| `condition` | JSONB | предикат (ниг. §12 DSL) |
| `points` | smallint (−100..100) | метавонад манфӣ |
| `is_active` | bool | |
| `order` | smallint | |

### 6.7 `LeadAssignmentRule`

| Field | Type | Notes |
|---|---|---|
| `code` | varchar(50) | |
| `match` | JSONB | шарт (source/project/utm/score_band) |
| `strategy` | enum `AssignStrategy` | round_robin / load_balanced / specific_user / team_pool |
| `target_user_id` | FK User null | барои specific_user |
| `target_team_id` | FK Team null | барои team_pool |
| `priority` | smallint | аввалин match ғолиб |
| `is_active` | bool | |

### 6.8 `LeadDuplicateLink`

`primary_lead_id, duplicate_lead_id, match_type (phone/email/fuzzy),
score (0–1), status (pending/merged/dismissed), resolved_by, resolved_at`.

### 6.9 `LeadConsent` (append-only)

| Field | Type | Notes |
|---|---|---|
| `lead_id` | FK | |
| `purpose` | enum `ConsentPurpose` | processing / marketing_sms / marketing_email / marketing_call |
| `granted` | bool | grant ё withdraw |
| `channel` | enum | web_form / verbal / written / import |
| `text_version` | varchar(50) | версияи матни розигӣ |
| `source_ip` | inet null | барои web |
| `actor` | FK User null | кӣ сабт кард |
| `created_at` | timestamptz | append-only, ҳеҷ гоҳ update намешавад |

> **Enum ҳамчун сарчашма:** `LeadStatus`, `ScoreBand`, `LostCategory`, `SourceCategory`,
> `AssignStrategy`, `ConsentPurpose` — расман дар [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md)
> нигоҳ дошта мешаванд; ин ҷо намуна.

---

## 7. Workflow & pipeline (Воронка ва гузаришҳо)

### 7.1 `LeadStatus` (category) ва stage-ҳои default

`status` = категорияи васеъ, `stage` = марҳилаи мушаххас (Company метавонад stage
илова кунад, вале ба яке аз ин 5 category map мешавад):

| status (enum) | Stage-ҳои default (code) | Маъно |
|---|---|---|
| `new` | `new` | тоза омад, ҳанӯз тамос нашуд |
| `working` | `contacted`, `qualified`, `meeting`, `proposal`, `negotiation` | дар кор |
| `nurturing` | `nurturing` | ҳоло тайёр нест, дертар |
| `won` | `won` | terminal → converted to Client |
| `lost` | `lost` | terminal → бо lost_reason |

### 7.2 State transition table

Легенда: ✅ иҷозат, — манъ. "any working" = ҳар stage-и working.

| From \ To | new | working(any) | nurturing | won | lost |
|---|---|---|---|---|---|
| **new** | — | ✅ | ✅ | ✅¹ | ✅ |
| **working** | —² | ✅ (forward/back) | ✅ | ✅¹ | ✅ |
| **nurturing** | — | ✅ | — | ✅¹ | ✅ |
| **won** (terminal) | — | ✅³ reopen | — | — | — |
| **lost** (terminal) | — | ✅³ reopen | ✅³ | — | — |

- ¹ **Won** = атомӣ бо `convert to Client` (BR-CRM-04): талаб мекунад `phone` ё `email`
  ва интихоби Client (нав/мавҷуд). Ниг. [`./clients.md`](./clients.md).
- ² бозгашт ба `new` дастӣ манъ; барои "тоза кардан" reassignment истифода бар.
- ³ **reopen** = транзисияи алоҳидаи иҷозат-контроллшуда (permission `crm.lead.reopen`),
  ҳатман `reason`, audit-шаванда; `client_id` тоза **намешавад** агар аллакай Won буд
  (Open Question OQ-4: reopen пас аз Won → чӣ мешавад бо Client).

### 7.3 Пайдарпаии асосӣ (happy path)

```
Public form / call / import
        │  create (status=new, assigned=NULL)
        ▼
   [auto-assignment]  ──► assigned_to set, next_action_at = now + sla(new)
        │
   Manager: first contact (activity) ──► stage=contacted, first_contacted_at set
        │
   qualify ──► stage=qualified  (score recompute)
        │
   meeting / proposal / negotiation …
        │
        ├─► WON  ──► convert to Client ──► emit crm.lead.won  ──► (booking флоу)
        └─► LOST ──► lost_reason ──► emit crm.lead.lost
```

Диаграммаи ҳолат: [`../05-data/status-transitions.md`](../05-data/status-transitions.md)
ва [`../05-data/domain-diagrams/`](../05-data/domain-diagrams/).

---

## 8. Lead fields — capture & validation (Майдонҳо ва санҷиш)

### 8.1 Ҳадди ақали ҳатмӣ
- Ҳатмӣ: `company_id` (аз context), **яке аз** (`phone` ё `email`), ва stage-и вуруд.
- Барои public form: `consent(processing)=true` ҳатмӣ (BR-CRM-11).

### 8.2 Нормализатсия (дар save)
- `phone_normalized`: рақамҳо + пешванди кишвар; default `+992` агар local формат
  (Assumption A-CRM-1: default кишвар = Тоҷикистон, вале Company-configurable).
- `email_normalized`: `trim().lower()`; IDN → punycode (Open Question OQ-5).
- `display_name`: `"{first_name} {last_name}".strip()` ё phone/email агар ном набошад.

### 8.3 Validation rules (кӯтоҳ)

| Field | Rule | Error code (envelope) |
|---|---|---|
| phone | E.164 ё local-parsable; length 7–15 | `crm.lead.phone_invalid` |
| email | RFC-lite regex + MX-оптионалӣ (future) | `crm.lead.email_invalid` |
| (phone∨email) | ҳадди ақал яке | `crm.lead.contact_required` |
| stage transition | тибқи §7.2 | `crm.lead.transition_forbidden` |
| lost | lost_reason_id мавҷуд | `crm.lead.lost_reason_required` |
| budget | budget_min ≤ budget_max | `crm.lead.budget_range_invalid` |
| currency | ∈ {TJS, USD} | `crm.lead.currency_unsupported` |

Формати хатогӣ — unified error envelope: [`../06-api/errors.md`](../06-api/errors.md).

---

## 9. Assignment — auto & manual (Тақсимоти Lead)

### 9.1 Стратегияҳо

| Strategy | Тавсиф | Trade-off |
|---|---|---|
| `round_robin` | навбат ба менеҷерони eligible | Одилона, вале load-ро ба назар намегирад. |
| `load_balanced` | ба кам-бортарин (шумораи open lead) | Одилона аз рӯи бор; ҳисоб гаронтар. |
| `specific_user` | ба як шахс | Барои VIP/партнёр; single point. |
| `team_pool` | unassigned дар pool, менеҷер "claim" мекунад | Тез, вале талаб мекунад интизом (SLA claim). |

### 9.2 Алгоритми auto-assignment (pseudocode)

```python
def auto_assign(lead):
    rules = AssignmentRule.active().order_by('priority')  # tenant-scoped
    for r in rules:
        if r.match_predicate(lead):          # source/project/utm/score_band
            if r.strategy == 'specific_user':
                return set_owner(lead, r.target_user_id)
            if r.strategy == 'team_pool':
                return set_pool(lead, r.target_team_id)   # owner stays NULL
            candidates = eligible_users(r)   # active, online?, capacity>0
            if not candidates:
                continue                     # fall through to next rule
            if r.strategy == 'round_robin':
                owner = next_in_rotation(r, candidates)   # cursor persisted per-rule
            else:  # load_balanced
                owner = min(candidates, key=open_lead_count)
            return set_owner(lead, owner)
    return leave_unassigned(lead)            # → escalate to Sales Head
```

- **Eligibility:** менеҷери фаъол, дар ҳамон branch/project scope, дар soft-cap
  (`max_open_leads` — Assumption A-CRM-3, default 50, Company-configurable).
- **Concurrency:** round-robin cursor + set_owner дар як транзаксия бо `SELECT FOR
  UPDATE` дар rule-cursor (ба тарзи booking, ниг. [`../DECISIONS.md`](../DECISIONS.md)),
  то ду Lead ҳамзамон ба як нафар аз ҳад набаранд.
- **Off-hours:** агар ягон менеҷер online/eligible набошад → `team_pool` fallback +
  notification (ниг. [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md)).

### 9.3 Manual
- Permission: `crm.lead.assign` (ба худ), `crm.lead.reassign` (ба дигарон, Head).
- Reassignment ҳатман `reason` (optional вале тавсияшаванда) ва audit + event
  `crm.lead.assigned`. `assigned_at` reset, SLA `next_action_at` дубора ҳисоб.

---

## 10. Duplicate detection & merge (Такрор ва муттаҳидсозӣ)

### 10.1 Ошкорсозӣ
- **Deterministic (сахт):** дар як Company, ҳамон `phone_normalized` **ё**
  `email_normalized` дар байни Lead-ҳои **фаъол** → эҳтимоли такрори қавӣ. Дар intake
  синхронӣ санҷида мешавад (пеш аз сохтан warning ё auto-link).
- **Fuzzy (нарм, async):** Celery task рӯзона `LeadDuplicateLink` месозад аз рӯи:
  ном (trigram similarity) + телефони наздик + ҳамон interest.project. `score ≥ 0.8`
  → pending review.

```python
def find_duplicates(lead):
    q = Lead.active().exclude(id=lead.id)          # tenant-scoped
    hard = q.filter(
        Q(phone_normalized=lead.phone_normalized, phone_normalized__isnull=False) |
        Q(email_normalized=lead.email_normalized, email_normalized__isnull=False)
    )
    if hard.exists():
        return ('hard', list(hard))
    fuzzy = q.filter(name_trgm_similar(lead.display_name, 0.4))
    return ('fuzzy', rank_by_similarity(fuzzy, lead))
```

### 10.2 Стратегияи intake (public form)
Барои роҳ надодан ба spam-и такрор дар public form: **auto-attach** ба Lead-и мавҷуд
(activity нав + note "repeat inquiry"), owner-ро огоҳ кун; **Lead-и нав насоз** агар hard
match. Барои дастӣ (manager-created) → warning нишон дода, интихобро ба менеҷер вогузор.

### 10.3 Merge (муттаҳидсозӣ)
- Permission: `crm.lead.merge` (Head/Admin).
- **Survivor (асосӣ)** интихоб мешавад (одатан кӯҳнатарин ё дорои Client). Merge:
  - Activity, note, consent, source history → ба survivor кӯчонида мешавад.
  - Loser: `status=merged`-и мантиқӣ (`is_duplicate_of=survivor`, stage=terminal), edit
    манъ, вале **нест карда намешавад** (audit trail).
  - `score`, `next_action_at`, `assigned_to` — аз survivor нигоҳ дошта мешавад; конфликт
    → ба survivor бартарӣ, тағйирот дар audit.
  - Emit `crm.lead.merged {survivor_id, loser_id}`.
- **Идемпотентӣ:** merge repeatable бо `Idempotency-Key`; merge-и аллакай merged →
  `409 crm.lead.already_merged` (ниг. [`../06-api/errors.md`](../06-api/errors.md)).
- **Инвариант:** merge cross-tenant манъ (ҳарду ҳамон `company_id`).

---

## 11. SLA & overdue follow-up (Назорати саривақтӣ)

### 11.1 Модел
- **First-response SLA:** аз `created_at` то `first_contacted_at`. Ҳадаф = `sla_hours`-и
  stage-и `new` (default Assumption A-CRM-4: 2 соати корӣ).
- **Follow-up SLA:** ҳар Lead-и фаъол `next_action_at` дорад. Он ё аз activity-и
  ба нақшагирифта (task due), ё аз `sla_hours`-и stage-и ҷорӣ (пас аз ҳар транзисия/
  тамос дубора ҳисоб) меояд.
- **Working hours:** SLA дар вақти корӣ ҳисоб мешавад (Company business hours +
  timezone). Assumption A-CRM-5: timezone-и default = `Asia/Dushanbe`.

### 11.2 Overdue & escalation

| Ҳолат | Шарт | Амал |
|---|---|---|
| **Due soon** | `next_action_at − now ≤ 1h` | reminder ба owner (in-app/push) |
| **Overdue L1** | `now > next_action_at` | badge "overdue", notify owner |
| **Overdue L2** | `now > next_action_at + escalate_after` | notify Sales Head |
| **Stale** | `last_activity_at < now − stale_days` | flag "stale", nurturing пешниҳод |

- **Celery Beat sweep:** ҳар 15 дақиқа task overdue-ро меёбад (partial index
  `(company_id, next_action_at) WHERE status NOT IN ('won','lost')` — арзон),
  event `crm.lead.sla_breached` мебарорад, notification мефиристад
  ([`../02-product/notification-matrix.md`](../02-product/notification-matrix.md)).
- **Idempotency:** ҳар Lead барои ҳар SLA-threshold **як маротиба** огоҳ карда мешавад
  (`sla_notified_level` дар Lead ё дар cache), то дубора-notification-и такрорӣ набошад.

---

## 12. Lead scoring (Баҳодиҳии Lead)

### 12.1 Модел (MVP = rule-based, деривативӣ)
`score` = clamp(0, 100, Σ points-и rule-ҳои match). Band:

| Band | Range (default, Company-tunable) |
|---|---|
| `hot` | 70–100 |
| `warm` | 40–69 |
| `cold` | 0–39 |

### 12.2 Намунаи rule DSL (JSON `condition`)

```json
[
  {"code": "has_phone",        "condition": {"field": "phone", "op": "present"},                 "points": 10},
  {"code": "has_budget",       "condition": {"field": "interest.budget_max", "op": "gte", "value": 300000}, "points": 20},
  {"code": "src_referral",     "condition": {"field": "source.category", "op": "eq", "value": "referral"},  "points": 25},
  {"code": "src_paid",         "condition": {"field": "utm.medium", "op": "eq", "value": "cpc"},  "points": 5},
  {"code": "engaged_2plus",    "condition": {"field": "activity_count_7d", "op": "gte", "value": 2}, "points": 15},
  {"code": "no_response_3d",   "condition": {"field": "days_since_last_activity", "op": "gte", "value": 3}, "points": -15}
]
```

Дастгирии op-ҳо: `present/absent/eq/neq/gte/lte/in/contains`. Field-ҳо аз Lead +
computed (`activity_count_7d`, `days_since_last_activity`).

### 12.3 Recompute
- **On write:** пас аз create/edit/transition/activity → score дубора (синхронӣ, сабук).
- **Nightly:** Celery Beat пурра recompute (time-decay барои `days_since_*`).
- Ҳар тағйири band → event `crm.lead.score_changed {from_band, to_band}` (метавонад
  reassignment-и hot lead-ро триггер кунад).

> **Trade-off:** rule-based → шаффоф, санҷиданашаванда, вале мавзунҳо (weights) дастӣ.
> **Alternative (рад):** ML/predictive score — future (AI phase), маълумоти таърихии
> кофӣ надорем ва shaffofият/audit талаб аст. Ниг. [`../13-future/`](../13-future/).

---

## 13. Source analytics (Аналитикаи манбаъ)

### 13.1 Ченакҳо (metrics)
Барои ҳар `source` (ва UTM breakdown), дар давраи вақт:

| Metric | Формула |
|---|---|
| Leads | count(Lead) |
| Qualified % | qualified+ / leads |
| Won (conversion) | won / leads |
| Lost % | lost / leads |
| Avg time-to-first-contact | avg(first_contacted_at − created_at) |
| Avg time-to-win | avg(converted_at − created_at) |
| Weighted pipeline value | Σ interest.budget × stage.probability |
| CPL (агар cost) | cost / leads (source cost_model=monthly_budget) |
| Duplicate rate | duplicates / leads |

- **Implementation:** aggregation query бо tenant scope; барои dashboard-и калон →
  materialized view/rollup рӯзона (ниг. [`../02-product/reports-catalog.md`](../02-product/reports-catalog.md)).
- **Attribution:** MVP = **first-touch** (source-и аввалин). Multi-touch = future
  (Open Question OQ-6).
- Real-time counter-ҳо (Lead нав) метавонанд тавассути WS event пахш шаванд:
  [`../06-api/websocket-events.md`](../06-api/websocket-events.md).

---

## 14. Localization & UI notes

- Матни stage/lost_reason/source `name` — localized (TJ/RU). Enum `code` = машинӣ,
  тағйирнашаванда; `name` тарҷумашаванда (i18n package). Ниг. фронт monorepo
  [`../09-frontend/`](../09-frontend/).
- Chessboard/CRM board (Kanban аз рӯи stage) — drag-drop транзисия; ҳар drop = API
  transition + optimistic UI бо `row_version`.

---

## 15. Permissions (Салоҳиятҳо)

> Матритсаи пурра: [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).
> Формати permission = `"domain.action"` (ниг. [`../DECISIONS.md`](../DECISIONS.md) — RBAC+scope).

| Permission code | Тавсиф | Scope |
|---|---|---|
| `crm.lead.view` | дидан | own / branch / company |
| `crm.lead.create` | сохтан | branch |
| `crm.lead.edit` | таҳрир | own / branch |
| `crm.lead.transition` | гузариши stage | own / branch |
| `crm.lead.assign` | ба худ гирифтан (claim) | branch/pool |
| `crm.lead.reassign` | ба дигарон додан | branch |
| `crm.lead.merge` | муттаҳид кардан | branch |
| `crm.lead.reopen` | terminal → working | branch |
| `crm.lead.convert` | Lead→Client | branch |
| `crm.lead.delete` | soft-delete (танҳо spam) | company (Admin) |
| `crm.config.manage` | pipeline/stage/rule/reason | company (Admin) |
| `crm.analytics.view` | аналитикаи манбаъ | company/branch |
| `crm.consent.manage` | сабт/бозхонди consent | branch |

**Scope enforcement:** менеҷер танҳо Lead-и `assigned_to=self` (own-record) ё
unassigned дар pool-и худро мебинад/таҳрир; Head — branch; Admin — company. Ҳамеша
`company_id`-филтр (tenant) якум.

---

## 16. Events (Ҳодисаҳо)

> Event bus + шакли умумӣ: [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md).
> WS payload барои frontend: [`../06-api/websocket-events.md`](../06-api/websocket-events.md).
> Cross-domain фақат тавассути event/service (direct ORM reach-in манъ — ниг.
> [`../DECISIONS.md`](../DECISIONS.md)).

| Event | Ваќте | Consumers (намуна) |
|---|---|---|
| `crm.lead.created` | Lead нав | assignment, scoring, analytics, notif |
| `crm.lead.assigned` | owner set/change | notif ба owner, SLA reset |
| `crm.lead.stage_changed` | transition | analytics, activity timeline, WS board |
| `crm.lead.score_changed` | band тағйир | reassignment (hot), notif |
| `crm.lead.sla_breached` | overdue | escalation, notif |
| `crm.lead.won` | Won + convert | **client domain** (create/link Client), analytics |
| `crm.lead.lost` | Lost | analytics, nurturing re-engage (future) |
| `crm.lead.merged` | merge | analytics dedupe, timeline |
| `crm.lead.consent_changed` | consent grant/withdraw | marketing suppression list |

Envelope (намуна):

```json
{
  "event": "crm.lead.won",
  "version": 1,
  "company_id": "…",
  "occurred_at": "2026-07-25T09:12:00Z",
  "request_id": "…",
  "actor": {"type": "user", "id": "…"},
  "data": {"lead_id": "…", "client_id": "…", "stage_id": "…", "score": 78}
}
```

> **Муҳим:** `crm.lead.won` **тригер**-и создани Client аст, вале **атомият** дар як DB
> транзаксия таъмин мешавад (Lead.status=won ва Client link дар як commit), event баъд
> аз commit (transactional outbox) бароварда мешавад — то "Won бе Client" рух надиҳад.

---

## 17. API considerations (Мулоҳизаҳои API)

> Endpoint-ҳои дақиқ: [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md).
> REST, versioned `/api/v1/`, unified error envelope, drf-spectacular OpenAPI.

Намунаи роҳҳо (ба таври contract, на код):

| Method | Path | Мақсад |
|---|---|---|
| `POST` | `/api/v1/crm/leads` | сохтан (idempotent бо `Idempotency-Key`) |
| `GET` | `/api/v1/crm/leads?stage=&assigned_to=&source=&score_band=&overdue=` | рӯйхат (cursor pagination) |
| `GET` | `/api/v1/crm/leads/{id}` | тафсилот |
| `PATCH` | `/api/v1/crm/leads/{id}` | таҳрир (optimistic lock: `If-Match: row_version`) |
| `POST` | `/api/v1/crm/leads/{id}:transition` | гузариши stage (body: `to_stage`, `reason`, `lost_reason?`) |
| `POST` | `/api/v1/crm/leads/{id}:assign` | assign/reassign |
| `POST` | `/api/v1/crm/leads/{id}:convert` | Lead→Client (atomic) |
| `POST` | `/api/v1/crm/leads/{id}:merge` | merge (body: `loser_id`, idempotent) |
| `POST` | `/api/v1/crm/leads/{id}/consent` | сабти consent |
| `POST` | `/api/v1/public/leads` | public intake (unauth, rate-limited, captcha) |
| `GET` | `/api/v1/crm/analytics/sources` | source analytics |

- **Idempotency-Key** барои `POST leads`, `:convert`, `:merge` (unsafe repeatable) —
  ниг. [`../DECISIONS.md`](../DECISIONS.md).
- **Optimistic locking** (`row_version`) барои `PATCH`/`:transition` — конфликт →
  `409 crm.lead.version_conflict`.
- **Pagination:** cursor барои list-ҳои калон.
- **Filtering:** `overdue=true`, `score_band=hot`, `unassigned=true` — индекс-дастгирӣ.

---

## 18. Edge cases & Failure scenarios

### 18.1 Edge cases (ҳолатҳои канорӣ)

| # | Ҳолат | Рафтори интизорӣ |
|---|---|---|
| E1 | Lead бе телефон ва бе email (дастӣ) | Рад: `crm.lead.contact_required` |
| E2 | Ду public form дар 2 сония (ҳамон phone) | Дуюм → attach ба аввал (activity), Lead нав насоз (§10.2) |
| E3 | Convert Lead-е ки аллакай `client_id` дорад | `409 crm.lead.already_converted` |
| E4 | Reassign ба менеҷери ғайрифаъол/дигар branch | Рад: `crm.lead.assignee_ineligible` |
| E5 | Transition ба Lost бе reason | `crm.lead.lost_reason_required` |
| E6 | Merge survivor ва loser ҳарду `client_id` доранд | Блок → бояд аввал client-merge (Open Question OQ-2) |
| E7 | Phone бо формати нодуруст (харф) | validation reject, normalized=NULL |
| E8 | Owner ҳангоми кор ғайрифаъол шуд | Lead → unassigned + escalate ба Head |
| E9 | Score rule loop/зиддият | clamp 0–100; rule-ҳо declarative, loop имконнопазир |
| E10 | Import 10k Lead бо такрор | dedupe дар batch, дубораҳо attach/skip (§ Import) |
| E11 | Reopen Lead-и Won | иҷозат бо permission+reason; Client боқӣ, ниг. OQ-4 |
| E12 | Consent withdraw пас аз convert | suppression-list-ро нав кунад; Client боқӣ |

### 18.2 Failure scenarios (сенарияҳои нокомӣ)

| # | Нокомӣ | Таъсир | Mitigation |
|---|---|---|---|
| F1 | Celery down → SLA sweep не | overdue notif дер | sweep idempotent, catch-up дар restart; alert |
| F2 | Auto-assign race (2 lead → 1 нафар аз ҳад) | overload | `SELECT FOR UPDATE` дар rule-cursor |
| F3 | Duplicate scan-и async шикаст | link-ҳо намесозад | retry + dead-letter; hard-dedupe синхронӣ то ҳол кор мекунад |
| F4 | Convert атомият вайрон (Lead won, Client не) | инвариант вайрон | як DB транзаксия + outbox; тест-и invariant |
| F5 | Public intake flood/spam | Lead-и партов | rate-limit (IP+phone), captcha, honeypot, quarantine |
| F6 | Event double-delivery (at-least-once) | dupe side-effect | consumer idempotent бо `event_id` |
| F7 | Cross-tenant filter фаромӯш шуд | **CRITICAL data leak** | base manager tenant-scoped, тести автоматии scope (§19) |

---

## 19. Security (Амният)

> Threat model: [`../08-security/threat-model.md`](../08-security/threat-model.md).

- **Tenant isolation (CRITICAL):** ҳар query аз tenant-scoped manager; ҳеҷ endpoint
  `company_id`-ро аз client қабул намекунад (аз JWT/membership). Тести автоматӣ, ки
  cross-tenant дастрасӣ `404`/`403` медиҳад.
- **PII:** Lead phone/email/UTM = маълумоти шахсӣ. Access танҳо тибқи scope; audit
  ҳар view-и оммавӣ (export) сабт мешавад. Export → permission + rate-limit + watermark
  (Open Question OQ-7).
- **Public intake:** unauthenticated → rate-limit (per IP + per phone), captcha,
  honeypot field, ва **ҳеҷ маълумоти ҳассос дар response** (танҳо `202 Accepted`).
- **Consent (§20):** сабти appended-only; withdrawal фавран ба suppression-list.
- **Authorization пеш аз амал:** transition/assign/merge/convert ҳама permission-check
  пеш аз side-effect.
- **Injection/DSL:** score/assignment `condition` JSON = **whitelisted** field+op;
  ҳеҷ eval/arbitrary code (ниг. §12) — блоки code injection.

---

## 20. Consent & data protection (Розигӣ ва ҳифзи маълумот)

- **Ҷамъоварӣ:** ҳар Lead аз public form → `LeadConsent(purpose=processing, granted=true,
  channel=web_form, text_version, source_ip)`. Marketing consent ҷудо (`marketing_*`).
- **Append-only:** `LeadConsent` ҳеҷ гоҳ update/delete намешавад; withdrawal = сатри нав
  бо `granted=false`. "Ҳолати ҷорӣ" = охирин сатр барои ҳар purpose.
- **Enforcement:** пеш аз ҳар контакти marketing (bulk) → санҷиши consent-и фаъол;
  агар нест → манъ ва log. Direct 1:1 sales = legitimate interest (**Assumption A-CRM-2**,
  тасдиқи ҳуқуқӣ лозим).
- **Retention:** Lead-и `lost`/`merged`-и кӯҳна → retention policy (Open Question OQ-1:
  муддат ва anonymization). Ҳангоми "right to be forgotten" → anonymize (name/phone/email
  hash), audit нигоҳ дошта, вале PII нест карда мешавад.
- **Event:** `crm.lead.consent_changed` → marketing suppression list-ро нав мекунад.

---

## 21. Excel import (mini-spec)

MVP scope дорад "Excel import". Барои Lead:
- Upload → validation preview (namunaи 20 сатр) → mapping (column → field) → commit.
- Ҳар сатр: normalize + **dedupe дар дохили batch ва бо мавҷуда** (hard-match →
  `skip`/`attach`/`create` тибқи интихоби корбар).
- Натиҷа: report (imported/skipped/failed бо сабаб). `source=import`.
- Idempotent бо `import_batch_id`; такрори ҳамон файл → skip.
- Ниг. умумӣ: [`../02-product/business-rules.md`](../02-product/business-rules.md) (import rules).

---

## 22. Performance (Ҳосилнокӣ)

- Индексҳои §6.1 барои board (stage), overdue sweep, dedupe, analytics.
- Board query: cursor + `stage_id` фильтр; ҳисоби count-и sutun cached (Redis, TTL кӯтоҳ).
- Overdue sweep: partial index → scan-и хурд, на full-table.
- Source analytics: барои dataset-и калон → nightly rollup table, на on-the-fly aggregate.
- Duplicate fuzzy: `pg_trgm` GIN index дар `display_name`; async, на дар intake path.
- Score on-write: сабук (rule-ҳои in-memory, як query барои computed fields).

---

## 23. Audit (Аудит)

> Формати `audit_log`: ниг. [`../DECISIONS.md`](../DECISIONS.md) ва
> [`../08-security/`](../08-security/).

Амалҳои audit-шаванда (append-only): create, edit (old/new diff), transition, assign/
reassign, convert, merge, reopen, consent grant/withdraw, delete, export.
Ҳар сабт: `actor, company, branch, role, action, entity_type='lead', entity_id, old,
new, reason, request_id, ip, user_agent, ts, source`.
`LeadStatusHistory` (§6.4) = view-и махсуси transition-ҳо (dev-friendly), паралели audit.

---

## 24. Testing (Санҷиш)

- **Unit:** normalize (phone/email), score DSL evaluation, transition matrix (§7.2 —
  ҳама from→to), lost-reason enforcement.
- **Property/invariant:** "Won ⇒ client_id NOT NULL", "Lost ⇒ lost_reason NOT NULL",
  "terminal ⇒ no re-terminal бе reopen".
- **Concurrency:** auto-assign race (F2), transition + PATCH version conflict (F4-adjacent).
- **Tenant isolation (CRITICAL):** параметризатсияшуда — корбари Company A ба Lead-и
  Company B → `404`. Ин тест дар CI **gate** аст.
- **Idempotency:** дубораи `POST leads`/`:convert`/`:merge` бо ҳамон key → як натиҷа.
- **SLA:** clock-injection тест — overdue level-ҳо, як-маротибагӣ notification.
- **Dedupe:** hard/fuzzy сенарияҳо (E2, E6, E10).

---

## 25. Risks (Хатарҳо)

| Хатар | Эҳтимол/Таъсир | Mitigation |
|---|---|---|
| Cross-tenant leak | паст/**CRITICAL** | base manager scope + CI gate тест (§24) |
| Bad lead scoring weights → менеҷерон бовар намекунанд | миёна/миёна | shaffof rule-ҳо, tunable per-Company, A/B баъдтар |
| Auto-assign бор нобаробар | миёна/миёна | load_balanced strategy, cap, monitoring |
| Duplicate merge-и хато (маълумот гум) | паст/баланд | soft-merge (loser боқӣ), undo window (Open Question OQ-8) |
| Public intake spam | баланд/паст | rate-limit, captcha, honeypot, quarantine |
| Consent enforcement noqis → ҳуқуқӣ | паст/баланд | append-only + suppression + legal review (OQ-1) |
| SLA sweep миссшавӣ (Celery) | миёна/миёна | catch-up idempotent + monitoring alert |

---

## 26. Assumptions (Фарзияҳо)

> Сарчашмаи ягона: [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md). Ин ҷо танҳо ба CRM хос.

- **A-CRM-1:** Кишвари default барои phone normalization = Тоҷикистон (`+992`),
  Company-configurable.
- **A-CRM-2:** Direct 1:1 sales тамос аз рӯи "legitimate interest" иҷозат аст, ҳатто бе
  marketing consent — талаб мекунад тасдиқи ҳуқуқӣ.
- **A-CRM-3:** `max_open_leads` default = 50 барои eligibility-и assignment.
- **A-CRM-4:** First-response SLA default = 2 соати корӣ.
- **A-CRM-5:** Timezone-и default = `Asia/Dushanbe`; business hours Company-configurable.

---

## 27. Open questions

> Сарчашмаи ягона: [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).

- **OQ-1:** Retention/anonymization policy барои Lost/merged Lead (муддат? auto-anonymize?).
- **OQ-2:** Merge вақте ҳарду Lead `client_id` доранд — воситаи client-merge лозим?
- **OQ-3:** Score манифест-override дастӣ (бо reason) иҷозат дода шавад?
- **OQ-4:** Reopen пас аз Won → бо Client/booking чӣ мешавад?
- **OQ-5:** Email IDN/punycode normalization — лозим аст?
- **OQ-6:** Attribution — first-touch кофист ё multi-touch лозим (future)?
- **OQ-7:** Export watermark/rate-limit сиёсат.
- **OQ-8:** Undo window барои merge (масалан 24 соат)?

---

## 28. Acceptance criteria (Меъёрҳои қабул)

- [ ] Lead сохтан бо ҳадди ақали (phone∨email) кор мекунад; бе онҳо рад мешавад.
- [ ] Pipeline stage-ҳо ва transition matrix (§7.2) татбиқ; transition-и манъшуда `403/422`.
- [ ] `Won` = атомӣ бо convert to Client; инвариант "Won⇒client_id" тест-шуда сабз.
- [ ] `Lost` бе `lost_reason` рад мешавад.
- [ ] Auto-assignment (round_robin + load_balanced) бо eligibility ва race-safety кор мекунад.
- [ ] Hard duplicate дар intake ошкор ва attach мешавад; merge (soft, idempotent) кор мекунад.
- [ ] SLA overdue sweep (Celery Beat) notif мебарорад, як-маротибагӣ per threshold.
- [ ] Score rule-based ҳисоб + band; `score_changed` event.
- [ ] Source analytics metrics (§13) дуруст ва tenant-scoped.
- [ ] Consent сабт (append-only) + marketing suppression enforcement.
- [ ] **Cross-tenant дастрасӣ имконнопазир** (CI gate тест сабз).
- [ ] Ҳамаи амалҳои муҳим дар `audit_log` ва `LeadStatusHistory`.

---

### Ҳуҷҷатҳои алоқаманд
- Истилоҳот: [`../GLOSSARY.md`](../GLOSSARY.md)
- Client lifecycle: [`./clients.md`](./clients.md) · Activities: [`./activities.md`](./crm.md) · Bookings: [`./bookings.md`](./bookings.md)
- Roles/Permissions: [`../02-product/user-roles.md`](../02-product/user-roles.md), [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md)
- Business rules: [`../02-product/business-rules.md`](../02-product/business-rules.md) · Reports: [`../02-product/reports-catalog.md`](../02-product/reports-catalog.md) · Notifications: [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md)
- Entities: [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md) · Transitions: [`../05-data/status-transitions.md`](../05-data/status-transitions.md) · Invariants: [`../05-data/invariants.md`](../05-data/invariants.md)
- API: [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md) · Errors: [`../06-api/errors.md`](../06-api/errors.md) · WS events: [`../06-api/websocket-events.md`](../06-api/websocket-events.md)
- Events arch: [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md) · Security: [`../08-security/threat-model.md`](../08-security/threat-model.md)
- Decisions: [`../DECISIONS.md`](../DECISIONS.md) · ADRs: [`../14-decisions/`](../14-decisions/) · Assumptions: [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md) · Open questions: [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)
