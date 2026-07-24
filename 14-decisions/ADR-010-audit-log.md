# ADR-010 — Audit log: application-level append-only на DB triggers, на event-sourcing

> **ADR (Architecture Decision Record).** Забон: тоҷикӣ (кириллӣ); истилоҳи техникӣ — англисӣ; русӣ дар қавс.
> Ин ADR тарзи амалисозии **audit trail**-ро сабт мекунад. Семантикаи домен → [`../03-domains/audit.md`](../03-domains/audit.md); сиёсати амниятӣ → [`../08-security/audit-policy.md`](../08-security/audit-policy.md).

| Майдон | Қиммат |
| --- | --- |
| **ID** | ADR-010 |
| **Мавзӯъ** | Audit log — application-level, append-only, immutable |
| **Статус** | **Accepted** |
| **Санаи баррасӣ** | 2026-07-25 |
| **Phase** | 1 (Core) |
| **Вобаста** | [ADR-001](./ADR-001-modular-monolith.md) (service layer як ҷои сабт), [ADR-002](./ADR-002-multi-tenancy.md) (`company_id` дар ҳар сатр), [ADR-003](./ADR-003-postgresql.md) (JSONB, partitioning), [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md) |

---

## 1. Context (Контекст)

BuildHub маълумоти молиявӣ ва ҳуқуқии ҳассос дорад: тағйири нарх (`unit.change_price`), booking, discount, contract, payment, refund, stock adjustment, permission change. Барои эътимод, ихтилофҳо (диспут бо мизоҷ), тафтиш ва амният **сабти тағйирнопазир (append-only)** — «кӣ, кай, чиро, аз чӣ ба чӣ, чаро» — ҳатмист (ниг. [`../02-product/business-rules.md`](../02-product/business-rules.md), [`../05-data/invariants.md`](../05-data/invariants.md)).

Талаботи асосӣ (аз [`../03-domains/audit.md`](../03-domains/audit.md)): майдонҳо `actor, company, branch, role, action, entity_type, entity_id, old_values, new_values, reason, request_id, ip, user_agent, ts, source`; амалҳои ҳатмӣ (login/failed-login, price/status change, payment/refund, delete, export, sensitive file access); **immutability** ва retention (≥ 3 сол — [ASSUMPTIONS A-013](../ASSUMPTIONS.md), пайванд бо [Q-010](../OPEN_QUESTIONS.md)).

Савол: audit-ро **чӣ гуна** сабт кунем — дар **application/service layer**, тавассути **DB triggers**, ё full **event-sourcing**?

---

## 2. Decision drivers (Омилҳо)

| # | Омил | Аҳамият |
| --- | --- | --- |
| D1 | Контексти бой (actor, reason, request_id, ip, ua) — на танҳо тағйири сатр | Баланд |
| D2 | Tenant-aware (`company_id` дар ҳар сабт) ва tenant-safe query | Баланд |
| D3 | Immutability / tamper-evidence | Баланд |
| D4 | Соддагӣ ва фаҳмо будан барои developer (як ҷои ягона) | Баланд |
| D5 | Performance — audit набояд транзаксияи асосиро вазнин кунад | Миёна |
| D6 | Portability (вобастагӣ ба вижагиҳои хоси DB кам) | Миёна |

---

## 3. Considered options (Вариантҳо)

### Вариант A — Application-level append-only дар service layer **← интихобшуда**
Сабт аз дохили **service layer** (ADR-001): ҳар command-и хавфнок як сатри `audit_log` менависад дар **ҳамон транзаксия**. Контекст (actor/company/request_id/ip/ua) аз request-scoped context (middleware/contextvar — ниг. [`../04-architecture/data-isolation.md`](../04-architecture/data-isolation.md)) гирифта мешавад.
- **+** Контексти бой (D1) — HTTP-и request/actor/reason дар application дастрас аст, дар DB не; `company_id` табиатан (D2); як ҷои ягона (D4); portable (D6).
- **−** Интизом лозим — агар developer service-ро гузарад ва рост ба ORM даст занад, audit фаромӯш мешавад (камкунӣ дар §4).

