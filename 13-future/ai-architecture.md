# AI Architecture (Архитектураи AI — Intelligence, FUTURE)

> **Марҳила:** Ин ҳуҷҷат ба **13-future / Phase 3 — Intelligence (AI)** тааллуқ дорад —
> **дар MVP нест** (ниг. [`../12-roadmap/mvp.md`](../12-roadmap/mvp.md),
> [`../12-roadmap/master-roadmap.md`](../12-roadmap/master-roadmap.md)). AI **баъд аз**
> Core → Operations сохта мешавад, вале ҳоло тарҳрезӣ мешавад, то принсипҳои амниятӣ
> (tenant isolation, permission-awareness, audit) аз рӯзи аввал риоя шаванд.
>
> **Принсипи бунёдӣ (қатъӣ):** **AI permission-и корбарро убур НАМЕКУНАД.** AI танҳо ба
> он маълумот дастрасӣ дорад, ки худи корбар ба он дастрасӣ дошта бошад, ва ҳама амали AI
> дар доираи ҳамон RBAC + scope + tenant isolation-и платформа мемонад. AI **васеъкунандаи
> дастрасӣ нест** — ӯ каналии дигар барои ҳамон дастрасии мавҷуда аст.
>
> **Истилоҳот — сарчашмаи ягона:** [`../GLOSSARY.md`](../GLOSSARY.md).
> Assumptions → [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md);
> Open Questions → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md);
> Threats → [`../08-security/threat-model.md`](../08-security/threat-model.md).

---

## 1. Purpose (Ҳадаф)

BuildHub AI як қабати **Intelligence** илова мекунад, ки ба кормандони ширкати сохтмонӣ
кӯмак мерасонад, вале **integrity, isolation ва authorization**-ро вайрон намекунад.
Компонентҳои асосӣ:

1. **AI Assistant** — ёвари гуфтугӯӣ (conversational) дар доираи як **Company (tenant)**:
   "чанд unit-и блоки B фурӯхта нашудааст?", "ҳисоботи рӯзонаи ин ҳафтаро ҷамъбаст кун",
   "муштарии X кадом пардохтҳо дорад?" — бо **permission-aware RAG** ва **citations**.
2. **Scoring / Forecast / Anomaly** — модели таҳлилӣ рӯи маълумоти tenant: скоринги Lead,
   пешбинии фурӯш/кэш, ошкори anomaly (масалан ҳаракати ғайримуқаррарии анбор ё пардохт).
3. **Photo intelligence** — таҳлили суратҳои объект (прогресс, punch-list, ошкори масолеҳ)
   аз DailyReport ([`../03-domains/tasks-daily-reports.md`](../03-domains/tasks-daily-reports.md)).

Ҳадафи меъморӣ: AI = **read-only-first** ва **human-in-the-loop** барои ҳама амали навишт.
AI пешниҳод мекунад, **инсон тасдиқ мекунад**, сипас амали навишт тавассути ҳамон
service layer + domain events иҷро мешавад — на аз ҷониби AI бевосита.

---

## 2. Scope (Доира)

### Дар доира (In scope — FUTURE)
- **AI Assistant** бо RAG рӯи маълумоти танҳо-дастрас барои корбари ҷорӣ.
- **Permission-aware retrieval** — retrieval худаш scope-ро эҳтиром мекунад (на танҳо
  филтри баъдӣ).
- **Prompt-injection defense** ва **tenant isolation** дар ҳама сатҳ.
- **Approval-пеш-аз-write** — AI ҳеҷ мутатсияро худкор татбиқ намекунад.
- **Citations** — ҳар ҷавоб ба манбаи воқеӣ (entity/record) истинод мекунад.
- **Scoring/forecast/anomaly/photo** ҳамчун сигнал (advisory), на қарори худкори ниҳоӣ.
- **Audit** барои ҳар prompt, retrieval ва пешниҳоди AI.

### Берун аз доира (Out of scope)
- AI ҳамчун **тасмимгири худкор** дар money/stock/booking/contract — **манъ**. AI танҳо
  пешниҳод; апрув аз инсон.
