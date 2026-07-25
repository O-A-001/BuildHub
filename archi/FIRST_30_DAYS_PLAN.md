# BuildHub — FIRST 30 DAYS PLAN (Нақшаи 30 рӯзи аввали implementation)

> Нақшаи ҳафта ба ҳафтаи оғози development-и **Phase 1 (Foundation) → оғози Phase 2 (Properties)**. Ин ҳуҷҷат **код намедиҳад** — танҳо scope, deliverable ва Definition of Done-и ҳар ҳафта. Пайванд: [IMPLEMENTATION_START_CHECKLIST.md](IMPLEMENTATION_START_CHECKLIST.md), [12-roadmap/phase-1-foundation.md](12-roadmap/phase-1-foundation.md), [12-roadmap/phase-2-properties.md](12-roadmap/phase-2-properties.md).

## Фарзияҳо оид ба тим ва давра
- Тими хурд (2–4 backend, 1–2 frontend) — **Assumption**, ба [ASSUMPTIONS.md](ASSUMPTIONS.md) илова шавад агар фарқ кунад.
- Спринт = 1 ҳафта. Ҳар ҳафта demo + retro.
- Ҳадаф: дар охири 30 рӯз **таҳкурсии multi-tenant + auth + permission + audit** кор кунад ва аввалин домени бизнес (Properties) оғоз шавад.

---

## Ҳафтаи 1 — Repo, skeleton, tenant core

**Мақсад:** таҳкурсии техникӣ ва изоляцияи tenant.

**Корҳо:**
- Repo + monorepo + CI-и ибтидоӣ (lint/test) + docker-compose (postgres/redis/minio) → [10-infrastructure/docker-architecture.md](10-infrastructure/docker-architecture.md)
- Django project + app skeleton (`common`, `companies`, `accounts`, `memberships`, `permissions`, `audit`) бо dependency rule → [04-architecture/modular-monolith.md](04-architecture/modular-monolith.md)
- `Company`/`Branch` + **tenant middleware + `TenantScopedManager`** + base model (`company_id`, timestamps, `row_version`, soft-delete) → [04-architecture/data-isolation.md](04-architecture/data-isolation.md)
- Append-only `audit_log` + `record_audit()` helper → [14-decisions/ADR-010-audit-log.md](14-decisions/ADR-010-audit-log.md)

**Deliverables:** repo кор мекунад; `migrate` мегузарад; Company сохта мешавад; ҳар query tenant-scoped.

**DoD:** ✅ тести isolation мегузарад (A нмебинад B); ✅ audit барои create/update сабт мешавад; ✅ CI сабз.

---

## Ҳафтаи 2 — Auth, RBAC, API foundation

**Мақсад:** ворид шудан ва иҷозат.

**Корҳо:**
- `User` + `Membership` + JWT access/refresh + rotation → [06-api/authentication.md](06-api/authentication.md)
- Staff login (password + optional TOTP); заминаи Customer OTP (implementation-и SMS пас аз Q-003)
- RBAC + scope (company/branch/project/own); permission `domain.action`; DRF permission classes → [06-api/authorization.md](06-api/authorization.md), [02-product/permissions-matrix.md](02-product/permissions-matrix.md)
- API envelope: versioned `/api/v1/`, unified error, pagination, `Idempotency-Key`, drf-spectacular → [06-api/errors.md](06-api/errors.md), [06-api/idempotency.md](06-api/idempotency.md)
- Celery + Beat бо tenant context; аввалин task намунавӣ

**Deliverables:** login/refresh; permission enforcement; OpenAPI schema; худкори swagger.

**DoD:** ✅ тести permission (роли иҷозатнадошта 403); ✅ IDOR тест (object-и tenant-и дигар 404); ✅ idempotency-и POST-и такрорӣ; ✅ error envelope ягона.

---

## Ҳафтаи 3 — Frontend foundation + Properties (оғоз)

**Мақсад:** каркаси frontend + аввалин домени бизнес.

**Корҳо:**
- Frontend: `packages/` (types, api-client, auth, permissions, i18n, ui) + `apps/web-dashboard` scaffold + login + protected route + permission gating + i18n (tg/ru) → [09-frontend/app-structure.md](09-frontend/app-structure.md), [09-frontend/permissions-ui.md](09-frontend/permissions-ui.md)
- Backend: домени `properties` — `Project → Building → Block → Entrance → Floor → Unit` + Unit fields/status enum + pricing → [03-domains/properties.md](03-domains/properties.md)
- Unit state machine + invariants (single active booking-ро ҳоло constraint гузор) → [05-data/status-transitions.md](05-data/status-transitions.md), [05-data/invariants.md](05-data/invariants.md)

**Deliverables:** dashboard login кор мекунад; Project/Building/Unit CRUD (API + экрани оддӣ); нарх бо permission + audit.

**DoD:** ✅ Unit CRUD tenant-scoped + audited; ✅ тағйири нарх танҳо бо `unit.change_price` + audit; ✅ frontend permission gating (server authoritative).

---

## Ҳафтаи 4 — Chessboard + Excel import + мустаҳкамкорӣ

**Мақсад:** аввалин арзиши намоён (шахматка) + воридоти маълумот.

**Корҳо:**
- Chessboard API (filter аз рӯи project/building/block/floor/status) + caching → [09-frontend/chessboard-ui.md](09-frontend/chessboard-ui.md), [04-architecture/caching.md](04-architecture/caching.md)
- Chessboard UI (grid, рангҳо, virtualization барои бинои калон)
- Excel import-и Unit (upload→parse→validate→preview→confirm→report) ҳамчун Celery task → [03-domains/imports-exports.md](03-domains/imports-exports.md)
- Backup/restore drill-и dev; link-checker дар CI; санҷиши performance-и chessboard бо ~2000 Unit

**Deliverables:** шахматкаи кориро бо маълумоти воридшуда; гузориши хатогиҳои import.

**DoD:** ✅ import-и idempotent бо хатогиҳои per-row; ✅ chessboard бо 2000 Unit равон (performance target — Assumption); ✅ restore drill муваффақ; ✅ link-checker дар CI сабз.

---

## Натиҷаи 30 рӯз (Definition of Done-и умумӣ)
- ✅ Multi-tenant foundation бо изоляцияи тестшуда (CRITICAL control кор мекунад)
- ✅ Auth (JWT) + RBAC + audit + error/idempotency сохта шуд
- ✅ Домени Properties + Chessboard + Excel import (аввалин арзиши намоён)
- ✅ Frontend dashboard бо login/permission/i18n
- ✅ CI/CD, docker-compose, тестҳои калидӣ (isolation/permission/idempotency/state)

## Берун аз доираи 30 рӯз (баъдӣ)
CRM (Phase 3) → Booking & Approvals (Phase 4) → Contracts & Payments (Phase 5). Тартиби пурра → [12-roadmap/master-roadmap.md](12-roadmap/master-roadmap.md).

## Хатарҳое, ки метавонанд суръатро паст кунанд
- Q-003 (SMS gateway) ҳал нашавад → Customer OTP ба таъхир меафтад (fallback email/Telegram).
- Q-011/Q-012 (модели нарх/discount) норавшан → Properties/pricing бознигарӣ.
- Мураккабии tenant isolation дар аввал кам баҳо дода шавад → ин **аввалин** ва муҳимтарин кор бошад, на баъдӣ.
