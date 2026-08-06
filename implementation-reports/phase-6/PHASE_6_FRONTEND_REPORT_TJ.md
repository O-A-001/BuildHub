# Phase 6 — Ҳисоботи frontend

**Шоха:** `feat/phase-6-procurement-warehouse`
Ҷойҳо: `frontend/apps/dashboard/app/(protected)/{procurement,warehouse,equipment}/**`,
`app/features/{procurement,warehouse,equipment}/`, `packages/api-client`, `packages/types`,
`packages/i18n`.

---

## 1. Саҳифаҳо — 52 route

| Модул | Саҳифаҳо | Намунаҳо |
|---|---|---|
| procurement | 18 | `/procurement`, `/procurement/analytics`, suppliers (list/new/detail), requests (list/new/detail), rfqs (list/new/detail), `/procurement/comparisons/[rfqId]`, purchase-orders (list/detail), quotations/[id], supplier-contracts, deliveries |
| warehouse | 26 | `/warehouse`, analytics, materials, units, categories, warehouses, stock, movements, transfers, receipts, supplier-returns, issues, consumption, returns, waste, stock-counts |
| equipment | 8 | `/equipment` (list/new/detail), analytics, assignments, maintenance (list/detail), downtime |
| **Ҷамъ** | **52** | |

## 2. Workspace-ҳои feature

* **procurement** — `constants.ts` (матритсаҳои status→action бо селекторҳои
  иҷозатогоҳ: `supplierActionsFor`:216, `requestActionsFor`:278, `rfqActionsFor`:325,
  `orderActionsFor`:384), `shared/`: chrome, dialogs, table, primitives, guard,
  errors, hooks, styles.
* **warehouse** — `shared/components.tsx` (1197 сатр: Table, Dialog, Guard,
  VersionConflictDialog ва ғ.), `components/MovementDetailView.tsx`,
  `components/TransferWizard.tsx`, `constants.ts` бо `MOVEMENT_TYPE_PERMISSIONS`:52 —
  оинаи АЙНАНи харитаи backend (`views_stock.py:75–86`).
* **equipment** — декомпозитсияи пурра: `EquipmentDialog/Table/Guard/PageHeader/
  Filters/StatusBadge/VersionConflictDialog`, `ItemActionDialogs`, `UsageLogForm`.

## 3. api-client — 622 тест (285 contract-и Phase 6)

Услуб: factory (`createProcurementApi(http)`), на класс; барел + `remove(body)` DELETE.

| Модул | Sub-API | Методҳои async |
|---|---|---|
| `src/procurement/` | 19 (suppliers…, purchaseRequests, rfqs, purchaseOrders, analytics) | 65 |
| `src/warehouse/` | 20 (units…, stockItems, movements, transfers, goodsReceipts, materialIssues…, analytics) | 90 |
| `src/equipment/` | 9 (`items` — ҚАСДАН на `equipment`, assignments, usageLogs, maintenance*, downtimes, analytics) | 31 |

Тестҳои contract (`<module>/__tests__/contract.test.ts` + `backendSource.ts`) бо
ҷадвалҳои `.each` васеъ мешаванд: 285 ҳолати Phase 6 аз ҷамъи 622-и package.

## 4. types

`packages/types/src/{procurement,warehouse,equipment}/` — 18 файл / 3121 сатр;
барел дар `src/index.ts:1241–1243`. `common.ts`-и ҳар домен иттиҳоди кодҳои хаторо
(`ProcurementDomainErrorCode`, `WarehouseDomainErrorCode`) аз
`apps/common/api/errors.py` оина мекунад.

## 5. i18n — се домени нав (tg/ru/en)

`packages/i18n/src/{procurement,warehouse,equipment}/` бо файлҳои namespace
(common, status, errors, …). Калидҳои беназир (tg): **procurement 426 ·
warehouse 453 · equipment 225**. Сабт дар `DOMAIN_DICTIONARIES`
(`index.ts:1472–1474`); барел ҳангоми калиди такрорӣ exception мепартояд.
Parity: 19 тест × 3 домен = 57 (ҳамон калидҳо дар се локал, пӯшиши кодҳои хато ва
enum-ҳо, манъи қимати тарҷуманашуда).

## 6. Гейти иҷозат

* **Guard-и саҳифа:** `ProcurementGuard` (18/18), `WarehouseGuard` (26/26),
  `EquipmentGuard` (8/8) — бе иҷозат ҳолати `forbidden` бо `requiredPermission`.
  Override-и сахттар: `/equipment/new` → `EquipmentGuard code=manage`.
* **Сатҳи амал:** тугмаҳо аз матритсаҳои status→action бо `hasPermission` мегузаранд;
  пас аз аудит ҳар матритса бо қабати service-и backend айнан мувофиқ аст
  (ниг. SECURITY §4, тести мусбат:
  `app/features/procurement/__tests__/constants.test.ts`).
* **Навигатсия:** `(protected)/layout.tsx:59–73` — procurement бо
  `procurement.view`, warehouse бо `warehouse.view`, equipment ҲАМ бо
  `warehouse.view` (мутобиқи backend); банди ноаён тамоман render намешавад.

## 7. Хатоҳо ва 409

`shared/errors.ts`-и ҳар модул `ApiClientError`-ро ба калиди i18n
(`<домен>.errors.<код>`) мегардонад — матни хоми сервер ҳеҷ гоҳ нишон дода
намешавад. Предикатҳо: `isStaleVersionError`, `isConflictError`,
`isBusinessRuleError`, `isForbiddenError`, `fieldErrors`, `requestId`.

* **409-и версия:** `*VersionConflictDialog` танҳо ҳангоми `stale_version` мекушояд,
  бо огоҳии возеҳ дар бораи талафи тағйирот (`hasUnsavedChanges`) — reload-и хомӯш нест.
* **409-и домен:** `WAREHOUSE_DOMAIN_CONFLICT_CODES`
  (`features/warehouse/shared/errors.ts:67`) — `*_already_posted` аз stale_version
  ҶУДО коркард мешавад (диалоги reload кушода намешавад).
* E2E: `e2e/procurement/stale-version.spec.ts`.

## 8. Қабули мобилӣ

`e2e/warehouse/mobile-receiving.spec.ts` (viewport 390×844) ҲАМОН саҳифаҳои
стандартиро идора мекунад — компоненти ҷудогонаи мобилӣ нест;
`receipts/[receiptId]/page.tsx` ҷараёни receive → inspection → post-ро амалӣ
мекунад ва дар 390px scroll-и уфуқӣ надорад (assert дар spec).

## 9. Маҳдудиятҳо (ошкоро)

* **Realtime дар UI васл нашудааст.** Рӯйдодҳои `warehouse.*`/`procurement.*`/
  `equipment.*` аз backend пахш мешаванд ва бо `e2e/warehouse/websocket-stock.spec.ts`
  (ҷараёни ws-ticket) санҷида шудаанд, вале саҳифаҳои Phase 6 обунаи WebSocket
  надоранд (ягона клиенти зинда — CRM). Васли UI — кори Phase-и оянда.
* Саҳифаи рӯйхати quotations нест (танҳо detail) — дастрасӣ аз саҳифаи RFQ.
