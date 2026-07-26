# Phase 2 — Final Acceptance

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

**Verdict: PASS** (after the fixes listed below landed in this audit), with one
accepted UI-surface deferral.

## Subphase results

| Sub | Scope | Result |
|-----|-------|--------|
| 2A | Project/Building/Block/Entrance/Floor hierarchy | PASS |
| 2B | Unit inventory, Decimal money, price/status frozen on update | PASS — create-path money bounds fixed |
| 2C | Status transitions, pricing, histories, optimistic locking | PASS — row locking + append-only histories added |
| 2D | Chessboard + inventory stats | PASS — access tests and N+1 guards added |
| 2E | Bulk create/update (preview + commit) | PASS — input validation fixed (preview/commit now agree) |
| 2F | CSV/XLSX import (ImportJob + Celery) | PASS — global unit types, confirm-time row errors, atomic claim, cancel race |
| 2G | Media + documents (+ MinIO public endpoint) | PASS |
| 2H | Dashboard frontend | PASS — refresh race, import polling, project reset, truncation notice, error i18n |
| 2I | Realtime inventory events | PASS — e2e WebSocket tenant-isolation tests added |
| 2J | Seed, smoke, docs, OpenAPI, Docker, CI | PASS — smoke completed (was a false PASS) |

## Gaps found and closed

| Gap | Commit |
|-----|--------|
| No row locking: concurrent reservations could both succeed | `0be3da4` |
| History rows were editable | `0be3da4` |
| Double import confirm could duplicate units | `0be3da4` |
| Import could never resolve global (company=NULL) unit types | `7806964` |
| Confirm-time invalid rows silently dropped, job still COMPLETED | `7806964` |
| Cancel raced a running import | `7806964` |
| `ImportJob.project` accepted a cross-tenant id (runtime-proven) | `2644be5` |
| Bulk update: garbage money → 500 at commit, preview said valid | `dc376cd` |
| Unit create accepted negative price / discount > 100; `base_price=0` lost `current_price` | `dc376cd` |
| Frontend: parallel-refresh logout, no import polling, stale project data, silent 200-row truncation | `04252bd` |
| Untested: chessboard access, NULL-entrance floor uniqueness, restore end-state, N+1 | `17b5523` |
| Phase-2 smoke reported a false PASS on import confirm | `7531be2` |

## Accepted deferral

The brief lists dedicated routes such as `/units/[id]/history` and
`/projects/[id]/edit`. The **capabilities** all exist and are exercised
(inline status/price editing on `/inventory`, history via
`units/{id}/status-history` and `price-history`, project create on `/projects`),
but the dedicated pages are not built. No backend capability is missing; this is
UI surface work carried into Phase 3 (`PHASE_1_2_HANDOFF.md`).

## Evidence

```
PostgreSQL suite     177 passed, exit 0, coverage 86%
phase2-smoke.ps1     20/20 PASS (incl. import confirm -> completed created=2,
                     status/price history, stale-version 409, bulk preview+commit)
seed_property_inventory --demo   idempotent, re-run clean
spectacular --validate           exit 0
frontend build                   13 routes, Next.js 15.5.21
npm audit --omit=dev --audit-level=high   exit 0
```
