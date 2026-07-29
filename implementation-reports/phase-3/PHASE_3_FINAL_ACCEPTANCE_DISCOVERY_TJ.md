# Phase 3 — Discovery-и Acceptance-и ниҳоӣ

Санаи таҳлил: 2026-07-28 (пеш аз ислоҳҳо).
Baseline: `feat/phase-3-sales-crm` @ `a33cd10`, CI run 30366327392 — 6/6.
Шохаи ислоҳ: `fix/phase-3-final-acceptance`.

Ҳадаф: пеш аз merge ба `main` ҳамаи роҳҳои false-PASS ва gap-ҳои acceptance
баста шаванд. Ҳар gap бо далел.

## Gap-ҳои ёфташуда

| # | Gap | Далел | Хатар |
|---|-----|-------|-------|
| G1 | `frontend-e2e` job Playwright-ро танҳо `if [ -f playwright.config.ts ]` иҷро мекунад; набудани config -> warning, job сабз | `.github/workflows/ci.yml` (қолиби `::warning::Playwright suite not present yet`) | Нест шудани тасодуфии config = E2E умуман намеравад, CI сабз мемонад |
| G2 | Гейтҳои frontend бо `--if-present` — нест шудани script аз `package.json` job-ро сабз мегузорад | `npm run test --workspaces --if-present`, `test:components --if-present` дар ci.yml | Тоза шудани тасодуфии script = гейт хомӯшона ғайб мезанад |
| G3 | E2E-и CRM ҳангоми набудани seed метавонад хомӯшона холӣ гузарад; қарордоди seed бо тест муҳофизат нашудааст | Ҳодисаи воқеӣ: то иловаи `seed_sales_crm` ба CI 15 spec маълумот намеёфт | False PASS дар сатҳи маҷмӯа |
| G4 | Натиҷаи Playwright аз рӯи exit code холос; шумораи тест/skip назорат намешавад | Ҳеҷ санҷиши JSON-и натиҷа дар ci.yml нест | Кам шудани тестҳо ё skip-и оммавӣ ноаён мемонад |
| G5 | Режими CPU-throttled (20×) танҳо маҳаллӣ давонда шуд; дар CI нест | Ҳеҷ қадами throttled дар ci.yml | Race-ҳое, ки танҳо runner-и суст меёбад, боз ба CI бармегарданд |
| G6 | `production-smoke` танҳо health/header/401/schema месанҷад; ҷараёни воқеии CRM дар муҳити production-like ҳеҷ гоҳ иҷро намешавад | ci.yml, job production-smoke | Танзими prod-only (масалан S3_PUBLIC) шикананда мемонад |
| G7 | Дар `.env.prodtest`-и CI: `S3_PUBLIC_ENDPOINT_URL=http://localhost:8091` — БЕ `/storage`; PUT-и presigned аз origin-и саҳифа cross-origin мешавад | ci.yml сатри S3_PUBLIC; таҷрибаи айнан ҳамин камбудӣ дар frontend-e2e (ислоҳи `9f128f3`) | Боркунии замима дар production-like кор намекунад ва ҳеҷ гейт инро намебинад |
| G8 | `phase3-smoke.ps1` ҳангоми нокомии мобайнӣ маълумоти тестӣ мегузорад | Ҳодисаи воқеӣ: пас аз иҷрои нокоми аввалин контактҳои «Смоук» дар база монданд (ниг. HANDOFF §6) | Олудашавии база; иҷроҳои такрорӣ ноустувор |
| G9 | Токени access-и WS дар query string (`?token=`) — ихроҷ ба log-ҳо санҷида нашудааст | `channels_auth.py` + `useCrmRealtime.ts`; log-ҳои nginx одатан `$request`-ро пурра сабт мекунанд | Ихроҷи JWT ба access log |
| G10 | `ErrorCode.RESERVATION_ALREADY_CONFIRMED` эълон шудааст, вале ҳеҷ ҷо партофта намешавад | `errors.py:116`; `confirm_reservation` идемпотент 200 медиҳад | Қарордоди норавшан; тағйири тасодуфии оянда ноаён |
| G11 | Acceptance-и визуалӣ (viewport/забон/нақш) ҳеҷ гоҳ систематикӣ иҷро нашудааст | Танҳо E2E-и функсионалӣ мавҷуд аст | Overflow/буриши матни тоҷикӣ-русӣ ноаён |
| G12 | Ҳисоботҳо метавонанд пас аз ин мавҷ рақамҳои кӯҳна дошта бошанд | Ҳисоботҳо то ин мавҷ навишта шудаанд | Ҳуҷҷат бо воқеият мухолиф |

## Нақшаи ислоҳ

* G1–G7 → Agent A (CI hardening): Playwright ҳатмӣ, verify-required-scripts.mjs,
  seed-contract.spec.ts, check-playwright-results.mjs, @slow-ci дар CI,
  phase3-smoke дар production-smoke, `/storage` дар prod-like.