### Вариант B — Database triggers (AFTER INSERT/UPDATE/DELETE)
- **+** «Fail-safe» — ҳатто bypass-и application-ро мегирад; тағйири сатрро кафолат медиҳад.
- **−** Контексти application (actor, reason, request_id, ip, ua) дар DB **нест** (D1 шикаст) — session variable-ҳои махсус лозим, шикананда; вобастагии сахт ба PL/pgSQL (D6); тестшавӣ/debugging душвор; migration-ҳо мураккабтар; логикаи tenant/permission дар DB такрор мешавад.

### Вариант C — Full event-sourcing (source of truth = event stream)
- **+** Таърихи комил, replay, temporal query.
- **−** **Over-engineering** барои Phase 1 (ниг. [ADR-001](./ADR-001-modular-monolith.md) — соддагӣ); тағйири парадигмаи тамоми модели маълумот; мураккабии баланд, хатари калон; audit-и ба мо лозим = trail дар паҳлӯи state, на state-и аз event сохташуда.

---

## 4. Decision outcome (Қарор ва асоснокӣ)

**Интихоб: Вариант A — application-level append-only audit дар service layer.**

Тартибот:
- **Ҷои сабт:** танҳо дар service/command layer (ADR-001). Рост-ба-ORM-и амалҳои хавфнок дар review манъ (ниг. [`../11-quality/definition-of-done.md`](../11-quality/definition-of-done.md)).
- **Транзаксия:** сабти audit дар **ҳамон DB transaction**-и тағйири асосӣ — ё ҳарду commit мешаванд, ё ҳарду rollback (audit ва амал ҳамеша мувофиқ).
- **Immutability:** ҷадвали `audit_log` **танҳо INSERT**; ягон `UPDATE`/`DELETE` дар код нест; ҳуқуқи DB-и app-role танҳо INSERT/SELECT (не UPDATE/DELETE) рӯи ин ҷадвал (defense-in-depth).
- **Tamper-evidence:** ихтиёрӣ — `prev_hash`/`hash` (hash chain) барои сабтҳои молиявии махсусан ҳассос (Open Question — сатҳи ҳатмӣ).
- **Схема:** `old_values`/`new_values` ҳамчун **JSONB** (ADR-003); индекс аз рӯи `(company_id, entity_type, entity_id, ts)` ва `(company_id, actor_id, ts)`; **партиционирование аз рӯи ts** барои ҳаҷм ва retention (ниг. [`../05-data/indexing-strategy.md`](../05-data/indexing-strategy.md)).
- **Contract:** як helper-и ягона `record_audit(action, entity, old, new, reason)` то ҳама ба як шакл нависанд.

### 4.1 Rationale
Ба мо **audit trail дар паҳлӯи state** лозим аст (на state аз event) ва **контексти бой** (actor/reason/request_id/ip) — ки танҳо дар application дастрас аст (D1). Application-level ин контекстро табиатан ва бо `company_id` (D2), дар як ҷои содда (D4) ва portable (D6) медиҳад.

### 4.2 Trade-off
Мо **fail-safe будани trigger**-ро (Вариант B) ба ивази **контексти бой ва соддагӣ** қурбон кардем. Хатари «фаромӯшии audit»-ро бо **service-layer discipline + code review + тест** (ба ҷои механизми DB) идора мекунем.

### 4.3 Risk ва камкунӣ
| Хатар | Камкунӣ |
| --- | --- |
| Developer service-ро гузашта, рост ба ORM менависад → audit нест | Қоидаи меъморӣ: тағйири моликияти хавфнок танҳо аз service; review-checklist ([DoD](../11-quality/definition-of-done.md)); тестҳое, ки мавҷудияти audit-ро барои амалҳои ҳатмӣ месанҷанд ([`../11-quality/critical-scenarios.md`](../11-quality/critical-scenarios.md)). |
| Дастнависии `audit_log` (tamper) | DB-role бе UPDATE/DELETE; backup; ихтиёрӣ hash-chain; дастрасии `audit.view` маҳдуд. |
| Ҳаҷми калон → сустии query/storage | Партиционирование аз рӯи ts; index-и мувофиқ; retention/архив ([`../05-data/retention-policy.md`](../05-data/retention-policy.md)). |
| Audit транзаксияи асосиро вазнин мекунад (D5) | Сабти сабук (JSONB diff, на payload калон); ҳаминин транзаксия, бе шабакаи беруна. |
| PII дар old/new values | Маскировка/минимизатсияи майдонҳои ҳассос ([`../08-security/data-protection.md`](../08-security/data-protection.md)). |

