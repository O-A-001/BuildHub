# Product Principles — Принсипҳои маҳсулот

> Ҷузъи `00-vision`. Ин принсипҳо **қоидаҳои қатъии тасмимгирӣ** ҳастанд, на шиорҳо. Ҳангоми ихтилоф байни принсипҳо, тартиби зикршуда бартарӣ дорад (принсипи 1 болотар аз 7). Ҳар принсип бо **rationale / trade-off / risk / alternative** оварда шудааст, тавре ки FILE RULES-и лоиҳа талаб мекунад.
>
> Персонаҳо → [target-users.md](./target-users.md) · Scope → [scope.md](./scope.md) · Метрикаҳо → [success-metrics.md](./success-metrics.md) · Тасмимҳо → [../DECISIONS.md](../DECISIONS.md) + [../14-decisions/](../14-decisions/)

---

## Purpose

Додани як маҷмӯи **принсипҳои санҷишшаванда**, ки ҳар developer, designer ва product owner ҳангоми тасмимгирӣ метавонад ба онҳо муроҷиат кунад. Агар код ё фича яке аз ин принсипҳоро вайрон кунад — он бе бознигарии махсус қабул намешавад. Ин ҳуҷҷат **қарорро такрор намекунад** — қарорҳои меъморӣ дар [../DECISIONS.md](../DECISIONS.md) ва ADR-ҳо ҳастанд; ин ҷо танҳо **чаро** ва **чӣ гуна** санҷидан.

---

## Принсипи 1 — Tenant isolation first (Изолятсияи tenant пеш аз ҳама)

**Изҳорот:** Ҳеҷ як корбар ва ҳеҷ як query набояд ба маълумоти ширкати дигар дастрасӣ дошта бошад. Изолятсия standard аст, на feature.

**Чӣ гуна зоҳир мешавад (enforcement):**
- Ҳар сатри ба ширкат тааллуқдошта `company_id` (FK → Company) дорад.
- Модели `TenantScopedModel` + **tenant-scoped base manager**, ки автоматӣ бо `company_id`-и ҷорӣ филтр мекунад.
- Middleware company-и ҷориро аз membership/JWT мегузорад (не аз параметри клиент).
- Cross-tenant query = **CRITICAL risk**, дар review манъи қатъӣ.
- Тестҳо бояд «tenant leak»-ро махсус санҷанд (нигаред [../11-quality/](../11-quality/)).

**Rationale:** Модели интихобшуда SHARED DATABASE + SHARED SCHEMA аст (см. [../DECISIONS.md](../DECISIONS.md)). Дар ин модел як хатои филтр = fош шудани дата байни ширкатҳо. Бинобар ин изолятсия бояд default бошад, на дастӣ.

**Trade-off:** Ҳар developer бояд қоидаро донад; scoped manager каме overhead-и cognitive илова мекунад ва ба query-ҳои махсус (super-admin, аналитика) диққати зиёд мехоҳад.

**Risk:** Global manager-и нодуруст истифодашуда → tenant leak. Коҳиш: lint/review rule, тестҳои изолятсия, default manager = scoped.

**Alternative rejected:** schema-per-tenant ё db-per-tenant — изолятсияи қавитар, вале нигоҳдорӣ, migration ва хароҷоти operational гаронтар барои Phase 1 (rationale-и пурра → [../14-decisions/](../14-decisions/)).

## Принсипи 2 — Audit everything: money, price, status (Аудити ҳама пул/нарх/ҳолат)

**Изҳорот:** Ҳар тағйири **пул, нарх ё ҳолат (status)** бояд дар audit log сабт шавад — кӣ, кай, чӣ, аз чӣ ба чӣ, ва чаро.

**Чӣ гуна зоҳир мешавад:**
- `audit_log` бо майдонҳо: `actor, company, branch, role, action, entity_type, entity_id, old, new, reason, request_id, ip, user_agent, ts, source` (см. [../08-security/threat-model.md](../08-security/threat-model.md)).
- Append-only — сабтҳо тағйир ё нест намешаванд.
- Барои амалҳои ҳассос (тахфиф, сторно, тағйири нарх) `reason` ҳатмист.
- Status transition-ҳо (Booking/Contract/Sale, Payment) audit мешаванд (см. [../05-data/status-transitions.md](../05-data/status-transitions.md)).

**Rationale:** Персонаи соҳиб ва молия (нигаред [target-users.md](./target-users.md)) эътимодро аз назорат мегиранд; аудит нуқтаи фурӯш ва воситаи ҳалли ихтилоф аст. Бе аудит «кӣ тахфиф дод?» ҷавоб надорад.

**Trade-off:** Ҳаҷми маълумот ва навиштани иловагӣ (write amplification); диски бештар.

**Risk:** Log-и пур аз шумо метавонад маълумоти ҳассосро сабт кунад (PII, нарх). Коҳиш: сиёсати нигоҳдорӣ (retention), дастрасии маҳдуд ба audit log.