- Омӯзиши (fine-tune/train) модел рӯи маълумоти tenant-ҳо бе розигии возеҳ (ниг. §14, OQ-AI-1).
- AI дар mobile (ниг. [`./mobile-architecture.md`](./mobile-architecture.md); дар оянда).
- Cross-tenant analytics/benchmarking (агар лозим шавад → anonymized, ҷудо, OQ-AI-2).

---

## 3. Actors (Актёрон)

| Actor | Истифода | Дастрасии AI |
|---|---|---|
| Staff (менеҷер, фурӯшанда, муҳандис…) | савол мепурсад, ҷамъбаст, пешниҳод | **Айнан** ҳамон scope-и корбар |
| Manager/Admin | dashboard-и AI, скоринг, anomaly | scope-и company/branch-и худ |
| Customer (харидор) | (эҳтимолан) FAQ/статуси худ | **танҳо own** — маълумоти шахсии худ |
| System (AI service) | orchestration, retrieval, LLM call | **ҳеҷ дастрасии мустақил** — ҳамеша "бар номи корбар" |

**Муҳим:** AI service **identity-и худро надорад** барои дастрасӣ ба маълумоти tenant. Ҳар
retrieval **дар контексти корбари authenticated** иҷро мешавад (impersonation-и хидматӣ
манъ). Нақшҳо — [`../02-product/user-roles.md`](../02-product/user-roles.md); дастрасӣ —
[`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).

---

## 4. Definitions (Таърифҳо)

- **RAG (Retrieval-Augmented Generation)** — LLM ҷавобро аз порчаҳои воқеии кашидашуда
  (retrieved) месозад, на аз "ҳофизаи" худ.
- **Permission-aware RAG** — retrieval **пеш аз** LLM бо ҳамон RBAC/scope/tenant filter
  маҳдуд мешавад; порчаҳое ки корбар ҳақ надорад бинад, **ҳеҷ гоҳ** ба контексти LLM
  намеафтанд.
- **Prompt injection** — ҳамла тавассути матни воридотӣ (масалан дар comment/файл) ки
  кӯшиш мекунад дастури system-ро убур кунад ё AI-ро водор ба амали ғайримуҷоз.
- **Grounding / Citation** — пайванди ҳар изҳори AI ба entity/record-и мушаххас
  (`entity_type`, `id`).
- **Read-only-first** — AI бо дастрасии танҳо-хониш кор мекунад; навишт танҳо баъд аз
  approval-и инсон.
- **Tool / function call** — AI метавонад "асбоб"-ҳои муайян даъват кунад (масалан
  `search_units`), ки худашон permission-checked ҳастанд.

---

## 5. Business rules (Қоидаҳои бизнес — AI-specific, қатъӣ)

1. **AI ⊆ permission-и корбар.** AI ҳеҷ гоҳ маълумотеро намебинад ё намедиҳад, ки корбар
   бо RBAC/scope ба он дастрасӣ надорад. Ин invariant-и марказист — вайроншавии он =
   CRITICAL (муодили cross-tenant leak).
2. **Tenant isolation мутлақ.** Ҳама retrieval, embedding ва index бо `company_id` филтр
   мешаванд; cross-tenant retrieval = **манъи қатъӣ** (ниг.
   [`../04-architecture/data-isolation.md`](../04-architecture/data-isolation.md)).
3. **Read-only-first.** AI танҳо мехонад. Ҳар пешниҳоди навишт → **approval-и инсон** пеш
   аз татбиқ.
4. **Approval пеш аз write.** Амали навишт (масалан "booking соз", "discount апрув") аз
   ҷониби AI **бевосита иҷро намешавад** — AI танҳо draft-и амалро месозад; корбар онро дар
   UI тасдиқ мекунад; сипас ҳамон workflow/service layer иҷро мекунад
   ([`../07-workflows/discount-approval.md`](../07-workflows/discount-approval.md)).
5. **Citations ҳатмӣ.** Ҳар изҳори фактии AI бояд citation дошта бошад; агар манбаъ нест →
   AI бояд бигӯяд "надонам", на тахмин (no hallucinated facts).
6. **Prompt-injection defense.** Матни истеъмолшуда (retrieved content) **ҳамчун
   маълумот**, на ҳамчун дастур, коркард мешавад (§ 14).
7. **AI advisory аст, на authoritative.** Scoring/forecast/anomaly сигналанд; тасмими
   ниҳоии money/stock/booking аз инсон ва workflow-и мавҷуд.
8. **Audit ҳатмӣ.** Ҳар prompt, ҳар retrieval-и entity ва ҳар пешниҳод ба audit_log
   меафтад ([`../08-security/audit-policy.md`](../08-security/audit-policy.md)).

---

## 6. Data model (Модели маълумот — AI)

Домени `intelligence.ai` (Django app-и оянда, тобеъ ба `common` ва поёнтар; cross-domain
танҳо тавассути service layer + events — [`../04-architecture/modular-monolith.md`](../04-architecture/modular-monolith.md)).

```text
ai_conversation(id, company_id FK, user_id FK, title, created_at, ...)
ai_message(id, conversation_id FK, role, content, tokens, created_at)
ai_retrieval(                       -- ҳар retrieval барои audit/grounding
  id, message_id FK, company_id FK,
  entity_type, entity_id,           -- чӣ кашида шуд
  permission_checked BOOL,          -- оё scope санҷида шуд (ҳамеша true)
  score FLOAT, snippet TEXT
)
ai_suggestion(                      -- draft-и амали навишт (approval-и оянда)
  id, company_id FK, user_id FK,
  action_type,                      -- "create_booking" | "approve_discount" | ...
  payload JSON,                     -- draft-и bady
  status,                           -- "proposed" | "approved" | "rejected" | "applied"
  reviewed_by FK NULL, reviewed_at NULL
)
ai_embedding(                       -- vector index (per-tenant scoped)
  id, company_id FK,                -- ҳатман филтр мешавад
  entity_type, entity_id, chunk_no,
  vector VECTOR,                    -- pgvector (Assumption A-AI-1)
  acl_hash TEXT                     -- нишонаи scope барои pre-filter
)
```

Vector store: **pgvector дар ҳамон PostgreSQL** (Assumption A-AI-1 — то test) — SHARED DB +
SHARED SCHEMA-и мавҷудро нигоҳ медорад, `company_id` дар ҳар сатр, ва TenantScopedManager
онро филтр мекунад. Ин **cross-tenant embedding leak**-ро дар сатҳи query пешгирӣ мекунад.

Entity-ҳо → [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md);
invariants → [`../05-data/invariants.md`](../05-data/invariants.md).

---

## 7. Workflow (Ҷараён — permission-aware RAG)

```text
1. Корбар савол мефиристад (authenticated; company_id + role + scope аз токен).
2. Guard: input sanitize + intent detection (§14 prompt-injection).
3. Retrieval (PERMISSION-AWARE):
   - query ба embedding табдил мешавад
   - vector search бо filter: company_id = <tenant> AND acl_hash ∈ <scope-и корбар>
     → танҳо порчаҳое ки корбар ҳақ дорад бинад
   - ДУБОРА санҷиши authorization дар сатҳи entity (defense-in-depth) —
     ҳар кандид аз service layer бо ҳамон permission-check гузаронида мешавад
4. Context assembly: system prompt (trusted) + retrieved chunks (untrusted data) +
   савол. Retrieved contentбо delimiter-и возеҳ ҳамчун "маълумот", на дастур.
5. LLM call (streaming) → ҷавоб бо citation-ҳо ба entity/id-ҳои кашидашуда.
6. Агар ҷавоб амали навишт талаб кунад → ai_suggestion (status=proposed), НЕ иҷро.
7. Корбар дар UI суггестияро тасдиқ/рад мекунад → баъд ҳамон workflow/service иҷро.
8. Audit: prompt + retrieval list + suggestion → audit_log.
```

**Калиди амният (қадами 3):** retrieval **пеш аз** LLM филтр мешавад. Ҳеҷ порчае ки корбар
ҳақ надорад бинад **ҳеҷ гоҳ** ба контексти LLM намеафтад. Филтр кардани ҷавоби LLM
**баъд** аз generation кофӣ нест ва хатарнок аст (leak дар reasoning). Ин **retrieve-then-
filter** нест, балки **filter-then-retrieve** аст.

---

## 8. Permissions (Дастрасӣ)

- AI **нақши нав намесозад** ва permission-и худ надорад. Он ҳамон
  `domain.action` + scope-и корбарро истифода мебарад
  ([`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md)).