### 4.4 Alternative rejected
- **DB triggers** рад: контексти application-ро гум мекунад (actor/reason/ip), ки маҳз ҷони audit аст; шикананда ва вобаста ба DB.
- **Event-sourcing** рад: over-engineering барои Phase 1; тағйири бунёдии модел; метавон дар оянда (analytics/AI) қисман event-stream илова кард бе тағйири ин қарор (пайванд бо outbox — [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md)).

---

## 5. Security
- `audit_log` = append-only; DB-role бе UPDATE/DELETE; дастрасӣ танҳо бо `audit.view` ([`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md)).
- Cross-tenant: query-и audit ҳатман бо `company_id` scope; super-admin cross-tenant танҳо бо сабти алоҳида ([`../08-security/tenant-isolation-security.md`](../08-security/tenant-isolation-security.md)).
- Ниг. [`../08-security/audit-policy.md`](../08-security/audit-policy.md).

## 6. Audit (худи механизм)
Ин ADR **манбаи** сохтори audit аст; амалҳои ҳатмии сабт → [`../03-domains/audit.md`](../03-domains/audit.md). Худи хондани audit (export) низ як амали audited аст.

## 7. Performance
- Сабти сабук ва ҳамтранзаксия (D5); JSONB diff, на snapshot-и калон.
- Партиционирование + index барои query-и таърих; write path кӯтоҳ.

## 8. Testing
- Тест: ҳар амали ҳатмӣ (price change, booking, payment, refund, delete, export) як сатри audit-и дуруст (old/new/actor/reason) месозад.
- Тест: `audit_log` UPDATE/DELETE рад мешавад (immutability).
- Тест: query-и audit cross-tenant манъ; `audit.view` талаб мешавад.

## 9. Consequences
- **Мусбат:** контексти бой, соддагӣ, tenant-aware, portable, ҳамтранзаксия бо амал.
- **Манфӣ:** ба интизоми service-layer такя мекунад (на кафолати DB); барои ин интизом тест/review лозим; hash-chain агар лозим шавад — кори иловагӣ.

## 10. Open questions
- Оё hash-chain (tamper-evidence) барои сабтҳои молиявӣ **ҳатмӣ** бошад ё ихтиёрӣ? → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).
- Мӯҳлати дақиқи retention-и audit мутобиқи қонуни TJ → [Q-010](../OPEN_QUESTIONS.md).
- Оё subscribe/дидани маълумоти ҳассос (масалан файли Contract) low-level audit гирад?

## 11. Acceptance
- [ ] `audit_log` бо ҳамаи майдонҳои талабшуда мавҷуд аст ва append-only (DB-role бе UPDATE/DELETE).
- [ ] Ҳар амали ҳатмии [`../03-domains/audit.md`](../03-domains/audit.md) сабти audit-и дуруст месозад, дар ҳамон транзаксия.
- [ ] Query-и audit tenant-scoped ва бо `audit.view` муҳофизатшуда аст.
- [ ] Партиционирование/index барои ҳаҷм ва retention ҷой доранд.
- [ ] Тестҳои immutability ва cross-tenant reject мегузаранд.

---
**Пайвандҳо:** [`../DECISIONS.md`](../DECISIONS.md) · [`../03-domains/audit.md`](../03-domains/audit.md) · [`../08-security/audit-policy.md`](../08-security/audit-policy.md) · [`../05-data/invariants.md`](../05-data/invariants.md) · [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md)