* G8 → Agent B: маркери run, try/finally cleanup, -FailAfterStep, -CleanupOnly.
* G9 → Agent C: аудити log бо пайвасти воқеӣ; дар сурати ихроҷ — ws-ticket-и
  якдафъаина.
* G10 → Agent D: Варианти A (compatibility) + тести идемпотентӣ.
* G11 → Agent F: ui-acceptance.spec.ts (3 viewport × 3 забон × нақшҳо) + ҳисобот.
* G12 → мавҷи дуюм: sync-и пурраи ҳисоботҳо бо рақамҳои аз нав ҳисобшуда.

## Ҳолат: ҲАМААШ БАСТА — чӣ гуна

Пас аз иҷрои нақша ва валидатсияи пурра (backend 1717 сабз дар SQLite ва
PostgreSQL, Playwright 103/103, CRM 75/75 бо CPU 20×, smoke 68 қадам ×2 +
prod-like 8091) ҳолати ҳар gap:

| # | Ҳолат | Чӣ гуна баста шуд |
|---|-------|-------------------|
| G1 | **БАСТА** | Playwright дар `ci.yml` ҳатмӣ, бе `if [ -f … ]` — набудани config = нокомии job |
| G2 | **БАСТА** | фармонҳои ошкоро ба ҷои `--if-present` + `verify-required-scripts.mjs` (бо self-test) — script-и гумшуда job-ро месӯзонад |
| G3 | **БАСТА** | `seed-contract.spec.ts` (5 тест) ҳамчун preflight: қарордоди маркерҳои demo пеш аз маҷмӯаи асосӣ санҷида мешавад |
| G4 | **БАСТА** | `check-playwright-results.mjs`: full — min-total 86 / min-crm 58; slow — 13/13; max-flaky 0; skip манъ |
| G5 | **БАСТА** | қадами ҷудогонаи `@slow-ci` дар CI бо `E2E_CPU_THROTTLE=20` (13 тест); маҳаллӣ CRM-и пурра 75/75 бо CPU 20×, 0 flaky |
| G6 | **БАСТА** | `production-smoke` акнун migrate + 3 seed + `phase3-smoke.ps1 -BaseUrl` (8091) — занҷири пурраи CRM дар муҳити production-like |
| G7 | **БАСТА** | `S3_PUBLIC_ENDPOINT_URL=…/storage` дар `.env.prodtest`-и CI — MinIO same-origin тавассути nginx; боркунӣ дар 8091 исботшуда |
| G8 | **БАСТА** | маркери run + `try/finally` + `-CleanupOnly`; исботи зинда: `-FailAfterStep 20` → exit 1 + cleanup, 0 боқимонда; боқимондаҳои кӯҳна тоза шуданд |
| G9 | **БАСТА** | ихроҷи JWT дар nginx log БО ДАЛЕЛ тасдиқ шуд → `POST /api/v1/notifications/ws-ticket/`: ticket-и якдафъаина (TTL≤60s, sha256 дар cache, consume-и атомӣ, reuse→403 зинда); frontend + smoke пурра ба ticket гузаштанд; `?token=` deprecated; муҳофизи регрессия дар `dashboard.spec.ts` (`?ticket=` ҳаст, `token=` нест) |
| G10 | **БАСТА** | код мурда набаромад: `RESERVATION_ALREADY_CONFIRMED` аз `extend_hold` партофта мешавад (`services.py:943`, 409); тести дуҷониба `test_reservations_confirm_code.py` — confirm-и такрорӣ 200 (идемпотент) + extend-и банди тасдиқшуда 409 |
| G11 | **БАСТА** | `ui-acceptance.spec.ts` — 12 тест: 3 viewport × 3 забон × нақшҳо × клавиатура, 12/12 PASS (ҳисобот: `PHASE_3_UI_ACCEPTANCE_TJ.md`) |
| G12 | **БАСТА** | ҳамин sync: ҳамаи ҳисоботҳои ҷории phase-3 бо рақамҳои валидатсияи ниҳоӣ нав шуданд; grep-и худсанҷӣ мухолифати рақамӣ намонд |

Натиҷаҳо ва далелҳо дар ҳисоботҳои мувофиқ сабт шудаанд:
CI/G1–G7 — `PHASE_3_CI_REPORT_TJ.md`; G8 — `PHASE_3_HANDOFF_TJ.md` (§Маҳдудиятҳо)
ва `PHASE_3_PRODUCTION_REPORT_TJ.md`; G9 — `PHASE_3_SECURITY_REPORT_TJ.md` (§2а);
G10 — `PHASE_3_API_REPORT_TJ.md` (§3.1) ва handoff; G11 —
`PHASE_3_UI_ACCEPTANCE_TJ.md`; G12 — ҳамаи файлҳои ҷорӣ.
