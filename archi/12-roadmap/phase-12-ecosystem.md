# Phase 12 — Ecosystem (Экосистема: marketplace, partners)

> **Roadmap phase (Future — берун аз MVP).** Ин ҳуҷҷат нақшаи иҷроии (delivery
> plan) фазаи маҳсулоти **Ecosystem** аст — марҳилаи чорум пас аз
> **Core → Operations → Intelligence**. Ҳадаф: BuildHub-ро аз **системаи дохилии
> як ширкат** ба **платформаи бисёртарафа (multi-sided platform)** табдил додан, ки
> дар он ширкатҳои сохтмонӣ, харидорон (Customer), таъминкунандагон (suppliers),
> коршиносон (experts), бонкҳо (banks) ва суғуртакунандагон (insurance) бо ҳам
> амал мекунанд.
>
> Ин ҷо **чӣ, бо кадом тартиб ва бо кадом критерияи қабул** сохта мешавад — на
> тавсифи домен. Ҳама чизи ин phase дар [master-roadmap](./master-roadmap.md) ҳамчун
> **Phase 11–12 (E)** ва дар [00-vision/scope.md Anti-scope](../00-vision/scope.md)
> ҳамчун **берун аз MVP** сабт шудааст.
>
> Истилоҳ → [GLOSSARY](../GLOSSARY.md) · Қарорҳо → [DECISIONS](../DECISIONS.md) ·
> Assumptions → [ASSUMPTIONS](../ASSUMPTIONS.md) · Open Q → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

| | |
|---|---|
| **Phase** | 12 — Ecosystem |
| **Марҳилаи маҳсулот** | Ecosystem (Future) — **пас аз** Core (Phase 1–6) + Operations (7–9) + Intelligence (10) |
| **Status** | Draft · v0.1 · **Directional (самтдиҳанда)**, на build-ready |
| **Depends on** | Phase 6 (GA), Phase 7–9 (Operations: construction/procurement, docs, payments), Phase 10 (Intelligence) |
| **Blocks** | ҳеҷ чиз (охирин фазаи харитаи феълӣ) |
| **MVP?** | **НЕ.** Ҳозир **сохта намешавад** — ниг. [scope.md §7 Anti-scope](../00-vision/scope.md) |

> ⚠️ **Огоҳии эътимоднокӣ (confidence).** Ин фаза дар уфуқи 18–36 моҳа аст. Аксари
> ассумпшнҳои бозор, ҳуқуқӣ ва рақамӣ **тасдиқнашуда**-анд. Аз ин рӯ ин ҳуҷҷат
> **қарорҳои қатъӣ намесозад** — он scope-ро ҷудо мекунад, вобастагиҳоро сабт
> мекунад ва **Open Question**-ҳои асосиро барои омӯзиши минбаъда номбар мекунад.
> Ҳама чизи ин ҷо бе тасдиқи иловагӣ = **Assumption**.

---

## 1. Objective (Ҳадаф)

Дар охири ин phase BuildHub аз як **system of record**-и дохилӣ ба як
**network / platform** табдил меёбад, ки дар он тарафҳои беруна (partners) арзиш
илова мекунанд:

1. **Marketplace** — ҷои марказие, ки дар он ширкатҳои сохтмонӣ (Tenant) ба
   хидматҳо/маҳсулоти беруна дастрасӣ пайдо мекунанд, ва харидорон (Customer) ба
   хидматҳои молиявӣ дар назди харид.
2. **Suppliers (таъминкунандагон)** — каталоги маводи сохтмонӣ + RFQ (дархости
   нарх) + ордер, ки ба домени procurement/construction (Phase 7) пайваст мешавад.
3. **Experts (коршиносон)** — profil-и меъморон, дизайнерҳо, пудратчиён, ҳуқуқшиносон,
   нотариусҳо; ҷалб (engagement) ва баҳогузорӣ (rating).
4. **Banks / mortgage (бонк / ипотека)** — pre-qualification ва интиқоли (handoff)
   аризаи ипотека ба бонки шарик, аз саҳифаи Unit/Contract.
