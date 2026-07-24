# Logging — сабти рӯйдодҳо (структурированное логирование)

> Домен: `10-infrastructure` · Ҳолат: MVP baseline · Забон: тоҷикӣ (истилоҳ English, RU дар қавс)
> Ин ҳуҷҷат муайян мекунад, ки BuildHub чӣ гуна **structured log** менависад, чӣ гуна ҳар сатрро бо **correlation / request / tenant id** мебандад, чӣ гуна **PII redaction** мекунад, ба куҷо **марказонида** (centralized) мешавад ва то кай **нигоҳ** (retention) дошта мешавад.
>
> Пайвандҳо: [monitoring](./monitoring.md) · [backup-restore](./backup-restore.md) · [audit domain](../03-domains/audit.md) · [file-security](../08-security/file-security.md) · [multi-tenancy](../04-architecture/multi-tenancy.md) · [data-isolation](../04-architecture/data-isolation.md) · [errors](../06-api/errors.md) · [background-jobs](../04-architecture/background-jobs.md) · [realtime-architecture](../04-architecture/realtime-architecture.md)
> Root: [README](../README.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) · [GLOSSARY](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

Log = «чӣ дар як лаҳза дар як request рӯй дод». Дар BuildHub (multi-tenant, PII + пул) log бояд:

- **Debuggable** — хатои як request-ро аз API то Celery task бо як `request_id` пайгирӣ кардан.
- **Tenant-aware** — донистан, ки рӯйдод ба кадом Company (tenant) тааллуқ дорад, бе лик байни tenant.
- **Safe** — ҳеҷ гоҳ password, OTP, JWT, телефон, паспорт, суммаи мизоҷро ба log нанависад (PII redaction).
- **Centralized** — аз ҳама process (web, worker, beat, channels) ба як ҷои ҷустуҷӯшаванда.
- **Retained** — муддати муайян нигоҳ дошта, баъд нест — бо мувозинати debug/хароҷот/қонун.

**Log ≠ Audit.** Log = operational/debug (метавонад PII-redacted, муваққатӣ бошад). Audit = append-only, ҳуқуқӣ, бетағйир → [audit domain](../03-domains/audit.md). Ин ҷудоӣ қатъист (§4).

## 2. Scope (Доира)

**Дар доира:**

- Structured (JSON) log format ва майдонҳои ҳатмӣ.
- Correlation: `request_id`, `trace_id`, `tenant/company_id`, `user_id`.
- Context propagation: API → Celery → Channels.
- PII redaction/masking сиёсат ва механизм.
- Centralized shipping, retention, дастрасӣ.
- Log level, sampling, security event.

**Берун аз доира:**

- Metrics/dashboard/alert → [monitoring](./monitoring.md).
- Audit_log semantics ва schema → [audit](../03-domains/audit.md).
- Error envelope-и API (клиент чӣ мебинад) → [errors](../06-api/errors.md).
- Stack-и мушаххаси log (ELK vs Loki vs managed) → §19 Open Question.

## 3. Actors (Иштирокчиён)

| Actor | Нақш |
|---|---|
| **Application (Django/DRF)** | Structured log менависад бо context. |
| **Celery worker/beat** | Log-и task бо ҳамон `request_id`/`tenant` propagated. |
| **Channels (WebSocket)** | Connection/message log. |
| **Log shipper/agent** | Ҷамъ ва интиқол ба маркази log. |
| **Central log store** | Индекс/ҷустуҷӯ (Loki/ELK/managed). |
| **Backend developer** | Дар инсидент query мекунад (scope-и худ). |
| **Platform SRE / security** | Cross-tenant дидан (маҳдуд + audit). |

## 4. Log vs Audit (ҷудоӣ — муҳим)

| | **Log** | **Audit** ([audit](../03-domains/audit.md)) |
|---|---|---|
| Мақсад | debug/operational | ҳуқуқӣ/бизнес «кӣ чӣ кард» |
| Тағйирпазир | муваққатӣ, нест мешавад | **append-only, бетағйир** |
| PII | **redacted** | old/new-и сохташуда (маҳдуд, дар DB) |
| Store | central log system | Postgres `audit_log` |
| Retention | кӯтоҳ (§13) | тӯлонӣ (ҳуқуқӣ) |

Қоида: security/business-и муҳим → **audit** (бо reason). Log он рӯйдодро метавонад **иловагӣ** дошта бошад (бо `request_id` пайванд), вале манбаи ҳақиқат audit аст.

## 5. Structured logging — формат

**JSON, як сатр як рӯйдод (`ndjson`).** Text/printf манъ дар production (ҷустуҷӯнашаванда).

Майдонҳои **ҳатмӣ** дар ҳар сатр:

```json
{
  "ts": "2026-07-25T09:14:03.221Z",
  "level": "INFO",
  "logger": "bookings.service",
  "msg": "booking created",
  "request_id": "req_01J8...",
  "trace_id": "4bf92f...",
  "company_id": "cmp_2831",
  "user_id": "usr_774",
  "actor_type": "staff",
  "source": "api",
  "route": "/api/v1/bookings",
  "http_status": 201,
  "duration_ms": 42,
  "env": "prod",
  "service": "web",
  "version": "1.4.2"
}
```

| Майдон | Ҳатмӣ | Эзоҳ |
|---|---|---|
| `ts` | ✅ | ISO-8601 UTC |
| `level` | ✅ | §7 |
| `logger` | ✅ | domain.module |
| `msg` | ✅ | event-и статикӣ (бе PII, бе string-interp-и PII) |
| `request_id` | ✅ | correlation (§6) |
| `trace_id` | ⬜ | агар tracing фаъол ([monitoring](./monitoring.md)) |
| `company_id` | ✅* | tenant tag; * = null барои pre-auth/platform |
| `user_id`, `actor_type` | ⬜ | staff/customer/system/super-admin |
| `source` | ✅ | api / celery / beat / channels / import |
| `duration_ms`, `http_status` | ⬜ | request log |
| `env`, `service`, `version` | ✅ | filter/deploy correlation |

**Қоида:** структурӣ = context дар **field**, on дар матни `msg`. `msg="booking created"` + `booking_id` field, on `msg="booking 123 created for +992..."`.

## 6. Correlation — request / tenant / trace id

**Идея:** як идентификатор аз клиент то охирин Celery task, то тамоми ҷараёнро бо як query ҷамъ кунӣ.

- **`request_id`** — дар edge/middleware сохта (ё аз header-и клиент `X-Request-Id` агар боэътимод), ба **context var** гузошта, ба ҳар log сатр илова.
- **`company_id` (tenant)** — аз tenant middleware ([multi-tenancy](../04-architecture/multi-tenancy.md)) → ба ҳамон context var. Ҳар сатр tenant-tagged.
- **`trace_id`** — агар OpenTelemetry фаъол (Open Question §19) барои distributed trace.

**Propagation ба Celery/Channels:**

```text
API middleware:  set contextvar {request_id, company_id, user_id}
   → logging filter майдонҳоро ба ҳар record мезанад
Enqueue task:    request_id + company_id ба task header ([background-jobs])
Worker:          header → contextvar → ҳамон field дар task log
Channels:        scope[user]+tenant → connection log
```

Натиҷа: `request_id=req_01J8...` як query = API + validation + task + notification, ҳама сатрҳо. Бе он debug дар monolith-и concurrent ғайриимкон.

**Тезис:** `request_id` дар API 500 response ба клиент баргардонида мешавад ([errors](../06-api/errors.md)) → support онро мегирад → developer log-ро дарҳол меёбад.

## 7. Log levels (сатҳҳо)

| Level | Кай | Мисол |
|---|---|---|
| `DEBUG` | тафсилоти рушд; **не** дар prod (ё sampled) | query plan, cache key |
| `INFO` | ҷараёни муқаррарӣ | booking created, login ok, task done |
| `WARNING` | ғайримуқаррарӣ вале коркардшуда | retry, optimistic-lock conflict, throttle |
| `ERROR` | амалиёт ноком | unhandled exception, task fail баъди retry, payment write fail |
| `CRITICAL` | таҳдиди система/бизнес | DB down, **cross-tenant leak detected**, DLQ пур |

- Prod default = `INFO`; `DEBUG` тавассути runtime toggle барои incident.
- `ERROR`/`CRITICAL` бо stack trace (redacted) ва `request_id`.
- Level-и динамикӣ per-logger (масалан `bookings=DEBUG` муваққатӣ).

## 8. PII redaction (пинҳонсозии PII) — қоидаи қатъӣ

> BuildHub паспорт, телефон, суммаи мизоҷ, OTP, JWT дорад. Log **ҳеҷ гоҳ** набояд secret/PII-и хом дошта бошад. Ин security control аст, on «зебоӣ».

**Ҳеҷ гоҳ log нашавад (deny-list):**

| Категория | Мисол | Коркард |
|---|---|---|
| Credential/secret | password, OTP, JWT (access/refresh), API key, signing key | **ҳеҷ гоҳ** (drop) |
| Auth PII | телефони пурра, email | mask: `+992*****89`, `a***@x.tj` |
| Identity doc | паспорт, ИНН | drop ё hash |
| Signed URL / token | file signed URL ([file-security](../08-security/file-security.md)) | drop query/token |
| Money-и як мизоҷ | суммаи contract/payment-и мушаххас | эҳтиёт — танҳо ID; агар лозим, дар audit, on log |
| Request body-и хом | payload-и form | **не логгед** default (танҳо ID/field name) |
| `Authorization` header | Bearer... | drop |

**Механизм (defense in depth):**

1. **At source** — logger filter/processor ки known-sensitive key-ро mask/drop мекунад (масалан `password`, `otp`, `token`, `authorization`, `card`).
2. **Structured only** — PII-ро дар field нагузор; `msg` статикӣ.
3. **Central pipeline scrub** — regex-и second-line барои телефон/JWT-и тасодуфӣ (safety net).
4. **CI guard** — тест/линт барои `logger.info(f"...{user.phone}...")`-и хатарнок.

**Trade-off:** redaction агрессивӣ debug-ро сахттар мекунад (телефони пурра нест). Ҳал: `company_id`+entity `id`+`request_id` барои debug кофӣ; PII-и хом ҳеҷ гоҳ. Барои BuildHub махфият боло аз роҳати debug.

**Тезис:** пеш аз лог кардани `exception`, str-и он метавонад PII дошта бошад (масалан IntegrityError бо телефон) → exception message низ scrub мешавад.

## 9. Centralized logging (маркази log)

- Ҳар process (web, celery, beat, channels) → **stdout (JSON)** → collector (12-factor). Файл дар container не.
- Agent (Promtail/Fluent Bit/vector-style) → central store (Loki/ELK/managed).
- Индекс аз рӯи: `request_id`, `company_id`, `level`, `service`, `route`, `ts`.
- **Query бо tenant filter** барои debug-и як инсидент.
- Buffer/backpressure: log store down = app **набояд** блок шавад (async/drop-oldest, on request-ро нигоҳ дор).

```text
[web/celery/beat/channels]  --stdout JSON-->  [agent]  -->  [central store]  <--  [SRE/dev query, tenant-filtered]
```

## 10. Tenant isolation дар log (ҷудоии tenant)

- Ҳар сатр `company_id` дорад → query-и debug бо filter.
- **Developer дастрасии cross-tenant надорад** default; query scoped ба tenant-и инсидент (Assumption — RBAC-и log store, §19).
- **Super-admin/SRE** cross-tenant дида метавонад → ин дастрасӣ худ **audited** ([audit](../03-domains/audit.md)).
- Log store худ multi-tenant-и BuildHub-ро **лик накунад** (як инсидент-и tenant A набояд payload-и tenant B нишон диҳад — бо §8 body-и хом логгед намешавад, ин камтар мешавад).

## 11. Security event logging (рӯйдоди амниятӣ)

Инҳо ҳатман log (+ баъзан audit + alert):

| Event | Level | Ба куҷо |
|---|---|---|
| Login success/fail | INFO/WARNING | log + metric ([monitoring](./monitoring.md)) |
| Brute-force / throttle | WARNING | log + security alert |
| Permission denied (403) | WARNING | log + audit агар sensitive |
| **Cross-tenant access attempt** | CRITICAL | log + audit + page |
| Token invalid/expired/rotation | INFO/WARNING | log |
| File signed-URL авторизатсия рад | WARNING | log ([file-security](../08-security/file-security.md)) |
| Idempotency replay | INFO | log |
| Super-admin cross-tenant action | INFO | log + **audit ҳатмӣ** |

## 12. Sampling & noise (интихоб ва садо)

- `INFO`-и такрорӣ (health check, static) → sample/drop.
- `ERROR`/`CRITICAL`/security → **ҳеҷ гоҳ sampled**.
- High-volume debug → rate-limit per logger.
- `/healthz`,`/readyz` муваффақ → лог накун (садо), fail → лог кун.

## 13. Retention (муддати нигоҳдорӣ) — assumption

| Категория | Retention (assumption §19) |
|---|---|
| App INFO/DEBUG | 14–30 рӯз |
| WARNING/ERROR | 30–90 рӯз |
| Security event | 90–180 рӯз (ё зиёд, ҳуқуқӣ) |
| Audit (ҷудо, on ин ҷо) | тӯлонӣ → [audit](../03-domains/audit.md) |

- Баъди retention → auto-delete (ё cold archive барои security).
- Log-и archival-и security метавонад immutable/offsite бошад ([backup-restore](./backup-restore.md) §11 принсип).
- **Trade-off:** тӯлонитар = debug/forensics беҳтар вале хароҷот + PII-exposure surface бузург. Кӯтоҳтар = арзон вале incident-и кӯҳна ногувоҳ.

## 14. Performance & cost

- JSON serialization overhead хурд; async handler то request-ро блок накунад.
- Volume = хароҷоти асосӣ; sampling (§12) + retention (§13) идора мекунад.
- `DEBUG` дар prod = таркиши volume → default OFF.
- Index-и кам (танҳо field-и query-шаванда) → арзонтар.

## 15. Failure scenarios (сенарияи нокомӣ)

| Сенария | Рафтор |
|---|---|
| Central store down | app давом мекунад; agent buffer; drop-oldest, on блоки request |
| Agent backpressure | bounded buffer; лог гум шавад беҳтар аз downtime-и app |
| PII тасодуфан логгед | pipeline scrub (safety net) + incident + CI guard илова |
| `request_id` гум (task бе header) | fallback generate + WARNING (propagation баг) |

## 16. Testing (санҷиш)

- Тест: ҳар log сатр `request_id` + `company_id` дорад (дар API ва task).
- **PII redaction тест:** log кардани object бо password/phone → санҷиш ки masked/dropped.
- Propagation тест: API→Celery ҳамон `request_id`.
- CI lint: манъи `logger.*(f"...{pii}...")` намунаҳо.
- Load: log volume дар peak app-ро блок намекунад.

## 17. Security

- §8 (PII/secret redaction) + §10 (tenant isolation) + §11 (security event) ядрои security-и ин ҳуҷҷат.
- Log store дастрасии RBAC + audit-и дастрасии cross-tenant.
- Log-и хом = PII surface → камтар PII нависӣ = камтар хатар (data minimization).
- Ниг. [file-security](../08-security/file-security.md), [data-isolation](../04-architecture/data-isolation.md).

## 18. Audit interplay (робита бо audit)

- Log метавонад ба audit event-и мушаххас бо `request_id` ва `entity_id` пайванд шавад.
- Log **ҷойгузини audit нест**; амали ҳуқуқӣ/бизнес → [audit](../03-domains/audit.md) бо `reason`, old/new.
- Дар инсидент: audit = «чӣ шуд (расмӣ)», log = «чаро/чӣ гуна (техникӣ)».

## 19. Risks & Open Questions

**Риски:**

- PII/secret лик ба log = вайронии махфият → §8 чор қабат + CI guard (**боқимонда хатар** аз exception message-и ғайричашмдошт → pipeline scrub).
- Cross-tenant дидан дар log store → RBAC + audit.
- Log volume/хароҷот → sampling + retention.
- Log store outage app-ро блок кунад → async/buffer/drop.

**Open Questions** (→ [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)):

- Stack: Loki vs ELK vs managed (Datadog) — хароҷот/ops. **Assumption:** JSON→agent→Loki-style.
- Retention-и дақиқ (§13) — ниёзи ҳуқуқии ҶТ барои security log номаълум.
- Log store RBAC per-tenant — developer scoped ба tenant? (Assumption ҳа).
- OpenTelemetry tracing дар MVP ё Phase 2 (`trace_id` ихтиёрӣ ҳозир)?
- `X-Request-Id`-и клиентро эътимод кардан ё ҳамеша аз нав сохтан (spoofing)?

## 20. Acceptance criteria (меъёри қабул)

- [ ] Ҳама process JSON structured log ба stdout менависанд бо майдонҳои ҳатмии §5.
- [ ] Ҳар сатр `request_id` + `company_id` (ё null-и возеҳ барои pre-auth) дорад.
- [ ] `request_id`/`company_id` аз API ба Celery ва Channels propagated.
- [ ] PII/secret redaction фаъол (source + pipeline scrub) ва тестшуда (§16).
- [ ] Log марказонида, tenant-filtered query имконпазир.
- [ ] Developer дастрасии log scoped; cross-tenant танҳо SRE/super-admin + audit.
- [ ] Security event-ҳои §11 логгед (+ audit/alert-и мувофиқ).
- [ ] Retention policy татбиқ; auto-delete баъди муҳлат.
- [ ] Log ≠ Audit ҷудоӣ риоя (амали ҳуқуқӣ дар [audit](../03-domains/audit.md)).
- [ ] CI guard зидди PII-string-interpolation.