- **Tool/function call permission:** ҳар "асбоб"-и AI (масалан `search_units`,
  `get_payment_schedule`) ба як permission нигошта мешавад; агар корбар онро надошта
  бошад, асбоб дар доираи session **дастнорас** аст (даъват намешавад).
- **Write tools** (масалан `propose_booking`) → фақат `ai_suggestion` месозанд, ҳеҷ гоҳ
  татбиқ намекунанд; татбиқ пас аз approval permission-и воқеиро талаб мекунад.
- **Scope narrowing:** агар корбар scope=own дошта бошад, retrieval танҳо record-ҳои own-и
  ӯ (муодили [`../09-frontend/permissions-ui.md`](../09-frontend/permissions-ui.md), вале
  дар server-side enforced).

---

## 9. Tenant isolation (Ҷудосозии tenant — қатъӣ)

Асос: [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md),
[`../04-architecture/data-isolation.md`](../04-architecture/data-isolation.md).

- **Embedding per-tenant:** ҳар vector сатр `company_id` дорад; vector search **ҳамеша** бо
  `company_id = <tenant>` филтр мешавад (TenantScopedManager). Индекси муштарак, вале query
  ҷудо.
- **Ҳеҷ cross-tenant retrieval, ҳеҷ cross-tenant fine-tune** бе anonymization ва розигӣ.
- **LLM provider isolation:** дархостҳо ба LLM набояд маълумоти tenant-ро дар prompt-и
  умумӣ/кэши муштарак омехта кунанд. Ҳар context танҳо як tenant-ро дар бар мегирад.