5. **Insurance (суғурта)** — маҳсулоти суғурта барои Unit/Customer (title, property,
   ҳаётӣ дар назди ипотека).
6. **Open platform** — public/partner API + webhook-ҳои берунӣ + (spike)
   баҳогузории ҷудокунии сервис (service extraction), агар domain-boundary-ҳо талаб
   кунанд.

**Натиҷаи асосӣ (outcome):** нави **revenue stream** (take-rate/lead-fee/subscription)
ва афзоиши **stickiness** — ширкат ва харидор дар дохили BuildHub бештар кор
мекунанд, зеро экосистема эҳтиёҷҳои ҳамҷаворро (мавод, коршинос, маблағгузорӣ,
суғурта) дар як ҷо мебандад.

**Метрикаи муваффақият (Assumption A-P12-1 — тасдиқ дар product/business):**
- ≥ N бонки шарик ва ≥ M таъминкунанда дар marketplace фаъол.
- ≥ X% аз contract-ҳои нав аз як хидмати marketplace истифода мебаранд (mortgage
  ё insurance).
- Take-rate/partner-fee ба ROI-и мусбати воҳиди платформа мерасад.
> Ададҳои аниқ = **Open Question OQ-P12-metrics** (→ [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)).

---

## 2. Scope — ба mini-release-ҳо ҷудо (Доираи phase)

Экосистема як «фаза»-и калон нест — он **як силсила интеграцияи мустақил** аст. Ба
6 release-и ҷудогона тақсим мешавад; ҳар кадом мустақилона deploy, тест ва
**go/no-go** мешавад (партнёр набошад — release таъхир меёбад, боқӣ намемонад).

| Release | Ном | Мазмуни асосӣ | Пешниёз |
|---|---|---|---|
| **R1** | Partner platform foundation | Partner registry, partner types, contract/agreement, outbound webhooks, marketplace shell (skeleton), partner onboarding + KYB | Phase 6 (GA) |
| **R2** | Suppliers marketplace | Supplier profile + material catalog + RFQ → quote → order, пайванд ба procurement (Phase 7) | R1, Phase 7 |
| **R3** | Experts marketplace | Expert profile (меъмор/дизайнер/пудратчӣ/ҳуқуқшинос/нотариус), engagement, rating/review | R1 |
| **R4** | Banks / mortgage | Bank partner, mortgage product catalog, pre-qualification, application handoff аз Unit/Contract, status callback | R1, Phase 4 (Contracts), Phase 8 (docs) |
| **R5** | Insurance | Insurance partner, product (title/property/life), quote → bind → policy, пайванд ба Contract/ипотека | R1, R4 |
| **R6** | Open platform | Public/partner REST API (scoped), API key/OAuth2 client, developer portal, 3rd-party app registry, (spike) service extraction | R1–R5 |

> **Тартиб (rationale):** R1 асос аст — бе моделҳои Partner/Agreement/Webhook ҳеҷ
> интеграция сохта намешавад. R2 (suppliers) аввал, зеро он **комилан дохилӣ**-ст
> (B2B, кам-регулятор) ва арзиши барвақт медиҳад. R3 ҳам кам-хавф. R4 (bank/ипотека)
> ва R5 (insurance) охир, зеро онҳо **баландтарин бори ҳуқуқӣ/регулятивӣ** доранд ва
> ба contract/hujjat (Phase 8) такя мекунанд. R6 (open platform) охирин, зеро он
> танҳо пас аз он ки domain-boundary-ҳо дар амал мустаҳкам шуданд, бехавф аст.
>
> **Trade-off:** аввал suppliers → демо-и барвақт, вале даромади калон (fee) аз
> mortgage дертар меояд. **Alternative (рад шуд):** аввал mortgage — вале бе R1 ва бе
> Phase 8-и мукаммал, интеграцияи бонк re-work ва хавфи compliance медиҳад.
>
> **Risk:** ҳар release ба **партнёри беруна** вобаста аст, ки берун аз назорати
> команда аст → тартиби воқеӣ метавонад аз рӯи **дастрасии партнёр** тағйир ёбад, на
> техника.

---

## 3. Out of scope (Берун аз доира — ҷудо нигоҳ дор)

