# Phase 7 — Молияи лоиҳа (буҷет, назорати хароҷот, шартнома)

Ин ҳуҷҷат тамоми Phase 7-ро дар як ҷо ҷамъ мекунад: чӣ сохта шуд, чаро маҳз
ҳамин тавр, кадом формулаҳо истифода мешаванд ва чӣ ҳанӯз нест.

**App:** `backend/apps/finance` · **API:** `/api/v1/finance/` ·
**UI:** `/finance/**` (27 саҳифа)

---

## 1. Чӣ ҳал мекунад

Роҳбар барои ҳар лоиҳа фавран мебинад: буҷет чанд аст, чӣ қадар ӯҳдадорӣ
гирифта шудааст, чӣ қадар воқеан харҷ шуд, чӣ қадар пардохт шуд, ва оё лоиҳа
аз буҷет мегузарад.

```
Смета/BOQ → Буҷет (версиядор) → Ӯҳдадорӣ (шартнома/PO) → Ҳисобнома
   → Пардохт → Хароҷоти воқеӣ → Пешбинӣ → Фарқият → Dashboard
                    ↑
            Фармоиши тағйирот
```

---

## 2. Қоидаи марказӣ: СЕ ЧЕНАКИ ҶУДО

Ин муҳимтарин қарори меъмории Phase 7 аст. Се рақам ҳеҷ гоҳ ҷамъ карда
намешаванд, зеро онҳо се чизи гуногунро мефаҳмонанд:

| Ченак | Маънӣ | Манбаъ |
|---|---|---|
| **Committed** | мо ӯҳдадор шудем пул диҳем | `Commitment` (PO, шартнома, CO) |
| **Actual** | хароҷот воқеан ба вуҷуд омад | ҳисобномаи **тасдиқшуда** |
| **Cash** | пул воқеан баромад | пардохти posted |

`ProjectCostTransaction` майдони `basis` дорад (`accrual` / `actual` / `cash`)
ва маҳдудияти DB `uq(company, source_type, source_id, basis)` — **як манбаъ бо
як basis ду бор ба ledger намеояд**.

**Хатари асосӣ — ҳисоби дукарата:** қабули мол (GRN) accrual месозад. Агар
баъдтар ҳисобномаи ҳамон қабул тасдиқ шавад, accrual **бекор** мешавад,
вагарна хароҷот ду баробар менамуд. Ин дар `services_cost.actual_from_invoice`
татбиқ ва бо тести марказӣ пӯшонида шудааст.

---

## 3. Моделҳо аз рӯи зерфаза

| Зерфаза | Моделҳо |
|---|---|
| 7.1 Foundation | `FinanceSettings`, `CostCategory`, `CostCode`, `CostCenter`, `FinancialPeriod` |
| 7.2 Budget | `ProjectBudget`, `BudgetLine`, `BudgetSnapshot` |
| 7.3 Estimate/BOQ | `Estimate` (майдони `kind`), `EstimateSection`, `EstimateItem` |
| 7.4 Contracts | `ProjectContract`, `ProjectContractLine`, `ContractRevision`, `ContractMilestone`, `ContractRetention`, `Commitment` |
| 7.5 Invoices | `VendorInvoice`, `VendorInvoiceLine`, `InvoiceAttachment`, `PaymentRecord`, `PaymentAllocation` |
| 7.6 Costs | `ProjectCostTransaction`, `CostAllocation`, `CostTransfer` |
| 7.7 Forecast | `ProjectForecast`, `ProjectForecastSnapshot`, `ProjectCashFlowEntry` |
| 7.8 Change orders | `ChangeOrder`, `ChangeOrderLine`, `ChangeOrderImpact` |

6 мигратсия: `0001_foundation` … `0006_forecast`.

---

## 4. Ҳолатҳо (statuses)

```
Буҷет / Смета:  draft → submitted → approved → superseded | rejected | cancelled
Шартнома:       draft → submitted → approved → active → suspended |
                completed | terminated | cancelled
Ӯҳдадорӣ:       active → partially_released → released | cancelled
Ҳисобнома:      draft → submitted → under_review → approved →
                partially_paid → paid | disputed | rejected | cancelled
Пардохт:        draft → posted → reversed | cancelled
Хароҷот:        pending → posted → reversed
Фармоиши тағйирот: draft → submitted → under_review → approved →
                implemented | rejected | cancelled
Давраи молиявӣ: open ↔ closed → locked   (locked терминалӣ)
```

---

## 5. Формулаҳо (манбаи ҳақиқат — сервер)

Ҳамааш дар `services_forecast.py`, ҳар кадом бо тести худ:

```
original_budget      = буҷети approved.original_total
current_budget       = original_budget + Σ(ChangeOrder-и implemented)
committed            = Σ(Commitment.current_amount − released_amount)
                       барои status ∈ {active, partially_released}
actual               = Σ(CostTransaction, basis=actual)
paid                 = Σ(CostTransaction, basis=cash)
remaining_commitment = max(committed − actual_against_commitments, 0)

ETC (аз рӯи усул):
  manual               → etc_amount (сабаб ҲАТМӢ)
  remaining_commitment → remaining_commitment
  budget_remaining     → max(current_budget − actual, 0)
  progress_based       → max(current_budget × (1 − progress) − actual, 0)

EAC = actual + ETC
VAC = current_budget − EAC        (манфӣ = аз буҷет гузаштан)
```

**Ду қарори бошуурона:**
1. Ҷамъ сатрҳои `posted` **ва** `reversed`-ро мегирад. Сторно сатри нави
   манфии `posted` месозад ва аслиро `reversed` мекунад; агар танҳо `posted`
   гирифта мешуд, ҷуфт `−X` медод ва лоиҳа сохта «даромаднок» менамуд.
