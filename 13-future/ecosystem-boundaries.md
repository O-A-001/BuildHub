# Ecosystem Boundaries (Марзҳои экосистема) — FUTURE-ready design

> **Статус:** DESIGN CONSTRAINT (ҳозир иҷро мешавад дар Core). **Ecosystem/marketplace = NOT MVP.**
> Ин ҳуҷҷат **implementation-и ecosystem-ро** тасвир **намекунад**. Он **қоидаҳои тарҳрезии Core**-ро муайян мекунад, ки риояи онҳо дар MVP имкон медиҳад баъдтар vendor-ҳо, marketplace, bank/insurance (ниг. [mortgage-banks.md](./mortgage-banks.md), [insurance.md](./insurance.md)) **бе rewrite** илова шаванд.
> Ниг: [../04-architecture/modular-monolith.md](../04-architecture/modular-monolith.md) · [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · [../04-architecture/integration-architecture.md](../04-architecture/integration-architecture.md) · [../04-architecture/future-service-extraction.md](../04-architecture/future-service-extraction.md)

---

## 1. Purpose

Муайян кардани **марзҳо (seams)**, ки Core бояд аз рӯзи аввал ҷорӣ кунад, то ба экосистемаи оянда (третьи вендоры — bank, insurance, notary, contractors, materials marketplace, AI) тайёр бошад — бидуни таҷдиди калон (rewrite). Принсипи асосӣ: **марзҳо ройгонанд агар пешакӣ гузошта шаванд, гаронанд агар баъд retrofit шаванд.**

## 2. Scope

**In scope:** stable IDs, domain events, API contracts/versioning, vendor identity model, marketplace seam, anti-corruption layer. Инҳо **қоидаҳои MVP**-анд (design invariants).
**Out of scope:** UI-и marketplace, vendor onboarding flow, billing/settlement, худи adapter-ҳо — ҳама Марҳилаи 4.

## 3. Actors

| Actor | Робита ба марз |
|---|---|
| **Core domains (Django apps)** | Дохили монолит; тавассути service layer + events муошират. |
| **Future vendor (external)** | Bank, insurer, notary, contractor, supplier — ба platform тавассути API/webhook/adapter. |
| **Platform integration layer** | Adapter registry, webhook dispatch, event bus (ниг. [../04-architecture/integration-architecture.md](../04-architecture/integration-architecture.md)). |
| **Super-admin** | Vendor/partnership-ро танзим мекунад (app: super-admin). |

## 4. Definitions

- **Seam (марз)** — нуқтаи ҷудошавӣ, ки тарафҳоро loosely-coupled нигоҳ медорад (stable ID, event, contract).
- **Stable ID** — идентификатори доимӣ, тағйирнашаванда, берунӣ-безарар (uuid), ки ба хориҷ фош шуданаш бехавф.
- **Domain event** — факти рухдода (past tense), immutable, versioned.
- **Vendor** — тарафи сеюм бо identity дар platform.
- **Anti-Corruption Layer (ACL)** — қабати таржума байни модели Core ва модели vendor.
- **Marketplace seam** — нуқтаҳое, ки vendor-ҳо метавонанд ба маҳсулот (Unit, Customer, Booking) плаг шаванд.

## 5. Design rules (invariants — ҳозир риоя мешавад)

### 5.1. Stable IDs (идентификаторҳои доимӣ) {#stable-ids}

- Ҳар entity-и асосӣ (Company, Project, Building, Block, Entrance, Floor, **Unit**, Client, **Customer**, Lead, Booking, Contract, Payment) **PK = UUID** (НЕ auto-increment int, ки sequence-ро фош мекунад ва enumerable аст).
- ID **ҳеҷ гоҳ reuse/renumber** намешавад. Delete = soft (status), НЕ hard, барои ки ID-ҳои берунӣ (bank/insurer `external_ref`) valid монанд.
- ID-и Unit = **canonical anchor** барои ҳама vendor-flow (mortgage, insurance, notary ба `unit_id` мебанданд). Ниг. [../05-data/entity-catalog.md](../05-data/entity-catalog.md), [../05-data/invariants.md](../05-data/invariants.md).
- Slug/human-code (масалан рақами Unit) ҷудо аз ID; slug метавонад тағйир ёбад, ID не.

**Rationale:** vendor-и берунӣ `unit_id`-ро дар системаи худ нигоҳ медорад; тағйир/reuse = data corruption байни системаҳо.

### 5.2. Domain events як марзи қатъӣ {#events}

- Cross-domain муошират **танҳо** тавассути service layer + domain events (ниг. [../04-architecture/modular-monolith.md](../04-architecture/modular-monolith.md), [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)). **Direct ORM reach-in манъ.**
- Event = **stable contract**: ном (`domain.entity.action`, past tense), `event_id`, `occurred_at`, `company_id`, `version`, `payload` бо **stable IDs** (НЕ object internal state).
- Event payload **минималӣ** — ID + муҳимтарин фактҳо; consumer барои деталь API-ро мекӯбад. Ин coupling-ро кам мекунад.
- Event-ҳо **versioned** (`v1`); тағйири breaking = event-и нав (`v2`), кӯҳна deprecate.

```json
// намунаи shape (эскиз)
{
  "event_id": "uuid",
  "type": "sales.unit.sold",
  "version": 1,
  "occurred_at": "2026-07-25T10:00:00Z",
  "company_id": "uuid",
  "data": { "unit_id": "uuid", "contract_id": "uuid", "price": "120000.00", "currency": "TJS" }
}
```

**Чаро муҳим:** вақте marketplace илова мешавад, vendor-ҳо ба event subscribe мекунанд (`unit.sold`, `booking.created`) бидуни тағйири Core. Агар event-ҳо аз рӯзи аввал набошанд, ҳар integration = кофтани code дар domain-ҳо.

### 5.3. API contracts + versioning {#api-contracts}

- Ҳама берунӣ тавассути REST `/api/v1/` бо **unified error envelope, pagination** (ниг. [../06-api/api-principles.md](../06-api/api-principles.md), [../06-api/errors.md](../06-api/errors.md)).
- Схема = drf-spectacular (OpenAPI) — **contract for outsiders**. Versioning дар path (`/v1/`, баъд `/v2/`).
- Endpoint-ҳо ба **stable IDs** ишора мекунанд, НЕ ба internal PK-и вобаста.
- Unsafe repeatable (vendor callback, submit) → **Idempotency-Key** (ниг. [../06-api/idempotency.md](../06-api/idempotency.md)).
- **Webhook = seam-и дутарафа**: platform→vendor ва vendor→platform (ниг. [../06-api/webhooks.md](../06-api/webhooks.md)) бо signature + replay protection.

### 5.4. Vendor identity {#vendor-identity}

Модели identity-и vendor **ҳозир** тарҳрезӣ мешавад (ҳатто агар холӣ бошад):

```
PartnerVendor
  id (uuid, STABLE)   type (bank|insurer|notary|contractor|supplier|other)
  name                status (active|suspended)
  ... (credentials, config — берун, дар secret store)

CompanyVendorPartnership          # per-tenant partnership
  id  company_id (FK)  vendor_id (FK PartnerVendor)
  scope (jsonb)  commission_terms (jsonb)  active (bool)
```

- Vendor = **first-class actor** дар модели авторизатсия: authN-и алоҳида (service credential/OAuth client), НЕ user account.
- Partnership **per-tenant**: як bank метавонад бо якчанд Company кор кунад, вале маълумот **isolated** (ниг. [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md), [../08-security/authorization-security.md](../08-security/authorization-security.md)).
- Vendor **ҳеҷ гоҳ tenant middleware-ро bypass намекунад**; дархости он scope-и мушаххас дорад.

**Rationale:** илова кардани identity-и vendor баъдтар ба схемаи auth = migration-и хатарнок. Гузоштани `PartnerVendor` ҳамчун concept (ҳатто бе UI) марзро тайёр мекунад.

### 5.5. Marketplace seam {#marketplace-seam}

Нуқтаҳое, ки vendor-ҳо плаг мешаванд, **ҳозир anchor** мешаванд:
- **Unit** = anchor барои mortgage/insurance/notary offer.
- **Customer** = anchor барои vendor-facing flow (Portal).
- **Booking/Contract** = trigger-и event барои vendor.
- **File** = shared artifact (ҳуҷҷат ба bank/insurer) бо authorization пеш аз signing (ниг. [../04-architecture/file-storage.md](../04-architecture/file-storage.md)).

Ин anchor-ҳо бояд:
1. Stable ID дошта бошанд.
2. Event мебароранд (created/changed/status).
3. Public-safe read API дошта бошанд (бе фош кардани internal).

### 5.6. Anti-Corruption Layer

Ҳар vendor adapter дар **integration layer**, НЕ дар domain (ниг. [../04-architecture/integration-architecture.md](../04-architecture/integration-architecture.md)). Domain модели худро дорад; adapter ба/аз модели vendor тарҷума мекунад. Ин domain-ро аз тағйири API-и vendor муҳофизат мекунад.

## 6. Data model (боундари-объектҳо)

`PartnerVendor`, `CompanyVendorPartnership` — эскиз дар §5.4. Илова: ҳар vendor-facing entity (Application, Quote, Policy) `external_ref` (string, nullable) дорад — id дар тарафи vendor, барои reconciliation. Ниг. [mortgage-banks.md](./mortgage-banks.md#6-data-model-модели-маълумот-эскиз), [insurance.md](./insurance.md#6-data-model-эскиз).

## 7. Workflow (боундари-flow, схематикӣ)

```
Core domain event (e.g. booking.created)
   → event bus
   → integration layer (adapter registry, per-vendor)
   → ACL translate → vendor API/webhook
   → vendor response/webhook → ACL translate
   → domain service applies (via public method, no reach-in)
   → new domain event → CRM/notification consume
```

## 8. Boundary checklist (Table) — чӣ MVP ҳозир кафолат медиҳад

| Seam | MVP кафолат | Чаро (без rewrite) |
|---|---|---|
| Stable IDs | UUID PK, no reuse, soft-delete | Vendor `external_ref` valid мемонад |
| Events | domain events, versioned, minimal payload | Vendor subscribe мекунад бидуни тағйири Core |
| API | `/api/v1/`, OpenAPI, error envelope | Contract барои outsider |
| Idempotency | Idempotency-Key дар unsafe ops | Vendor retry бехавф |
| Webhook | signature + replay protection framework | Дутарафа communication |
| Vendor identity | `PartnerVendor` concept + per-tenant partnership | Auth migration лозим нест |
| Tenant isolation | company_id ҳама ҷо, TenantScopedManager | Vendor cross-tenant дида наметавонад |
| ACL | adapter дар integration layer | Domain аз vendor-API муҳофизат |

## 9. Permissions

Vendor-scope permission (future) = `domain.action` + vendor scope. Super-admin: `vendor.manage`, `partnership.manage`. Ниг. [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

## 10. Events (registry принсип)

Event registry марказонида (ниг. [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)); realtime subset → [../06-api/websocket-events.md](../06-api/websocket-events.md). Event = append-only, immutable — hамчун audit (ниг. [../08-security/audit-policy.md](../08-security/audit-policy.md)).

## 11–12. Validation & Edge cases

- Event schema validation дар publish (version бояд маълум бошад).
- Stable ID collision мумкин нест (UUID).
- Edge: vendor `external_ref` ба entity-и delete-шуда → soft-delete ID-ро нигоҳ медорад, reconciliation status месозад.
- Edge: partnership suspend шуд дар мобайни flow → ongoing application муҳофизат, нав манъ.

## 13. Failure scenarios

- Event consumer (future vendor) down → event bus retry/DLQ; Core бетаъсир (loose coupling).
- Adapter breaking change → фақат ACL таъмир, domain бетағйир (арзиши seam).

## 14. Security

- Vendor identity ≠ user; secret store барои credential.
- Vendor **ҳеҷ гоҳ** tenant boundary-ро намегузарад (ниг. [../08-security/threat-model.md](../08-security/threat-model.md) — cross-tenant = CRITICAL).
- Public-safe API: фақат майдонҳои иҷозатдодашуда фош; PII танҳо бо consent.
- Ниг. [../08-security/security-overview.md](../08-security/security-overview.md).

## 15. Audit

Vendor интеракция audit мешавад (partnership change, event dispatch, callback) — append-only (ниг. [../08-security/audit-policy.md](../08-security/audit-policy.md)).

## 16. Performance

- Event dispatch async (Celery), Core-ро блок намекунад.
- Public read API cache-friendly; vendor rate-limit.

## 17. Testing

- Contract test барои OpenAPI (schema stability).
- Event schema/version compatibility test.
- Tenant isolation test бо vendor scope (no cross-tenant).

## 18. Risks & trade-offs (қарорҳо)

| Қарор | Rationale | Trade-off | Risk | Alternative |
|---|---|---|---|---|
| Марзҳо ҳозир (MVP), ecosystem баъд | Retrofit гарон; seam арзон | Каме overhead дар MVP (UUID, events) | Over-engineering агар ecosystem наояд | Марз баъд (рад — rewrite хатар) |
| UUID PK ба ҷои int | Enumerable/reuse-safe, external-safe | Каме калонтар index/storage | — | Int + separate public id (мураккабтар) |
| Vendor identity concept ҳозир | Auth migration гарон | Модели истифоданашуда дар MVP | Concept кӯҳна шавад | Retrofit auth (хатарнок) |
| Event payload минималӣ | Coupling кам | Consumer API extra call мекунад | Chatty | Fat event (tight coupling) |
| ACL/adapter дар integration layer | Domain purity | Extra layer | Boilerplate | Adapter дар domain (contamination) |

## 19. Open questions

Ба [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md):
- Event bus-и дохилӣ: Celery/Redis кофӣ аст ё broker-и алоҳида (Kafka) барои ecosystem лозим? (Assumption: Redis/Celery дар Марҳилаи 1–3 кофӣ.)
- Vendor authN: OAuth2 client-credentials ё mTLS ё signed webhook — кадом стандарт?
- Оё public event stream ба vendor (webhook subscription) ё танҳо polling?
- Data residency/consent-и байнисарҳадӣ барои vendor-ҳои хориҷӣ?

## 20. Acceptance (кафолати марз дар MVP)

- [ ] Ҳама entity-и асосӣ UUID PK, soft-delete, no ID reuse.
- [ ] Cross-domain фақат тавассути service + versioned events (linter/review дар reach-in).
- [ ] Domain events-и асосӣ (unit/booking/contract/payment lifecycle) publish мешаванд.
- [ ] `/api/v1/` бо OpenAPI, error envelope, pagination, Idempotency-Key.
- [ ] Webhook framework (signature + replay) мавҷуд, ҳатто агар vendor набошад.
- [ ] `PartnerVendor` + per-tenant partnership concept дар модел (ҳатто бе UI).
- [ ] Tenant isolation тест шуда; vendor scope boundary муайян.

**Хулоса:** ecosystem бе rewrite илова мешавад **агар ва танҳо агар** Core ин ҳашт seam-ро (§8) аз рӯзи аввал риоя кунад. Инҳо арзон дар MVP, гарон дар retrofit.