- **Own payment gateway / эквайринги худӣ** — ниг. [scope.md](../00-vision/scope.md);
  дар master-roadmap ҳамчун 11.4 сабт, вале **ин ҷо не** — платформа фақат ба
  gateway-и мавҷуда (Phase 9) ё partner gateway такя мекунад, gateway-и худ намесозад.
- **Blockchain / smart-contract / tokenization** амволи ғайриманқул → рад
  ([scope.md Anti-scope](../00-vision/scope.md)).
- **Микросервис-decomposition ҳамчун ҳадаф** — фақат **spike/evaluate** дар R6, на
  refactor-и калон. Қарор боқӣ мемонад: **modular monolith**
  (→ [DECISIONS](../DECISIONS.md), [04-architecture/modular-monolith.md](../04-architecture/modular-monolith.md),
  [04-architecture/future-service-extraction.md](../04-architecture/future-service-extraction.md)).
- **Мустақиман зери литсензияи молиявӣ рафтан** (BuildHub бонк/суғуртакунанда
  **намешавад**) — платформа фақат **lead/handoff/оригинатсия** мекунад; ҳар қарори
  қарз/полис аз они партнёри литсензиядор аст. Ин **сарҳади ҳуқуқии қатъӣ** аст
  (OQ-P12-legal).
- **AI/scoring-и худ барои қарор дар бораи қарз** — скоринг → домени Intelligence
  (Phase 10); ин ҷо танҳо **интиқоли маълумот** ба скоринги партнёр.
- **B2C marketplace-и мустақим** (харидор → таъминкунанда бидуни ширкат) — берун; Tenant
  ҳамеша дар мобайн аст.
- **Тафсилоти домени procurement/construction** → Phase 7 (Operations). Ин ҷо танҳо
  **точки интеграции** (RFQ/order).

---

## 4. Dependencies (Вобастагиҳо)

**Дохилӣ (пеш аз оғоз бояд тайёр бошад):**

| Пешниёз | Чаро зарур | Ҳуҷҷат |
|---|---|---|
| Phase 6 — GA/hardening | платформаи устувор, multi-tenant пухта | [phase-6](./master-roadmap.md) |
| Phase 4 — Contracts | mortgage/insurance ба Contract пайваст | [contracts](../03-domains/contracts.md) |
| Phase 7 — Construction/Procurement | supplier order ба procurement пайваст | [master-roadmap](./master-roadmap.md) |
| Phase 8 — Docs/hujjatgardon | ариза/полис = ҳуҷҷати имзошаванда | [master-roadmap](./master-roadmap.md) |
| Phase 9 — Payments/эквайринг | fee/take-rate + partner payout | [master-roadmap](./master-roadmap.md) |
| Phase 10 — Intelligence | pre-qual data → скоринг (ихтиёрӣ) | [master-roadmap](./master-roadmap.md) |
| Integration architecture | outbound API/webhook, anti-corruption layer | [04-architecture/integration-architecture.md](../04-architecture/integration-architecture.md) |
| Webhook infra | outbound events ба партнёр | [06-api/webhooks.md](../06-api/webhooks.md) |
| Event architecture | domain events → marketplace | [04-architecture/event-architecture.md](../04-architecture/event-architecture.md) |
| Audit | ҳама handoff/consent append-only | [08-security/audit-policy.md](../08-security/audit-policy.md) |
| File security | ҳуҷҷати ариза/полис — signed URL | [08-security/file-security.md](../08-security/file-security.md) |

**Беруна (берун аз назорати команда — вобастагии **воқеии** сохтани phase):**
- Шартномаи тиҷоратӣ + техникӣ бо ҳар бонк/суғуртакунанда/таъминкунанда.
- Дастрасии **API-и партнёр** (аксари бонкҳои маҳаллӣ API-и оммавӣ надоранд →
  **OQ-P12-bankapi**: интеграция шояд file/email/manual bridge бошад, на REST).
- Чаҳорчӯбаи ҳуқуқӣ/литсензиявии интиқоли lead-и молиявӣ дар ҳудуди (TJ) —
  **OQ-P12-legal** (ниг. §12 Risks).

