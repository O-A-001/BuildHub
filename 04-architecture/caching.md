# Caching (Кэширонӣ) — Redis

> Ҷузъи [04-architecture](../README.md) · Марбут: [event-architecture.md](./event-architecture.md) · [scaling.md](./scalability.md) · [Decisions](../DECISIONS.md) · [Glossary](../GLOSSARY.md)

## 1. Purpose (Мақсад)

Муайян кардани стратегияи кэширонии BuildHub дар асоси **Redis**: чӣ чизро кэш мекунем, чӣ гуна **tenant-aware** key месозем, кай ва чӣ тавр invalidate мекунем, TTL-ҳо, ҳимоя аз **cache stampede**, инчунин истифодаи Redis ҳамчун session store ва rate-limit store.

Мақсади асосӣ: **кам кардани фишор ба PostgreSQL** барои read-heavy сатҳҳо (chessboard, reports, permissions) бидуни халалдор кардани **tenant isolation** ва бидуни хатари нишон додани маълумоти кӯҳна (stale) дар ҷойҳое, ки correctness муҳим аст (нарх, booking, stock).

## 2. Scope (Доира)

**Дар доира:**
- Application-level cache (Django cache framework + `redis-py`) барои computed/aggregated data.
- Tenant-aware key naming ва namespace-ҳо.
- Invalidation тавассути [domain events](./event-architecture.md) ва TTL.
- Stampede protection (lock + early recompute).
- Session store (JWT-и мо stateless аст — ниг. §12, эзоҳ дар бораи blacklist).
- Rate-limit counter store.

**Берун аз доира (Out of scope):**
- HTTP-level CDN cache барои public catalog/website → ниг. [scaling.md](./scalability.md) (Assumption: Cloudflare/nginx дар назди `public-website`).
- Query-level caching дар дохили PostgreSQL.
- Realtime fan-out тавассути Channels/Redis pub-sub → ниг. [websocket-events.md](../06-api/websocket-events.md).
- Celery broker/result backend (Redis истифода мешавад, вале ин конфигуратсияи алоҳида аст, на application cache).

## 3. Actors (Иштирокчиён)

| Actor | Муносибат бо cache |
|---|---|
| DRF views / services | Read-through: аввал cache, баъд DB |
| Celery workers | Recompute + cache warming (reports, chessboard snapshot) |
| Celery Beat | Scheduled invalidation / refresh (масалан, dashboard KPI) |
| Domain event handlers | Targeted invalidation ҳангоми mutation |
| Middleware (rate-limit) | INCR counters дар Redis |
| Auth layer | Permission cache read; refresh-token/blacklist lookup |

## 4. Definitions (Таърифҳо)

- **Tenant-aware key** — key, ки ҳатман `company_id`-ро дар бар мегирад, то маълумоти як `Company` ба дигараш ҳаргиз надарояд. Company=Tenant (ниг. [GLOSSARY](../GLOSSARY.md)).
- **Namespace version** — версияи мантиқии як гурӯҳи key, ки барои **bulk invalidation** истифода мешавад (version bump ба ҷои `KEYS`/`SCAN`).
- **Stampede (cache stampede / dogpile)** — вақте ки як key expire мешавад ва даҳҳо request якбора ба DB мезананд то онро аз нав ҳисоб кунанд.
- **Read-through** — application ҳангоми miss худаш аз DB мехонад ва cache-ро пур мекунад.
- **Chessboard (шахматка)** — grid-и Unit-ҳо аз рӯи `Building → Entrance → Floor` бо status/price ҳар Unit; сатҳи read-heavy.

## 5. Business rules (Қоидаҳои корӣ)

1. **Cache correctness < Tenant isolation.** Ҳеҷ як key бидуни `company_id` вуҷуд надорад (истисно: сатҳи глобалӣ, масалан rate-limit аз рӯи IP — §6.4).
2. **Money ва booking/stock ҳаргиз аз stale cache хизматрасонӣ намешаванд** барои transactional decision. Нарх метавонад барои *display* кэш шавад (TTL кӯтоҳ), вале ҳангоми booking/contract нарх аз DB бо `SELECT FOR UPDATE` гирифта мешавад (ниг. [DECISIONS](../DECISIONS.md) — optimistic locking).
3. **Permission cache** бояд ҳангоми тағйири role/permission фавран invalidate шавад (security-sensitive).
4. **Cache miss ҳаргиз хатои корбар нест** — miss → recompute → serve. Cache-и афтода набояд системаро аз кор монад (graceful degradation).
5. Ҳар value serializable ва versioned (schema version дар key/prefix) то deploy-и нав format-и кӯҳнаро нахонад.

