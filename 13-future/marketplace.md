# Future: Material Marketplace — Бозори масолеҳ (cross-tenant, Ecosystem phase)

> **Phase: 4 — Ecosystem (дуртарин уфуқ).** Ин ҳуҷҷат ба **BuildHub Core (Phase 1, MVP) НЕ** тааллуқ дорад ва ба **Operations (Phase 2)** ҳам НЕ. Ин **чашмандоз (vision-level design)** аст — қарори сохтани он ҳанӯз **қабул нашуда** (ниг. [../DECISIONS.md](../DECISIONS.md): микросервис/маркетплейс ҳоло НЕ). Мақсади ин файл — аз ҳозир **сарҳади тоза (boundary) байни Core ва marketplace**-ро кашидан, то модели домении дохилӣ ([../03-domains/suppliers.md](../03-domains/suppliers.md), [../03-domains/procurement.md](../03-domains/procurement.md)) бо тарзе сохта шавад, ки дертар marketplace бе шикастани архитектура «часпонда» шавад.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок аст.

Ҳуҷҷатҳои алоқаманд:
- Домени дохилии Suppliers (single-tenant) → [../03-domains/suppliers.md](../03-domains/suppliers.md) · Procurement → [../03-domains/procurement.md](../03-domains/procurement.md) · Payments/ledger → [../03-domains/payments.md](../03-domains/payments.md)
- Хоҳарфайлҳои ин папка: Supplier portal → [./suppliers.md](./suppliers.md) · Equipment rental → [./equipment-rental.md](./equipment-rental.md) · Experts & crews → [./experts-crews.md](./experts-crews.md)
- Vision/scope → [../00-vision/scope.md](../00-vision/scope.md) · [../00-vision/product-vision.md](../00-vision/product-vision.md) · Product map → [../02-product/product-map.md](../02-product/product-map.md) · Modules → [../02-product/modules.md](../02-product/modules.md)
- Roadmap → [../12-roadmap/master-roadmap.md](../12-roadmap/master-roadmap.md)
- Терминология → [../GLOSSARY.md](../GLOSSARY.md) · Multi-tenancy → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md) · Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)
- Threats → [../08-security/threat-model.md](../08-security/threat-model.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md) · ADR → [../14-decisions/](../14-decisions/)

---

## 1. Purpose (Мақсад)

**Material Marketplace** — платформаи **cross-tenant** (байни ширкатҳо), ки дар он:
- **Vendor** (таъминкунандаи мол/масолеҳ) як **аккаунти ягона** дорад ва **каталоги оммавӣ (public listings)** нашр мекунад;
- **Buyer** (ширкати сохтмонӣ — Tenant-и BuildHub) масолеҳро ҷустуҷӯ, муқоиса ва фармоиш медиҳад, ё **RFQ**-ро ба чанд vendor якбора мефиристад;
- BuildHub ҳамчун **бозоргардон (intermediary)** амал мекунад: order routing, commission, payout, dispute ва rating-и cross-tenant.

Ин домени бузурги нав аз домени дохилии `suppliers` бо як фарқи бунёдӣ ҷудо мешавад:

| | Internal `suppliers` (Operations) | Marketplace vendor (Ecosystem) |
|---|---|---|
| Соҳиби сабт | **Ширкат** (buyer) реестри худро нигоҳ медорад | **Vendor** аккаунти худро идора мекунад |
| Дидан | Танҳо як Tenant | Ҳама Tenant-ҳо (public) |
| Нарх | Дастӣ ворид ё quote | Vendor худ нашр мекунад, live |
| Rating | Хусусӣ, дохили як ширкат | Ҷамъшуда аз ҳама buyer-ҳо (cross-tenant) |
| Пул | AP ledger дохилӣ | Marketplace order + commission + payout |

> **Мақсади сарҳадӣ:** BuildHub Core **бе marketplace** пурра кор мекунад. Marketplace **иловаи болоӣ (opt-in layer)** аст, на дохили демандҳои асосӣ.

Ин домен **ҷавобгар нест** барои: реестри дохилии таъминкунандаи як ширкат (→ [../03-domains/suppliers.md](../03-domains/suppliers.md)), procure-to-pay-и дохилӣ (→ [../03-domains/procurement.md](../03-domains/procurement.md)), иҷораи техника (→ [./equipment-rental.md](./equipment-rental.md)), кироя кардани мутахассис/бригада (→ [./experts-crews.md](./experts-crews.md)).