> **Assumption A-P12-2:** ҳеҷ як R2–R5 бе шартномаи имзошудаи партнёр оғоз намешавад.
> «Partner-ready» = **gate-и расмии go/no-go** барои ҳар release.

---

## 5. Deliverables (Таҳвилҳо аз рӯи release)

### R1 — Partner platform foundation
- `partners` domain (Django app-и нав) — Partner registry: юридикӣ, тип, статус, KYB.
- Partner **onboarding flow** (KYB — Know Your Business, санҷиши ҳуҷҷати юридикӣ).
- **Partner Agreement** — шартнома, комиссия/fee-модел (take-rate/lead-fee/flat),
  давра, статус (`active/suspended`).
- **Outbound webhook** subscription (партнёр ба event-ҳои BuildHub обуна мешавад).
- **Marketplace shell** — каталоги хидматҳо/партнёрҳо (skeleton, бе домен-и мушаххас).
- Super-admin UI барои тасдиқ/боздории партнёр.

### R2 — Suppliers marketplace
- Supplier profile + material catalog (SKU, воҳиди ченак, нарх, дастрасӣ).
- **RFQ (Request for Quote / дархости нарх)** → quote → order lifecycle.
- Order → пайванд ба procurement (Phase 7) domain event.
- Supplier rating/review (аз Tenant).

### R3 — Experts marketplace
- Expert profile: тип (`architect/designer/contractor/lawyer/notary`),
  ихтисос, минтақа, нарх, portfolio (файл).
- **Engagement** (ҷалб) lifecycle: request → proposal → accepted → completed.
- Rating/review дуҷониба (Tenant ↔ Expert).

### R4 — Banks / mortgage
- Bank partner + **mortgage product** catalog (нарх/фоиз, муҳлат, пешпардохт).
- **Pre-qualification** — санҷиши тахминии қобилият аз саҳифаи Unit/Contract (бе
  handoff-и маълумоти ҳассос то consent).
- **Application handoff** — интиқоли ариза ба бонк (бо **consent**-и харидор), бо
  package-и ҳуҷҷат (Phase 8).
- **Status callback** — бонк статуси аризаро бармегардонад (webhook/поллинг).
- Mortgage → пайванд ба Contract (шарти пардохт вобаста ба ипотека).

### R5 — Insurance
- Insurance partner + **product** (title / property / life-в-назди-ипотека).
- **Quote → bind → policy** lifecycle.
- Полис → пайванд ба Contract/Unit + шарти ипотека (R4).
- Policy renewal reminder (→ [notification-matrix](../02-product/notification-matrix.md)).

### R6 — Open platform
- **Public/partner REST API** — scoped, versioned, ба `endpoint-catalog` илова.
- **API key + OAuth2 client-credentials** барои партнёр/3rd-party app.
- **Developer portal** (docs аз drf-spectacular + sandbox).
- **3rd-party app registry** — app онбординг, scope/consent, rate-limit.
- **(Spike) service extraction** — баҳогузории ҷудокунии `partners`/`marketplace`
  ба сервиси алоҳида **агар** boundary талаб кунад (default = не).

---

## 6. Database changes (Тағйироти базаи маълумот)

> Ҳама ҷадвал **tenant-aware ё platform-level** аст. Диққат: **partner/marketplace
> сатҳи платформа** аст (cross-tenant), аммо **engagement/order/application** ба
> `company_id` (Tenant) бастаанд. Ин истиснои эҳтиёткоронаи қоидаи tenant-scoping
> аст → OQ-P12-tenancy, ниг. §9 Security.

**Каталоги пурраи entity → [05-data/entity-catalog.md](../05-data/entity-catalog.md)
(илова дар ин phase). Invariant → [05-data/invariants.md](../05-data/invariants.md).
Transitions → [05-data/status-transitions.md](../05-data/status-transitions.md).**