2. `progress_based` бо `max(…, 0)` маҳдуд аст — ETC-и манфӣ EAC-ро аз
   хароҷоти аллакай кардашуда камтар мекард. Ҳақиқати аз буҷет гузаштан дар
   VAC дида мешавад.

---

## 6. Қоидаҳои маҳкам

| Қоида | Ҷои татбиқ |
|---|---|
| Пул `Decimal(16,2)` + currency; `float` ҳеҷ ҷо | моделҳо, serializer-ҳо |
| Ҷамъ **танҳо** дар сервер; `claimed_total`-и клиент рад мешавад | `services_invoice`, `services_budget` |
| Як версияи `approved`-и буҷет дар лоиҳа | `UniqueConstraint` бо condition |
| Буҷети тасдиқшуда таҳрир намешавад — танҳо revision | `services_budget` |
| Шартномаи фаъол танҳо тавассути `ContractRevision` | `services_contract` |
| Як ӯҳдадорӣ ба як манбаъ | `uq(company, source_type, source_id)` |
| Ҳисобномаи дубора манъ | ду `UniqueConstraint` (supplier NULL / NOT NULL) |
| `paid_amount` ҳеҷ гоҳ `+=` — ҳамеша аз нав ҳисоб мешавад | `services_payment` |
| `apply()`-и CO **идемпотентӣ**; такрор → 409 | `services_change_order` |
| Давраи `locked` сабти нав намегирад | `services_periods.ensure_open` |
| Реквизити пардохт бе `finance.view_sensitive` маскшуда | serializer + тест дар log |

---

## 7. Ҳамгироӣ бо фазаҳои пешин

| Аз куҷо | Чӣ гирифта мешавад |
|---|---|
| Phase 2 | `Project`, `Building`, `Block`, `Floor` — ҳадафи `CostCenter` |
| Phase 5 | `WorkBreakdownNode`, `ConstructionTask` — буҷет/хароҷот аз рӯи WBS; пешрафт барои `progress_based` |
| Phase 6 | `Supplier`, `PurchaseOrder` → ӯҳдадорӣ (дар ҳамон транзаксия), `GoodsReceipt` → accrual ва three-way match; муҳаррики тасдиқ ва `NumberSequence` **такрор нашуданд** |

Навъҳои ҳуҷҷат (`BUD`, `EST`, `CON`, `INV`, `PAY`, `CO`) ба реестри **ягонаи**
Phase 6 илова шуданд — ду манбаи ҳақиқат сохта нашуд.

---

## 8. Three-way match

Барои сатрҳои дорои `po_line`:

```
ordered  = po_line.quantity
received = po_line.received_quantity
invoiced = Σ(сатрҳои ҳисобномаҳои тасдиқшуда + ҷорӣ)
```

Flag-ҳо: `matched`, `missing_receipt`, `quantity_variance`, `price_variance`,
`over_invoice`, `duplicate_invoice`, `missing_po`.
Tolerance аз `FinanceSettings.invoice_tolerance_percent`.
`over_invoice` берун аз tolerance тасдиқро **мебандад**; `price_variance` не —
он танҳо огоҳӣ аст.

---

## 9. Иҷозатҳо (15)

```
finance.view              finance.manage_budget      finance.approve_budget
finance.manage_estimate   finance.manage_contract    finance.approve_contract
finance.manage_invoice    finance.approve_invoice    finance.record_payment
finance.manage_cost       finance.manage_forecast    finance.manage_change_order
finance.approve_change_order   finance.view_sensitive   finance.export
```

Принсипи ҷудоӣ: «омода кардан» ва «тасдиқ кардан» ҳамеша ду иҷозати ҷудоянд.
Муҳосиб пардохт сабт мекунад; мудири лоиҳа не. `view_sensitive` алоҳида аст.

---

## 10. Санҷиши дастӣ — ниг. ба checklist

Қадамҳои санҷиш дар ҷавоби ниҳоии Phase 7 дода шудаанд (аз cost code то
dashboard). Маълумоти намоишӣ:
`python manage.py seed_project_finance --demo`.

---

## 11. Маҳдудиятҳои маълум

1. **Муҳосиботи пурра нест** — ledger-и дебет/кредит, андоз, ҳисоботи давлатӣ
   ва пардохти музд қасдан берун аз доира (Phase 7 = назорати хароҷоти лоиҳа).
2. **Интегратсияи бонк нест** — `PaymentRecord` танҳо сабти дастист;
   мутобиқати худкори бонкӣ вуҷуд надорад.
3. **1C/SAP, OCR-и ҳисобнома, имзои электронӣ, портали таъминкунанда** нестанд.
4. **Пешбинии AI нест** — чор усули ETC ҳама детерминистӣ ва шарҳдодашавандаанд.
5. **Retention** танҳо tracking аст (фоиз, маблағ, озодшуда) — escrow-и ҳуқуқӣ
   ё муҳосибӣ нест.
6. **Валютаи ягона дар як ҳуҷҷат** — табдили байнивалютавӣ ва snapshot-и курс
   татбиқ нашудаанд (майдони `currency` ҳаст, вале конверсия нест).
7. **Обунаи realtime дар UI** нест: backend рӯйдод мефиристад, вале саҳифаҳо
   худкор навсозӣ намешаванд (ҳамон маҳдудияти Phase 6).
8. **Гейти дастрасӣ (axe) худкор нест** — санҷиш дастӣ.
