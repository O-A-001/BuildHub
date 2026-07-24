# Future: Supplier / Vendor Portal — Портали таъминкунанда (self-service, cross-tenant)

> **Phase: 4 — Ecosystem.** Ин файл **не** домени дохилии `suppliers` аст (он аллакай тарҳрезӣ шуда: [../03-domains/suppliers.md](../03-domains/suppliers.md), фазаи Operations, single-tenant). Ин файл он **қисми оянда**-ро тавсиф мекунад, ки дар он **худи таъминкунанда** ба BuildHub ворид мешавад ва аккаунти худро идора мекунад — яъне **Vendor portal** ҳамчун тарафи фурӯшандаи [./marketplace.md](./marketplace.md). Мақсад: аниқ кардани он, ки **аз домени `suppliers` чӣ дар Core/Operations мемонад ва чӣ ба portal-и cross-tenant мегузарад**.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс.

Ҳуҷҷатҳои алоқаманд:
- Домени дохилии Suppliers (single-tenant, source of truth) → [../03-domains/suppliers.md](../03-domains/suppliers.md)
- Procurement (procure-to-pay) → [../03-domains/procurement.md](../03-domains/procurement.md) · Warehouses/Inventory → [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md)
- Marketplace (родительский future) → [./marketplace.md](./marketplace.md) · Equipment rental → [./equipment-rental.md](./equipment-rental.md) · Experts & crews → [./experts-crews.md](./experts-crews.md)
- Auth (customer/staff, барои vendor identity) → [../03-domains/accounts-memberships.md](../03-domains/accounts-memberships.md) · Multi-tenancy → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md)
- Терминология → [../GLOSSARY.md](../GLOSSARY.md) · Threats → [../08-security/threat-model.md](../08-security/threat-model.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Purpose (Мақсад)

Дар модели дохилӣ таъминкунандаро **ширкат (buyer)** идора мекунад: profile, каталог, quote-ро **корманди снабженец дастӣ** ворид мекунад ([../03-domains/suppliers.md](../03-domains/suppliers.md)). **Vendor Portal** ин масъулиятро **чаппа мекунад (invert)**: худи таъминкунанда ворид шуда:
- profile-и худро эҷод/нав мекунад (self-service onboarding + KYC);
- каталоги худро (catalog/price list) нашр ва нав мекунад;
- ба RFQ-и ширкатҳо **quote** ҷавоб медиҳад;
- order-ро қабул/иҷро мекунад ва статусро нав мекунад;
- ҳуҷҷат (шартнома, сертификат, реквизит) бор мекунад;
- payout/пардохт ва баҳои худро (rating) мебинад.

> **Марз (boundary):** ин portal танҳо ҳамроҳ бо [./marketplace.md](./marketplace.md) маъно дорад — зеро моҳиятан **cross-tenant** аст (як vendor ба чанд ширкат хидмат мекунад). Бе marketplace, portal-и алоҳида арзиши кам дорад.

---

## 2. Scope — «Аз домени suppliers чӣ мемонад?»

Ҷадвали тақсимоти масъулият байни се қабат:

| Қобилият | Core `suppliers` (Operations, single-tenant) | Vendor Portal (Ecosystem) |
|---|---|---|
| Supplier record | ширкат реестри хусусии худро нигоҳ медорад | vendor global profile-и худро идора мекунад |
| Catalog/price | снабженец дастӣ ё Excel ворид | vendor худ нашр/нав мекунад (live) |
| Quote | дастӣ аз email/қоғаз ворид | vendor тавассути portal ҷавоб медиҳад |
| Order status | ширкат PO-ро пайгирӣ мекунад | vendor худ статус нав мекунад |
| Debt/AP | ledger-и дохилии ширкат | vendor payout/statement-и худро мебинад |
| Rating | хусусӣ, дохили як ширкат | ҷамъшуда cross-tenant (мебинад/ҷавоб медиҳад) |
| Identity | корманди ширкат | **аккаунти алоҳидаи vendor** |

**Хулоса — дар Core/Operations БОҚӢ мемонад (source of truth):**
- Реестри дохилии Supplier-и ҳар ширкат ва AP ledger → ҳамеша дар [../03-domains/suppliers.md](../03-domains/suppliers.md). Portal онро **иваз намекунад**.
- Procure-to-pay workflow, GRN, 3-way match → [../03-domains/procurement.md](../03-domains/procurement.md).
- Rating-и хусусии як ширкат → дохилӣ.

**Ба Portal мегузарад (нав):**
- Vendor identity/account (алоҳида аз staff/customer).
- Global VendorProfile + self-published catalog.
- Quote response UI + order fulfillment UI + payout view.
- Cross-tenant rating (мебинад, ҷавоб медиҳад).

**Out of scope:** пардохти дохилии буён, логистика, худи marketplace matching engine (→ [./marketplace.md](./marketplace.md)).

---

## 3. Actors

| Actor | Нақш |
|---|---|
| Vendor owner | соҳиби аккаунти vendor — onboarding, billing, staff invite |
| Vendor manager | каталог/quote/order идора |
| Vendor fulfillment | статуси order/таҳвил нав мекунад |
| Buyer (ширкат) | RFQ мефиристад, order медиҳад (тарафи Core) |
| Operator (BuildHub) | verification, moderation, dispute |

---

## 4. Definitions

- **Vendor account** — идентитии cross-tenant-и таъминкунанда (фарқ аз `Supplier` record-и дохилии ширкат).
- **VendorProfile** — маълумоти оммавии таъминкунанда (номи ҳуқуқӣ, категория, минтақа, реквизит).
- **Published catalog** — рӯйхати мол/нархи нашршуда (≡ Listing дар [./marketplace.md](./marketplace.md)).
- **Quote response** — ҷавоби vendor ба RFQ.

Пайванд: `Supplier.marketplace_vendor_ref` (nullable, дар Core) → VendorProfile.id. Як VendorProfile метавонад бо **бисёр** Supplier record (дар ширкатҳои гуногун) пайваст бошад — one-to-many across tenants.

---

## 5. Business rules

- **BR-VP-1:** Vendor account identity аз staff/customer identity **комилан ҷудо** (навъи нави principal) — [../03-domains/accounts-memberships.md](../03-domains/accounts-memberships.md).
- **BR-VP-2:** Catalog publish танҳо пас аз verification (KYC) → [./marketplace.md](./marketplace.md) BR-MKT-1.
- **BR-VP-3:** Vendor **набояд** ба tenant DB-и ягон ширкат дастрасӣ дошта бошад — танҳо ба order/RFQ-ҳое, ки ба ӯ равона шудаанд (scoped view).
- **BR-VP-4:** Тағйири нарх дар catalog ба order-и мавҷуда таъсир намекунад (price snapshot дар order).
- **BR-VP-5:** Vendor метавонад ба rating-и худ **ҷавоби оммавӣ** нависад, вале rating-ро тағйир дода наметавонад.

---

## 6. Data model (эскиз, cross-tenant plane)

```
VendorAccount    (id, owner_identity_id, legal_name, status, kyc_ref, created_at)
VendorProfile    (id, account_id, display_name, category[], regions[], requisites_json,
                  rating_avg, rating_count, verified_at)
VendorUser       (id, account_id, identity_id, role[OWNER|MANAGER|FULFILLMENT])
VendorCatalogItem(id, profile_id, material_ref?, title, unit, price, currency,
                  min_qty, lead_time_days, status)          # ≡ Listing
VendorQuote      (id, market_rfq_id, profile_id, price, currency, valid_until, status)
VendorDocument   (id, profile_id, kind[CONTRACT|CERT|LICENSE|BANK], file_ref, verified)
```

Файлҳо: private bucket + signed URL, authorization ПЕШ аз signing ([../DECISIONS.md](../DECISIONS.md), files rule).

---

## 7. Workflow

**Onboarding:** `sign-up → fill profile → upload KYC docs → operator verify → VERIFIED → publish catalog`.
**Quote:** `receive MarketRFQ (invited) → submit VendorQuote → accepted → order appears → fulfill → status updates`.
Order/payout lifecycle → сарраёни [./marketplace.md](./marketplace.md) §7.

## 8. Permissions

`vendor.profile.edit`, `vendor.catalog.publish`, `vendor.quote.submit`, `vendor.order.update`, `vendor.payout.view`. Scope = `vendor_account`. Operator: `vendor.verify`, `vendor.moderate` (super-admin app).

## 9. API

Portal эҳтимол **frontend app-и алоҳида** (монанди `customer-portal` дар monorepo → [../DECISIONS.md](../DECISIONS.md)) — номзад `vendor-portal`. API `/api/v1/vendor/...`: `PUT /vendor/profile`, `POST /vendor/catalog`, `POST /vendor/quotes`, `PATCH /vendor/orders/{id}`, `GET /vendor/payouts`. Auth: vendor JWT (алоҳида аз staff/customer token).

## 10. Events

`vendor.verified`, `vendor.catalog.updated`, `vendor.quote.submitted`, `vendor.order.status_changed` → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md).