### R1 — асосӣ (platform-level, БЕ `company_id`)
```
partner(
  id, legal_name, type[bank|insurer|supplier|expert|other],
  status[pending|active|suspended|terminated], kyb_status,
  tax_id, contact, country, created_at, ... )

partner_agreement(
  id, partner_id FK, fee_model[take_rate|lead_fee|flat|subscription],
  fee_value(Decimal), currency, valid_from, valid_to, status, signed_doc_id )

partner_webhook(
  id, partner_id FK, url, secret(hash), event_types[], status, last_delivery_at )

partner_api_client(         -- R6, вале schema дар R1 омода
  id, partner_id FK, client_id, secret_hash, scopes[], rate_limit, status )
```

### R2 — suppliers (partner-level + tenant-level)
```
supplier_material(id, partner_id FK, sku, name, unit, price Decimal, currency, in_stock)
rfq(id, company_id FK, created_by, status[draft|sent|quoted|ordered|cancelled], ...)
rfq_line(id, rfq_id FK, material_ref, qty)
supplier_quote(id, rfq_id FK, partner_id FK, price Decimal, valid_to, status)
supplier_order(id, rfq_id FK, company_id FK, partner_id FK, total Decimal,
               status[placed|confirmed|shipped|delivered|cancelled],
               procurement_ref)  -- пайванд ба Phase 7
```

### R3 — experts (partner-level + tenant-level)
```
expert_profile(id, partner_id FK, expert_type, specialization[], region,
               rate Decimal, portfolio_file_ids[])
engagement(id, company_id FK, expert_partner_id FK,
           status[requested|proposed|accepted|in_progress|completed|cancelled],
           project_ref, fee Decimal)
review(id, subject_type[partner|company], subject_id, rating(1..5), text, author_ref)
```

### R4 — mortgage (tenant-level, PII-ҳассос)
```
mortgage_product(id, partner_id FK, name, rate Decimal, term_months, down_payment_pct)
mortgage_prequal(id, company_id FK, customer_id FK, unit_id FK, product_id FK,
                 result[eligible|ineligible|manual], estimated_amount Decimal, ts)
mortgage_application(id, company_id FK, customer_id FK, contract_id FK, product_id FK,
                     status[draft|submitted|under_review|approved|rejected|withdrawn],
                     partner_ref, consent_id FK, document_package_id)
consent(id, customer_id FK, scope[mortgage|insurance|data_share], partner_id,
        granted_at, revoked_at, ip, request_id)   -- append-only-ish
```

### R5 — insurance (tenant-level)
```
insurance_product(id, partner_id FK, type[title|property|life], premium_rule, currency)
insurance_quote(id, company_id FK, customer_id FK, unit_id FK, product_id FK,
                premium Decimal, valid_to, status)
insurance_policy(id, quote_id FK, company_id FK, partner_ref, policy_no,
                 status[bound|active|lapsed|cancelled], start, end, contract_id FK)
```

**Идомаи қоидаҳо:**
- **Money:** ҳама Decimal, currency-aware (TJS default, USD), НЕ float; correction =
  reversal (→ [DECISIONS](../DECISIONS.md)).
- **PII/consent:** `mortgage_*`, `consent` — маълумоти ҳассос; encryption at rest +
  минималсозӣ (→ [08-security/data-protection.md](../08-security/data-protection.md)).
- **Immutable:** `consent` бекор карда намешавад — revoke = сатри нав/timestamp.
- Ҳама тағйироти статус → append-only [audit_log](../08-security/audit-policy.md).

---

## 7. APIs (Интерфейсҳои барномавӣ)

> Каталоги комил → [06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) (илова).
> Принсипҳо → [06-api/api-principles.md](../06-api/api-principles.md) · Хатоҳо →
> [06-api/errors.md](../06-api/errors.md) · Idempotency →
> [06-api/idempotency.md](../06-api/idempotency.md) · Webhooks →
> [06-api/webhooks.md](../06-api/webhooks.md).

Ҳама зери `/api/v1/`, unified error envelope, pagination, RBAC (`domain.action`).

