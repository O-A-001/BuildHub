# Insurance (Суғурта) — FUTURE

> **Статус:** FUTURE (Марҳилаи 4 — Ecosystem). **NOT MVP.**
> Нақшаи оянда. Дар MVP ҳеҷ endpoint/jadval сохта **намешавад**. Ҳадаф: Core тавре тарҳрезӣ шавад, ки илова кардани суғурта **бе rewrite** мумкин бошад.
> Ниг: [ecosystem-boundaries.md](./ecosystem-boundaries.md) · [mortgage-banks.md](./mortgage-banks.md) · [../DECISIONS.md](../DECISIONS.md)

---

## 1. Purpose (Мақсад)

Имкон додани харидор (Customer) барои гирифтани **суғуртаи амволӣ (property insurance)** ё суғуртаи ҳамроҳи ипотека тавассути ширкати суғуртавии шарик, бидуни тарк кардани BuildHub. BuildHub = **quote aggregator + policy tracker**, НЕ суғуртакунанда (insurer). Ҳеҷ risk-и суғуртавӣ дар BuildHub нест.

Одатан суғурта ҳамроҳи ипотека (ниг. [mortgage-banks.md](./mortgage-banks.md)) талаб мешавад, вале метавонад мустақил бошад.

## 2. Scope (Доира)

**In scope (future):** каталоги маҳсули суғурта, quote (пешниҳоди нарх) барои як Unit, сохтани policy аз quote, пайгирии status/renewal, изҳори claim ба insurer (redirect).
**Out of scope:** underwriting, claim adjudication, actuarial pricing, payout — ҳама дар тарафи insurer. Payment gateway-и худӣ — NOT MVP.

## 3. Actors