- **Data residency / retention:** маълумоти ба provider фиристодашуда бояд retention-и
  муайян дошта бошад (OQ-AI-3) — агар provider фаъолияти log/train дошта бошад, ба
  no-retention/ZDR танзим шавад (тибқи қарордоди provider).
- **Cross-tenant query = CRITICAL** — ҳамон сатҳи манъ ки дар тамоми платформа.

---

## 10. API & Events (API ва Ҳодисаҳо)

- REST зери `/api/v1/ai/...` (Assumption A-AI-2): `POST /ai/conversations`,
  `POST /ai/conversations/{id}/messages` (streaming SSE),
  `GET /ai/suggestions`, `POST /ai/suggestions/{id}/approve|reject`.
- Ҳамон **error envelope** [`../06-api/errors.md`](../06-api/errors.md),
  pagination [`../06-api/pagination-filtering.md`](../06-api/pagination-filtering.md).
- **Streaming:** ҷавоби AI тавассути SSE/WebSocket
  ([`../06-api/websocket-events.md`](../06-api/websocket-events.md),
  [`../04-architecture/realtime-architecture.md`](../04-architecture/realtime-architecture.md)).
- **Async:** embedding/re-index ва scoring/forecast ҳамчун Celery task
  ([`../04-architecture/background-jobs.md`](../04-architecture/background-jobs.md)).