**Alternative rejected:** танҳо application log бе структура — ҷустуҷӯ ва тафтиши ҳуқуқӣ имконнопазир мешавад; рад шуд.

## Принсипи 3 — No silent edits (Ислоҳ = сторно, на таҳрири хомӯшона)

**Изҳорот:** Сабтҳои молиявӣ (payment) ва stock (booking/sale) **immutable** ҳастанд. Ислоҳ тавассути **reversal (сторно)** сурат мегирад — записи муқобил, на таҳрири сатри мавҷуда.

**Чӣ гуна зоҳир мешавад:**
- Payment ва stock records ledger-like ва immutable.
- Хато → reversal entry бо `reason` + пайванд ба записи аслӣ.
- UI «edit»-и хомӯшонаро барои ин объектҳо намедиҳад — танҳо «reversal/correction».
- Optimistic locking (`row_version`) + DB row lock (`SELECT FOR UPDATE`) барои booking & stock (см. [../05-data/invariants.md](../05-data/invariants.md)).

**Rationale:** Пул ва stock талаботи ledger-like доранд; таҳрири хомӯшона таърихро вайрон мекунад ва ихтилофро ҳал карда наметавонад. Ин принсип аудитро (Принсипи 2) пурзӯр мекунад.

**Trade-off:** UX барои ислоҳи хатои оддӣ бештар қадам мехоҳад; корбар бояд reversal-ро фаҳмад.

**Risk:** Корбар reversal-ро душвор дониста, кор дар система-ро тарк мекунад. Коҳиш: UX-и равшани сторно, i18n TJ/RU барои матни фаҳмо.

**Alternative rejected:** in-place edit бо history table — соддатар барои UX, вале хатари ledger inconsistency ва фиреби аудит; рад шуд.

## Принсипи 4 — MVP-focus (Диққат ба ядрои арзиш)

**Изҳорот:** Танҳо чизеро месозем, ки барои гардиши асосии фурӯш (lead → booking → contract → payment) зарур аст. Ҳама чизи дигар Later/Future.

**Чӣ гуна зоҳир мешавад:**
- Scope-и қатъӣ дар [scope.md](./scope.md) ва Anti-scope.
- AI, ecosystem, banks, mortgage, microservices — **берун аз MVP** (см. [scope.md](./scope.md)).
- Ҳар фичаи пешниҳодшуда ба персона ва метрика баста мешавад (нигаред [target-users.md](./target-users.md), [success-metrics.md](./success-metrics.md)).

**Rationale:** Персонаҳои ҳадаф ҳоло Excel истифода мебаранд; арзиши аввал = ивази Excel бехато, на фичаи «доno». Time-to-value метрикаи асосист.

**Trade-off:** Баъзе истифодабарандагони пешрафта фичаи «доно»-ро дар оғоз намебинанд.

**Risk:** Scope creep таҳти фишори фурӯш. Коҳиш: Anti-scope-и хаттӣ + мурур бо DECISIONS.

**Alternative rejected:** «пурра сохтани ERP» аз оғоз — хатари таъхир ва аз даст додани time-to-value; рад шуд.

## Принсипи 5 — Mobile-ready API (API-first, mobile-ready)

**Изҳорот:** Ҳар қобилият тавассути REST API-и версиядор (`/api/v1/`) дастрас аст; UI ягона истеъмолкунанда нест. API бояд барои клиенти mobile (Flutter, оянда) тайёр бошад.

**Чӣ гуна зоҳир мешавад:**
- REST `/api/v1/`, drf-spectacular OpenAPI, unified error envelope, pagination, Idempotency-Key барои unsafe repeatable ops (см. [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md), [../06-api/errors.md](../06-api/errors.md)).
- Payload сабук (mobile-first бозор, интернети суст — нигаред [target-users.md](./target-users.md)).
- Realtime тавассути Django Channels + WebSocket events (см. [../06-api/websocket-events.md](../06-api/websocket-events.md)).

**Rationale:** Бозор mobile-first аст; менеҷерони саҳроӣ (персона «Ҷамшед») аз телефон кор мекунанд. Flutter оянда ҳамин API-ро истифода мебарад — API набояд ба web баста бошад.

**Trade-off:** Тарҳрезии API-и мустақил аз UI сармояи бештари аввал мехоҳад.

**Risk:** UI-specific logic ба API ворид шуда, mobile-ро мушкил мекунад. Коҳиш: contract-first, review-и OpenAPI.

**Alternative rejected:** UI-coupled backend (server-rendered) — зудтар барои web, вале mobile ва portal-ро мушкил мекунад; рад шуд.

## Принсипи 6 — i18n TJ/RU from day one (Забонӣ аз рӯзи аввал)

**Изҳорот:** Тоҷикӣ ва русӣ аз рӯзи аввал дастгирӣ мешаванд — на ҳамчун илова баъдтар.

**Чӣ гуна зоҳир мешавад:**
- Frontend `packages/i18n`; ҳама матни корбар аз каталог, на hardcode.
- Backend паёмҳои корбар (error, notification) локализатсияшаванда (см. [../02-product/notification-matrix.md](../02-product/notification-matrix.md)).
- Формати сана, рақам, асъор (TJS/USD) locale-aware.