---

## 2. Scope (Доира) — сарҳад аз Core

**In scope (Ecosystem phase):**
- **Vendor listings** — каталоги оммавии мол бо нарх, воҳид, мавҷудӣ, lead time, минтақаи таҳвил.
- **Discovery** — ҷустуҷӯ/филтр/муқоисаи масолеҳ аз рӯи категория, нарх, минтақа, rating.
- **RFQ marketplace** — buyer як RFQ месозад → ба N vendor фиристода мешавад → quote-ҳо баргашта муқоиса мешаванд.
- **Marketplace order** — фармоиши расмӣ тавассути платформа (ё «off-platform» бо танҳо lead-referral — ниг. О-MKT-2).
- **Commission** — фоизи BuildHub аз ҳар order/GMV.
- **Payout** — интиқоли пул ба vendor пас аз тасдиқи таҳвил (escrow-like).
- **Disputes** — ҳалли баҳс (мол нарасид/вайрон/дигар).
- **Ratings & reviews** — баҳои cross-tenant ба vendor.

**Out of scope (ҳатто дар Ecosystem):**
- Худи логистика/интиқоли ҷисмонии мол (BuildHub оператори наклиёт нест — Assumption A-MKT-1).
- Гумрук, сертификатсияи мол, кафолати сифати техникии масолеҳ.
- Пардохти дохилӣ (буён ба ширкат) — ин AR аст, → [../03-domains/payments.md](../03-domains/payments.md).
- Bank/mortgage/insurance integration (NOT MVP, ва ҳатто ин ҷо танҳо тавассути gateway).

**Аз Core чӣ мемонад (boundary invariant):**
1. Domain `suppliers` набояд **ба marketplace вобастагии сахт** дошта бошад. Пайванд танҳо тавассути **optional adapter** (`marketplace_vendor_ref`) — nullable FK/ID, на хидмати ҳатмӣ.
2. Marketplace **аз tenant isolation берун** аст — ин навъи нави контекст (cross-tenant public plane). Он бояд ҳамчун **bounded context/service алоҳида** сохта шавад, на дар дохили modular monolith-и Core (→ §14, Open Question O-MKT-1).
3. Ledger-и Core (AP/AR) ва **marketplace settlement ledger** ҷудоянд; танҳо тавассути **reconciliation event** пайваст мешаванд.

---

## 3. Actors (Иштирокчиён)

| Actor | Кӣ | Нақш дар marketplace |
|---|---|---|
| Buyer (ширкати сохтмонӣ) | Tenant-и BuildHub | ҷустуҷӯ, RFQ, order, dispute, review |
| Vendor / Merchant | таъминкунандаи мустақил (метавонад худ Tenant набошад) | listing, quote response, order fulfillment, payout |
| Vendor staff | кормандони vendor | идораи каталог/order (нақшҳои дохили vendor account) |
| Marketplace operator (BuildHub) | админ-платформа | moderation, dispute arbitration, commission config, payout release |
| Payment provider | gateway берунӣ | коркарди пардохт/payout (BuildHub gateway-и худ надорад) |

> Buyer ва Vendor метавонанд **ҳам як шахси ҳуқуқӣ** бошанд дар нақшҳои гуногун (ширкат ҳам масолеҳ мехарад, ҳам мефурӯшад). Идентитӣ бояд **role-based**, на entity-based ҷудо шавад.

---

## 4. Definitions (Истилоҳот)

Ниг. [../GLOSSARY.md](../GLOSSARY.md). Истилоҳҳои нави marketplace (номзад барои GLOSSARY ҳангоми фаъол шудани фаза):