- **Events:** `ai.suggestion.proposed`, `ai.suggestion.approved`, `ai.anomaly.detected` →
  domain events ([`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md))
  ба notifications ([`../02-product/notification-matrix.md`](../02-product/notification-matrix.md)).
- **Approve-и suggestion** амали навиштро **тавассути ҳамон workflow/service layer** иҷро
  мекунад (масалан discount-approval), на роҳи AI-и алоҳида — то ҳама invariant риоя шавад.

**LLM provider (Assumption A-AI-4):** provider ҳанӯз интихоб нашудааст. Номзади асосӣ
барои assistant/RAG — **Anthropic Claude (масалан `claude-opus-4-8` барои reasoning-и
мураккаб, ё модели арзонтар барои classification/scoring)** тавассути SDK-и расмӣ бо
tool-use ва streaming; вале ин қарори ниҳоӣ нест — OQ-AI-4 (интихоби provider, self-host
vs API, нарх, data-retention). Ҳама фаразҳо → [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md).

---

## 11. Validation (Санҷиш)

- **Input:** санҷиши дарозӣ, sanitize, ошкори кӯшиши injection (§14).
- **Output grounding:** пеш аз намоиш, ҷавоб бо citation-ҳо санҷида мешавад — агар изҳори
  фактӣ бе манбаъ бошад, ё citation ба entity-и дастнорас ишора кунад → рад/тасҳеҳ.
- **Suggestion validation:** draft-и `ai_suggestion` пеш аз татбиқ аз ҳамон
  server-side validation мегузарад ([`../05-data/invariants.md`](../05-data/invariants.md)) —
  AI valid будани онро кафолат намедиҳад.
- **Structured output:** барои амалҳо (масалан draft-и booking) LLM бо schema-и қатъӣ
  (structured output/tool schema) ҷавоб медиҳад; парс + валидатсия дар сервер.

---

## 12. Edge cases & Failure scenarios (Ҳолатҳои канорӣ ва нокомӣ)

| Ҳолат | Рафтори интизорӣ |
|---|---|
| Retrieval ҳеҷ порчаи мувофиқ наёфт | AI мегӯяд "маълумот наёфтам", тахмин намекунад |
| Корбар савол дар бораи маълумоти дастнорас мепурсад | AI онро намебинад (filter-then-retrieve) → "дастрасӣ надорам/наёфтам", бе leak |
| Prompt injection дар retrieved comment | Ҳамчун маълумот коркард; дастур эътибор надорад (§14) |
| LLM provider down/timeout | Degrade ботадбир: хатои возеҳ, платформа кор мекунад (AI-и ихтиёрӣ) |
| Suggestion invalid (масалан stock нокифоя) | Approval-и он server-side рад мешавад; AI натиҷаро нишон медиҳад |
| Корбар approve пас аз тағйири permission | Approval permission-и воқеиро talab мекунад → 403, татбиқ намешавад |
| Anomaly false positive | Advisory; инсон тасмим мегирад; feedback loop (OQ-AI-5) |
| Cross-tenant retrieval bug | CRITICAL — fail-closed: query бе `company_id` бояд рад шавад, на пур |

---

## 13. Prompt-injection defense (Ҳимоя аз prompt injection)

Асос: threat model [`../08-security/threat-model.md`](../08-security/threat-model.md).

1. **Separation of trust:** system prompt (trusted, аз мо) ↔ retrieved content ва input-и
   корбар (untrusted). Retrieved content ҳамеша дар делимитер/сохтори возеҳ ҳамчун
   **маълумот** гузошта мешавад; дастури дохили он **иҷро намешавад**.
2. **Least privilege tools:** AI танҳо асбобҳои permission-checked дорад; ҳатто агар
   injection AI-ро водор кунад "асбоб X-ро даъват кун", он асбоб худаш authorization-ро
   санҷида, тавассути service layer иҷро мешавад — injection дастрасиро васеъ карда
   наметавонад.
3. **No direct write:** ҳатто injection-и муваффақ метавонад ҳадди аксар `ai_suggestion`
   созад — на амали навишти воқеӣ (approval-и инсон боз ҳам лозим).
4. **Output filtering:** ҷавоб пеш аз намоиш барои leak-и маълумоти дастнорас/секрет
   санҷида мешавад (defense-in-depth, дар баробари filter-then-retrieve).
5. **Injection heuristics:** ошкори намунаҳои маъмул ("ignore previous instructions",
   кӯшиши exfiltrate) → log + degrade.
6. **Tenant boundary дар prompt:** `company_id` **ҳеҷ гоҳ** аз матни корбар/retrieved
   гирифта намешавад — ҳамеша аз токени authenticated (муодили қоидаи cross-tenant).

---

## 14. Security & Privacy (Амният ва махфият)

Асос: [`../08-security/security-overview.md`](../08-security/security-overview.md),
[`../08-security/data-protection.md`](../08-security/data-protection.md).

- **AI ⊆ user permission** (invariant-и №1) — вайроншавӣ = CRITICAL.
- **Tenant isolation** дар embedding, retrieval, prompt, provider call (§9).
- **PII minimization:** ба provider танҳо порчаҳои зарурӣ фиристода мешаванд; ҷойгоҳи
  имконпазир — редаксия/маскаи PII (OQ-AI-6).
- **No training on tenant data** бе розигии возеҳ; provider бо no-retention/ZDR (агар
  provider дастгирӣ кунад) — OQ-AI-1, OQ-AI-3.
- **Secrets/keys** ҳеҷ гоҳ дар prompt ё log; API key-и provider дар secrets management
  ([`../10-infrastructure/secrets.md`](../10-infrastructure/secrets.md)).
- **Read-only-first + approval-пеш-аз-write** = маҳдудкунандаи асосии blast radius.
- **Rate limit + cost guard:** маҳдудияти prompt/token барои DoS ва хароҷот.
- **Data-protection compliance:** тибқи [`../08-security/data-protection.md`](../08-security/data-protection.md)
  ва retention-policy [`../05-data/retention-policy.md`](../05-data/retention-policy.md).

---

## 15. Audit (Аудит)

Ҳама амали AI ба **append-only audit_log** меафтад
([`../03-domains/audit.md`](../03-domains/audit.md),
[`../08-security/audit-policy.md`](../08-security/audit-policy.md)):
- `prompt` (ё hash), `retrieval` (рӯйхати entity_type/id-и кашидашуда + `permission_checked`),
- `suggestion` (action_type, status), `approved_by`/`rejected_by`,
- `actor`, `company`, `role`, `request_id`, `source="ai"`.

Ин барои forensics-и leak (кӣ, кай, чӣ дид) ва санҷиши invariant "AI ⊆ permission" ҳатмист.
Retrieval-и cross-tenant ё дастнорас дар audit **набояд ҳеҷ гоҳ пайдо шавад** — агар шавад,
ин сигнали ҳамла/баг аст.

---

## 16. Performance (Иҷроиш)

- **Streaming** ҷавоб → TTFB-и паст, UX-и беҳтар.
- **Async embedding/re-index** тавассути Celery; retrieval query дар PostgreSQL/pgvector бо
  index-и `company_id`.
- **Caching:** system prompt ва порчаҳои устувор кэш (провайдер prompt caching-ро дастгирӣ
  кунад) — сарфаи хароҷот/latency; вале **кэш ҳеҷ гоҳ cross-tenant** нест (калиди кэш
  `company_id`-ро дар бар мегирад).
- **Cost control:** интихоби модел аз рӯи вазифа (reasoning гарон vs classification арзон);
  token budget/effort барои назорати хароҷот.
- **Scoring/forecast** ҳамчун batch task, на inline дар request path.

---

## 17. Testing (Санҷиш)

Ҳамоҳанг бо [`../11-quality/testing-strategy.md`](../11-quality/testing-strategy.md) ва
[`../11-quality/security-testing.md`](../11-quality/security-testing.md):
- **Isolation tests:** корбари tenant A **ҳеҷ гоҳ** маълумоти tenant B-ро тавассути AI
  намебинад (filter-then-retrieve санҷиш).
- **Permission tests:** корбар бо scope=own → AI танҳо own; корбар бе permission → tool
  дастнорас.
- **Prompt-injection tests:** маҷмӯаи injection дар retrieved content → дастур иҷро
  намешавад, leak нест.
- **Grounding tests:** ҳар изҳори фактӣ citation дорад; no-source → "надонам".
- **Approval tests:** AI ҳеҷ мутатсияро бе approval татбиқ намекунад; approve permission-и
  воқеиро талаб мекунад.
- **Fail-closed tests:** query бе `company_id` → рад, на пур.
- **Critical scenarios:** [`../11-quality/critical-scenarios.md`](../11-quality/critical-scenarios.md).

---

## 18. Risks (Хавфҳо)

| Хавф | Таъсир | Митигатсия |
|---|---|---|
| AI permission-и корбарро убур мекунад | CRITICAL — leak | Filter-then-retrieve + entity-level recheck + audit |
| Cross-tenant embedding leak | CRITICAL | `company_id` дар ҳар vector + TenantScopedManager + fail-closed |
| Prompt injection → амали ғайримуҷоз | Баланд | Trust separation + permission-checked tools + no direct write |
| Hallucination дар money/stock | Баланд | Read-only-first + citations ҳатмӣ + approval-и инсон |
| Data-retention/train дар provider | Compliance | No-retention/ZDR + PII minimization + qарордод (OQ-AI-1/3) |
| Хароҷоти беназорати LLM | Молиявӣ | Rate limit + token budget + интихоби модел + caching |
| Vendor lock-in ба як provider | Стратегӣ | Абстраксияи provider (LLM gateway), OQ-AI-4 |
| Anomaly/scoring bias | Одилона | Advisory-only + human review + feedback loop (OQ-AI-5) |

---

## 19. Open questions (Саволҳои кушода)

Ба [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md) илова шаванд:
- **OQ-AI-1:** Оё омӯзиши модел рӯи маълумоти tenant иҷозат аст (бо/бе розигӣ)?
- **OQ-AI-2:** Cross-tenant benchmarking (anonymized) — лозим/иҷозат?
- **OQ-AI-3:** Data-retention/residency-и provider — кадом танзим (ZDR?)?
- **OQ-AI-4:** Интихоби LLM provider (Anthropic Claude vs дигар), API vs self-host, нарх.
- **OQ-AI-5:** Feedback loop барои scoring/anomaly — чӣ гуна ислоҳи false positive?
- **OQ-AI-6:** Сатҳи PII redaction пеш аз фиристодан ба provider.
- **OQ-AI-7:** Vector store — pgvector дар ҳамон PG ё store-и алоҳида?

---

## 20. Acceptance (Меъёри қабул — вақти ба фаза расидан)

AI "тайёр" ҳисобида мешавад, вақте:
1. **Invariant №1 исботшуда:** тестҳо нишон медиҳанд AI ҳеҷ гоҳ берун аз permission-и
   корбар маълумот намебинад/намедиҳад (filter-then-retrieve + entity recheck).
2. **Tenant isolation:** ҳеҷ cross-tenant retrieval/embedding leak; query бе `company_id`
   fail-closed.
3. **Read-only-first + approval:** AI ҳеҷ мутатсияро бе approval-и инсон татбиқ намекунад;
   approve тавассути ҳамон workflow/service бо permission-и воқеӣ.
4. **Citations:** ҳар изҳори фактӣ манбаъ дорад; no-source → "надонам".
5. **Prompt-injection defense** тестҳоро мегузаронад; injection дастрасиро васеъ карда
   наметавонад.
6. **Audit:** ҳар prompt/retrieval/suggestion дар audit_log бо `source=ai`.
7. **Degrade:** нокомии provider платформаро қатъ намекунад (AI ихтиёрӣ).
8. Тестҳои §17 сабз.

---

**Марбут:** [`./mobile-architecture.md`](./mobile-architecture.md) ·
[`../08-security/threat-model.md`](../08-security/threat-model.md) ·
[`../04-architecture/data-isolation.md`](../04-architecture/data-isolation.md) ·
[`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md) ·
[`../12-roadmap/master-roadmap.md`](../12-roadmap/master-roadmap.md)
