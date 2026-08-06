# Phase 6 — Ҳисоботи production

**Шоха:** `feat/phase-6-procurement-warehouse`
Далел: `infrastructure/scripts/phase6-smoke.ps1` (2129 сатр), stack-и prod-like
(`docker-compose.prod.test.yml`, CI job `production-smoke`).

---

## 1. Smoke-и Phase 6 — 28 қадам / 93 санҷиш, PASS ×2

```powershell
pwsh -File infrastructure/scripts/phase6-smoke.ps1 -BaseUrl http://localhost:8091
```

* `$TotalSteps = 28` (`phase6-smoke.ps1:138`) — ҳар қадам як банди §28-и супоришро
  мепӯшонад; ҳисобкунак `Invoke-StepGate <N>` маҳз 28 бор (1..28).
* Санҷишҳо дар runtime ҳисоб мешаванд (`Pass`/`Fail`, `:214/:218`): натиҷаи ниҳоӣ
  **93 санҷиш PASS** дар ҲАР ДУ иҷро (`PHASE-6 SMOKE: PASS (93 санҷиш; 28 қадам;
  cleanup OK; marker=...)`).
* Ҷараён: supplier → PR → тасдиқ (занҷир) → RFQ → нархнома → award → PO → issue →
  GRN → inspection → post → stock → issue/consumption → transfer → count →
  equipment assign/usage/maintenance → analytics → рӯйдоди WS (ws-ticket) →
  cleanup-и пурра.

## 2. Fault-injection ва cleanup

* `-FailAfterStep N` — пас аз қадами N қасдан `SMOKE_FAULT::` мепартояд
  (`Invoke-StepGate`, `:235`); санҷида шуд, ки скрипт ғайрисифр мебарояд ВА
  `finally` (`:2114`) ҲАМЕША `Invoke-SmokeCleanup`-ро иҷро мекунад.
* Cleanup боқимондаро бо marker меёбад (`Find-MarkedObjects`/`Test-SmokeResidue`) ва
  захираро бо ҳаракатҳои расмии `adjustment_out` ба сифр мебарад — ledger
  append-only вайрон намешавад. Боқимондаи marked = 0 assert мешавад.

## 3. SelfTest — «оё худи тасдиқҳо кӯр нестанд?»

```powershell
pwsh -File infrastructure/scripts/phase6-smoke.ps1 -SelfTest   # бе шабака
```

Блоки `:1238–1340`: **16 `Invoke-SelfCase`** ҳар helper-и тасдиқро (Expect-Ok,
Expect-ApiError, Test-DocState, Test-StockLevel, Test-ReceivedQuantity,
Test-WsHandshake, …) бар payload-и солим ВА вайроншуда медавонад; агар payload-и
вайрон FAIL надиҳад — скрипт бо «тасдиқҳо кӯранд» exit 1 мекунад.

## 4. Celery beat — 7 task-и нав

`config/settings/base.py:317–351`, ҳама дар навбати `maintenance`:

| Ключ | Ҷадвал |
|---|---|
| `procurement-mark-overdue-purchase-orders` | ҳар соат :15 |
| `procurement-notify-expected-deliveries` | 07:05 |
| `procurement-notify-pending-approvals` | 09:15 |
| `warehouse-notify-low-stock` | 06:25 |
| `warehouse-notify-expiring-batches` | 06:35 |
| `equipment-notify-overdue-returns` | 08:45 |
| `equipment-notify-due-maintenance` | 08:55 |

Ҳар task дар `tasks.py`-barrel re-export шудааст (вагарна worker намебинад — доми
Phase 3/5); мантиқ дар `test_phase6_celery.py` (15 тест). Task-ҳо марзи нимашабро
бо `moment` то охир мебаранд (дарси Phase 5).

## 5. Мигратсияҳо дар production

11 мигратсия: procurement `0001_procurement_foundation`…`0004_orders`, warehouse
`0001_catalog`…`0006_stock_integrity`, equipment `0001_equipment`. Ҳама forward-only,
бе data-migration-и хатарнок; `0006_stock_integrity` майдонҳои ислоҳи аудитро
(`serial`, `transfer_pair_id`, `resolved_*_location`, `posted_base_quantity`)
илова мекунад.

## 6. Хулоса

| Санҷиш | Натиҷа |
|---|---|
| Smoke 28 қадам / 93 санҷиш | PASS ×2 (ду иҷрои пурра) |
| Fault-injection (`-FailAfterStep`) | PASS — exit≠0 + cleanup ҳамеша |
| SelfTest (16 ҳолат) | PASS — тасдиқҳо кӯр нестанд |
| Боқимондаи smoke (residue) | 0 (marker-check) |
| Beat 7 task | сабт дар `CELERY_BEAT_SCHEDULE` + registry-тест |
| Docker build (CI job) | PASS |