**Internal API (staff/super-admin):**
```
# R1 — partners (super-admin)
POST   /api/v1/partners
PATCH  /api/v1/partners/{id}            # status: activate/suspend
POST   /api/v1/partners/{id}/agreements
POST   /api/v1/partners/{id}/webhooks

# R2 — suppliers/RFQ (staff)
GET    /api/v1/marketplace/suppliers
POST   /api/v1/rfqs                      # Idempotency-Key
POST   /api/v1/rfqs/{id}/send
POST   /api/v1/rfqs/{id}/orders          # Idempotency-Key, optimistic lock

# R3 — experts
GET    /api/v1/marketplace/experts
POST   /api/v1/engagements

# R4 — mortgage
GET    /api/v1/mortgage/products
POST   /api/v1/units/{id}/mortgage/prequal
POST   /api/v1/mortgage/applications      # талаб: consent_id, Idempotency-Key
GET    /api/v1/mortgage/applications/{id}

# R5 — insurance
GET    /api/v1/insurance/products
POST   /api/v1/insurance/quotes
POST   /api/v1/insurance/quotes/{id}/bind # → policy, Idempotency-Key
```

**Partner-facing API (R6, OAuth2 client-credentials, scoped):**
```
GET    /api/partner/v1/applications/{ref}      # bank статуси худро мехонад
POST   /api/partner/v1/applications/{ref}/status  # callback: approved/rejected
GET    /api/partner/v1/rfqs                     # supplier RFQ-ҳои кушода
```

**Outbound webhooks (BuildHub → partner):** `mortgage.application.submitted`,
`insurance.quote.requested`, `rfq.created`, `order.placed` — бо HMAC signature,
retry + DLQ (→ [webhooks.md](../06-api/webhooks.md)).

> **Idempotency** барои ҳама unsafe repeatable (application submit, order place, bind)
> ҳатмист (→ [idempotency.md](../06-api/idempotency.md)). **Anti-corruption layer**:
> ҳеҷ формати партнёр ба домени дохилӣ мустақим ворид намешавад — mapping дар integration
> layer (→ [integration-architecture.md](../04-architecture/integration-architecture.md)).

---

## 8. Screens (Экранҳо)

> Frontend monorepo: `web-dashboard` (staff), `customer-portal` (харидор),
> `super-admin` (партнёр). Компонент → package `ui`; API → `api-client`.

| Screen | App | Release |
|---|---|---|
| Partner list / approve / suspend | super-admin | R1 |
| Partner agreement + fee model | super-admin | R1 |
| Marketplace home (каталоги хидматҳо) | web-dashboard | R1 |
| Supplier catalog + RFQ builder | web-dashboard | R2 |
| RFQ → quotes compare → order | web-dashboard | R2 |
| Expert directory + engagement | web-dashboard | R3 |
| Rating/review | web-dashboard | R3 |
| Mortgage products + prequal calculator | web-dashboard **+ customer-portal** | R4 |
| Mortgage application (бо consent) | customer-portal | R4 |
| Insurance quote + bind | web-dashboard / customer-portal | R5 |
| Policy list + renewal | customer-portal | R5 |
| Developer portal (API docs/sandbox) | public-website / super-admin | R6 |

> **Customer-portal** — mortgage/insurance ҳамон ҷое, ки харидор Unit/Contract-и
> худро мебинад; **consent-и возеҳ** пеш аз ҳар handoff-и маълумот.
> i18n: TJ + RU (→ [02-product/localization.md](../02-product/localization.md)).

---

## 9. Security (Амният)

> Асос → [08-security/security-overview.md](../08-security/security-overview.md) ·
> Threat model → [08-security/threat-model.md](../08-security/threat-model.md) (илова:
> STRIDE барои integration/partner) · Data protection →
> [08-security/data-protection.md](../08-security/data-protection.md).

Ин phase **сатҳи хавфро якбора баланд мебардорад**, зеро он аввалин бор
**маълумоти ширкат ва харидорро берун аз периметр** мефиристад:

- **Consent-first:** ҳеҷ PII (mortgage/insurance) бе `consent`-и сабтшуда ба партнёр
  намеравад. Consent = append-only, бо scope/partner/ip/request_id
  (→ [audit-policy](../08-security/audit-policy.md)).
- **Data minimization:** танҳо майдонҳои зарурӣ ба handoff; ниг.
  [data-protection.md](../08-security/data-protection.md).
