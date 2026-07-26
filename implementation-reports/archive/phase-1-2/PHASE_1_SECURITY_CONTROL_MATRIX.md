# PHASE 1 — SECURITY CONTROL MATRIX

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

> Санаи: 2026-07-25. Ин матрица таҳдидҳои [08-security/threat-model.md](../../../archi/08-security/threat-model.md)-ро ба контроли воқеии код ва тест мепайвандад. Ҳолат: **Implemented** / **Partial** / **Deferred**.

| # | Threat | Severity | Control | Code location | Test | Status | Remaining risk |
|---|---|---|---|---|---|---|---|
| 1 | Cross-tenant data leakage | **Critical** | `TenantOwnedModel.company_id` + `TenantManager.for_company` + `TenantScopedViewSetMixin`; cross-tenant → 404 | `apps/common/models.py`, `apps/common/mixins.py`, `apps/common/tenancy.py` | `tests/test_tenant_isolation.py` (5) | Implemented | DB-level RLS not yet enabled (defense-in-depth, Phase 2) |
| 2 | Broken access control (RBAC) | High | `HasPermission` DRF class + `authz.has_permission`; per-action `required_permissions` | `apps/common/permissions_drf.py`, `apps/permissions/services/authz.py` | `tests/test_permissions.py` (6) | Implemented | Object/branch/own-scope enforcement is basic; project-scope is an extension point |
| 3 | IDOR (guess UUID) | High | Tenant-scoped queryset → unknown object 404, not 403 | `apps/common/mixins.py`, `apps/common/api/exception_handler.py` | `tests/test_tenant_isolation.py::test_cannot_retrieve_other_company_branch_by_uuid` | Implemented | — |
| 4 | Broken authentication / session | High | JWT access+refresh **rotation**, `UserSession` family, reuse detection revokes family; session-revocation checked per request | `apps/authentication/services.py` (`rotate_refresh`), `auth_backends.py`, `models.py` | `tests/test_auth.py::test_refresh_reuse_detected_revokes_family`, `test_logout_revokes_session` | Implemented | Device/geo anomaly detection deferred |
| 5 | User enumeration | Medium | Same `invalid_credentials` code for unknown-user and wrong-password | `apps/authentication/services.py::authenticate_staff` | `tests/test_auth.py::test_login_unknown_user_same_error` | Implemented | — |
| 6 | Brute force (login/OTP) | High | `ScopedRateThrottle` on login/otp/invitation; OTP attempt cap + block + resend cooldown | `config/settings/base.py` (throttles), `apps/authentication/services.py` (`verify_otp`) | `tests/test_otp_totp.py::test_otp_blocks_after_max_attempts` | Implemented | Distributed brute-force needs WAF/gateway (infra) |
| 7 | OTP interception / storage | High | OTP stored **hashed** (sha256), never raw; TTL + attempts; delivered via adapter | `apps/authentication/models.py`, `services.py` | `tests/test_otp_totp.py::test_otp_raw_code_not_stored` | Implemented | Real SMS gateway pending (Q-003) |
| 8 | 2FA secret exposure | High | TOTP secret **encrypted at rest** (Fernet), recovery codes hashed | `apps/authentication/crypto.py`, `models.py`, `services.py` | `tests/test_otp_totp.py::test_totp_secret_encrypted_at_rest` | Implemented | Fernet key must be a strong prod secret (`TOTP_ENCRYPTION_KEY`) |
| 9 | Payment/price manipulation | High | (Phase 2 domain) — foundation: `Decimal` money, append-only audit, immutable-record error code | `apps/common/utils/money.py`, `apps/audit/*` | `tests/test_utils.py::test_money_*` | Partial (foundation) | Payment domain not built yet (Phase 5) |
| 10 | Insecure file upload / signed-URL leak | High | Type/size allow-list; object key tenant-prefixed, no filename; authz **before** signing; private buckets | `apps/files/services.py`, `storage.py` | `tests/test_files_and_audit.py` (type/size/cross-tenant) | Implemented | Virus scanning deferred (Q-017) |
| 11 | Privilege escalation (last owner) | High | `protect_last_owner` blocks removing the sole owner | `apps/permissions/services/authz.py` | `tests/test_memberships.py::test_last_owner_cannot_be_revoked` | Implemented | — |
| 12 | Duplicate/replay writes | Medium | `Idempotency-Key` on invitation/otp/provisioning/file-complete; same-key-diff-body → 409 | `apps/common/idempotency.py` | `tests/test_idempotency.py` (3) | Implemented | — |
| 13 | Audit tampering | High | Append-only `AuditEvent` (model blocks update/delete); admin read-only | `apps/audit/models.py`, `admin.py` | `tests/test_models.py::test_audit_is_append_only` | Implemented | Hash-chain (tamper-evidence) optional, deferred |
| 14 | PII in logs / audit | Medium | `mask_sensitive` redacts password/otp/token/secret; JSON logger avoids raw record dump | `apps/common/utils/masking.py`, `apps/common/logging.py` | `tests/test_utils.py::test_mask_sensitive_redacts` | Implemented | Full PII inventory review pending (Q-010) |
| 15 | Info leak via errors | Medium | Unified envelope; no stack trace to client; `DEBUG=False` prod; `internal_error` generic | `apps/common/api/exception_handler.py`, `config/settings/production.py` | `tests/test_errors_and_health.py` | Implemented | — |
| 16 | Weak secrets in prod | High | `production.py` fails fast on missing/dev secrets; forces HSTS/secure cookies | `config/settings/production.py` | (startup guard) | Implemented | Secret manager integration is infra (documented) |
| 17 | Unauthorized WebSocket | Medium | Channels consumer requires JWT + active membership; else close | `apps/notifications/consumers.py`, `apps/authentication/channels_auth.py` | `tests/test_tasks_and_ws.py::test_websocket_rejects_anonymous` | Implemented | Authenticated-accept path tested manually; async DB test deferred |
| 18 | Compromised employee account | High | Session revocation on password change/suspend; membership revoke → immediate access loss (tenant re-check) | `apps/authentication/services.py::change_password`, `apps/memberships/services.py` | `tests/test_auth.py`, `test_permissions.py::test_suspended_membership_denied` | Implemented | — |
| 19 | SQL injection | High | Django ORM parameterization throughout; no raw SQL in app code | (ORM-wide) | (covered by API tests) | Implemented | — |
| 20 | CSRF / CORS | Medium | CORS allow-list; CSRF trusted origins; JWT (stateless) for API, session only for admin | `config/settings/base.py` | — | Implemented | Review CORS list per-env before prod |

## Deferred controls (documented, out of Phase-1 scope)
- DB Row-Level Security (RLS) as defense-in-depth for tenant isolation.
- Virus scanning of uploads (ClamAV) — Q-017.
- Audit hash-chain / WORM storage.
- Dependency/secret scanning wired but advisory (`pip-audit` in CI `|| true`); make blocking once triaged.
- Backup/restore drills, penetration testing — infra/ops phase.

## Summary
Ҳамаи контролҳои **Critical** ва аксари **High** барои Phase 1 **Implemented** ва тестшуда. Риски боқимонда асосан ба домейнҳои ояндаи бизнес (payment) ва интеграцияҳои беруна (SMS/virus scan) вобаста аст. Ниг. [PHASE_1_TEST_REPORT.md](PHASE_1_TEST_REPORT.md).