| Actor | Нақш |
|---|---|
| **Customer** | Quote мегирад, policy харидорӣ мекунад (Portal). |
| **Sales manager** | Аз номи харидор quote/policy месозад. |
| **Company (Tenant)** | Партнёрии insurer-ро танзим мекунад. |
| **Partner Insurer (external)** | Quote/policy медиҳад. **Vendor** (ниг. [ecosystem-boundaries.md](./ecosystem-boundaries.md#vendor-identity)). |
| **BuildHub** | Adapter, routing, audit, notification. |

## 4. Definitions

- **InsuranceProduct** — навъи маҳсул (property, mortgage-linked, title).
- **Quote** — пешниҳоди нарх барои як Unit/Customer, муддати эътибор дорад (expiry).
- **Policy** — шартномаи суғуртаи фаъол (premium, coverage, term).
- **Claim** — даъвои пардохт (дар BuildHub танҳо intake/redirect).
- Терминология: [../GLOSSARY.md](../GLOSSARY.md).

## 5. Business rules (future)

1. Quote ба **Unit-и мушаххас** ва арзиши он (sum insured одатан = нархи Unit) баста мешавад; арзиш дар лаҳзаи quote **snapshot**.
2. Quote муддати маҳдуд эътибор дорад (`valid_to`); пас аз он re-quote лозим.
3. Policy танҳо аз **quote-и эътибордор** сохта мешавад.
4. Sum insured бо currency-и Unit (TJS/USD) — Decimal, НЕ float (ниг. [../DECISIONS.md](../DECISIONS.md)).
5. PII/арзиши амвол ба insurer танҳо бо **consent**; audit.
6. Multi-tenant: ҳар Quote/Policy `company_id`; isolation қатъӣ.
7. Агар суғурта ба ипотека баста бошад → link ба `MortgageApplication` (nullable).

## 6. Data model (эскиз)

```
InsuranceProduct
  id (uuid, STABLE)  company_id (FK)  insurer_id (FK PartnerVendor)
  type (property|mortgage_linked|title)  base_terms (jsonb)  active (bool)

InsuranceQuote
  id (uuid, STABLE)  company_id (FK)  customer_id (FK)  unit_id (FK)
  product_id (FK)  insurer_id (FK PartnerVendor)
  sum_insured (Decimal, currency)  premium (Decimal)  coverage (jsonb)
  valid_from / valid_to  status (draft|quoted|expired|converted)
  external_ref (nullable)  created_at / row_version

InsurancePolicy
  id (uuid, STABLE)  company_id (FK)  quote_id (FK)  customer_id (FK)
  unit_id (FK)  mortgage_application_id (FK, nullable)
  policy_number (from insurer)  premium (Decimal)  term_months (int)
  status (enum, ниже)  starts_at / ends_at  document_file_id (FK File)
  created_at / row_version
```

**Files:** policy PDF дар S3/MinIO private + signed URL (ниг. [../04-architecture/file-storage.md](../04-architecture/file-storage.md)).

## 7. Workflow

```
Customer/Sales → select InsuranceProduct for Unit
   → request Quote → adapter → Insurer → quote returned
   → Customer accepts + consent + (pay premium — future)
   → create Policy → insurer issues policy_number + document
   → status tracking + renewal reminder (Celery Beat)
```

## 8. Status transitions

**Quote:** `draft → quoted → converted` | `quoted → expired`.

| Policy status | маънӣ | гузариш |
|---|---|---|
| `pending` | сохта, тасдиқи insurer | → `active`, `cancelled` |
| `active` | эътибордор | → `expired`, `cancelled`, `renewed` |
| `renewed` | нав карда шуд | → `active` (policy нав) |
| `expired` | муддат тамом | терминал |
| `cancelled` | бекор | терминал |

Ниг. [../05-data/status-transitions.md](../05-data/status-transitions.md).

## 9. Permissions

`domain.action` (ниг. [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md)):
- `insurance.product.read`, `insurance.quote.create/read`, `insurance.policy.create/read/cancel`.
- Scope: company/branch/own (Customer = `own`).

## 10. API (эскиз)

`/api/v1/insurance/...` (ниг. [../06-api/api-principles.md](../06-api/api-principles.md)):
- `GET /insurance/products?unit_id=...`
- `POST /insurance/quotes` (Idempotency-Key)
- `POST /insurance/policies` (аз quote, Idempotency-Key)
- `GET /insurance/policies/{id}`

## 11. Events

Домейн events (ниг. [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)):
- `insurance.quote.created`, `insurance.policy.issued`, `insurance.policy.expiring` (renewal), `insurance.policy.cancelled`.
Insurer → **webhook** (ниг. [../06-api/webhooks.md](../06-api/webhooks.md)).

## 12. Validation

- `sum_insured` > 0, бо currency-и Unit.
- Policy сохтан танҳо аз quote-и `quoted` ва ҳанӯз эътибордор (`valid_to > now`).
- Term > 0.

## 13. Edge cases

- Quote expire шуд пеш аз accept → re-quote.
- Unit фурӯхта/бекор шуд → policy pending бекор.
- Insurer policy_number дер дод → policy дар `pending`, reconciliation job.

## 14. Failure scenarios

- Insurer adapter timeout → quote/policy дар intermediate status, Celery retry, no false-confirm.
- Webhook duplicate → idempotent бо `external_ref`/`policy_number`.

## 15. Security

- PII/арзиши амвол ба insurer танҳо бо consent; audit (ниг. [../08-security/data-protection.md](../08-security/data-protection.md)).
- Policy document = private, signed URL, authorization пеш аз signing.
- IDOR/tenant isolation (ниг. [../08-security/threat-model.md](../08-security/threat-model.md)).

## 16. Audit

Append-only (ниг. [../08-security/audit-policy.md](../08-security/audit-policy.md)): quote requested, consent, policy issued/cancelled — бо actor/company/old-new/request_id.

## 17. Performance

- Product catalog cache (Redis).
- Renewal check = Celery Beat периодӣ, index бо `ends_at, status`.

## 18. Risks & trade-offs

| Қарор | Rationale | Trade-off | Risk | Alternative |
|---|---|---|---|---|
| BuildHub = aggregator, НЕ insurer | Суғурта = licensed бизнес | Даромад танҳо commission | Вобастагӣ ба insurer | Шудан ба MGA (рад — regulatory) |
| Quote snapshot + expiry | Собитии нарх | Кӯҳнашавӣ | Re-quote | Live quote (номуайянӣ) |
| Adapter-per-insurer | Ҳар insurer API-и худ | Нигоҳдорӣ | Тағйири API | Стандарт (нест) |

## 19. Open questions

Ба [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md):
- Кадом insurer-ҳои Тоҷикистон API доранд? (Assumption: аксар manual.)
- Оё суғурта ҳатмии ипотека мешавад ё интихобӣ?
- Модели commission?
- Кӣ premium-ро ҷамъ мекунад — insurer мустақим ё BuildHub (payment gateway — future)?

## 20. Acceptance (вақте future сохта мешавад)

- [ ] Каталоги product per-tenant.
- [ ] Quote аз Unit, snapshot sum insured, expiry.
- [ ] Policy танҳо аз quote-и эътибордор.
- [ ] Webhook status-ро нав мекунад; renewal reminder кор мекунад.
- [ ] Consent + audit барои ҳар PII-транзит.
- [ ] Tenant/owner isolation тест шуда.

**Марз:** пайвасти суғурта ба Core танҳо тавассути **stable IDs (Unit, Customer), domain events, API contracts** — direct ORM reach-in манъ. Ниг. [ecosystem-boundaries.md](./ecosystem-boundaries.md).