- **Tenant isolation vs platform data:** partner/marketplace platform-level аст —
  engagement/order/application бояд ҳатман `company_id`-scoped боқӣ монад; санҷиши
  иловагӣ, зеро ин истисно аз [TenantScopedManager](../04-architecture/multi-tenancy.md)
  аст → **CRITICAL** cross-tenant leak хавф.
- **Outbound auth:** ба партнёр — mTLS/OAuth2; webhook — HMAC + timestamp (anti-replay).
- **Inbound partner API:** OAuth2 client-credentials, scope-и танг, rate-limit, IP allowlist.
- **Authorization пеш аз signing** барои ҳуҷҷати ариза/полис (→ [file-security.md](../08-security/file-security.md)).
- **Vendor risk:** ҳар партнёр = attack surface-и нав; санҷиши KYB + secret rotation.
- Permission: `partner.manage`, `mortgage.apply`, `insurance.bind` ва ғ. →
  [02-product/permissions-matrix.md](../02-product/permissions-matrix.md) (илова).

---

## 10. Tests (Санҷишҳо)

> Стратегия → [11-quality/](../11-quality/) (test-strategy). Ҳадафҳо:

- **Unit:** fee/take-rate ҳисоб (Decimal, currency), consent gate, status transitions.
- **Contract tests (партнёр-mock):** ҳар интеграция бо **sandbox/mock** партнёр — R4/R5
  бе бонки воқеӣ санҷида шавад (contract test + recorded fixtures).
- **Integration:** RFQ→order→procurement event; application→handoff→callback.
- **Idempotency:** такрори submit/order/bind натиҷаи дукарата насозад.
- **Security:** cross-tenant дастрасии engagement/application манъ (CRITICAL test);
  consent-less handoff манъ; webhook signature/replay.
- **Failure injection:** партнёр down/timeout → retry/DLQ, ҳолати `pending`, бе
  ҳолати номуайян (no orphan money).
- **E2E:** customer-portal mortgage journey бо consent (TJ + RU).
- **Load:** webhook fan-out ба N партнёр.

---

## 11. Acceptance criteria (Критерияи қабул — аз рӯи release)

**R1:** super-admin метавонад партнёр сабт/тасдиқ/боздорад; agreement бо fee-model
эҷод шавад; outbound webhook бо signature расонида + retry шавад; ҳама амал дар audit.

**R2:** Tenant RFQ месозад → ≥1 supplier quote → order; order procurement event
мебарорад (Phase 7); идемпотентӣ; rating сабт мешавад.

**R3:** Tenant эксперт меёбад → engagement месозад → тағйири статус то `completed`;
review дуҷониба; ҳама scoped ба `company_id`.

**R4:** аз Unit/Contract prequal ҳисоб мешавад; application **фақат бо consent**
фиристода мешавад; partner callback статусро нав мекунад; mortgage ба Contract
пайваст; PII минималсозӣ санҷида.

**R5:** quote→bind→policy; policy ба Contract/Unit пайваст; renewal reminder кор
мекунад; ҳама Decimal/currency.

**R6:** партнёр бо OAuth2 client-credentials дастрасии scoped дорад; rate-limit кор
мекунад; developer portal docs/sandbox дорад; service-extraction spike **қарори
ҳуҷҷатшуда** (ADR) медиҳад — build не.

**Умумӣ (ҳама R):** tenant isolation вайрон нашуд (CRITICAL), audit пур, error
envelope/idempotency мувофиқи [api-principles](../06-api/api-principles.md), i18n TJ+RU.

---

## 12. Risks (Хавфҳо — ҳар кадом rationale/mitigation)