- **Vendor / Merchant** — фурӯшандаи масолеҳ дар marketplace (фарқ аз `Supplier`-и дохилӣ).
- **Listing** — воҳиди нашршудаи каталог (як SKU/мол бо нарх ва шартҳо).
- **Marketplace RFQ** — дархости нарх аз buyer, дар сатҳи cross-tenant (фарқ аз RFQ-и дохилии procurement).
- **Marketplace Order** — фармоиши тавассути платформа сабтшуда, ки commission/payout-ро ба вуҷуд меорад.
- **GMV (Gross Merchandise Value)** — маблағи умумии фурӯш тавассути платформа (метрикаи асосии бизнес).
- **Commission (take rate)** — фоизи BuildHub аз GMV.
- **Payout** — интиқоли пул ба vendor.
- **Escrow / hold** — нигоҳдории муваққатии пул то тасдиқи таҳвил.
- **Dispute** — баҳси buyer↔vendor дар бораи order.

---

## 5. Business rules (Қоидаҳо — ecosystem-level)

- **BR-MKT-1:** Listing танҳо пас аз **moderation/verification**-и vendor нашр мешавад (anti-fraud).
- **BR-MKT-2:** Order танҳо ба listing-и **ACTIVE** ва vendor-и **VERIFIED** имконпазир аст.
- **BR-MKT-3:** Commission аз рӯи **snapshot**-и rate дар лаҳзаи order ҳисоб мешавад (тағйири баъдии rate ба order-и кӯҳна таъсир намекунад — immutability).
- **BR-MKT-4:** Payout танҳо пас аз **delivery confirmation** ё гузаштани **auto-confirm window** (масалан 7 рӯз) ва набудани dispute кушода release мешавад.
- **BR-MKT-5:** Ҳангоми dispute — payout **frozen** то ҳалли operator.
- **BR-MKT-6:** Rating-ро танҳо **buyer-и order-и completed** гузошта метавонад (verified purchase only) — зидди fake review.
- **BR-MKT-7:** Пул ҳама Decimal, currency-aware (TJS default, USD); commission = round(order_total × rate, 2) бо reversal барои correction (мутобиқ ба [../DECISIONS.md](../DECISIONS.md), money rule).
- **BR-MKT-8:** Vendor ва Buyer-и як order **набояд як шахси ҳуқуқӣ** бошанд (self-dealing/commission-farming манъ) — Open Question O-MKT-3.

---

## 6. Data model (Модели маълумот — эскиз, cross-tenant plane)

> ⚠️ Ин ҷадвалҳо дар **plane-и cross-tenant** мезиянд — на дар `company_id`-scoped tenant DB-и Core. Барои марз ниг. §14.

```
Vendor            (id, legal_name, status[DRAFT|PENDING|VERIFIED|SUSPENDED|BANNED],
                   owner_account_id, kyc_ref, default_currency, payout_method_ref,
                   rating_avg, rating_count, created_at)
Listing           (id, vendor_id→Vendor, material_ref?, title, category, unit,
                   price, currency, min_qty, lead_time_days, delivery_regions[],
                   status[DRAFT|ACTIVE|PAUSED|ARCHIVED], moderation_state, updated_at)
MarketRFQ         (id, buyer_company_id, buyer_user_id, title, category, qty, unit,
                   delivery_region, needed_by, status[OPEN|CLOSED|AWARDED|CANCELLED],
                   created_at, expires_at)
MarketRFQTarget   (id, rfq_id→MarketRFQ, vendor_id→Vendor, invited_at)
MarketQuote       (id, rfq_id→MarketRFQ, vendor_id→Vendor, price, currency, valid_until,
                   lead_time_days, notes, status[SUBMITTED|WITHDRAWN|ACCEPTED|REJECTED])
MarketOrder       (id, buyer_company_id, vendor_id→Vendor, source[LISTING|RFQ],
                   quote_id?, total_amount, currency, commission_rate_snapshot,
                   commission_amount, status[…§7], escrow_state, created_at)
MarketOrderLine   (id, order_id, listing_id?, description, qty, unit_price, line_total)
SettlementEntry   (id, order_id, type[CHARGE|COMMISSION|PAYOUT|REFUND|REVERSAL],
                   amount, currency, direction[DR|CR], provider_ref, created_at)  # immutable ledger
Payout            (id, vendor_id, order_id?, amount, currency, status[PENDING|RELEASED|FAILED|REVERSED],
                   released_at, provider_ref)
Dispute           (id, order_id→MarketOrder, opened_by[BUYER|VENDOR], reason_code,
                   status[OPEN|IN_REVIEW|RESOLVED_BUYER|RESOLVED_VENDOR|CANCELLED],
                   resolution_note, resolved_by, created_at)
Review            (id, order_id, vendor_id, buyer_company_id, rating[1..5], comment,
                   status[PUBLISHED|HIDDEN], created_at)  # verified purchase only
```

