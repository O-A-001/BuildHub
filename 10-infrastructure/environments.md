# BuildHub — Environments (муҳитҳо)

> Файл дар бораи муҳитҳои иҷро (local, dev, staging, production): тафовут, config,
> маълумот (data), дастрасӣ (access) ва promotion (гузаронидани код аз як муҳит ба дигараш).
>
> Асосан ба [DECISIONS.md](../DECISIONS.md), [ASSUMPTIONS.md](../ASSUMPTIONS.md),
> [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) такя мекунад. Такрори қарорҳо не — link.

Файлҳои ҳамсоя:
- [docker-architecture.md](./docker-architecture.md) — контейнерҳо ва compose.
- [deployment.md](./deployment.md) — раванди deploy, migration, rollback, TLS.
- [04-architecture/container-architecture.md](../04-architecture/container-architecture.md) — топологияи runtime.
- [04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md) — shared DB / shared schema.

---

## 1. Purpose (Мақсад)

Муайян кардани **чор муҳити стандартӣ** барои BuildHub ва фарқи қатъии онҳо, то ки:
- Ҳеҷ вақт секрети production дар код ё дар муҳити dev набошад.
- Маълумоти воқеии tenant (`company_id`) берун аз production нашавад (маҳрамияти маълумот, [08-security/data-protection.md](../08-security/data-protection.md)).
- Тартиби promotion (`local → dev → staging → production`) равшан ва такроршаванда бошад.
- Ҳар муҳит config-и худро аз environment variables гирад (12-factor), **на аз коди hardcoded**.

## 2. Scope (Доира)

Дар доира:
- Тавсифи 4 муҳит, тафовути инфрасохтор, config, data, access.
- Матритсаи муқоиса, тартиби promotion, environment variable–ҳои асосӣ.

Берун аз доира (link):
- Ҷузъиёти deploy-и техникӣ → [deployment.md](./deployment.md).
- Таркиби контейнерҳо → [docker-architecture.md](./docker-architecture.md).
- CI/CD pipeline-и мушаххас (GitHub Actions vs GitLab CI) → **Open Question OQ-INFRA-01** ([OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)).

## 3. Actors (Иштирокчиён)

| Actor | Дастрасӣ ба муҳитҳо | Эзоҳ |
|---|---|---|
| Developer | local (пурра), dev (deploy/log) | ба staging/prod бе role-и махсус — не |
| CI/CD runner (service account) | dev, staging, production (deploy) | секретҳо аз CI secret store |
| DevOps / SRE | ҳама | дастрасии SSH/kubectl фақат тавассути bastion |
| QA | staging (UI + test data), dev | ба prod DB дастрасии мустақим — не |
| Product / Stakeholder | staging (demo), production (UI) | фақат тавассути application, на DB |

Ҳама амали дастрасии имтиёзнок дар [08-security/audit-policy.md](../08-security/audit-policy.md) сабт мешавад.

## 4. Definitions (Таърифҳо)

- **Environment (муҳит)** — маҷмӯи алоҳидаи инфрасохтор + config + data, ки як deploy-и BuildHub-ро иҷро мекунад.
- **Promotion** — гузаронидани як **build/artifact-и муайян** (ҳамон image, ҳамон git SHA) аз муҳити поёнӣ ба болоӣ.
- **Config** — арзишҳои муҳит (env vars, secrets, feature flags), ки код онҳоро дар runtime мехонад.
- **Ephemeral data** — маълумоти муваққатӣ (dev/staging), ки метавонад ҳар вақт reset шавад.
- **Production data** — маълумоти воқеии tenant, ки immutable ledger (payments/stock) ва audit-ро дар бар мегирад.

Истилоҳоти умумӣ → [GLOSSARY.md](../GLOSSARY.md).

## 5. Environments — тафовут (муқоиса)

