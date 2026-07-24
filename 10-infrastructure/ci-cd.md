# CI/CD — Continuous Integration & Delivery (непрерывная интеграция и доставка)

> Домен: `10-infrastructure` · Ҳолат: MVP baseline · Забон: тоҷикӣ (истилоҳ English, RU дар қавс)
> Ин ҳуҷҷат pipeline-и **CI** (lint → type → test → security-scan → image-scan → build) ва **CD** (staging → prod approval бо **migration gate**) -и BuildHub-ро муайян мекунад.
>
> Пайвандҳо: [configuration](./configuration.md) · [secrets](./secrets.md) · [backup-restore](./backup-restore.md) · [container-architecture](../04-architecture/container-architecture.md) · [modular-monolith](../04-architecture/modular-monolith.md) · [background-jobs](../04-architecture/background-jobs.md) · [multi-tenancy](../04-architecture/multi-tenancy.md) · [threat-model](../08-security/threat-model.md) · [data-protection](../08-security/data-protection.md) · [audit-policy](../08-security/audit-policy.md)
> Root: [README](../README.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) · [GLOSSARY](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

BuildHub як **modular monolith** (Django + DRF + Channels + Celery) ва як **Next.js monorepo** дорад. Ҳар тағйирот пеш аз расидан ба production бояд **автоматӣ** санҷида ва тасдиқ шавад, то:

- **Regression** дар домени пул (payments ledger), booking/stock concurrency ва tenant isolation ба prod нарасад.
- **Migration**-и хатарнок (destructive) бидуни назорат иҷро нашавад — [migration gate](#7-workflow-cd).
- **Secret leak** ва vulnerable dependency/image пеш аз deploy ошкор шавад.
- Deploy **такроршаванда** (reproducible) ва **audit-шаванда** бошад: кӣ, кай, кадом commit-ро ба куҷо баровард.

**Design principle:** pipeline = **дарвоза (gate)**, на танҳо report. Fail = блок; сабзранг (green) = шарти ҳатмии merge/deploy.

## 2. Scope (Доира)

**Дар доира (In scope):**

- CI stages: lint, type-check, unit/integration test, coverage gate, security-scan (SAST + dependency + secret), image-scan, build.
- CD stages: build artifact → deploy staging → smoke/e2e → manual approval → migration gate → deploy prod → post-deploy verify.
- Backend (Python) ва frontend monorepo (pnpm/Turborepo) pipeline-ҳо.
- Migration strategy (expand/contract), rollback, environment promotion.
- Branch strategy, required checks, artifact registry.

**Берун аз доира (Out of scope):**

- Provisioning-и infrastructure худи он (Terraform/IaC) → **Open Question** (§19), ҳанӯз документ нест.
- Runtime monitoring/alerting → `monitoring.md` (ҳанӯз нест, Open Question).
- Secret storage backend → [secrets](./secrets.md).
- Env var феҳрист → [configuration](./configuration.md).

## 3. Actors (Иштирокчиён)

| Actor | Нақш дар pipeline |
|---|---|
| **Developer** | Push commit / PR; pipeline-ро оғоз мекунад; fix кардани failing check. |
| **Reviewer** | Code review + approve PR (шарти ҳатмии merge). |
| **CI runner** (GitHub Actions runner) | Иҷрои job-ҳо дар container изолятшуда. |
| **Release manager / DevOps** | Тасдиқи manual approval барои **prod** deploy; соҳиби migration gate. |
| **CD deployer** (service account) | Push image ба registry, apply migration, deploy ба cluster. |
| **Security (reviewer)** | Баррасии security-scan finding-и critical пеш аз override. |

## 4. Definitions (истилоҳҳо)

- **CI — Continuous Integration:** ҳар commit автоматӣ build + test мешавад.
- **CD — Continuous Delivery:** artifact-и тайёр то prod, вале prod deploy **бо тасдиқи дастӣ** (manual approval), на пурра автоматӣ (Continuous **Deployment** не).
- **Stage / Job / Step:** stage = марҳилаи мантиқӣ; дар GitHub Actions = `job`; дар дохили job = `step`.
- **Required check:** статуси сабз шарти ҳатмии merge (branch protection).
- **Environment:** GitHub Actions `environment` (`staging`, `production`) — бо protection rule (approver, wait timer).
- **Migration gate:** дарвозае, ки миграцияи DB-ро назорат мекунад: dry-run/plan → тасдиқ → apply, пеш аз code deploy.
- **Expand/Contract (parallel change):** алгоритми миграцияи бехатар: аввал схема-ро васеъ (backward-compatible), баъд code, баъд танг кардан.
- **SAST:** Static Application Security Testing (таҳлили статикии код).
- **SCA / dependency scan:** Software Composition Analysis — санҷиши CVE дар dependency.
- **Image scan:** санҷиши CVE дар OS layer + package-ҳои Docker image.
- **Smoke test:** санҷиши сабуки «система зинда аст» баъди deploy.

## 5. Business rules / Pipeline rules (Қоидаҳо)

- **R1** — Ягон код бе pipeline-и сабз (green) ба `main` merge намешавад. Branch protection ҳатмист.
- **R2** — Ягон deploy ба **prod** бе (a) сабзи CI, (b) муваффақи staging deploy + smoke, (c) **manual approval**-и Release manager рух намедиҳад.
- **R3** — Ягон миграцияи **destructive** (DROP/ALTER-и data-loss) автоматӣ ба prod нарасад — migration gate + human review (§7).
- **R4** — Secret ҳеҷ гоҳ дар log-и pipeline чоп нашавад; scan-и secret fail = блоки ҳатмӣ ([secrets](./secrets.md)).
- **R5** — Security finding-и severity **critical** = блок; **high** = блок бо имкони override-и сабтшуда (documented waiver) аз ҷониби security reviewer.
- **R6** — Image танҳо аз **pinned base** (digest) build мешавад; `latest` tag манъ.
- **R7** — Artifact **immutable**: як image-и build-шуда бо ҳамон digest аз staging то prod меравад (rebuild барои prod манъ — «build once, promote»).
- **R8** — Ҳар deploy бо **тег/commit SHA** ва actor дар audit сабт мешавад → [audit-policy](../08-security/audit-policy.md).
- **R9** — Migration ва code deploy **judo (decoupled)**: expand → deploy → contract; ҳеҷ гоҳ code-и нав ба схемаи кӯҳна такя накунад ва баръакс (§7).

## 6. Workflow — CI (pipeline барои PR/commit)

Оғоз: `on: pull_request` ба `main`/`develop` ва `on: push` ба feature branch.

```
                ┌──────────── CI (parallel где возможно) ────────────┐
 commit/PR ───► │ 1 lint → 2 type → 3 test → 4 sec-scan → 5 img-scan │ ─► 6 build artifact
                └────────────────────────────────────────────────────┘
                     ↑ ҳар яке fail = блоки merge (required check)
```

### 6.1 Stage matrix

| # | Stage | Backend (Python) | Frontend (monorepo) | Fail = блок? |
|---|---|---|---|---|
| 1 | **Lint** | `ruff` (lint+format check), `black --check`, `isort --check` | `eslint`, `prettier --check` | Ҳа |
| 2 | **Type** | `mypy` (strict дар domain apps) | `tsc --noEmit` (TS) | Ҳа |
| 3 | **Test** | `pytest` — unit + integration (Postgres+Redis service container) | `vitest`/`jest` unit + component | Ҳа |
| 3b | **Coverage gate** | `pytest --cov`, min threshold | coverage min threshold | Ҳа (§ threshold) |
| 4 | **Security-scan** | `bandit` (SAST), `pip-audit`/`safety` (SCA), `gitleaks` (secret) | `eslint-plugin-security`, `pnpm audit`, `gitleaks` | critical=Ҳа |
| 5 | **Image-scan** | `trivy image` (OS+lib CVE), `trivy config` (Dockerfile misconfig) | ҳамон (агар image-и алоҳида) | critical=Ҳа |
| 6 | **Build** | Docker image (multi-stage), push ба registry (танҳо дар merge/tag) | `turbo build` per app, Docker image | Ҳа |

> **Assumption:** CI/CD платформа = **GitHub Actions** (workflow дар `.github/workflows/`). Агар GitLab CI ё дигар интихоб шавад — mapping-и stage айнан ҳамин мемонад, танҳо синтаксис фарқ мекунад → Open Question §19.

### 6.2 Тафсилот

- **Lint/type** — тез, аввал иҷро; feedback-и зуд. Cache: `~/.cache/pip`, `pnpm store`, `mypy` cache.
- **Test** — service container: `postgres:16`, `redis:7`. Тест бо **tenant isolation assertion** (cross-tenant query = fail) ва **money = Decimal** guard (float дар path-и пул = fail) → [invariants](../05-data/invariants.md).
  - Test tier: `unit` (тез, ҳамеша) + `integration` (DB/Redis) + `contract` (drf-spectacular schema snapshot). E2E → дар staging (§7.3).
- **Security-scan** — се қабат:
  1. **SAST** — `bandit` (Python), `eslint-plugin-security` (JS).
  2. **SCA** — `pip-audit` + `pnpm audit` (CVE дар dependency).
  3. **Secret scan** — `gitleaks` дар diff (пешгирии commit-и token/key) → [secrets](./secrets.md).
- **Image-scan** — `trivy` баъди build (пеш аз push): OS package + app dependency CVE + Dockerfile misconfig (root user, ADD аз URL). Base image бо **digest pin**.
- **Build** — multi-stage Docker (builder → slim runtime), non-root user, `HEALTHCHECK`. Tag = commit SHA + semver (дар release). Push танҳо баъди сабзи ҳама.

### 6.3 Coverage threshold (Assumption)

- Backend domain apps (payments, bookings, contracts): **≥ 85%** line + branch дар модули пул/stock.
- Умумӣ backend: **≥ 70%**. Frontend: **≥ 60%**.
- Threshold-и дақиқ → **Open Question** (§19); дар boot паст, тадриҷан баланд («ratchet»).

## 7. Workflow — CD (staging → prod + migration gate)

```
 merge to main
      │
      ▼
 [build once] ─► image@digest ─► registry
      │
      ▼
 deploy STAGING ──► migrate (auto, expand) ──► smoke + e2e
      │                                            │ pass
      │                                            ▼
      │                                   ┌── manual APPROVAL (prod env) ──┐
      │                                   │  Release manager + reason      │
      │                                   └────────────┬───────────────────┘
      ▼                                                ▼
 (rollback if fail) ◄──── post-verify ◄── deploy PROD ◄── MIGRATION GATE
```

### 7.1 Промоушн — «build once, promote many»

Як image-и `@digest` аз staging то prod меравад (R7). Prod-ро аз нав build **накун** — фарқи binary хатари regression.

### 7.2 Staging deploy

- Триггер: merge ба `main` → автоматӣ.
- Environment `staging` (GitHub Actions environment, бе approver).
- Config аз staging secret/env → [configuration](./configuration.md), [secrets](./secrets.md).
- **Migration дар staging автоматӣ** иҷро (safe, чун данные тестӣ). Ин худ санҷиши миграцияро таъмин мекунад.

### 7.3 Smoke + e2e (шарти approval)

- **Smoke:** `/healthz`, `/readyz`, auth login (staff + customer OTP mock), як read endpoint per critical domain.
- **E2E (Playwright):** critical path — login → project → unit → booking → contract → payment. Fail = блоки промоушн.

### 7.4 Manual approval (prod)

- GitHub Actions `environment: production` бо **required reviewers** (Release manager). Optional **wait timer** (масалан 5 дақ) барои «cancel window».
- Approver **reason** менависад → сабт дар deployment audit (R8).
- **Assumption:** ду approver барои prod дар оянда (dual control) — MVP = як approver кофӣ. Open Question §19.

### 7.5 Migration gate (муҳимтарин дарвоза)

Пеш аз apply-и prod migration:

1. **Plan/diff** — `python manage.py makemigrations --check --dry-run` (агар migration-и forgotten бошад — fail) + `sqlmigrate` барои намоиши SQL.
2. **Destructive detector** — скрипт SQL-ро месканад; агар `DROP TABLE|DROP COLUMN|ALTER ... TYPE|NOT NULL бе default` → **байрақи «destructive»** → human review ҳатмӣ (R3).
3. **Backward-compat check** — code-и нав бояд бо схемаи **кӯҳна** ҳам кор кунад (expand phase), то rolling deploy бе downtime.
4. **Apply** — `python manage.py migrate --noinput` дар step-и алоҳида, **пеш аз** роутинг ба instance-и нав.
5. **Lock/timeout guard** — `statement_timeout` + `lock_timeout` барои пешгирии қулфи дарози table дар prod.

#### Expand / Contract (parallel change)

| Phase | Амал | Мисол |
|---|---|---|
| **Expand** | Илова: column nullable, table нав, index `CONCURRENTLY` | column `unit.new_price` илова |
| **Deploy** | Code-и нав ҳам кӯҳна ҳам навро дастгирӣ | dual-write / dual-read |
| **Backfill** | Data migration дар background (Celery, batched) | пур кардани `new_price` |
| **Contract** | Ҳазфи кӯҳна баъди тасдиқ | `DROP COLUMN old_price` (релизи ҷудо) |

> Index дар prod ҳамеша `CREATE INDEX CONCURRENTLY` (бе қулфи навиштан) → [indexing-strategy](../05-data/indexing-strategy.md).

### 7.6 Prod deploy + post-verify

- Deploy strategy: **rolling** (пешфарз) ё **blue-green** барои релизи калон → **Open Question** §19.
- Post-verify: smoke дар prod (read-only + synthetic), санҷиши error rate/latency (баъди `monitoring.md`).
- **Auto-rollback trigger:** агар post-verify fail ё error-spike → rollback ба image-и қаблӣ. **Диққат:** rollback-и **code** осон, вале rollback-и **migration** хатарнок — барои ҳамин expand/contract (миграцияи expand backward-compatible аст, rollback-и code бехатар мемонад).

## 8. Branch & release strategy (Permissions дар repo)

| Роҳ | Триггер | Ҳадаф |
|---|---|---|
| Feature branch | push | CI (lint/type/test/scan) |
| PR → `main` | pull_request | CI пурра + review (required check + approve) |
| merge → `main` | push | build once → deploy staging (auto) |
| Tag `v*` / `Run workflow` | manual dispatch | promote ба prod (бо approval) |

- **Branch protection (main):** required checks (ҳама stage), ≥1 approve, linear history, бе force-push, сигнатураи commit (Assumption: signed commit тавсия, MVP optional).
- **Permission:** deploy-и prod-ро танҳо GitHub environment reviewer иҷозат медиҳад → mapping ба role → [permissions-matrix](../02-product/permissions-matrix.md) (infra-level, на domain-level).

## 9. API / Interfaces (нуқтаҳои интеграция)

Pipeline endpoint/health, ки CD истифода мебарад:

- `GET /healthz` — liveness (процесс зинда).
- `GET /readyz` — readiness (DB + Redis + migration applied). CD пеш аз роутинг тафтиш мекунад.
- `GET /api/v1/meta/version` — commit SHA + build time (санҷиши промоушни дуруст).
- Schema drift check: `drf-spectacular` schema snapshot дар CI (breaking API change = огоҳӣ) → [api-principles](../06-api/api-principles.md).

## 10. Events (рӯйдодҳо)

Pipeline event-ҳо (барои audit/notification):

- `deploy.staging.succeeded` / `deploy.staging.failed`
- `deploy.prod.approved` (actor, reason) / `deploy.prod.succeeded` / `deploy.prod.rolled_back`
- `migration.gate.flagged_destructive` → notification ба DevOps/Security → [notification-matrix](../02-product/notification-matrix.md)
- `security.scan.critical_found`

Ин event-ҳо ба chat (Telegram/Slack) push мешаванд (**Assumption:** Telegram, чун SMS/Telegram аллакай дар stack).

## 11. Validation (санҷишҳои дарвоза)

- **Pre-merge:** ҳама CI stage сабз + review approve.
- **Pre-deploy prod:** staging сабз + smoke/e2e сабз + approval + migration gate pass.
- **Config validation:** app дар boot env-ро validate мекунад (fail-fast) → [configuration §validation](./configuration.md).
- **Migration `--check`:** forgotten migration = fail.
- **Schema snapshot:** breaking API diff = review-и махсус.

## 12. Edge cases (ҳолатҳои канорӣ)

| Ҳолат | Рафтор |
|---|---|
| Migration дар staging пас, дар prod меафтад (data-dependent) | Migration gate + prod dry-run бо copy-и recent → Open Question (masked prod snapshot). |
| Flaky test | Retry-и маҳдуд (1x) + quarantine-и test; flaky-ро fix кардан ҳатмӣ, на ignore доимӣ. |
| Long migration (backfill калон) | Аз deploy ҷудо → Celery batched job (background), деплой блок намешавад → [background-jobs](../04-architecture/background-jobs.md). |
| Registry/CDN outage | Deploy retry; агар нашуд — блок, rollback нест (deploy нашудааст). |
| Concurrent deploy (ду merge) | Concurrency group дар workflow (`concurrency: prod-deploy`) — сериякунонӣ. |
| Hotfix фаврӣ | Hotfix branch → CI кӯтоҳ (танҳо lint/test/scan) → expedited approval, вале migration gate ҳамеша фаъол. |
| Secret rotation дар вақти deploy | Deploy config-ро аз secret manager дар runtime мехонад, на build-time → [secrets](./secrets.md). |

## 13. Failure scenarios (сенарияҳои нокомӣ)

- **CI сабз, prod меафтад:** сабаб одатан env/config drift ё migration data-dependent → post-verify + auto-rollback; expand/contract rollback-и code-ро бехатар мекунад.
- **Rollback-и migration ғайриимкон (destructive аллакай apply):** барои ҳамин R3 — destructive ҳеҷ гоҳ бе review; barқарорсозӣ аз [backup-restore](./backup-restore.md) (PITR) — RTO/RPO-и он ҷо.
- **Bad image ба prod:** промоушни digest-и нодуруст → санҷиши `meta/version` дар post-verify.
- **Poisoned dependency (supply chain):** SCA + lockfile pinning + `--frozen-lockfile`; base image digest pin → [threat-model](../08-security/threat-model.md).
- **Runner compromise:** OIDC short-lived credential (на long-lived key дар secret) барои cloud/registry auth → [secrets](./secrets.md).

## 14. Security (бехатарии pipeline)

- **Least privilege runner:** deploy service account танҳо scope-и лозимӣ; **OIDC federation** ба cloud/registry (short-lived token), long-lived key манъ → [secrets](./secrets.md).
- **Secret дар CI:** аз GitHub Actions **secrets/environment secrets** ё secret manager; ҳеҷ гоҳ дар YAML/log. `gitleaks` + masked log (R4).
- **Third-party action pinning:** action-ҳо бо **commit SHA** pin (на `@v4` tag) — пешгирии supply-chain hijack.
- **Least-privilege `GITHUB_TOKEN`:** `permissions:` минималӣ per workflow.
- **Fork PR:** secret ба fork PR намерасад; deploy job танҳо аз trusted branch.
- **Artifact provenance (Assumption/оянда):** SBOM (`trivy`/`syft`) + image signing (`cosign`) → Open Question §19.
- **Audit:** ҳар approval/deploy сабт → [audit-policy](../08-security/audit-policy.md).

## 15. Audit (сабт)

Ҳар deploy як сабти ивазнашаванда (append-only) месозад: `actor`, `action=deploy.prod`, `commit_sha`, `image_digest`, `environment`, `approved_by`, `reason`, `migration_ids`, `result`, `ts`. Ин ба audit_log ё deployment history меравад → [audit-policy](../08-security/audit-policy.md). Rationale: пас аз incident бояд дақиқ донем «кӣ чиро кай баровард».

## 16. Performance (самаранокии pipeline)

- **Кэш:** dependency cache (pip, pnpm store), Docker layer cache (buildx `--cache-from`/`--cache-to`), turbo remote cache.
- **Параллелизм:** lint/type/test-и backend ва frontend паралел; matrix per app.
- **Ҳадаф (Assumption):** CI feedback < **10 дақ** барои PR; deploy ба staging < **15 дақ**.
- **Selective build:** turbo/nx танҳо app-и тағйирёфтаро build/test мекунад (monorepo affected-graph).
- **Trade-off:** coverage/e2e вақт мегиранд — e2e-и вазнин дар staging (баъди merge), на дар ҳар PR, то PR-loop тез монад.

## 17. Testing (тести худи pipeline)

- **Pipeline dry-run:** workflow-ро дар feature branch санҷед пеш аз ба main.
- **Migration gate тест:** migration-и намунавии destructive бинависед ва тасдиқ кунед, ки detector онро флаг мекунад.
- **Rollback drill:** мунтазам rollback-и prod-ро дар staging машқ кунед (монанди restore drill дар [backup-restore](./backup-restore.md)).
- **Restore + redeploy drill:** барқарорсозии backup + deploy аз сифр.

## 18. Risks & Decisions (хатарҳо ва қарорҳо)

| Қарор | Rationale | Trade-off | Risk | Alternative |
|---|---|---|---|---|
| **GitHub Actions** (Assumption) | Наздик ба repo, environment/approval built-in, marketplace | Vendor lock, minute cost, runner security | Supply-chain дар action | GitLab CI, Jenkins, Buildkite |
| **Build once, promote** (R7) | Айнан ҳамон binary дар prod, регрессия кам | Config бояд runtime бошад, на build-time | Config drift байни env | Rebuild per env (регрессия хатар) |
| **Continuous Delivery + manual prod approval** (не auto-deploy) | Домени пул/ҳуқуқӣ, назорати инсонӣ лозим | Тезии камтар | Bottleneck дар approver | Full CD (auto prod) — барои MVP хатарнок |
| **Migration gate + expand/contract** | Zero-downtime, rollback-и бехатари code | Мураккабии релизи 2-фаза | Фаромӯшии contract phase | Deploy бо downtime window (соддатар, вале downtime) |
| **Trivy + bandit + gitleaks + pip/pnpm audit** | Пӯшиши SAST+SCA+secret+image, open-source | False positive, тунинг лозим | Alert fatigue | Snyk/commercial (нарх), semgrep |
| **critical=блок, high=waiver** | Тавозуни бехатарӣ ва суръат | High-и воқеӣ метавонад ба таъхир афтад | Waiver сӯистифода | Ҳама severity блок (аз ҳад қатъӣ) |

## 19. Open questions (саволҳои кушода)

- IaC/provisioning (Terraform?) — куҷо документ ва чӣ гуна ба CD пайваст? → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)
- Deploy strategy ниҳоӣ: rolling vs blue-green vs canary?
- Dual approver (dual control) барои prod — кай ҷорӣ шавад?
- Masked/anonymized prod snapshot барои санҷиши migration data-dependent?
- SBOM + image signing (cosign) — MVP ё оянда?
- Coverage threshold-и ниҳоии дақиқ per domain?
- Runner: GitHub-hosted vs self-hosted (барои дастрасӣ ба private network/DB)?
- Платформа ниҳоӣ GitHub Actions аст? (тасдиқ) → [ASSUMPTIONS](../ASSUMPTIONS.md)

## 20. Acceptance criteria (меъёрҳои қабул)

- [ ] Ҳар PR ба `main` шаш stage-и CI-ро (lint, type, test+coverage, security-scan, image-scan, build) мегузаронад; fail = блоки merge.
- [ ] Merge ба `main` автоматӣ ба staging deploy + migrate + smoke мекунад.
- [ ] Prod deploy танҳо баъди manual approval бо reason иҷро мешавад ва сабт мегардад.
- [ ] Migration gate destructive-ро флаг ва блок мекунад; expand/contract ҳуҷҷатнок ва дар CI санҷида.
- [ ] Secret scan (gitleaks) фаъол; ягон secret дар log/repo нест.
- [ ] Image аз base-и digest-pinned build ва бо trivy санҷида мешавад; critical CVE = блок.
- [ ] «Build once, promote» риоя: ҳамон `image@digest` аз staging то prod.
- [ ] Ҳар deploy ба audit_log/deployment history бо actor+commit+digest+result меафтад.
- [ ] Rollback drill дар staging ҳадди ақал як бор муваффақ гузашт.
- [ ] Third-party action-ҳо бо SHA pin; `GITHUB_TOKEN` least-privilege.

---

> Марбут: [configuration](./configuration.md) · [secrets](./secrets.md) · [backup-restore](./backup-restore.md) · [container-architecture](../04-architecture/container-architecture.md) · [indexing-strategy](../05-data/indexing-strategy.md) · [threat-model](../08-security/threat-model.md)
