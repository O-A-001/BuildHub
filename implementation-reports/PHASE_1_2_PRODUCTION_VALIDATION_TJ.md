# Phase 1 + 2 — Санҷиши воқеии Production

Stack-и production дигар танҳо «сохтори config» нест — он воқеан бархоста,
кор мекунад ва smoke мегузарад.

## Чӣ гуна санҷида шуд

```powershell
docker compose -p buildhub-prodtest --env-file .env.prodtest `
  -f docker-compose.yml -f docker-compose.prod.yml -f docker-compose.prod.test.yml `
  up -d
```

- `config.settings.production` (DEBUG=False, HSTS, cookie-ҳои secure);
- seed нест;
- volume ва порти алоҳида (8091) — stack-и dev ламс намешавад;
- Mailpit сар намешавад.

## Ду камбудии ВОҚЕӢ, ки маҳз ҳамин санҷиш ошкор кард

### 1. `env_file`-и сервис аз `--env-file` бартарӣ дорад

Backend secret-и dev-ро мегирифт ва guard-и production онро (**дуруст!**) рад
мекард:

```
RuntimeError: Production startup blocked: DJANGO_SECRET_KEY still holds a dev placeholder.
```

Ин ҳамзамон исботи кори дурусти guard аст. Ҳал: `env_file: [.env.prodtest]`
дар override (файл дар `.gitignore`).

### 2. Compose рӯйхати port-ҳоро merge мекунад

`ports: !reset` онро тамоман нест мекунад; барои **ивазкунӣ** `!override`
лозим аст. Бе ин nginx порти 8081-и stack-и dev-ро мегирифт ва бархӯрд
мешуд.

Ин камбудиҳо танҳо ҳангоми **воқеан бархезонидан** намоён мешаванд — `config`
онҳоро нишон намедиҳад.

## Натиҷаи ниҳоӣ

```
SERVICE              STATUS
backend              Up (healthy)
celery-beat          Up (healthy)
celery-worker        Up (healthy)
frontend-dashboard   Up (healthy)
minio                Up (healthy)
nginx                Up (healthy)
postgres             Up (healthy)
redis                Up (healthy)
```

**8/8 healthy** (Mailpit нест — маҳз чизи интизорӣ).

## Production smoke

```
PASS  health /api/v1/health/live/ -> 200
PASS  health /api/v1/health/ready/ -> 200
PASS  nginx -> frontend /login -> 200
PASS  DEBUG хомӯш (stack trace ошкор намешавад)
PASS  header X-Content-Type-Options = nosniff
PASS  header X-Frame-Options = DENY
PASS  header Referrer-Policy = same-origin
PASS  header Content-Security-Policy мавҷуд
PASS  /projects/ бе токен -> 401
PASS  OpenAPI schema дастрас (212.3 KB)

PRODUCTION SMOKE: PASS
```

## Healthcheck-и пурра (§19)

| Сервис | Санҷиш |
|--------|--------|
| MinIO | `mc ready local` — тасвир `curl`/`wget` надорад; мавҷудияти `mc` эмпирикӣ тасдиқ шуд |
| Celery Beat | Файли schedule бояд вуҷуд дошта бошад **ва** дар 5 дақиқаи охир навсозӣ шуда бошад — «healthy»-и бардурӯғ намедиҳад |

Дар stack-и dev: **9/9 healthy**.

## Такрор кардан

```powershell
# 1. Файли secret созед (дар .gitignore аст)
#    .env.prodtest — DJANGO_SECRET_KEY, JWT_SIGNING_KEY, TOTP_ENCRYPTION_KEY
#    бояд >= 32 аломат ва бе калимаҳои dev-/change-me/insecure бошанд.

# 2. Бархезонед
docker compose -p buildhub-prodtest --env-file .env.prodtest `
  -f docker-compose.yml -f docker-compose.prod.yml -f docker-compose.prod.test.yml up -d

# 3. Smoke
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/production-smoke.ps1

# 4. Тозакунӣ (танҳо stack-и санҷишӣ; volume-и dev даст нахӯрад)
docker compose -p buildhub-prodtest -f docker-compose.yml -f docker-compose.prod.yml `
  -f docker-compose.prod.test.yml down
```