## 11–13. Validation / Edge cases / Failure

- Verification pending → catalog ноаён.
- Vendor bound ба чанд ширкат бо номи гуногун → profile ягона, mapping per-tenant.
- Vendor account delete ҳангоми order фаъол → soft-block то settle.
- Duplicate legal entity (fraud) → operator merge/ban.

## 14. Security

- Vendor = навъи нави principal → бояд **ба tenant isolation-и Core дастрасӣ надошта бошад** (хатари cross-tenant leak, [../08-security/threat-model.md](../08-security/threat-model.md)).
- KYC/document verification, реквизити бонкӣ = PII → шифр/дастрасии маҳдуд.
- Vendor имперсонация → device/session mgmt мисли customer OTP flow ([../DECISIONS.md](../DECISIONS.md)).

## 15. Audit

Amali profile/catalog/quote/order status → append-only audit ([../03-domains/audit.md](../03-domains/audit.md)) бо actor=vendor_user.

## 16–17. Performance & Testing

Catalog search bulk → search engine (мисли marketplace). Contract test: portal ↔ marketplace ↔ Core adapter.

## 18. Risks

- **R1:** Дубораи модели `suppliers` — хатари ду source of truth. Boundary §2 бояд қатъӣ.
- **R2:** Vendor identity аз staff/customer омехта шавад → нақзи бехатарӣ.
- **R3:** Бе marketplace portal танҳо арзиши кам — вобастагӣ ба [./marketplace.md](./marketplace.md).

## 19. Open questions

- **O-VP-1:** Vendor identity дар ҳамон auth service ё алоҳида? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- **O-VP-2:** Як VendorProfile ↔ бисёр Supplier record — merge/mapping policy.
- **O-VP-3:** Оё Core `suppliers` метавонад catalog-и marketplace-ро «import» кунад (nullable adapter)?

## 20. Acceptance

- [ ] Boundary §2 тасдиқ — Core `suppliers` source of truth боқӣ.
- [ ] Vendor principal ҷудо ва аз tenant DB маҳрум.
- [ ] Танҳо ҳамроҳ бо [./marketplace.md](./marketplace.md) фаъол мешавад.

> **Assumption A-VP-1:** Vendor portal танҳо баъд аз marketplace маъно дорад. Номаълумҳо → Open Questions боло.
