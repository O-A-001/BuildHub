# Phase 1 + 2 — Security Review

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

Scope: the whole application as it stands on `feat/phase-2-property-inventory`
after the final audit. Every line below is backed by code, a test, or a command
output — no claim is carried over from an earlier report.

## Executive summary

| Area | Verdict |
|------|---------|
| Tenant isolation | PASS (4 escalation/leak paths found and fixed; regression-tested) |
| Authentication | PASS with one accepted risk (token storage, below) |
| Authorization (RBAC) | PASS (3 escalation paths fixed; authz coverage 88%) |
| File upload / storage | PASS |
| Import (CSV/XLSX) | PASS (formula injection neutralized, bounds enforced) |
| Realtime (WebSocket) | PASS (auth + tenant isolation now e2e-tested) |
| Dependencies | PASS (0 known runtime CVEs, both ecosystems gated in CI) |
| Docker exposure | PASS (production publishes only nginx) |
| Secrets management | PASS (production fails fast on placeholders) |

## Privilege escalation (all fixed)

Three independent paths to full owner were found; two were reproduced against
the live API by the audit agents.

1. **`role.assign` → self-elevation.** A `director` could grant themselves the
   global system `owner` role (`can_assign_role` checked only the permission and
   the company). Fixed: owner role requires an actual owner; a non-owner may not
   grant permissions they lack; self-granting refused.
   Tests: `test_privilege_escalation.py`, `test_authz_unit.py`.
2. **`membership.invite` → owner via `intended_roles`.** `accept_invitation`
   assigned invitation roles with no authz check whatsoever. Fixed at both
   creation and acceptance; the baseline `employee` role remains grantable so the
   normal invite flow is unaffected.
3. **Custom role named `owner`.** authz short-circuited on the role *code*
   without checking `is_system`. Fixed; template codes are also reserved at role
   creation.

## Tenant isolation

- Every request-facing queryset is company-scoped (`TenantScopedViewSetMixin` or
  an explicit `for_company`); cross-tenant lookups return 404, cross-tenant FK
  ids fail validation with 400.
- Two unscoped write FKs were found and fixed: `ImportJob.project` (a
  cross-tenant project id was actually persisted) and
  `ConstructionStage.responsible_user` (any platform user, also a user-existence
  oracle).
- WebSocket groups are per-company; a company-A broadcast is now proven not to
  reach a company-B socket (`test_websocket_e2e.py`).

## Authentication

- Argon2 first in `PASSWORD_HASHERS`; JWT with rotation + blacklist;
  session-bound access tokens; OTP/TOTP with encrypted seeds.
- WebSocket handshake goes through `JWTAuthMiddleware`; no token, a garbage
  token, a non-member and a suspended member are all refused (tested).
- **Accepted risk — tokens in `localStorage`.** The dashboard stores the access
  and refresh tokens in `localStorage`, which is exfiltratable by any XSS.
  Migrating to HttpOnly/Secure/SameSite cookies is a breaking change spanning
  the auth backend, the API client, CORS and CSRF, and is outside this audit's
  scope. Compensating controls in place today: short access lifetime, refresh
  rotation with blacklisting on reuse, no `dangerouslySetInnerHTML` anywhere in
  the app, no third-party scripts, and single-flight refresh so a leaked-then-
  rotated token fails closed. **Recommended for Phase 3**, tracked here as the
  single known auth weakness.

## Input handling

- **CSV/Excel formula injection**: text cells beginning with `= + - @` are
  prefixed with `'` (`sanitize_cell`), verified end-to-end
  (`test_unit_import.py::test_formula_injection_sanitized`). Numeric columns are
  parsed, so a formula there simply fails validation.
- XLSX parsed with `read_only=True, data_only=True` (no macro execution); row
  count bounded by `INVENTORY_BULK_LIMIT`, upload capped at 5 MB, extension and
  content-type checked.
- Bulk operations validate and coerce every value **before** any DB work
  (previously garbage money produced a 500 at commit while preview said valid).
- Money is `Decimal` end-to-end; no float arithmetic on money anywhere.

## Dependencies

| Ecosystem | Command | Result |
|-----------|---------|--------|
| Python (runtime) | `pip-audit -r requirements/base.txt` | **No known vulnerabilities found** (was 12 advisories: Django, simplejwt, daphne — all upgraded) |
| Node (production) | `npm audit --omit=dev --audit-level=high` | **exit 0** (Next.js on the patched 15.5.21 line, sharp pinned ≥ 0.35.0) |

Both are now **blocking** CI gates; previously the backend audit could not fail
the build.

## Infrastructure

- Production compose publishes **only nginx**; MinIO, Mailpit, backend and the
  dashboard are internal (the previous `ports: []` override was a silent no-op).
- MinIO bucket is private (`mc anonymous set none`), verified on init; presigned
  URLs are signed for the browser-reachable endpoint
  (`S3_PUBLIC_ENDPOINT_URL`) while server-side calls use the internal one.
- `production.py` refuses to boot on an empty, short, or placeholder
  `DJANGO_SECRET_KEY` / `JWT_SIGNING_KEY` / `TOTP_ENCRYPTION_KEY`, and on
  `OTP_EXPOSE_CODE`. Verified both directions.
- Containers run non-root; DB/Redis are not published to the host in any profile.

## Residual risks

| Risk | Severity | Status |
|------|----------|--------|
| Tokens in `localStorage` (XSS) | Medium | Accepted for Phase 1–2, recommended for Phase 3 (cookie-based auth) |
| No global rate limit on inventory write endpoints | Low | Auth and invitation endpoints are throttled; inventory writes are permission-gated and bounded by `INVENTORY_BULK_LIMIT` |
| Audit log retention/rotation not implemented | Low | Append-only storage exists; retention is a Phase-3 operational task |
