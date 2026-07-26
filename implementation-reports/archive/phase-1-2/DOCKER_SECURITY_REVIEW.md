# DOCKER SECURITY REVIEW

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

> Санаи: 2026-07-25. Баррасии амнияти Docker/Compose пас аз ислоҳ. Ҳолат: **OK** / **Warn** / **Deferred**.

## 1. Ҷадвали контролҳо
| # | Контрол | Ҳолат | Тафсил / далел |
|---|---|---|---|
| 1 | Секрет дар image bake намешавад | **OK** | `.env` дар ҳар `.dockerignore`; `.env.example` танҳо placeholder; секрет тавассути `env_file`/env |
| 2 | Non-root runtime (backend) | **OK** | `appuser` (uid 10001); venv/app owned by appuser |
| 3 | Non-root runtime (frontend) | **OK** | `nextjs` user дар runner stage |
| 4 | Runtime бе compiler/build tools | **OK** | Backend multi-stage; runtime = python-slim + venv (ҳамаи wheel binary); frontend standalone |
| 5 | Datastore host-ба expose нашуда | **OK** | Postgres/Redis — бе host port; танҳо `internal` network |
| 6 | Порт-ҳо `127.0.0.1`-only | **OK** | Ҳама published `127.0.0.1:*`; ҳеҷ `0.0.0.0` (тасдиқшуда) |
| 7 | Network isolation | **OK** | `buildhub_internal internal=true` (бе internet/host) барои DB/Redis/MinIO-init; `public` барои app |
| 8 | Порт-ҳои configurable (multi-project) | **OK** | `BUILDHUB_*_PORT` (default 8001/3001/8081/9002/9003/8026/1026) |
| 9 | Ҳеҷ `container_name` собит | **OK** | Compose auto-prefix (`buildhub-…-1`) → бе conflict |
| 10 | Ҳеҷ `privileged`/Docker socket mount | **OK** | Ҳеҷ кадоме истифода нашуд |
| 11 | MinIO bucket private | **OK** | `mc anonymous set none` (minio-init) |
| 12 | dev/prod ҷудо | **OK** | base=dev(HTTP); `docker-compose.prod.yml` = production settings + secure cookies/HSTS + no host DB/MinIO/mailpit |
| 13 | Production secret fail-fast | **OK** | `production.py` dev/missing secret ва `OTP_EXPOSE_CODE=true`-ро рад мекунад |
| 14 | nginx security headers | **OK** | `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` |
| 15 | Raw token log нашавад | **OK** | Smoke script-ҳо token print намекунанд; app masking (Phase 1) |
| 16 | Prod npm Critical/High | **Warn** | Next DoS ислоҳ шуд (14.2.35); **1 high postcss (build-time only)** боқӣ — Next 16 breaking; CI `npm audit --omit=dev --audit-level=high` blocking |
| 17 | Dependency audit шаффоф (CI) | **OK** | CI: prod audit blocking (high); full audit + pip-audit advisory warning (не `|| true`-и пинҳонкунанда) |
| 18 | Volume-ҳо нигоҳ дошта шуданд | **OK** | Ҳеҷ `down -v` рӯи стеки асосӣ; танҳо стеки test-и tmpfs |
| 19 | `no-new-privileges` / cap drop | **Deferred** | Барои dev илова нашуд (мутобиқати MinIO/nginx санҷида шавад); prod hardening-и оянда |
| 20 | `read_only` rootfs | **Deferred** | Django collectstatic/tmp ва celery-beat schedule навиштан мехоҳанд; prod-да бо tmpfs |

## 2. Хатарҳои боқимонда
- **postcss high (build-time)** дар Next 14 — runtime-и standalone онро иҷро намекунад; ислоҳи пурра Next 16-и breaking мехоҳад → **deferred + documented**.
- **`no-new-privileges`/cap-drop/read-only** дар dev татбиқ нашуд (то functionality нашиканад) — тавсия барои prod overlay.
- **TLS/HSTS** дар dev nginx нест (HTTP); prod-да edge/TLS termination лозим (production.py HSTS/secure cookies-ро талаб мекунад).
- **Presigned MinIO URL** endpoint дохилӣ — browser download public endpoint мехоҳад (Phase 2).

## 3. Тавсияҳо барои production overlay (оянда)
1. `security_opt: ["no-new-privileges:true"]` + `cap_drop: [ALL]` рӯи ҳар сервис (санҷиш).
2. `read_only: true` + `tmpfs: [/tmp]` барои backend/nginx.
3. TLS termination (Cloudflare/edge) + `SECURE_SSL_REDIRECT` (аллакай дар production.py).
4. Secret manager (Docker/K8s secrets) ба ҷои `.env`.
5. Next.js 16 upgrade барои postcss (баъди тести breaking changes).
6. Image scanning (Trivy) дар CI.

## Хулоса
Барои dev-и Phase 1 ҳолати амният **қавӣ** аст: non-root, network isolation, secret-и bake-нашуда, порт-ҳои маҳдуд, private bucket, dev/prod ҷудо. Хатарҳои боқимонда documented ва асосан ба prod-hardening ва Next-и breaking upgrade вобастаанд. Ҳеҷ чиз бедалел "production-ready" эълон намешавад.