**Rationale:** Персонаҳо bilingual ҳастанд (нигаред [target-users.md](./target-users.md)); i18n баъд аз факт (retrofit) хеле гаронтар аст. Инчунин экспансияи минтақавиро осон мекунад.

**Trade-off:** Ҳар матн бояд аз каталог гузарад; overhead-и development.

**Risk:** Матни hardcode ба код медарояд. Коҳиш: lint барои string-и hardcode, review.

**Alternative rejected:** аввал танҳо RU, TJ баъдтар — retrofit гарон ва хатари UX-и нопурра барои корбари TJ; рад шуд.

## Принсипи 7 — Secure-by-default (Бехатарӣ ба таври пешфарз)

**Изҳорот:** Ҳолати пешфарз бехатартарин ҳолат аст: деexport бастан, authorization ПЕШ аз ба даст додани дастрасӣ, ҳадди камтарини имтиёз (least privilege).

**Чӣ гуна зоҳир мешавад:**
- Файлҳо: private bucket + signed URL; **authorization ПЕШ аз signing** (см. [../08-security/threat-model.md](../08-security/threat-model.md)).
- AuthZ: RBAC + scope (company / branch / project / own-record); permission = `domain.action` (см. [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md)).
- Auth: JWT access+refresh бо rotation; staff email/username + password (+optional TOTP), customer phone + OTP; session/device management.
- Deny-by-default: агар permission равшан дода нашуда бошад — дастрасӣ нест.

**Rationale:** Дата ҳассос аст (пул, шахсӣ); эътимоди tenant ба бехатарӣ вобаста аст (эътирози «дата бехатар?» дар [target-users.md](./target-users.md)). Хатогии дастрасӣ дар модели shared-schema гарон аст.

**Trade-off:** Deny-by-default метавонад корбарро бо «дастрасӣ нест» ба ташвиш орад; конфигуратсияи роль диққат мехоҳад.

**Risk:** Роли аз ҳад васеъ (over-permissive) сохта мешавад. Коҳиш: permission matrix-и равшан, тестҳои authZ, аудит.

**Alternative rejected:** «баъд бехатар мекунем» (security ҳамчун фаза) — хатари қарзи бехатарӣ ва ислоҳи гарон; рад шуд.

---

## Принсипҳои иловагии дастгирикунанда

Инҳо аз принсипҳои боло бармеоянд ва мустақиман ба тасмимҳо (DECISIONS) вобастаанд:

| # | Принсип | Изҳороти кӯтоҳ | Пайванд |
|---|---|---|---|
| S1 | Money is Decimal & ledger-like | Пул Decimal, currency-aware (TJS default, USD), НЕ float; сабтҳо immutable | [../05-data/invariants.md](../05-data/invariants.md) |
| S2 | Terminology consistency | Lead ≠ Client ≠ Customer; Booking ≠ Contract ≠ Sale — як хел дар ҳама ҷо | [../GLOSSARY.md](../GLOSSARY.md) |
| S3 | Data model is source of truth | Invariant-ҳо дар сатҳи модел/DB, на танҳо UI | [../05-data/invariants.md](../05-data/invariants.md) |
| S4 | Domain boundaries | Modular monolith; cross-domain танҳо тавассути service layer + domain events, direct ORM reach-in манъ | [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) |
| S5 | Idempotency & consistency | Idempotency-Key + optimistic locking + row lock барои booking/stock | [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) |

---

## Чӣ гуна ин принсипҳоро истифода мебарем (амалӣ)

1. Ҳангоми design/review, ҳар PR-и муҳимро бо ин рӯйхат месанҷем: оё tenant isolation ҳифз шуд? оё пул/нарх/ҳолат audit мешавад? оё silent edit ҳаст? оё API mobile-ready аст? оё матн i18n-шуда? оё default бехатар аст?
2. Ихтилофи принсипҳо → тартиби 1→7 бартарӣ дорад; истисно бояд ҳамчун ADR сабт шавад ([../14-decisions/](../14-decisions/)).
3. Принсипи нав ё тағйир → тавассути [../DECISIONS.md](../DECISIONS.md), на дар ин ҷо бе қарор.

## Open Questions

- Оё super-admin (оператори платформа) бояд принсипи tenant isolation-ро бо чӣ гуна истисно вайрон карда тавонад (support access)? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- Сиёсати retention-и audit log (чанд сол)? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- Оё offline-first барои mobile принсип мешавад ё оптимизатсияи баъдӣ?

## Пайвандҳо

- [target-users.md](./target-users.md) · [scope.md](./scope.md) · [success-metrics.md](./success-metrics.md)
- [../DECISIONS.md](../DECISIONS.md) · [../14-decisions/](../14-decisions/) · [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- [../08-security/threat-model.md](../08-security/threat-model.md) · [../05-data/invariants.md](../05-data/invariants.md)
