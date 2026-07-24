# BuildHub — ARCHITECTURE VALIDATION (Гузориши валидатсия)

> Санаи валидатсия: **2026-07-25**. Ин гузориш натиҷаи тафтиши автоматӣ (линк, Mermaid, шумориш) ва баррасии дастии consistency-ро сабт мекунад.
> Ҳолатҳо: **OK** = мушкил нест · **Warn** = таваҷҷуҳ/пайгирӣ дар implementation · **Fail** = ислоҳ лозим (ҳозир нест).

## 1. Ҷамъбасти валидатсия

| # | Тафтиш | Ҳолат | Эзоҳ |
|---|---|---|---|
| 1 | Мавҷудияти ҳамаи файлҳо/папкаҳо | **OK** | 192 файл, 17 директория; ҳамаи модулҳои сохтори талабшуда мавҷуданд |
| 2 | Файлҳои асосӣ холӣ нестанд | **OK** | Ҳама `.md` муҳтаво доранд (домейнҳо 36–72 KB, миёна калон) |
| 3 | Линкҳои дохилӣ дуруст | **OK** | 8232 линки relative тафтиш шуд; 394 шикаста ёфт → ислоҳ шуд; 0 шикастаи воқеӣ монд (1 false-positive регекс — ниг. §2) |
| 4 | Mermaid syntax оқилона | **OK** | 14 `.mmd`; ҳама бо directive-и дуруст (erDiagram/stateDiagram-v2/flowchart/sequenceDiagram); 6-тоаш frontmatter-и дурусти `--- title ---` |
| 5 | Consistency-и терминология | **OK** | Company=Tenant, Lead≠Client≠Customer, Booking≠Contract≠Sale — дар [GLOSSARY.md](GLOSSARY.md) ва ADR-ҳо як хел |
| 6 | Missing modules | **OK** | Ҳамаи 24 домен ва ҳамаи бахшҳои сохтор мавҷуданд |
| 7 | Tenant isolation coverage | **OK** | [04-architecture/data-isolation.md](04-architecture/data-isolation.md), [08-security/tenant-isolation-security.md](08-security/tenant-isolation-security.md), [14-decisions/ADR-002-multi-tenancy.md](14-decisions/ADR-002-multi-tenancy.md) |
| 8 | Permission gaps | **Warn** | [02-product/permissions-matrix.md](02-product/permissions-matrix.md) source of truth аст; мутобиқати кодҳои `domain.action` бо ҳар домен дар implementation тафтиш шавад |
| 9 | State transition coverage | **OK** | Unit/Booking/Contract/Payment/Task/Stage/Approval/Import дар [05-data/status-transitions.md](05-data/status-transitions.md) + 3 диаграммаи ҳолат |
| 10 | Missing audit | **OK** | [03-domains/audit.md](03-domains/audit.md) + [08-security/audit-policy.md](08-security/audit-policy.md) + [14-decisions/ADR-010-audit-log.md](14-decisions/ADR-010-audit-log.md); амалҳои ҳатмӣ рӯйхат шуда |
| 11 | Missing test cases | **OK** | [11-quality/critical-scenarios.md](11-quality/critical-scenarios.md) сценарияҳои калидиро фаро мегирад |
| 12 | Scalability risks | **Warn** | [04-architecture/scalability.md](04-architecture/scalability.md); рақамҳо ба [ASSUMPTIONS.md](ASSUMPTIONS.md) вобастаанд — дар пилот тасдиқ шаванд |
| 13 | Security risks | **OK (documented)** | [08-security/threat-model.md](08-security/threat-model.md) бо severity/prevention/detection/response |
| 14 | MVP scope creep | **OK** | Future (AI/ecosystem/mobile) дар [13-future/](13-future/) ва [00-vision/scope.md](00-vision/scope.md) ҷудо; ба MVP омехта нашуда |
| 15 | Contradictions байни ҳуҷҷатҳо | **Warn** | Тафтиши дастӣ мушкили калон наёфт; source-of-truth-ҳо бояд ҳангоми implementation ягона нигоҳ дошта шаванд (ниг. §5) |

## 2. Тафтиши линкҳо (тафсил)

