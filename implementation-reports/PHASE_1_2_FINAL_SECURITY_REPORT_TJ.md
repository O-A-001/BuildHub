# Phase 1 + 2 — Ҳисоботи ниҳоии амният

Ҳамаи бандҳо бо фармон ва натиҷаи воқеӣ тасдиқ шудаанд.

## Хулоса

| Соҳа | Ҳолат |
|------|-------|
| Нигоҳдории токен | **PASS** — дигар дар localStorage нест |
| CSRF | **PASS** — double-submit дар endpoint-и refresh |
| CSP ва сарлавҳаҳо | **PASS** — 4 сарлавҳа дар production |
| Изолятсияи tenant / IDOR | PASS |
| Escalation-и RBAC | **PASS** — `test_privilege_escalation.py` (6), `test_authz_unit.py` (11), `test_authz_hardening.py` |
| Боркунии файл | PASS |
| Маҳдудкунии суръат | **PASS** — scope-ҳои нав |
| Осебпазирии вобастагиҳо | PASS — ҳарду экосистема тоза ва гейт-шуда |
| Кушодагии Docker | **PASS** — production танҳо nginx |

## 1. Нигоҳдории токен (хатари ҳалшудаи №1)

**Пеш:** ҳам `access` ва ҳам `refresh` дар `localStorage` буданд — ҳар XSS
сессияро пурра медуздид. Ин ягона «хатари қабулшуда»-и аудити қаблӣ буд.

**Ҳоло:**
- `refresh` дар cookie-и **HttpOnly** (`bh_refresh`), `Path=/api/v1/auth/`,
  `SameSite=Lax`, дар production `Secure`;
- `access` танҳо дар хотираи модул, дар ҳеҷ storage нест;
- калидҳои кӯҳна ҳангоми боркунӣ тоза мешаванд (migration).

**Далели воқеӣ (stack-и зинда):**

```
Set-Cookie: bh_refresh=<REDACTED>; HttpOnly; Max-Age=1209600;
            Path=/api/v1/auth/; SameSite=Lax
Set-Cookie: bh_csrf=...; Max-Age=1209600; Path=/; SameSite=Lax
```

Тестҳо: `backend/tests/test_auth_cookies.py` (8 тест) — `refresh` дар бадан
НЕСТ, cookie HttpOnly аст, logout онро тоза мекунад, rotation ва
reuse-detection кор мекунанд.

## 2. CSRF

Азбаски `refresh` акнун cookie аст, браузер онро худкор мефиристад — бинобар
ин ҳимоя ҳатмист. Усули **double-submit**: `bh_csrf` (хондашаванда) +
сарлавҳаи `X-CSRF-Token`; муқоиса бо `secrets.compare_digest`.

| Сенария | Натиҷа |
|---------|--------|
| Бо сарлавҳаи дуруст | 200 |
| Бе сарлавҳа | **403** `csrf_token_mismatch` |
| Бо сарлавҳаи нодуруст | **403** |
| Бе cookie ва бе бадан | 401 |

## 3. CSP ва сарлавҳаҳои амниятӣ

Дар `infrastructure/nginx/nginx.conf`:

```
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline';
  style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:;
  font-src 'self' data:; connect-src 'self'; frame-ancestors 'none';
  base-uri 'self'; form-action 'self'; object-src 'none'
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
Cross-Origin-Opener-Policy: same-origin
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: same-origin
```

`unsafe-eval` ЛОЗИМ НЕСТ (build-и production-и Next.js онро талаб намекунад).
Тасдиқ: `production-smoke.ps1` ҳар чор сарлавҳаро месанҷад — PASS.

## 4. Маҳдудкунии суръат

`apps/common/throttling.py` — throttle-и per-user ва **per-company**.
Хато: `429 rate_limit_exceeded`. Тест: `test_throttling.py`, аз ҷумла он ки
маҳдудияти ширкати A ба ширкати B таъсир намекунад.

## 5. Осебпазирии вобастагиҳо

| Экосистема | Фармон | Натиҷа |
|-----------|--------|--------|
| Python | `pip-audit -r requirements/base.txt` | **No known vulnerabilities found** |
| Node | `npm audit --omit=dev --audit-level=high` | **exit 0** |

Ҳарду дар CI **блоккунанда** мебошанд (пештар аудити backend бо
`|| echo ::warning` хомӯш мешуд).

## 6. Кушодагии Docker

`docker compose -f docker-compose.yml -f docker-compose.prod.yml config`:
танҳо **nginx (8081)** порт мекушояд. Mailpit дар production умуман сар
намешавад (profile-и `dev`). DB/Redis/MinIO дар шабакаи дохилӣ.

## 7. Хатарҳои боқимонда

| Хатар | Дараҷа | Ҳолат |
|-------|--------|-------|
| Cookie-и `SameSite=Lax` (на `Strict`) | Паст | Қасдан: `Strict` ҷараёни бозгашт аз почтаро мешиканад; double-submit қабати дуюм аст |
| `no-new-privileges` ва `cap_drop: [ALL]` дар Compose нестанд | Паст | **Кушода.** Дар `docker-compose.yml` ва `docker-compose.prod.yml` санҷида шуд — ин директивҳо вуҷуд надоранд. Ҳарду тасвир аллакай non-root кор мекунанд ва datastore-ҳо дар шабакаи `internal` мебошанд, бинобар ин таъсир маҳдуд аст |
| Rootfs-и `read_only` бо `tmpfs` | Паст | **Кушода.** Талаби роҳи навишташавандаи Celery beat (`/tmp/celerybeat-schedule`) ва кэши Next.js тафтиши алоҳида мехоҳад |
| Сканкунии тасвир (Trivy) дар CI | Паст | **Кушода.** Ҳоло танҳо вобастагиҳо сканкунӣ мешаванд (`pip-audit`, `npm audit`), на қабатҳои тасвир |
| TLS termination дар edge | Миёна | **Кушода** — вазифаи роҳандозии production; `SECURE_SSL_REDIRECT` дар `production.py` тайёр аст |

**Хатари қабулшудаи `localStorage` дигар вуҷуд надорад** — токен дар cookie-и
HttpOnly аст ва дар `localStorage` танҳо `bh.company` мемонад.

E2E-и амниятӣ дар браузер дигар қисман нест: 28 тести Playwright, аз ҷумла
барқарорсозии сессия аз cookie-и HttpOnly баъди навсозии саҳифа, хуруҷ ва
бастани route-ҳои ҳифзшуда барои меҳмони беном.
