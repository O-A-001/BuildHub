# Mortgage & Banks (Ипотека ва бонкҳо) — FUTURE

> **Статус:** FUTURE (Марҳилаи 4 — Ecosystem). **NOT MVP.**
> Ин ҳуҷҷат нақшаи ояндаро тасвир мекунад. Дар MVP ҳеҷ як endpoint, jadval ё integration аз ин ҷо сохта **намешавад**. Ҳадаф — танҳо тавре тарҳрезии Core, ки баъдтар илова кардани ин модул **бе rewrite** имконпазир бошад.
> Ниг: [ecosystem-boundaries.md](./ecosystem-boundaries.md) · [../DECISIONS.md](../DECISIONS.md) · [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)

---

## 1. Purpose (Мақсад)

Имкон додан, ки харидор (Customer) як Unit-ро тавассути **ипотека (mortgage)** аз бонки шарик (partner bank) харидорӣ кунад — бидуни он ки аз BuildHub берун равад. BuildHub ҳамчун **origination channel** (канали пешниҳод) амал мекунад: офертаҳои бонкро нишон медиҳад, дархостро (application) ҷамъ мекунад, ҳуҷҷатҳоро мефиристад ва status-и қарорро (decision) пайгирӣ мекунад.

BuildHub **бонк нест ва қарори кредитӣ намедиҳад**. Ҳама scoring, underwriting ва тасдиқ дар тарафи бонк. BuildHub = broker/aggregator layer.

## 2. Scope (Доира)

**Дар доира (in scope, future):**
- Каталоги офертаҳои ипотекии бонкҳои шарик (rate, term, down-payment, eligibility).
- Пеш-ҳисоб (pre-calculation / калкулятор) барои як Unit бо нархи ҷорӣ.
- Сохтани mortgage application аз рӯи Booking/Unit-и мавҷуда.
- Фиристодани ҳуҷҷатҳо (KYC, даромад) ба бонк тавассути adapter.
- Пайгирии status-и қарор ва reflect кардани он дар CRM/Booking.

**Берун аз доира (out of scope):**
- Худи core banking, disbursement, escrow, loan servicing.
- Credit scoring дар тарафи BuildHub.
- Payment gateway-и худӣ (ниг. [../DECISIONS.md](../DECISIONS.md) — NOT MVP).
- Ҳуқуқи қарзӣ, кафолат, суғуртаи ҳатмӣ (ниг. [insurance.md](./insurance.md)).

## 3. Actors (Иштирокчиён)

| Actor | Нақш |
|---|---|
| **Customer (харидор)** | Оферта интихоб мекунад, дархост медиҳад, ҳуҷҷат бор мекунад (тавассути Customer Portal). |
| **Sales manager** | Аз номи харидор pre-calc месозад, application-ро ҳамроҳӣ мекунад. |
| **Company (Tenant)** | Партнёрии бонкро танзим мекунад, comission-ро дида мебарояд. |
| **Partner Bank (external)** | Оферта медиҳад, дархостро баррасӣ мекунад, қарор мебарорад. **Vendor** дар marketplace. |
| **BuildHub platform** | Adapter, routing, audit, notification. |

## 4. Definitions (Таърифҳо)

