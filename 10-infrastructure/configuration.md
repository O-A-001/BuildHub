# Configuration — танзимот ва env vars (конфигурация приложения)

> Домен: `10-infrastructure` · Ҳолат: MVP baseline · Забон: тоҷикӣ (истилоҳ English, RU дар қавс)
> Ин ҳуҷҷат модели конфигуратсияи BuildHub-ро муайян мекунад: **12-factor**, феҳристи пурраи **env vars** (DB, Redis, S3, JWT, SMS, email, Telegram), фарқи **per-env**, **validation** (fail-fast) ва **default**-ҳо.
>
> Пайвандҳо: [secrets](./secrets.md) · [ci-cd](./ci-cd.md) · [backup-restore](./backup-restore.md) · [container-architecture](../04-architecture/container-architecture.md) · [multi-tenancy](../04-architecture/multi-tenancy.md) · [file-storage](../04-architecture/file-storage.md) · [caching](../04-architecture/caching.md) · [background-jobs](../04-architecture/background-jobs.md) · [realtime-architecture](../04-architecture/realtime-architecture.md) · [authentication](../06-api/authentication.md) · [notification-matrix](../02-product/notification-matrix.md) · [localization](../02-product/localization.md)
> Root: [README](../README.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) · [GLOSSARY](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

BuildHub бояд дар чанд муҳит (dev, test/CI, staging, prod) бо **як образ (image)** ва танҳо фарқи конфигуратсия кор кунад. Ҳадафҳо:

- **Portability** — ҳамон image аз staging то prod меравад ([build once, promote](./ci-cd.md#71-промоушн)); фарқ = config-и runtime.
- **Fail-fast** — конфигуратсияи нодуруст/нопурра дар boot ошкор шавад, на дар вақти request-и муштарӣ.
- **Separation** — код (repo) аз config (env) ва secret (manager) ҷудо → [secrets](./secrets.md).
- **Explicitness** — ҳар setting номи ошкор, навъ, default (агар бехатар бошад) ва per-env қимат дорад.

## 2. Scope (Доира)

**Дар доира:** 12-factor config model; феҳристи env var-ҳои Django/DRF/Channels/Celery + DB, Redis, S3/MinIO, JWT, SMS, email, Telegram; loading/precedence; validation-и boot-time; per-env фарқ ва default; frontend (Next.js) public vs server env.

**Берун аз доира:**
- Нигоҳдорӣ/rotation-и **арзиши** secret → [secrets](./secrets.md).
- Pipeline-е, ки config-ро деплой мекунад → [ci-cd](./ci-cd.md).
- Feature flag-и product-level (A/B) → **Open Question** §19.

## 3. Actors (Иштирокчиён)

| Actor | Робита бо config |
|---|---|
| **Developer** | `.env.example`-ро нусхабардорӣ → `.env` барои dev. |
| **CD deployer** | Env-ро аз secret manager/CI ба контейнер месупорад → [ci-cd](./ci-cd.md). |
| **App (boot)** | Env-ро мехонад, validate мекунад, fail-fast. |
| **DevOps** | Танзими per-env қиматҳо, ротатсияи endpoint/credential. |

## 4. Definitions (истилоҳҳо)

- **12-factor (config):** конфигуратсия дар **environment** нигоҳ дошта мешавад, на дар код ё файли commit-шуда. Ду тавзеҳ: (a) config = ҳар чизе, ки байни deploy фарқ мекунад; (b) як тести литмус — «оё repo-ро оммавӣ карда метавонед бе фош шудани credential?».
- **Env var:** тағйирёбандаи муҳити OS (`DATABASE_URL=...`).
- **Setting:** намояндагии дохилии он дар Django `settings.py` (аз env хонда мешавад).
- **Default:** қимати эҳтиётӣ, танҳо агар **бехатар** бошад (нест = secret/URL-и prod).
- **Per-env:** фарқи қимат дар dev/test/staging/prod.
- **Public vs server (frontend):** `NEXT_PUBLIC_*` = ба browser меравад (ҳеҷ secret!); дигар env = танҳо server-side.

## 5. Configuration model (Business rules)

- **C1 — Config аз env, на аз код.** Ягон secret/endpoint-и муҳитӣ hardcoded нест. Django бо `django-environ`/`pydantic-settings` (Assumption) env-ро мехонад.
- **C2 — Танҳо як образ.** Build-time env истифода намешавад барои чизи муҳитӣ; ҳама дар **runtime** хонда мешавад (R7-и [ci-cd](./ci-cd.md)).
- **C3 — Fail-fast validation.** Дар boot ҳама env-и **required** санҷида; набудани яке = crash-и фаврӣ бо паёми возеҳ (§11).
- **C4 — Secret ≠ config.** Арзиши secret (parol, key) аз secret manager меояд, вале **тавассути ҳамон env interface** ба app мерасад → [secrets](./secrets.md). Феҳристи ин ҷо навъро нишон медиҳад (public/secret).
- **C5 — Default танҳо бехатар.** `DEBUG=False`, `ALLOWED_HOSTS` холӣ дар prod = хатогӣ. Secret-ро **ҳеҷ гоҳ** default надиҳед (набудан бояд fail кунад, на ба қимати заиф афтад).
- **C6 — Precedence:** OS env > `.env` file (танҳо dev/local) > default дар код. Дар prod `.env` file **истифода намешавад** (env аз orchestrator/secret manager).
- **C7 — Naming convention:** `UPPER_SNAKE_CASE`, prefix бо домен (`DB_`, `REDIS_`, `S3_`, `JWT_`, `SMS_`, `EMAIL_`, `TELEGRAM_`).
- **C8 — Multi-tenant safety:** ягон tenant-specific config дар env нест — tenant config дар DB (per Company row). Env = platform-level танҳо → [multi-tenancy](../04-architecture/multi-tenancy.md).

## 6. Data model — Env var феҳрист (каталог)

Легенда: **Req** = ҳатмӣ дар prod · **Secret?** → [secrets](./secrets.md) · **Default** танҳо агар бехатар.

### 6.1 Core / Django

| Var | Навъ | Req | Secret? | Default | Тавзеҳ |
|---|---|---|---|---|---|
| `DJANGO_ENV` | enum `dev\|test\|staging\|prod` | Ҳа | – | `dev` | Интихоби profile. |
| `DJANGO_SECRET_KEY` | string | Ҳа | **Ҳа** | – | Signing key. Набудан = fail. |
| `DEBUG` | bool | Ҳа | – | `False` | Дар prod ҳатман `False`. |
| `ALLOWED_HOSTS` | csv | Ҳа | – | `[]` | Домен(ҳо)и иҷозатдодашуда. |
| `CSRF_TRUSTED_ORIGINS` | csv | Ҳа | – | `[]` | Origin-и frontend. |
| `CORS_ALLOWED_ORIGINS` | csv | Ҳа | – | `[]` | Origin-и SPA/portal. |
| `TIME_ZONE` | string | – | – | `Asia/Dushanbe` | TZ-и платформа. |
| `DEFAULT_CURRENCY` | enum `TJS\|USD` | – | – | `TJS` | Пул → [invariants](../05-data/invariants.md). |
| `LANGUAGE_DEFAULT` | enum `tg\|ru` | – | – | `tg` | → [localization](../02-product/localization.md). |
| `LOG_LEVEL` | enum | – | – | `INFO` | `DEBUG` танҳо dev. |
| `SECURE_SSL_REDIRECT` | bool | – | – | `True` (prod) | HTTPS enforce. |

### 6.2 Database (PostgreSQL)

| Var | Навъ | Req | Secret? | Default | Тавзеҳ |
|---|---|---|---|---|---|
| `DATABASE_URL` | url | Ҳа | **Ҳа** (parol дарунаш) | – | `postgres://user:pass@host:5432/buildhub`. Алтернатива: майдонҳои ҷудогона поён. |
| `DB_HOST` | string | Ҳа* | – | `localhost` | *Агар `DATABASE_URL` набошад. |
| `DB_PORT` | int | – | – | `5432` | |
| `DB_NAME` | string | Ҳа* | – | `buildhub` | |
| `DB_USER` | string | Ҳа* | – | – | |
| `DB_PASSWORD` | string | Ҳа* | **Ҳа** | – | |
| `DB_SSLMODE` | enum | – | – | `require` (prod) | `disable` танҳо dev. |
| `DB_CONN_MAX_AGE` | int (сония) | – | – | `60` | Persistent connection. |
| `DB_POOL_SIZE` | int | – | – | `10` | Агар pooler (pgbouncer) → Open Question. |

### 6.3 Redis (cache / broker / channels)

Се вазифаи ҷудо — тавсия: DB-и Redis-и ҷудогона (ё instance) → [caching](../04-architecture/caching.md), [background-jobs](../04-architecture/background-jobs.md), [realtime-architecture](../04-architecture/realtime-architecture.md).

| Var | Навъ | Req | Secret? | Default | Тавзеҳ |
|---|---|---|---|---|---|
| `REDIS_URL` | url | Ҳа | **Ҳа** (агар parol) | – | Базавӣ, e.g. `redis://:pass@host:6379`. |
| `CACHE_REDIS_URL` | url | – | Ҳа | `${REDIS_URL}/1` | Cache (Django cache). |
| `CELERY_BROKER_URL` | url | Ҳа | Ҳа | `${REDIS_URL}/2` | Broker-и Celery. |
| `CELERY_RESULT_BACKEND` | url | – | Ҳа | `${REDIS_URL}/3` | Result (агар лозим). |
| `CHANNELS_REDIS_URL` | url | Ҳа | Ҳа | `${REDIS_URL}/4` | Django Channels layer. |
| `REDIS_TLS` | bool | – | – | `False` | `True` барои managed Redis (rediss://). |

### 6.4 Object storage (S3 / MinIO)

→ [file-storage](../04-architecture/file-storage.md), [file-security](../08-security/file-security.md). Private bucket + signed URL; authorization ПЕШ аз signing.

| Var | Навъ | Req | Secret? | Default | Тавзеҳ |
|---|---|---|---|---|---|
| `S3_ENDPOINT_URL` | url | Ҳа | – | – | MinIO endpoint ё AWS (холӣ = AWS default). |
| `S3_REGION` | string | – | – | `us-east-1` | MinIO = дилхоҳ. |
| `S3_ACCESS_KEY_ID` | string | Ҳа | **Ҳа** | – | |
| `S3_SECRET_ACCESS_KEY` | string | Ҳа | **Ҳа** | – | |
| `S3_BUCKET_PRIVATE` | string | Ҳа | – | `buildhub-private` | Ҳуҷҷат, паспорт, PDF. |
| `S3_BUCKET_PUBLIC` | string | – | – | `buildhub-public` | Асосан рендер/catalog асет. |
| `S3_USE_SSL` | bool | – | – | `True` | `False` танҳо local MinIO. |
| `S3_SIGNED_URL_TTL` | int (сония) | – | – | `300` | Умри signed URL. |
| `S3_ADDRESSING_STYLE` | enum `path\|virtual` | – | – | `path` (MinIO) | AWS = `virtual`. |

### 6.5 JWT / Auth

→ [authentication](../06-api/authentication.md). Access+refresh+rotation.

| Var | Навъ | Req | Secret? | Default | Тавзеҳ |
|---|---|---|---|---|---|
| `JWT_SIGNING_KEY` | string/PEM | Ҳа | **Ҳа** | – | Агар HS256 — secret; RS256 — private key. |
| `JWT_PUBLIC_KEY` | PEM | – | – | – | Барои RS256 verify. |
| `JWT_ALGORITHM` | enum `HS256\|RS256` | – | – | `RS256` | RS256 тавсия (key separation). |
| `JWT_ACCESS_TTL` | int (сония) | – | – | `900` (15 дақ) | Умри access. |
| `JWT_REFRESH_TTL` | int (сония) | – | – | `1209600` (14 рӯз) | Умри refresh. |
| `JWT_REFRESH_ROTATION` | bool | – | – | `True` | Rotation фаъол. |
| `JWT_ISSUER` | string | – | – | `buildhub` | `iss` claim. |
| `OTP_TTL` | int (сония) | – | – | `300` | Customer phone OTP умр. |
| `OTP_MAX_ATTEMPTS` | int | – | – | `5` | Rate-limit → [threat-model](../08-security/threat-model.md). |

### 6.6 SMS (OTP + notification)

Customer auth = phone+OTP; таъминкунандаи SMS-и маҳаллӣ (ТҶ) → **Open Question** (кадом provider). Adapter-based.

| Var | Навъ | Req | Secret? | Default | Тавзеҳ |
|---|---|---|---|---|---|
| `SMS_PROVIDER` | enum `console\|<provider>` | Ҳа | – | `console` (dev) | `console` = log, deliver накунад. |
| `SMS_API_URL` | url | Ҳа* | – | – | *Агар provider воқеӣ. |
| `SMS_API_KEY` | string | Ҳа* | **Ҳа** | – | |
| `SMS_SENDER_ID` | string | – | – | `BuildHub` | Alphanumeric sender. |
| `SMS_DEFAULT_LANG` | enum `tg\|ru` | – | – | `tg` | Забони матн. |
| `SMS_RATE_PER_PHONE_HOUR` | int | – | – | `5` | Anti-abuse. |

### 6.7 Email (transactional)

| Var | Навъ | Req | Secret? | Default | Тавзеҳ |
|---|---|---|---|---|---|
| `EMAIL_BACKEND` | enum `console\|smtp` | Ҳа | – | `console` (dev) | |
| `EMAIL_HOST` | string | Ҳа* | – | – | *Агар smtp. |
| `EMAIL_PORT` | int | – | – | `587` | |
| `EMAIL_HOST_USER` | string | Ҳа* | – | – | |
| `EMAIL_HOST_PASSWORD` | string | Ҳа* | **Ҳа** | – | |
| `EMAIL_USE_TLS` | bool | – | – | `True` | |
| `EMAIL_FROM` | string | – | – | `no-reply@buildhub.tj` | From default. |

### 6.8 Telegram (notification channel)

→ [notification-matrix](../02-product/notification-matrix.md). Барои огоҳии staff/deploy/alert.

| Var | Навъ | Req | Secret? | Default | Тавзеҳ |
|---|---|---|---|---|---|
| `TELEGRAM_ENABLED` | bool | – | – | `False` | Хомӯш агар танзим нашуда. |
| `TELEGRAM_BOT_TOKEN` | string | Ҳа* | **Ҳа** | – | *Агар enabled. |
| `TELEGRAM_DEFAULT_CHAT_ID` | string | – | – | – | Chat/channel-и пешфарз (alert). |
| `TELEGRAM_API_BASE` | url | – | – | `https://api.telegram.org` | Override барои proxy. |

### 6.9 Frontend (Next.js monorepo)

**Диққат:** `NEXT_PUBLIC_*` ба browser bundle меафтад — **ҳеҷ secret**.

| Var | Навъ | Req | Секрет? | Тавзеҳ |
|---|---|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | url | Ҳа | Не | `/api/v1` endpoint. |
| `NEXT_PUBLIC_WS_URL` | url | Ҳа | Не | Channels websocket. |
| `NEXT_PUBLIC_DEFAULT_LOCALE` | enum `tg\|ru` | – | Не | → [localization](../02-product/localization.md). |
| `NEXT_PUBLIC_ENV` | enum | – | Не | Барои banner/telemetry. |
| `INTERNAL_API_URL` | url | – | Не (server-only) | SSR fetch дохилӣ. |

## 7. Workflow — loading & precedence

```
boot
 ├─ 1. хондани OS env (аз orchestrator/secret manager дар prod)
 ├─ 2. (танҳо dev/local) merge аз .env file — НЕ дар prod
 ├─ 3. tatbiq default дар код (танҳо non-secret, бехатар)
 ├─ 4. VALIDATION (schema + type coercion + required check)  ── fail? ──► crash + паёми возеҳ
 └─ 5. сохтани settings-и immutable → app оғоз
```

- **Dev:** `.env` (аз `.env.example` нусха) → [secrets §.env](./secrets.md).
- **CI/test:** env аз workflow + service container (`DATABASE_URL`, `REDIS_URL`) → [ci-cd](./ci-cd.md).
- **Staging/Prod:** env аз secret manager/orchestrator; `.env` file **нест**.

## 8. Permissions

Дастрасӣ ба тағйири env-и prod = infra-level, танҳо DevOps/Release manager → [ci-cd §8](./ci-cd.md#8-branch--release-strategy-permissions-дар-repo). Ин domain-level permission нест ([permissions-matrix](../02-product/permissions-matrix.md)).

## 9. API / Interface

- `GET /readyz` — тасдиқ мекунад, ки config validate шуд + DB/Redis/S3 дастрас (барои [ci-cd](./ci-cd.md) migration/deploy gate).
- `GET /api/v1/meta/config-info` (танҳо non-secret, staff-admin) — намоиши `DJANGO_ENV`, version, feature toggle — **ҳеҷ гоҳ** арзиши secret.

## 10. Events

- `config.validation.failed` (дар boot, пеш аз ready) → log + alert (Telegram) → [notification-matrix](../02-product/notification-matrix.md).
- `config.secret.rotated` → аз [secrets](./secrets.md).

## 11. Validation (санҷиши boot-time) — fail-fast

Схемаи typed (Assumption: `pydantic-settings`/`django-environ` + custom check) дар boot:

```python
# pseudocode — намоишӣ, на production
class Settings(BaseSettings):
    DJANGO_ENV: Literal["dev","test","staging","prod"]
    DJANGO_SECRET_KEY: SecretStr          # required, no default
    DEBUG: bool = False
    DATABASE_URL: PostgresDsn             # required
    REDIS_URL: RedisDsn
    S3_ACCESS_KEY_ID: SecretStr
    JWT_ACCESS_TTL: int = 900

    @model_validator(mode="after")
    def prod_guards(self):
        if self.DJANGO_ENV == "prod":
            assert self.DEBUG is False,            "DEBUG must be False in prod"
            assert self.ALLOWED_HOSTS,             "ALLOWED_HOSTS required in prod"
            assert self.DB_SSLMODE == "require",   "DB SSL required in prod"
            assert self.SMS_PROVIDER != "console", "real SMS provider required"
        return self
```

Қоидаҳо:
- **Required бе default** → набудан = crash.
- **Type coercion** — `"5"` → `int 5`; нодуруст → crash.
- **Prod guard** — `DEBUG`, `ALLOWED_HOSTS`, `DB_SSLMODE`, real SMS/email.
- **Cross-field** — агар `TELEGRAM_ENABLED=True` → `TELEGRAM_BOT_TOKEN` ҳатмӣ.
- Паёми хато **бе фош кардани арзиш** (номи var, на қимат).

## 12. Edge cases

| Ҳолат | Рафтор |
|---|---|
| `.env` дар prod тасодуфан мавҷуд | Нодида (precedence: OS env бартар); беҳтараш image `.env`-ро дар нест. |
| Var-и номаълум/иловагӣ | Огоҳӣ (warn), на crash — пешрав compatibility. |
| `${REDIS_URL}/2` interpolation набуд | Агар base набошад → fail-fast (C3). |
| Bool-и норавшан (`"yes"`, `"1"`) | Parser-и қатъӣ: танҳо `true/false/1/0`. |
| Secret дар `NEXT_PUBLIC_*` | Lint/CI check: `NEXT_PUBLIC_*` бо номи secret-like = fail → [ci-cd](./ci-cd.md), [secrets](./secrets.md). |
| Multiline PEM key дар env | Base64-encode ё secret manager file mount. |

## 13. Failure scenarios

- **Config drift байни staging/prod:** «build once, promote» + validation → drift дар boot ошкор.
- **Missing secret дар runtime:** fail-fast crash (readyz fail) → deploy аз [ci-cd](./ci-cd.md) роутинг намекунад (safe).
- **Wrong DB URL → prod ба staging DB:** prod guard + explicit `DJANGO_ENV` + readyz DB name check.
- **Provider outage (SMS/Telegram):** config `*_ENABLED`/fallback; notification queue retry → [background-jobs](../04-architecture/background-jobs.md).

## 14. Security

- Секрет ҳеҷ гоҳ дар repo/log/`meta` endpoint → [secrets](./secrets.md), [data-protection](../08-security/data-protection.md).
- `SecretStr` — repr пинҳон; log-и config-и boot секретро mask мекунад.
- `.env` дар `.gitignore`; pre-commit `gitleaks` → [ci-cd](./ci-cd.md).
- Prod guard TLS-ро маҷбур мекунад (DB SSL, Redis TLS, S3 SSL, HTTPS redirect).
- Least privilege: S3 key танҳо scope-и bucket; DB user танҳо DB-и худ.

## 15. Audit

Тағйири env-и prod (кӣ, кай, кадом var, аз кадом ба кадом — **бе арзиши secret**) сабт мешавад дар deployment/config history → [audit-policy](../08-security/audit-policy.md). Ротатсияи секрет ба [secrets](./secrets.md) сабт.

## 16. Performance

- `DB_CONN_MAX_AGE` (persistent conn) + pooler → [scalability](../04-architecture/scalability.md).
- Cache TTL-ҳо конфигуратсияшаванда → [caching](../04-architecture/caching.md).
- Config як бор дар boot хонда, immutable кэш — ҳеҷ хониши per-request.

## 17. Testing

- **`.env.example` муҳимтарин:** ҳама var бо тавзеҳ + default-и намунавӣ, вале **бе арзиши воқеӣ**; санҷиши CI, ки код ва `.env.example` синхрон (var-и нав бе документ = fail).
- **Boot validation test:** тест бо env-и нопурра → бояд crash кунад (санҷиши fail-fast).
- **Prod guard test:** `DJANGO_ENV=prod` + `DEBUG=True` → бояд рад шавад.

## 18. Risks & Decisions

| Қарор | Rationale | Trade-off | Risk | Alternative |
|---|---|---|---|---|
| **12-factor env config** | Portability, як образ, cloud-native | Env калон, PEM/multiline нороҳат | Var фаромӯш → boot fail | Config file (YAML) per env |
| **Fail-fast boot validation** (pydantic) | Хато барвақт, на дар request | Каме коди extra | – | Lazy read (хатар: fail дер) |
| **Typed schema (pydantic-settings)** (Assumption) | Type safety, guard | Dependency иловагӣ | – | `django-environ` танҳо (камтар guard) |
| **RS256 JWT** default | Key separation (public verify) | Управление key | Misconfig algorithm | HS256 (соддатар, shared secret) |
| **Redis DB-и ҷудо per role** | Изолятсияи cache/broker/channels | Config зиёд | Flush-и нодуруст | Як instance (blast radius калон) |
| **`console` provider default (SMS/email)** | Dev бехатар, deliver накунад | Фаромӯшӣ дар prod | Prod guard онро блок мекунад | Real provider ҳатмӣ (dev нороҳат) |

## 19. Open questions

- Provider-и SMS-и маҳаллӣ (ТҶ) ва format-и API? → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)
- Config validation library ниҳоӣ: `pydantic-settings` vs `django-environ`?
- Feature flag runtime (product) — куҷо (DB/env/service)?
- pgbouncer/pooler — env ва режим?
- Tenant-level config (мас. брендинг) — DB per Company (тасдиқ)? → [multi-tenancy](../04-architecture/multi-tenancy.md)

## 20. Acceptance criteria

- [ ] Ҳама var-и §6 дар `.env.example` бо тавзеҳ ҳастанд; CI синхрониро тафтиш мекунад.
- [ ] App бо env-и нопурра дар boot fail мекунад (fail-fast), паёми возеҳ бе арзиши secret.
- [ ] Prod guard: `DEBUG=True`/бе `ALLOWED_HOSTS`/бе DB SSL дар prod = рад.
- [ ] Ягон secret дар код, log ё `NEXT_PUBLIC_*` нест (CI check).
- [ ] Як образ аз staging то prod бо танҳо фарқи env кор мекунад.
- [ ] `/readyz` config + DB + Redis + S3-ро тасдиқ мекунад.
- [ ] Тағйири config-и prod ба audit меафтад (бе арзиши secret).

---

> Марбут: [secrets](./secrets.md) · [ci-cd](./ci-cd.md) · [container-architecture](../04-architecture/container-architecture.md) · [file-storage](../04-architecture/file-storage.md) · [authentication](../06-api/authentication.md) · [notification-matrix](../02-product/notification-matrix.md)