## 6. Data model — чӣ чизро кэш мекунем

### 6.1 Key naming convention

Формати умумӣ:

```
bh:{env}:{schema_ver}:t:{company_id}:{domain}:{entity}:{id}[:{variant}]
```

Мисолҳо:

```
bh:prod:v1:t:42:chessboard:building:1007            # snapshot-и як building
bh:prod:v1:t:42:perm:user:9931                       # permission set-и як корбар
bh:prod:v1:t:42:report:sales_summary:2026-07          # aggregated report
bh:prod:v1:t:42:unit:price:5521                        # display price-и як Unit
```

- `t:{company_id}` — **ҳатмӣ** барои ҳар чизи tenant-scoped.
- `schema_ver` (`v1`) — ҳангоми тағйири format-и cache bump мешавад → invalidation-и худкор баъди deploy.
- Global (non-tenant) key-ҳо `t:*`-ро надоранд ва бо `g:` ишора мешаванд: `bh:prod:v1:g:ratelimit:ip:1.2.3.4`.

> **Assumption:** Мо як Redis logical DB-и умумӣ бо key prefix истифода мебарем, на DB-и алоҳида барои ҳар tenant. Redis `SELECT n` барои multi-tenant tavsiya намешавад (танҳо 16 DB, бе isolation воқеӣ). Ниг. [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

### 6.2 Namespace versioning (барои bulk invalidation)

Ба ҷои `SCAN`/`KEYS` (ки дар production манъ аст — O(N), blocking), мо **version pointer** нигоҳ медорем:

```
bh:prod:v1:t:42:chessboard:ns  → "7"      # версияи ҷории namespace
```

Key-и воқеӣ версияро дар бар мегирад:

```
bh:prod:v1:t:42:chessboard:building:1007:nsv7
```

Invalidation-и тамоми chessboard-и company 42 = `INCR ...:chessboard:ns` → ҳамаи key-ҳои `nsv7` фавран yatim (orphan) мешаванд ва бо TTL худ мемиранд. Ин **O(1)** аст.

### 6.3 Cached datasets

| Dataset | Key pattern | Манбаъ (SoT) | TTL | Invalidation trigger |
|---|---|---|---|---|
| Chessboard snapshot (per building) | `...:chessboard:building:{id}:nsv{n}` | [entity-catalog](../05-data/entity-catalog.md) Unit | 15 min + event | `unit.status_changed`, `unit.price_changed`, `booking.*`, `contract.*` → `INCR chessboard:ns` |
| Unit display price | `...:unit:price:{id}` | Pricing | 10 min | `unit.price_changed`, `pricing.rule_changed` |
| Permission set (per user) | `...:perm:user:{id}` | [permissions-matrix](../02-product/permissions-matrix.md) | 30 min | `role.changed`, `user.role_assigned`, `permission.revoked` |
| Reports / dashboard KPI | `...:report:{name}:{period}` | [reports-catalog](../02-product/reports-catalog.md) | 30–60 min | Beat refresh + `contract.signed`, `payment.received` |
| Public catalog listing | `...:catalog:project:{id}` | Public catalog | 5 min | `unit.published`, `unit.status_changed` |
| Reference/lookup (currencies, статусҳо) | `...:ref:{name}` | GLOSSARY / config | 6 h | manual bump / deploy |
| Idempotency-Key result | `...:idem:{scope}:{key}` | [errors.md](../06-api/errors.md) | 24 h | natural expiry |

> **Не кэш мешавад:** raw Unit row барои write path, booking availability дар лаҳзаи booking, payment ledger (immutable, вале correctness-critical → ҳамеша DB).

## 7. Workflow (Ҷараён)

### 7.1 Read-through бо stampede protection

```pseudo
def get_or_set(key, ttl, recompute_fn):
    val = redis.get(key)
    if val is not None:
        return deserialize(val)

    # miss → try lock (stampede protection)
    lock_key = key + ":lock"
    if redis.set(lock_key, 1, nx=True, ex=LOCK_TTL):   # SET NX EX
        try:
            data = recompute_fn()                       # DB query (tenant-scoped)
            redis.set(key, serialize(data), ex=jitter(ttl))
            return data
        finally:
            redis.delete(lock_key)
    else:
        # каси дигар recompute мекунад → кӯтоҳ интизор ё serve stale
        return wait_or_stale(key)
```

- `nx=True` (SET NX) → танҳо **як** worker recompute мекунад.
- `jitter(ttl)` → TTL ± 10% random, то якчанд key якбора expire нашаванд (thundering herd).
- `wait_or_stale` → 50–200ms retry loop; агар нашуд → serve stale value (агар мавҷуд бошад) ё худаш recompute (bounded).

### 7.2 Event-driven invalidation

```
mutation дар service layer
      │
      ▼
domain event (masalan unit.status_changed)  ── ниг. event-architecture.md
      │
      ▼
cache handler (sync inline ё Celery task):
   redis.INCR bh:...:t:{company}:chessboard:ns
   redis.DELETE bh:...:t:{company}:unit:price:{id}
```

> Invalidation барои security/correctness (permission, price) **synchronous inline** аст. Invalidation барои view acceleration (report) метавонад **async** (Celery) бошад — trade-off дар §18.

### 7.3 Cache warming

Celery Beat: баъди markazi шаб per active company → recompute chessboard snapshot + dashboard KPI, то корбарони субҳ hit гиранд, на miss.

## 8. Permissions (Иҷозатҳо)

- Cache API дохилист — endpoint надорад. Истисно: **admin cache flush** (`super-admin` app) → `infra.cache.flush` permission (ниг. [permissions-matrix](../02-product/permissions-matrix.md)).
- Flush ҳатман **scoped** аст: `company` scope барои company admin; global flush танҳо platform super-admin.
- Ҳар flush ба [audit_log](../08-security/threat-model.md) навишта мешавад (action=`cache.flush`, reason ҳатмӣ).

## 9. API

Cache endpoint-и public нест. Дохилӣ:

| Interface | Опис |
|---|---|
| `cache.get_or_set(key, ttl, fn)` | Read-through helper (§7.1) |
| `cache.invalidate_ns(company_id, namespace)` | `INCR` namespace version |
| `cache.delete(key)` | Targeted delete |
| `POST /api/v1/admin/cache/flush` (super-admin) | Ниг. §8; body: `{scope, company_id?, namespace?}`; error envelope аз [errors.md](../06-api/errors.md) |

## 10. Events

Cache handler-ҳо ба ин event-ҳо subscribe мешаванд (тафсилот дар [event-architecture.md](./event-architecture.md)):

| Event | Амал |
|---|---|
| `unit.status_changed`, `unit.price_changed` | bump `chessboard:ns`, delete `unit:price:{id}`, bump `catalog` |
| `booking.created` / `booking.expired` / `contract.signed` | bump `chessboard:ns`, invalidate report KPI |
| `role.changed`, `user.role_assigned`, `permission.revoked` | delete `perm:user:{id}` (ё bump `perm:ns` барои role-wide) |
| `payment.received` | invalidate `report:sales_*`, dashboard KPI |
| `pricing.rule_changed` | bump `unit:price:ns` барои company |

## 11. Validation (Тафтиш)

- Key ҳатман бо prefix `bh:{env}:{schema_ver}:` оғоз шавад, вагарна reject (guard дар cache wrapper).
- Tenant-scoped key бе `t:{company_id}` → `AssertionError` дар dev/test; дар prod → log CRITICAL + fail-closed (miss, DB fallback).
- Value size guard: агар serialized > 512 KB → warn, skip caching (Redis-ро аз big blob ҳимоя мекунем).
- TTL ҳаргиз `None`/infinite барои tenant data (истисно: reference/lookup бо explicit bump).

## 12. Session & auth state

- **JWT access/refresh stateless** аст (ниг. [DECISIONS](../DECISIONS.md)) — session дар Redis нигоҳ намешавад барои access.
- **Refresh-token rotation → blacklist/allowlist дар Redis:**
  ```
  bh:prod:v1:g:jwt:refresh:blacklist:{jti}  → "1"  EX = токи token expiry
  bh:prod:v1:t:{company}:device:{user}:{device_id} → session metadata (device mgmt)
  ```
  - Logout/rotation → `jti`-и кӯҳна ба blacklist то expiry.
  - Device/session list (§Auth дар DECISIONS) аз Redis hash хонда мешавад.
- **OTP барои customer (phone+OTP):**
  ```
  bh:prod:v1:g:otp:{phone_hash}  → {code_hash, attempts}  EX=5min
  ```
  attempts counter → §13 (brute-force).
- **Django session (staff web)?** — Assumption: web-dashboard SPA JWT истифода мебарад, на Django session cookie. Агар admin/DRF browsable ба session ниёз дошта бошад → `SESSION_ENGINE = cache` бо Redis. Ниг. [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

## 13. Rate-limit store

Redis ҳамчун counter store барои throttling (fixed/sliding window):

```
bh:prod:v1:g:ratelimit:ip:{ip}:{window}       → INCR  EX=window
bh:prod:v1:t:{company}:ratelimit:user:{id}     → INCR  EX=window
bh:prod:v1:g:otp:attempts:{phone_hash}         → INCR  EX=15min   # brute-force ҳимоя
bh:prod:v1:g:login:fail:{username}             → INCR  EX=15min
```

- Алгоритм: `INCR` + `EXPIRE` дар аввалин hit (atomic бо Lua ё pipeline).
- Ҳудудҳо ва response 429 → [errors.md](../06-api/errors.md) (unified envelope, `Retry-After`).
- OTP/login fail counter security-critical → ниг. [threat-model](../08-security/threat-model.md).

## 14. Edge cases (Ҳолатҳои канорӣ)

| Ҳолат | Рафтор |
|---|---|
| Redis down | Fail-open барои read cache (DB fallback, log); **fail-closed** барои rate-limit/OTP (амният аз availability болотар — reject ё throttle-safe default) |
| Stale after mutation, event lag | Correctness path (booking/price-at-sale) DB-ро мехонад; display метавонад то TTL/event lag stale бошад (қабулшуда) |
| Clock skew байни node-ҳо | TTL-ро ба Redis месупорем (server-side EX), на app clock |
| Deploy бо format-и нави value | `schema_ver` bump → key-ҳои кӯҳна ба таври табиӣ мемиранд |
| `company_id` тасодуфан гум шуд | Guard §11 → fail-closed, CRITICAL log |
| Big report (>512KB) | Skip cache, serve аз DB (§11) |

## 15. Failure scenarios (Сенарияҳои нокомӣ)

- **Cross-tenant leak тавассути key collision** — CRITICAL. Пешгирӣ: `company_id` ҳамеша дар key + guard + test (§17).
- **Stampede баъди mass expiry** — TTL jitter + SET NX lock + cache warming.
- **Invalidation event гум шуд** (Celery task fail) → stale то TTL. Mitigation: TTL ҳатман finite; critical invalidation inline sync, не async.
- **Blacklist гум шуд (Redis flush)** → revoked refresh token эҳё мешавад. Mitigation: refresh TTL кӯтоҳ; Assumption — blacklist Redis persistence (AOF) фаъол. Ниг. [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).
- **Poisoned cache** (нодуруст навишта шуд) → `schema_ver`/`ns` bump барои recovery + admin flush (§8).

## 16. Security (Амният)

- **Tenant isolation** дар cache = ҳамон сатҳи муҳимият, ки дар DB (`TenantScopedManager`). Cross-tenant cache read = CRITICAL (ниг. [threat-model](../08-security/threat-model.md)).
- Redis дар шабакаи хусусӣ (private subnet), `requirepass` + TLS (Assumption: managed Redis бо TLS).
- Ҳеҷ PII/secret хом дар value; OTP/refresh **hashed** нигоҳ дошта мешавад.
- `KEYS`, `FLUSHALL`, `CONFIG` дар prod манъ (ACL/rename-command).
- Cache value валидатсия ҳангоми deserialize (untrusted-safe serializer — JSON, на pickle).

## 17. Testing (Санҷиш)

- **Isolation test:** company A key-ро company B ҳаргиз намехонад (fuzz бо random `company_id`).
- **Invalidation test:** mutation → event → cache miss дар navbati read (chessboard, permission, price).
- **Stampede test:** N concurrent miss → танҳо 1 DB call (lock).
- **TTL/jitter test:** expiry pattern пароканда.
- **Fail-open/closed test:** Redis down → read serve аз DB; rate-limit reject.
- **Permission cache test:** revoke → дастрасӣ дар ≤ invalidation фавран қатъ.

## 18. Risks & trade-offs (қарорҳо: rationale / trade-off / risk / alternative)

**Қарор 1 — Application-level cache бо Redis (на танҳо HTTP CDN).**
- *Rationale:* Chessboard/report computed аз якчанд table (aggregate); CDN ба tenant-scoped authorized data мувофиқ нест.
- *Trade-off:* Мантиқи invalidation дар код (мураккабӣ).
- *Risk:* Stale/leak ҳангоми invalidation-и нодуруст.
- *Alternative:* PostgreSQL materialized views — рад шуд (refresh cost, tenant-wide lock, kam чандир).

**Қарор 2 — Namespace version bump ба ҷои SCAN/KEYS.**
- *Rationale:* O(1) bulk invalidation; `KEYS` дар prod blocking.
- *Trade-off:* Key-ҳои orphan то TTL хотира мегиранд.
- *Risk:* Хотираи иловагӣ дар churn баланд.
- *Alternative:* `SCAN` + delete — рад шуд (O(N), нообод).

**Қарор 3 — Tenant-scoped key бо `company_id` inline (не Redis DB per tenant).**
- *Rationale:* Redis 16 DB; per-tenant scale намешавад; prefix + guard кофӣ.
- *Trade-off:* Isolation ба дурустии код такя мекунад, на инфраструктура.
- *Risk:* Bug → cross-tenant leak → бо guard + test коҳиш дода мешавад.
- *Alternative:* Redis DB/instance per tenant — рад шуд (нообод дар hundreds of tenants).

**Қарор 4 — Correctness data (price-at-sale, booking) кэш намешавад.**
- *Rationale:* Money/stock immutable ledger-like; stale = хатои молиявӣ.
- *Trade-off:* Бештар DB read дар write path.
- *Risk:* Кам; бо optimistic lock + `SELECT FOR UPDATE` идора мешавад.
- *Alternative:* Кэши price бо event invalidation — танҳо барои *display*, не барои decision.

**Қарор 5 — Fail-open (read) / fail-closed (rate-limit, OTP).**
- *Rationale:* Availability барои read муҳим; амният барои throttle муҳимтар.
- *Trade-off:* Redis down → login/OTP метавонад корбаронро блок кунад.
- *Risk:* DoS-и худсохт ҳангоми Redis outage.
- *Alternative:* Fail-open ҳама ҷо — рад шуд (brute-force бехавф мемонад).

## 19. Open questions

Ба [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) илова кунед:
- Redis topology: single managed instance vs cluster vs separate instance барои cache/session/broker/ratelimit? (isolation vs cost)
- Persistence policy барои blacklist/OTP (AOF) — талафот ҳангоми restart чӣ қадар қабул аст?
- Оё staff web ба Django session (cache backend) ниёз дорад ё пурра JWT?
- Cross-region cache ҳангоми multi-region deploy (ниг. [scaling.md](./scalability.md))?
- Ҳудуди дақиқи rate-limit per endpoint/role → [errors.md](../06-api/errors.md).

## 20. Acceptance criteria (Меъёрҳои қабул)

- [ ] Ҳар tenant-scoped key `t:{company_id}` дорад; guard fail-closed кор мекунад; isolation test сабз.
- [ ] Chessboard/report/permission аз cache хизмат мешаванд; miss < ҳадафи P95 (ниг. §17).
- [ ] Mutation → event → invalidation дар ≤1 read cycle (permission/price фавран, sync).
- [ ] Stampede test: N concurrent miss → 1 DB call.
- [ ] TTL ҳама finite бо jitter; namespace bump invalidation O(1).
- [ ] Redis down: read fail-open (DB fallback), rate-limit/OTP fail-closed.
- [ ] Refresh blacklist + OTP + rate-limit counter дар Redis, hashed, TTL-дор.
- [ ] Admin flush scoped + audit-logged.
- [ ] Money/booking ҳаргиз аз stale cache decision намегиранд.

---
**Марбут:** [event-architecture.md](./event-architecture.md) · [scaling.md](./scalability.md) · [../06-api/errors.md](../06-api/errors.md) · [../06-api/websocket-events.md](../06-api/websocket-events.md) · [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · [../08-security/threat-model.md](../08-security/threat-model.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)
