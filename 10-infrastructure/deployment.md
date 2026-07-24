# BuildHub — Deployment (deploy, migration, rollback)

> Раванди deploy-и BuildHub: migration, low-downtime, rollback, static/media, TLS,
> Cloudflare, health/readiness. Стратегияи deploy = **rolling update (assumption)**.

Файлҳои ҳамсоя:
- [environments.md](./environments.md) — муҳитҳо ва promotion.
- [docker-architecture.md](./docker-architecture.md) — контейнерҳо ва image.
- [04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md) — shared schema (миграция ба ҳама tenant дар як бор).
- [06-api/authentication.md](../06-api/authentication.md) — JWT (эҳтиёт ҳангоми key rotation).

---

## 1. Purpose

Муайян кардани раванди боэътимоди deploy, ки:
- Migration-ро бехавф иҷро мекунад (shared DB/schema → як migration ба ҳама tenant).
- Downtime-ро сифр ё паст нигоҳ медорад (rolling).
- Имкони rollback-и фаврӣ дорад.
- static/media, TLS, Cloudflare, health/readiness-ро дуруст идора мекунад.

## 2. Scope

Дар доира: тартиби deploy, migration strategy (expand/contract), rollback, static/media, TLS + Cloudflare,
health/readiness probe, rolling update.
Берун аз доира: интихоби CI/CD platform (**OQ-INFRA-01**), orchestrator (**OQ-INFRA-05**) → [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

## 3. Actors

| Actor | Роль дар deploy |
|---|---|
| CI/CD runner | build image, run tests, apply migration, rolling restart |
| Release manager | approval барои production ([environments.md](./environments.md) § promotion) |
| DevOps/SRE | мониторинг, rollback, break-glass |

## 4. Deploy pipeline (тартиби умумӣ)

```
1. Build image (як тег/SHA)           → docker-architecture.md
2. CI: lint + unit + integration test → 11-quality
3. Promote артифакти ҳамон ба муҳит   → environments.md
4. Pre-deploy: migration (expand)     → §5
5. Rolling restart app контейнерҳо    → §7
6. Post-deploy: readiness + smoke test→ §9
7. Contract migration (агар лозим)    → §5.2
8. Tag + changelog                    → CHANGELOG.md
```

## 5. Migrations (миграция)

BuildHub **shared DB + shared schema** аст: як migration ба **ҳама tenant якбора** татбиқ мешавад
(ҷадвали воҳид бо `company_id`). Ин migration-ро содда мекунад, вале хатои migration ба **ҳама tenant**
таъсир мерасонад — бинобар ин эҳтиёт ва тести staging ҳатмӣ.

### 5.1 Қоидаҳо
- Migration-ро **CI/deploy job** иҷро мекунад (`manage.py migrate`), на контейнери `web` дар startup —
  вагарна дар rolling restart чанд нусха якбора migrate мекунанд (race).
  > Ҳалли митигатсия: migration дар **як step-и алоҳида** пеш аз rolling restart, бо advisory lock.
- Ҳама migration **backward-compatible** дар давоми deploy бошад (expand/contract зер).
- Migration-и вазнин (index build дар ҷадвали калон) → `CREATE INDEX CONCURRENTLY` (бе lock-и дароз).

### 5.2 Expand / Contract (zero-downtime schema change)
Барои тағйири схема бе downtime се марҳила:

| Марҳила | Амал | Мисол (renaming column) |
|---|---|---|
| Expand | иловаи нав, бе шикастани кӯҳна | сутуни нав илова, ҳарду нависед |
| Migrate/Deploy | код версияи наверо истифода мебарад | app ба сутуни нав менависад/мехонад |
| Contract | ҳазфи кӯҳна баъд аз стабил шудан | сутуни кӯҳнаро дар deploy-и баъдӣ ҳазф |

> **Rationale:** дар давоми rolling, ҳам код-и кӯҳна ҳам нав ҳамзамон кор мекунад — схема бояд ба ҳарду созгор бошад.
> **Trade-off:** ду-се deploy ба ҷои як барои тағйири шикананда. **Risk:** фаромӯш кардани марҳилаи contract → накрора. **Alternative:** deploy бо downtime (maintenance window) — фақат барои migration-и хеле хатарнок.

### 5.3 Immutable ledger эҳтиёт
Payments/stock immutable (сторно=reversal, [02-product/business-rules.md](../02-product/business-rules.md)) —
migration ҳеҷ гоҳ сатрҳои ledger-ро update/delete намекунад; фақат сохтор. Invariant-ҳо → [05-data/invariants.md](../05-data/invariants.md).

## 6. Rollback

| Ҳолат | Rollback стратегия |
|---|---|
| Код бад, схема тағйир накард | promote артифакти пешинаро (ҳамон image tag) → rolling restart |
| Схема expand шуд, код бад | rollback код (expand backward-compatible, migration мемонад) |
| Migration худаш баста/хато | restore аз backup / PITR (нодир, фақат агар expand/contract риоя нашуда) |

Қоидаҳо:
- **Артифакти пешина ҳамеша нигоҳ дошта мешавад** (registry, охирин N tag) → rollback фаврӣ.
- Азбаски expand/contract-ро риоя мекунем, rollback-и код **бе rollback-и схема** имконпазир аст (бартарии асосӣ).
- Migration-и деструктивӣ (contract) фақат вақте ки rollback ба версияи пеш аз он лозим нест.
- Rollback тавассути ҳамон pipeline (promote-и tag-и кӯҳна), на амали дастӣ.
- JWT key rotation ҳангоми rollback: refresh token-ҳо бояд кор кунанд → key rotation бо grace period ([06-api/authentication.md](../06-api/authentication.md)).

## 7. Rolling update (assumption)

> **Assumption A-INFRA-01:** deploy бо **rolling update** — контейнерҳои app яктаяк/дастагӣ иваз мешаванд,
> ҳамеша чанд нусхаи солим онлайн → бе downtime. Blue-green/canary = оянда, ҳоло не ([OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) OQ-INFRA-05).

Тартиб:
1. Migration (expand) иҷро шуд.
2. Нусхаи нав боло мешавад → readiness probe сабз → трафик ба он.
3. Нусхаи кӯҳна drain (запросҳои ҷорӣ тамом) → хомӯш.
4. Такрор то ҳама нусха нав.

Талабот:
- Ду ё зиёда нусхаи `web`/`asgi` (вагарна rolling маъно надорад).
- `worker`/`beat`: worker rolling; **beat singleton** — ҳангоми restart кӯтоҳ як нусха (task-ҳо idempotent, [06-api/idempotency.md](../06-api/idempotency.md)).
- Graceful shutdown: gunicorn/uvicorn `SIGTERM` → drain; Celery `warm shutdown` (task ҷориро тамом).

## 8. Static / Media

| Навъ | Ҷойгиршавӣ | Serve |
|---|---|---|
| Static (JS/CSS/admin) | `collectstatic` → volume ё object storage | nginx ё CDN (Cloudflare) |
| Media (upload-и корбар) | MinIO/S3 private bucket | signed URL, authorization ПЕШ ([04-architecture/file-storage.md](../04-architecture/file-storage.md)) |

- Frontend monorepo (Next.js apps) алоҳида build/deploy мешавад (static/SSR) — [09-frontend](../09-frontend/).
- Static-и Django (асосан admin/DRF) `collectstatic` дар build/entrypoint.
- Media **ҳеҷ гоҳ** аз nginx мустақим (private) — фақат signed URL.
- Cache-busting: static бо hashed filename (`ManifestStaticFilesStorage` ё Next.js build hash).

## 9. TLS, Cloudflare, health/readiness

### 9.1 TLS + Cloudflare
```
Client ──HTTPS──► Cloudflare ──HTTPS(origin cert)──► nginx ──HTTP──► web/asgi
```
- Cloudflare: TLS termination-и edge, WAF, DDoS, CDN барои static, кэши edge.
- Origin: nginx бо **Cloudflare Origin Certificate** (mode "Full (strict)"), то edge↔origin ҳам рамзгузорӣ шавад.
- Django пушти proxy: `SECURE_PROXY_SSL_HEADER` + `X-Forwarded-Proto` → то Django HTTPS-ро дуруст фаҳмад ([environments.md](./environments.md) § security).
- WebSocket аз Cloudflare бояд иҷозат дошта бошад (Upgrade header), `/ws` → `asgi`.
- HSTS дар prod.
> **Rationale:** Cloudflare = TLS + DDoS + CDN бе идораи худӣ. **Trade-off:** вобастагӣ ба тарафи сеюм, эҳтимоли IP leak агар origin firewall нашавад. **Risk:** origin бидуни firewall дастрас. **Митигатсия:** firewall фақат Cloudflare IP range. **Alternative:** Let's Encrypt мустақим дар nginx (бе CDN/DDoS) — dev/staging.

### 9.2 Health / Readiness
| Endpoint | Мақсад | Тафтиш |
|---|---|---|
| `/healthz` (liveness) | процесс зинда? | сабук, бе DB — фақат "app up" |
| `/readyz` (readiness) | омодаи қабули трафик? | DB connect, Redis ping, migration state |

- Rolling: трафик танҳо баъди `/readyz` сабз.
- Liveness-и ноком → orchestrator контейнерро restart.
- Readiness набояд ба beat/worker вобаста бошад (онҳо трафик қабул намекунанд).
- `/readyz` метавонад "migration pending"-ро гузориш диҳад → мониторинг.

## 10. Failure scenarios

| Сенария | Оқибат | Митигатсия |
|---|---|---|
| Migration дар prod хато | ҳама tenant таъсир | тест дар staging + advisory lock + expand/contract |
| Race: чанд нусха migrate | duplicate/lock | migration дар step-и алоҳида, на web startup |
| Rolling бе нусхаи дуюм | downtime | ≥2 replica талаб |
| Cloudflare origin бе firewall | bypass DDoS/WAF | firewall фақат CF IP |
| Media аз nginx мустақим | нақзи private | фақат signed URL |
| Rollback вале schema contract-шуда | data loss эҳтимол | contract фақат баъд аз стабилшавӣ |
| Beat restart дуҷониба | task duplicate | singleton + idempotent task |

## 11. Security / Audit

- Ҳар deploy/rollback-и prod дар audit сабт ([08-security/audit-policy.md](../08-security/audit-policy.md)).
- Секретҳо аз secret store, дар pipeline log намешаванд ([environments.md](./environments.md)).
- Key rotation (SECRET_KEY, JWT) бо grace period → deploy-ро наметурконад.

## 12. Testing

- Migration dry-run/тест дар staging (нусхаи баробари prod).
- Smoke test баъд аз deploy: `/readyz`, login, як API-и асосӣ (масалан `GET /api/v1/projects`).
- Rollback rehearsal (даврӣ) → мутмаин шудан ки promote-и tag-и кӯҳна кор мекунад.

## 13. Open Questions

- **OQ-INFRA-01** — CI/CD platform.
- **OQ-INFRA-05** — Orchestrator (Compose single-host / K8s / ECS) → rolling механизми амалӣ.
- **OQ-INFRA-08** — Blue-green/canary дар оянда лозим аст ё rolling кофист?
- **OQ-INFRA-09** — Migration-и хеле калон: онлайн (CONCURRENTLY) кофист ё maintenance window?

## 14. Acceptance criteria

- [ ] Migration дар step-и алоҳида пеш аз rolling restart, на дар web startup.
- [ ] Тағйири схема аз рӯи expand/contract (backward-compatible дар давоми deploy).
- [ ] Rollback = promote-и артифакти пешина, бе rollback-и схема (аксаран).
- [ ] `/healthz` + `/readyz` мавҷуд; трафик баъди readiness.
- [ ] TLS: Cloudflare Full(strict) + origin firewall фақат CF IP.
- [ ] Media фақат тавассути signed URL.
- [ ] ≥2 replica барои rolling бе downtime.