- **Усул:** скрипти автоматӣ ҳама `](...)`-и relative-ро (ғайри `http`/`#`/`mailto`) нисбат ба ҷойгиршавии файл ҳал карда, мавҷудияти ҳадафро месанҷад.
- **Натиҷаи аввалия:** аз 8232 линк, **394 шикаста**:
  - `ARCHITECTURE_INDEX.md` — 64 (агенти аввал схемаи номи файли тахминӣ навишт);
  - `DECISIONS.md` — 18 (номи ADR-ҳои нодуруст, гурӯҳбандии мавзӯъ нодуруст);
  - ~312 дар ~58 файли контентӣ (номҳои файли фарзшуда: `sales.md`→`crm.md`, `files.md`→`file-storage.md`, `ADR-008-file-storage`→`ADR-006-object-storage` ва ғ.).
- **Ислоҳ:**
  - `ARCHITECTURE_INDEX.md` пурра аз дарахти воқеии файлҳо **аз нав сохта шуд** (188 линки дуруст).
  - `DECISIONS.md` мутобиқи 10 ADR-и воқеӣ **аз нав сохта шуд**.
  - 311 линки контентӣ бо ҷадвали mapping-и семантикӣ ба файли воқеӣ **дубора равона шуд**.
- **Ҳолати ниҳоӣ:** **0 линки воқеан шикаста**. Ягона мавриди «шикаста»-и ҳисобшуда — регекси `^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$` дар [03-domains/companies.md](03-domains/companies.md) (дохили backtick, линки навигатсионӣ нест — **false positive**).
- **Warn:** anchor-ҳо (`#section`) танҳо то сатҳи файл тафтиш шуданд, на мавҷудияти дақиқи сарлавҳа; ин LOW-risk аст.

## 3. Тафтиши Mermaid (тафсил)

- 14 файли `.mmd`: `diagrams/` (11) + `05-data/er-diagram.mmd` + `05-data/domain-diagrams/` (2).
- Ҳама бо directive-и дурусти Mermaid оғоз мешаванд: `erDiagram`, `stateDiagram-v2`, `flowchart`, `sequenceDiagram`.
- 6 файл frontmatter-и `--- title: ... ---` доранд — ин **синтаксиси дурусти Mermaid** аст (config block), на хато.
- **Тавсия:** ҳангоми интеграция дар рендери ниҳоӣ (docs site) як бори визуалӣ санҷида шавад.

## 4. Пӯшиши инвариант ва амният

- **Invariants** ([05-data/invariants.md](05-data/invariants.md)) — single active booking, no negative stock, immutable signed contract, append-only payment ledger, `company_id` consistency, price-change audited, optimistic version.
- **Race conditions** — booking/stock бо `SELECT FOR UPDATE` + optimistic version + partial unique index + Idempotency-Key фаро гирифта шудаанд.
- **Cross-tenant** — CRITICAL, дар се сатҳ (manager/middleware/тест) ҳуҷҷатгузорӣ шуда; DB RLS ҳамчун defense-in-depth-и future.

## 5. Warn/пайгирӣ ҳангоми implementation

1. **Source-of-truth-ро ягона нигоҳ доред:** entity-catalog ↔ файлҳои домен; permissions-matrix ↔ кодҳои permission дар код; ҳангоми тағйир, source-of-truth аввал нав шавад.
2. **Enum/status:** ҳамон enum (масалан статуси Unit/Booking) дар status-transitions ва домен як хел бошанд — дар код аз як ҷои марказӣ (`common`) гирифта шаванд.
3. **Anchor links:** ҳангоми тағйири сарлавҳаҳо anchor-ҳо шикаста мешаванд — дар CI як link-checker гузошта шавад.
4. **NFR-рақамҳо** ([ASSUMPTIONS.md](ASSUMPTIONS.md)) фарзия ҳастанд — дар пилот тасдиқ ва ба факт табдил дода шаванд.

## 6. Хулосаи валидатсия

Пакет **дохилан пайваста ва барои оғози implementation омода** аст: сохтор пурра, файлҳо ғайрихолӣ, линкҳо тоза, Mermaid дуруст, future аз MVP ҷудо, tenant isolation ва audit фаромӯш нашудаанд. Ҳеҷ **Fail** нест; чанд **Warn** барои интизом ҳангоми coding қайд шуд. Ниг. ҳамчунин [ARCHITECTURE_COMPLETION_REPORT.md](ARCHITECTURE_COMPLETION_REPORT.md).