- **MortgageOffer** — маҳсули кредитии як бонк (rate, term, LTV limit, шартҳои eligibility). Оммавӣ/нимоммавӣ.
- **MortgageApplication** — дархости мушаххаси як Customer барои як Unit нисбат ба як Offer.
- **Verification** — раванди тасдиқи ҳуҷҷат ва шахсият (KYC) дар тарафи бонк.
- **Decision** — натиҷаи бонк: `approved | rejected | conditional | more_info_needed`.
- **Partner Bank** — vendor-и берунӣ бо identity дар platform (ниг. [ecosystem-boundaries.md](./ecosystem-boundaries.md#vendor-identity)).
- Терминологияи умумӣ: [../GLOSSARY.md](../GLOSSARY.md). Customer≠Client≠Lead.

## 5. Business rules (Қоидаҳо, future)

1. Application танҳо аз болои **Unit-и мавҷуда** ва (одатан) **Booking-и фаъол** сохта мешавад. Unit бояд дар status-и фурӯшшаванда бошад.
2. Як Customer метавонад ба якчанд бонк паралел application диҳад (rate-shopping), вале як application = як (Unit, Bank, Offer).
3. Application ба нархи Unit дар лаҳзаи submit **snapshot** мешавад (нарх метавонад тағйир ёбад — ниг. Pricing). Тағйири нарх пас аз submit application-ро invalidate намекунад, вале бонк метавонад re-quote талаб кунад.
4. BuildHub ҳеҷ гоҳ scoring/қарор намекунад — фақат reflect мекунад.
5. Ҳама PII/ҳуҷҷат бо **explicit consent** ба бонк фиристода мешавад; consent audit мешавад.
6. Комиссияи partner (agent fee) як qoidaи алоҳидаи биллинг — берун аз ин ҳуҷҷат.
7. Multi-tenant: ҳар Offer/Application `company_id` дорад; partner bank метавонад бо якчанд Company кор кунад, вале Application-ҳо ҷудо (isolation — ниг. [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md)).

## 6. Data model (Модели маълумот, эскиз)

> Танҳо эскиз барои фаҳмиш. Ба [../05-data/entity-catalog.md](../05-data/entity-catalog.md) ҳамчун ояндаи илова нигаред.

```
MortgageOffer
  id (uuid, STABLE)          company_id (FK Company)
  bank_id (FK PartnerVendor) title
  interest_rate (Decimal)    term_months (int)
  min_down_payment_pct (Decimal)  max_ltv_pct (Decimal)
  currency (TJS|USD)         eligibility (jsonb)
  active (bool)              valid_from / valid_to
  created_at / row_version

MortgageApplication
  id (uuid, STABLE)          company_id (FK Company)
  customer_id (FK Customer)  unit_id (FK Unit)
  booking_id (FK Booking, nullable)  offer_id (FK MortgageOffer)
  bank_id (FK PartnerVendor)
  unit_price_snapshot (Decimal, currency)
  requested_amount (Decimal) down_payment (Decimal)
  status (enum, ниже)        external_ref (bank-side id, nullable)
  consent_id (FK Consent)    created_at / updated_at / row_version

MortgageDocument            (metadata дар PG, файл дар S3/MinIO — private)
  id  application_id (FK)  type (kyc|income|passport|other)
  file_id (FK File)  shared_with_bank_at (ts, nullable)

MortgageDecision
  id  application_id (FK)  outcome (enum)  approved_amount (Decimal, nullable)
  conditions (text)  decided_at  source (bank webhook/manual)
```

**Money:** Decimal, currency-aware (ниг. [../DECISIONS.md](../DECISIONS.md) — НЕ float). **Files:** private bucket + signed URL, authorization пеш аз signing (ниг. [../04-architecture/file-storage.md](../04-architecture/file-storage.md)).

## 7. Workflow (Ҷараён)

```
Customer/Sales → select MortgageOffer for Unit
      → pre-calc (калкулятор, бе submit)
      → create MortgageApplication (draft)
      → upload documents + give consent
      → submit → adapter → Partner Bank
      → bank: verification → decision
      → webhook/poll → BuildHub update status
      → notify Customer + Sales (ниг. notification-matrix)
      → if approved → link to Contract/Payment schedule
```

## 8. Status transitions (Table)

| status | маънӣ | гузариши иҷозатдодашуда |
|---|---|---|
| `draft` | сохта шуд, submit нашуд | → `submitted`, `cancelled` |
| `submitted` | ба бонк рафт | → `in_verification`, `rejected` |
| `in_verification` | бонк тафтиш мекунад | → `more_info_needed`, `approved`, `rejected`, `conditional` |
| `more_info_needed` | ҳуҷҷати иловагӣ лозим | → `in_verification`, `cancelled` |
| `conditional` | шартан тасдиқ | → `approved`, `rejected` |
| `approved` | тасдиқ | → `closed` (терминал) |
| `rejected` | рад | терминал |
| `cancelled` | бекор аз ҷониби Customer | терминал |

Ниг. услуби умумӣ: [../05-data/status-transitions.md](../05-data/status-transitions.md).

## 9. Permissions (RBAC)

Permission = `domain.action` (ниг. [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md)). Пешниҳод (future):
- `mortgage.offer.read` — дидани офертаҳо.
- `mortgage.application.create` / `.read` / `.submit` / `.cancel`.
- `mortgage.decision.read`.
- Scope: company/branch/own (Customer танҳо `own`).

## 10. API (эскиз)

REST `/api/v1/mortgage/...` (ниг. [../06-api/api-principles.md](../06-api/api-principles.md)). Submit = unsafe repeatable → **Idempotency-Key** (ниг. [../06-api/idempotency.md](../06-api/idempotency.md)).
- `GET /mortgage/offers?unit_id=...`
- `POST /mortgage/applications` (Idempotency-Key)
- `POST /mortgage/applications/{id}/submit` (Idempotency-Key)
- `GET /mortgage/applications/{id}`

## 11. Events (Домейн-рӯйдодҳо)

Домейн events (ниг. [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)); realtime → [../06-api/websocket-events.md](../06-api/websocket-events.md):
- `mortgage.application.submitted`
- `mortgage.application.decision_changed`
- `mortgage.application.approved` → метавонад CRM/Booking-ро дарк кунад (consume).

Бонк тавассути **webhook** ба platform хабар медиҳад (ниг. [../06-api/webhooks.md](../06-api/webhooks.md)) — signature verify, replay protection.

## 12. Validation

- `requested_amount ≤ unit_price_snapshot - down_payment`.
- `down_payment_pct ≥ offer.min_down_payment_pct`.
- Currency бояд бо offer.currency мувофиқ бошад.
- Submit фақат аз `draft`, бо ҳамаи ҳуҷҷатҳои ҳатмӣ ва consent.

## 13. Edge cases

- Нархи Unit пас аз submit тағйир ёфт → snapshot нигоҳ дошта мешавад; бонк re-quote талаб мекунад.
- Unit фурӯхта шуд, дар ҳоле application дар verification буд → application → `cancelled`, notify.
- Бонк offline/webhook нарасид → poll fallback + reconciliation job.
- Ду application ба ду бонк approved → Customer якеро интихоб мекунад, дигаре `cancelled`.

## 14. Failure scenarios

- Adapter/бонк timeout → application дар `submitted` мемонад, retry queue (Celery), notify нашавад то confirm.
- Webhook duplicate → idempotent handling бо `external_ref`.
- Файл ба бонк нарасид → `shared_with_bank_at` NULL мемонад, alert.

## 15. Security

- PII/income ба бонк танҳо бо consent; тамоми intake audit (ниг. [../08-security/data-protection.md](../08-security/data-protection.md)).
- Threat: leakage-и ҳуҷҷати молиявӣ, IDOR ба application-и дигар Customer → tenant + owner scope (ниг. [../08-security/threat-model.md](../08-security/threat-model.md)).
- Signed URL кӯтоҳмуддат; authorization пеш аз signing.
- Bank adapter credentials = secret, per-tenant partnership config.

## 16. Audit

Append-only audit_log (ниг. [../08-security/audit-policy.md](../08-security/audit-policy.md)): submit, consent given, document shared, decision received — ҳама бо `actor, company, entity, old/new, request_id, reason`.

## 17. Performance

- Offer catalog = cache (Redis), кам тағйир.
- Application read = ками ҳаҷм, index бо `company_id, customer_id, status`.

## 18. Risks & trade-offs (қарорҳо)

| Қарор | Rationale | Trade-off | Risk | Alternative |
|---|---|---|---|---|
| BuildHub = origination channel, НЕ lender | Танзими қарзӣ мураккаб; фокус ба сохтмон | Даромади мустақими фоиз нест | Вобастагӣ ба бонки шарик | Шудан ба lender (рад — licensing) |
| Adapter-per-bank (integration layer) | Ҳар бонк API-и худ дорад | Нигоҳдории якчанд adapter | Тағйири API-и бонк | Стандарти ягона (реалистӣ нест) |
| Snapshot нарх дар submit | Собит будани шартҳо | Нарх метавонад кӯҳна шавад | Re-quote лозим | Live price (номуайянӣ барои бонк) |
| Push/webhook + poll fallback | Ишончнокӣ | Мураккабии reconciliation | Duplicate/loss | Танҳо poll (latency) |

## 19. Open questions

Ба [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) илова кунед:
- Кадом бонкҳои Тоҷикистон API/webhook доранд? (Assumption: аксар ҳанӯз manual/email.)
- Модели комиссия — flat vs % vs lead-based?
- Оё e-signature-и қарордоди қарзӣ дар доираи BuildHub аст ё бонк?
- Regulatory: BuildHub бояд ҳамчун broker қайд шавад? (Open Question — ҳуқуқӣ.)

## 20. Acceptance (вақте ки future сохта мешавад)

- [ ] Каталоги оферта per-tenant кор мекунад.
- [ ] Application аз Unit/Booking сохта, snapshot нарх мегирад.
- [ ] Submit idempotent, ба бонк мерасад (adapter).
- [ ] Decision аз webhook/poll status-ро нав мекунад ва CRM-ро дарк мекунад.
- [ ] Consent + audit барои ҳар PII-транзит.
- [ ] Tenant/owner isolation тест шуда (no cross-tenant/cross-customer).

**Марз (boundary):** ин модул фақат тавассути **stable IDs, domain events ва API contracts** ба Core пайваст мешавад — ҳеҷ direct ORM reach-in ба CRM/Sales. Ниг. [ecosystem-boundaries.md](./ecosystem-boundaries.md).