**Пайванд ба Core (adapter, nullable):** дар домени дохилӣ `Supplier.marketplace_vendor_ref` (nullable) ва `PurchaseOrder.market_order_ref` (nullable) — то buyer битавонад marketplace order-ро ба procure-to-pay-и дохилии худ пайванд кунад (GRN/3-way match). Ин пайванд **ихтиёрӣ** аст.

---

## 7. Workflow (Ҷараёнҳо)

**Vendor onboarding:** `DRAFT → PENDING (submit KYC) → VERIFIED (operator approve) → SUSPENDED/BANNED (policy)`.

**RFQ marketplace:** `buyer creates MarketRFQ → invite N vendors → vendors submit MarketQuote → buyer compares → buyer accepts one → MarketOrder`.

**MarketOrder lifecycle (state table):**

| Ҳолат | Маъно | Гузариши баъдӣ |
|---|---|---|
| CREATED | order сохта шуд | → PAYMENT_HELD ё CANCELLED |
| PAYMENT_HELD | пул escrow-шуд (charge+commission calc) | → CONFIRMED_BY_VENDOR / CANCELLED |
| CONFIRMED_BY_VENDOR | vendor қабул кард | → SHIPPED |
| SHIPPED | таҳвил оғоз шуд | → DELIVERED |
| DELIVERED | buyer тасдиқ кард ё auto-confirm | → COMPLETED / DISPUTED |
| DISPUTED | баҳс кушода шуд | → COMPLETED / REFUNDED |
| COMPLETED | payout release, review имконпазир | (terminal) |
| REFUNDED | пул баргашт (reversal) | (terminal) |
| CANCELLED | пеш аз confirm бекор | (terminal) |

**Settlement:** дар `COMPLETED` → `Payout(amount = total − commission)` ба vendor RELEASED; `SettlementEntry`-ҳо immutable, correction = REVERSAL (сторно), мутобиқ ба ledger rule-и [../03-domains/payments.md](../03-domains/payments.md).

---

## 8. Permissions (Иҷозатҳо)

Формати `domain.action` (→ [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md)). Номзадҳо: `marketplace.listing.view/create/moderate`, `marketplace.rfq.create/quote`, `marketplace.order.place/confirm/dispute`, `marketplace.payout.release`, `marketplace.vendor.verify`. Scope: buyer-side scope = `company`; vendor-side scope = `vendor_account`; operator = platform-level (super-admin app).

---

## 9. API (эскиз)

REST `/api/v1/marketplace/...` (ё **service алоҳида** бо host-и худ — ниг. §14). Намунаҳо: `GET /marketplace/listings?category=&region=`, `POST /marketplace/rfqs`, `POST /marketplace/rfqs/{id}/quotes`, `POST /marketplace/orders` (Idempotency-Key ҳатмӣ — money op), `POST /marketplace/orders/{id}/confirm`, `POST /marketplace/orders/{id}/disputes`, `POST /marketplace/vendors/{id}/reviews`. Error envelope ва pagination мутобиқ ба [../06-api/errors.md](../06-api/errors.md).

---

## 10. Events (Ҳодисаҳо)

Cross-context events (мутобиқ ба [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)): `marketplace.order.placed`, `marketplace.order.completed`, `marketplace.payout.released`, `marketplace.dispute.opened/resolved`, `marketplace.review.published`. Core танҳо ба `order.completed`-и order-и худ subscribe мешавад (барои GRN reconciliation) — **loose coupling**.

---

## 11–12. Validation & Edge cases

- Idempotency барои order/payout (double-charge/double-payout манъ).
- Quote бо `valid_until` гузашта → accept манъ.
- Vendor SUSPENDED ҳангоми order дар escrow → payout hold, order handle special.
- Currency mismatch buyer↔vendor → FX snapshot дар лаҳзаи order (Open Question O-MKT-4).
- Partial delivery/partial dispute → partial refund + reversal.
- Auto-confirm race бо dispute → dispute бартарӣ дорад.