| Ченак | local | dev | staging | production |
|---|---|---|---|---|
| Мақсад | коркарди фардӣ | интегратсия, feature-и муштарак | pre-prod, UAT, demo, тести релиз | хидмати воқеӣ ба tenant-ҳо |
| Ҷойгиршавӣ | ноутбуки developer | сервери муштараки dev / cloud | cloud (нусхаи prod) | cloud |
| Deploy аз | ноутбук (docker compose) | ҳар merge ба `develop` | tag/release candidate | promoted artifact аз staging |
| Data | seed/fixtures синтетикӣ | синтетикӣ + fake tenants | anonymized/masked нусхаи prod (assumption) | воқеӣ |
| DB | Postgres контейнер | Postgres managed (хурд) | Postgres managed (шабеҳи prod) | Postgres managed (HA) |
| Redis | контейнер | managed/контейнер | managed | managed (persistence) |
| Files | MinIO контейнер | MinIO / S3 bucket-и dev | S3 bucket-и staging | S3/MinIO prod, private bucket |
| TLS | не (http://localhost) | Let's Encrypt / self-signed | воқеӣ (subdomain) | воқеӣ + Cloudflare |
| Debug (`DEBUG`) | `True` | `False` | `False` | `False` (қатъӣ) |
| Email/SMS | console backend / mock | mock provider (sandbox) | sandbox provider | provider-и воқеӣ |
| Scaling | 1 нусха ҳар контейнер | 1–2 | шабеҳи prod (камтар) | multi-replica, autoscale |
| Мониторинг | не | logs | logs + metrics | logs + metrics + alert + on-call |
| Backup | не | ихтиёрӣ | рӯзона | PITR + рӯзона + off-site |
| Дастрасӣ ба secrets | `.env.local` (fake) | dev secret store | staging secret store | prod secret store (қатъӣ) |

**Қоидаи асосӣ:** staging бояд ба production **аз ҷиҳати сохтор баробар** бошад (ҳамон image, ҳамон migration, ҳамон topology), фарқ фақат дар миқёс ва data. Ин имкон медиҳад ки хатоҳои deploy пеш аз prod ошкор шаванд.

## 6. Config — идоракунии конфигуратсия

### 6.1 Принсип (12-factor)
Config аз **environment variables** меояд, на аз файлҳои код. Ҳеҷ секрет дар git commit намешавад
(`.env*` дар `.gitignore`). Барои dev/staging/prod секретҳо аз **secret store** (масалан
Cloud secret manager / Vault — **Open Question OQ-INFRA-02**) inject мешаванд.

### 6.2 Ҷадвали env var–ҳои асосӣ

| Variable | local | dev | staging | production | Эзоҳ |
|---|---|---|---|---|---|
| `DJANGO_ENV` | `local` | `dev` | `staging` | `production` | муайянкунандаи settings module |
| `DEBUG` | `True` | `False` | `False` | `False` | prod ҳатман `False` |
| `SECRET_KEY` | fake | unique | unique | unique, rotated | ҳеҷ гоҳ муштарак не |
| `ALLOWED_HOSTS` | `localhost` | `dev.buildhub.*` | `staging.buildhub.*` | `app.buildhub.*` | |
| `DATABASE_URL` | контейнер | managed | managed | managed (HA) | user-и least-privilege |
| `REDIS_URL` | контейнер | managed | managed | managed | cache+broker+channels |
| `CELERY_BROKER_URL` | Redis local | Redis | Redis | Redis | [04-architecture/background-jobs.md](../04-architecture/background-jobs.md) |
| `S3_ENDPOINT` / `S3_BUCKET` | MinIO local | dev bucket | staging bucket | prod private bucket | [04-architecture/file-storage.md](../04-architecture/file-storage.md) |
| `JWT_SIGNING_KEY` | fake | unique | unique | unique, rotated | [06-api/authentication.md](../06-api/authentication.md) |
| `CORS_ALLOWED_ORIGINS` | localhost:3000 | dev frontends | staging frontends | prod frontends | monorepo apps |
| `SENTRY_DSN` (assumption) | — | dev | staging | production | error tracking |
| `DEFAULT_CURRENCY` | `TJS` | `TJS` | `TJS` | `TJS` | USD дуюм, [02-product/business-rules.md](../02-product/business-rules.md) |
| `EMAIL_BACKEND` | console | sandbox | sandbox | SMTP/provider | |
| `SMS_PROVIDER` | mock | sandbox | sandbox | воқеӣ | OTP барои customer |

### 6.3 Django settings layout (тавзеҳ, на коди пурра)
```
config/settings/
  base.py        # умумӣ
  local.py       # DEBUG=True, console email, MinIO local
  dev.py
  staging.py
  production.py  # security hardening: SECURE_SSL_REDIRECT, HSTS, secure cookies
```
`DJANGO_SETTINGS_MODULE=config.settings.${DJANGO_ENV}`.

> **Rationale:** ҷудо кардани settings аз рӯи муҳит хатои "prod бо DEBUG=True" -ро пешгирӣ мекунад.
> **Trade-off:** дубликати эҳтимолии сатрҳо байни файлҳо → бо `base.py` кам мешавад.
> **Risk:** фаромӯш кардани override дар як муҳит → default-и хатарнок. Митигатсия: тест дар CI ки `production.py` `DEBUG=False` ва HSTS-ро месанҷад.
> **Alternative:** як `settings.py` бо `if DJANGO_ENV==...` — рад шуд, чун хониш ва аудити config душвор мешавад.

## 7. Data — маълумот дар ҳар муҳит

| Муҳит | Манбаи data | Дастрасии PII | Reset |
|---|---|---|---|
| local | fixtures/seed синтетикӣ (`manage.py loaddata` / factory) | PII воқеӣ — не | озод, ҳар вақт |
| dev | fake tenants + seed | PII воқеӣ — не | ҷадвалӣ (нақшавӣ) |
| staging | **masked/anonymized** нусхаи prod (assumption) | masked | тибқи график |
| production | воқеӣ | тибқи RBAC + scope | ҳеҷ гоҳ (immutable ledger) |

**Қоидаҳои қатъӣ:**
1. Маълумоти воқеии tenant (номи client, телефон, сумма) **ба dev/local нусхабардорӣ намешавад**.
   Ҳар copy аз prod ба staging бояд аз миёни masking pipeline гузарад (телефон, ном, суммаи payment).
   → **Open Question OQ-INFRA-03**: абзори masking (script худӣ vs tool).
2. Payments/stock immutable-и ledger-like дар prod (сторно=reversal, [02-product/business-rules.md](../02-product/business-rules.md)) —
   дар муҳитҳои поёнӣ метавонад бо seed сохта шавад, вале ҳамон invariant-ҳо ([05-data/invariants.md](../05-data/invariants.md)).
3. `company_id` isolation дар ҳама муҳит фаъол; seed бояд якчанд tenant-и синтетикӣ созад,
   то cross-tenant тестҳо кор кунанд ([04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md)).

## 8. Access — дастрасӣ ва секретҳо

| Захира | local | dev | staging | production |
|---|---|---|---|---|
| DB credential | fake, дар `.env.local` | dev secret store | staging store | prod store, least-privilege user |
| SSH / shell | — | тавассути bastion | bastion + MFA | bastion + MFA + audit |
| Secret rotation | — | ихтиёрӣ | ҷадвалӣ | ҳатмӣ (`SECRET_KEY`, JWT key, DB pass) |
| Kim deploy карда метавонад | худи developer | CI (merge to `develop`) | CI (release approval) | CI + human approval |

**Принсипҳо:**
- **Least privilege:** DB user-и application танҳо ба схемаи худ дастрасӣ дорад, superuser не.
- **Separation:** ҳеҷ як developer credential-и мустақими production DB надорад; фақат тавассути application ё break-glass procedure бо audit.
- Ҳама амали административӣ дар prod → audit_log ([08-security/audit-policy.md](../08-security/audit-policy.md)).

## 9. Promotion — тартиби гузариш

```
 feature branch ──PR──► develop ──auto──► DEV ──release candidate──► STAGING ──approval──► PRODUCTION
       │                                            │                             │
    CI: lint+test                          UAT / QA / smoke              same artifact promoted
```

Қоидаҳо:
1. **Ҳамон artifact:** image-и Docker бо ҳамон tag/SHA, ки дар staging тест шуд, ба prod меравад
   — rebuild не (то фарқи ғайричашмдошт набошад).
2. Promotion ба prod танҳо баъд аз:
   - CI сабз (lint, unit, integration тестҳо — [11-quality](../11-quality/)),
   - migration дар staging бомуваффақият иҷро шуд,
   - smoke test дар staging,
   - human approval (release manager).
3. Rollback стратегия дар [deployment.md](./deployment.md) (§ rollback).
4. Ҳар promotion бо git tag ва changelog ([CHANGELOG.md](../CHANGELOG.md)) сабт мешавад.

> **Assumption A-INFRA-01:** deploy бо стратегияи **rolling update** сурат мегирад (нигаред [deployment.md](./deployment.md)). Blue-green ё canary — оянда, ҳоло не.

## 10. Failure scenarios (сенарияҳои нокомӣ)

| Сенария | Оқибат | Митигатсия |
|---|---|---|
| Секрети prod ба dev commit шуд | ошкоршавии credential | pre-commit hook + secret scanner + rotation фаврӣ |
| `DEBUG=True` дар prod | ошкоршавии stack trace/env | CI check + startup assertion ки хато медиҳад |
| Copy-и prod data ба staging бе masking | нақзи маҳрамияти tenant | masking pipeline ҳатмӣ; блоки copy бе tag |
| Env var-и гумшуда дар prod | crash дар startup | fail-fast validation дар settings загрузка |
| Cross-tenant seed бе `company_id` | тести isolation нодуруст | seed validator + тести invariant |
| Rebuild-и image ҳангоми promotion | фарқи staging↔prod | promote-and-tag, rebuild манъ |

## 11. Security (амният)

- `production.py`: `SECURE_SSL_REDIRECT=True`, `SECURE_HSTS_SECONDS`, `SESSION_COOKIE_SECURE`,
  `CSRF_COOKIE_SECURE`, `SECURE_PROXY_SSL_HEADER` (пушти Cloudflare/nginx).
- Секретҳо ҳеҷ гоҳ дар log нашаванд (filter дар logging config).
- Дастрасии DB/Redis фақат аз шабакаи хусусӣ (VPC), на public.
- Тафсили таҳдидҳо → [08-security/data-protection.md](../08-security/data-protection.md).

## 12. Testing (санҷиш)

- CI муҳити тестро дар контейнерҳо месозад (шабеҳи [docker-architecture.md](./docker-architecture.md)).
- Тести махсус: `production` settings бояд `DEBUG=False` ва security header-ҳоро таъмин кунад.
- Smoke test баъд аз deploy дар dev/staging: health/readiness endpoint ([deployment.md](./deployment.md)).

## 13. Open Questions

- **OQ-INFRA-01** — CI/CD platform-и мушаххас (GitHub Actions / GitLab CI / дигар)? → [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- **OQ-INFRA-02** — Secret store-и мушаххас (Vault / cloud secret manager)?
- **OQ-INFRA-03** — Абзор ва қоидаҳои masking барои copy-и prod→staging.
- **OQ-INFRA-04** — Cloud provider (AWS / GCP / self-hosted)? Ба managed Postgres/Redis таъсир мерасонад.

## 14. Acceptance criteria (меъёри қабул)

- [ ] Чор муҳит муайян ва аз ҳам ҷудо (config, data, access).
- [ ] Ҳеҷ секрет дар git; ҳама аз env/secret store.
- [ ] Staging = сохтори баробари production.
- [ ] Promotion ҳамон artifact-ро мегузаронад, rebuild не.
- [ ] Маълумоти воқеии tenant берун аз prod (masking ё синтетикӣ).
- [ ] `DEBUG=False` дар dev/staging/prod бо CI санҷида мешавад.