| # | Хавф | Таъсир | Mitigation |
|---|---|---|---|
| RK-1 | **Ҳуқуқӣ/литсензиявӣ** — интиқоли lead-и молиявӣ дар (TJ) шояд литсензия/шарт талаб кунад | Blocker | OQ-P12-legal: машварати ҳуқуқӣ **пеш аз R4**; сарҳади «фақат handoff, на қарор» |
| RK-2 | **Партнёр API нест** (бонкҳои маҳаллӣ REST надоранд) | R4/R5 таъхир | fallback: file/email/manual bridge + anti-corruption layer; R1 webhook-agnostic |
| RK-3 | **PII leak** ба партнёр | CRITICAL/эътимод | consent-first, minimization, encryption, audit; §9 |
| RK-4 | **Cross-tenant leak** (partner platform-level ↔ tenant data) | CRITICAL | санҷиши иловагии scoping, тестҳои ҷудогона; OQ-P12-tenancy |
| RK-5 | **Vendor lock/дасти партнёр** — тартиби воқеӣ аз партнёр вобаста | Таъхири нақша | go/no-go gate per release; suppliers (кам-хавф) аввал |
| RK-6 | **Domain-boundary фишор** → васваси микросервис | Дур аз қарор | R6 spike фақат; modular monolith боқӣ ([future-service-extraction](../04-architecture/future-service-extraction.md)) |
| RK-7 | **Fee/пул** — take-rate/payout ба партнёр хатои молиявӣ | Молиявӣ | Decimal, reversal-only, immutable ledger (→ finance) |
| RK-8 | **Scope creep** — экосистема беохир | Ресурс | ҳар release партнёр-gated; scope-и ин ҳуҷҷат қатъӣ |

---

## 13. Definition of Done (Таърифи «Иҷрошуда»)

Release-и Ecosystem «Done» аст, вақте:

- [ ] Ҳама Acceptance criteria-и он release (§11) сабз.
- [ ] Партнёр(он)и воқеӣ ё sandbox-и расмӣ ба integration васл ва contract test сабз.
- [ ] **Consent + audit + tenant isolation** тестҳои CRITICAL сабз (бе истисно).
- [ ] Security review + threat-model илова тасдиқ ([threat-model](../08-security/threat-model.md)).
- [ ] Ҳуқуқӣ (R4/R5): sign-off-и ҳуқуқӣ дар бораи handoff (OQ-P12-legal баста).
- [ ] `endpoint-catalog`, `entity-catalog`, `permissions-matrix`, `notification-matrix`,
      `errors`, `status-transitions` **навсозӣ шуданд** (link, на такрор).
- [ ] Money-flow (fee/payout) Decimal/currency/reversal тест-шуда.
- [ ] i18n TJ+RU барои screen-ҳои нав.
- [ ] Idempotency + webhook retry/DLQ + failure-injection тест сабз.
- [ ] Runbook: партнёр down/timeout, secret rotation, consent revoke.
- [ ] **ADR** барои ҳар қарори калон (partner-model, service-extraction spike) →
      [14-decisions/](../14-decisions/).

---

## 14. Open questions (Саволҳои кушода)

> Пурра дар [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md). Асосиҳо:

- **OQ-P12-legal** — оё интиқоли lead-и молиявӣ дар (TJ) литсензия/шарти ҳуқуқӣ талаб
  мекунад? (blocker барои R4/R5).
- **OQ-P12-bankapi** — бонкҳои маҳаллӣ API-и интеграция доранд ё file/manual bridge?
- **OQ-P12-tenancy** — модели дурусти tenancy барои partner/marketplace (platform-level)
  vs tenant data — истисно чӣ гуна бехавф сохта шавад?
- **OQ-P12-metrics** — ададҳои аниқи муваффақият (партнёр, %, take-rate).
- **OQ-P12-feemodel** — fee-model асосӣ (take-rate/lead-fee/subscription)?
- **OQ-P12-serviceextract** — оё `partners`/`marketplace` ба сервиси ҷудо арзиш дорад?

---

### Cross-links
[master-roadmap](./master-roadmap.md) ·
[phase-2-properties](./phase-2-properties.md) ·
[integration-architecture](../04-architecture/integration-architecture.md) ·
[future-service-extraction](../04-architecture/future-service-extraction.md) ·
[webhooks](../06-api/webhooks.md) ·
[threat-model](../08-security/threat-model.md) ·
[scope (Anti-scope)](../00-vision/scope.md) ·
[GLOSSARY](../GLOSSARY.md) · [DECISIONS](../DECISIONS.md) ·
[ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)