## 13. Failure scenarios

Payment provider timeout ҳангоми escrow → order дар PAYMENT_HELD боқӣ, retry idempotent. Payout provider fail → `Payout.FAILED`, alert operator, reconciliation. Split-brain байни Core reconciliation ва settlement ledger → source of truth = settlement ledger; Core танҳо read-projection.

## 14. Security & Architecture boundary (МУҲИМ)

- **Cross-tenant plane:** marketplace **аз tenant isolation-и Core берун** аст. Он **набояд** дар modular monolith-и Core бо `TenantScopedManager` ҷойгир шавад — зеро моҳиятан cross-company аст. Тавсия: **bounded context/service алоҳида** (эҳтимол аввалин ҷои воқеии микросервис дар BuildHub) — ниг. [../DECISIONS.md](../DECISIONS.md) (микросервис ҳоло НЕ) ва **Open Question O-MKT-1**.
  - *Rationale:* аралаш кардани cross-tenant plane бо tenant DB хатари **cross-tenant data leak** (CRITICAL, [../08-security/threat-model.md](../08-security/threat-model.md)) месозад.
  - *Trade-off:* сервиси ҷудо = мураккабии deploy/ops зиёд, вале изоляцияи хатар қавӣ.
  - *Risk:* eventual consistency байни Core ва marketplace.
  - *Alternative:* «schema-separated module» дар ҳамон монолит бо public plane-и алоҳида — сода, вале хатари омехташавии query баланд.
- **KYC/AML:** vendor verification, anti-money-laundering барои payout — регулятивӣ, эҳтимол Open Question ҳуқуқӣ дар Тоҷикистон.
- **Fraud:** fake listing, fake review, self-dealing (BR-MKT-8), commission farming.
- **Payment:** BuildHub gateway-и худ надорад ([../DECISIONS.md](../DECISIONS.md)) — payout тавассути provider берунӣ.

## 15. Audit

Ҳама амали money/state дар append-only audit (→ [../03-domains/audit.md](../03-domains/audit.md)) + settlement ledger immutable. Dispute resolution ва payout release бояд actor+reason сабт кунанд.

## 16–17. Performance & Testing

Discovery/search эҳтимол ба engine-и ҷудо (OpenSearch/Elastic) ниёз дорад — на PG LIKE. Contract testing байни Core adapter ва marketplace service; property-based тест барои settlement math (sum(commission)+sum(payout)+sum(refund)=charge).

## 18. Risks

- **R1:** Chicken-and-egg (бе vendor buyer нест, бе buyer vendor нест) — марз бизнес, на техникӣ.
- **R2:** Regulatory (пардохти cross-tenant, KYC/AML дар TJ) номаълум.
- **R3:** Аз tenant-isolation-и Core берун баромадан хатари бехатарии калон.
- **R4:** Scope creep — marketplace метавонад тамоми продуктро аз Core-и аслӣ дур кунад.

## 19. Open questions

- **O-MKT-1:** Marketplace = сервиси ҷудо ё module? (архитектура) → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- **O-MKT-2:** On-platform payment ё танҳо lead/referral (BuildHub commission аз order ё аз subscription)?
- **O-MKT-3:** Self-dealing detection чӣ гуна?
- **O-MKT-4:** Multi-currency FX snapshot policy.
- **O-MKT-5:** Регулятивӣ — оё BuildHub ба payment-agent/marketplace-operator табдил ёфта метавонад дар TJ?

## 20. Acceptance (барои фаъол шудани фаза)

- [ ] O-MKT-1 (архитектура) ва O-MKT-5 (регулятивӣ) ҳал шуданд.
- [ ] Core domain `suppliers`/`procurement` танҳо тавассути nullable adapter пайванд — бе вобастагии сахт (тасдиқи boundary).
- [ ] Settlement ledger immutable + reversal.
- [ ] Verified-purchase-only review.
- [ ] Cross-tenant plane аз tenant DB ҷудо (бе имкони cross-tenant leak).

> **Assumption A-MKT-1:** BuildHub логистикаро идора намекунад. **Assumption A-MKT-2:** Payout тавассути provider берунӣ. Ҳама номаълумҳо → Open Questions боло, на факт.
