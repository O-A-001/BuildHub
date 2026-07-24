# Future: Equipment Rental — Иҷораи техника/таҷҳизот (аренда спецтехники)

> **Phase: 4 — Ecosystem** (ё Operations-и дертар, вобаста ба модел — ниг. §2). Ин домен дар **BuildHub Core (MVP) НЕСТ** ва дар [../02-product/product-map.md](../02-product/product-map.md) ба фазаи оянда тааллуқ дорад. Ин файл модели иҷораи техника (краны, экскаваторҳо, бетономешалка, опалубка, леса) -ро тарҳрезии пешакӣ мекунад ва **сарҳадро аз Core** мекашад.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс.

Ҳуҷҷатҳои алоқаманд:
- Marketplace (умумӣ) → [./marketplace.md](./marketplace.md) · Supplier portal → [./suppliers.md](./suppliers.md) · Experts & crews → [./experts-crews.md](./experts-crews.md)
- Bookings (модели booking-и Unit — **паттерни concurrency-ро аз он мегирем**) → [../03-domains/bookings.md](../03-domains/bookings.md)
- Warehouses/Inventory (агар техника «дороии ширкат» бошад) → [../03-domains/warehouses-inventory.md](../03-domains/warehouses-inventory.md) · Construction/tasks → [../03-domains/construction.md](../03-domains/construction.md)
- Payments/ledger → [../03-domains/payments.md](../03-domains/payments.md) · Multi-tenancy → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md)
- Терминология → [../GLOSSARY.md](../GLOSSARY.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Purpose (Мақсад)

Идораи **иҷораи техника/таҷҳизоти сохтмонӣ**: аз каталоги воҳидҳои иҷоравӣ то booking-и дар вақт (time-slot), нарх, таҳвил/бозгашт ва пардохт. Ду модели бизнес имконпазир (§2):
- **Internal (Operations):** ширкат парки техникаи **худро** идора мекунад ва байни project-ҳои дохилӣ тақсим/резерв мекунад (asset & availability management).
- **Marketplace (Ecosystem):** cross-tenant — соҳиби техника (rental vendor) техникаро ба ширкатҳои дигар иҷора медиҳад.

> Модели дохилӣ **вобастагии кам** дорад ва метавонад барвақттар ояд; модели marketplace ба [./marketplace.md](./marketplace.md) такя мекунад (commission/payout/dispute).

Ин домен **ҷавобгар нест** барои: фурӯши масолеҳ (→ [./marketplace.md](./marketplace.md)), кироя кардани одам/бригада (→ [./experts-crews.md](./experts-crews.md)), нигоҳдории техникӣ (maintenance-и амиқ — Open Question).

---

## 2. Scope — марз ва ду модел

| Ҷанба | Internal fleet (Operations) | Rental marketplace (Ecosystem) |
|---|---|---|
| Соҳиб | худи ширкат | rental vendor (тарафи сеюм) |
| Дидан | як Tenant (`company_id`) | cross-tenant |
| Пул | харҷи дохилӣ/cost allocation | order + commission + payout |
| Concurrency | резерв байни project-ҳо | booking cross-company |
| Plane | tenant-scoped (Core monolith) | cross-tenant service |

**In scope:** listings/asset catalog, availability calendar, booking (time-based), pricing (соат/рӯз/ҳафта), таҳвил/бозгашт (check-out/check-in), condition/damage log, пардохт/deposit.

**Out of scope:** GPS/telematics-и реалӣ, суғуртаи техника, ронанда/оператор (агар бо оператор бошад → пайванд ба [./experts-crews.md](./experts-crews.md)), тармими техникӣ.

**Аз Core чӣ истифода мешавад:** **паттерни booking-и Unit** ([../03-domains/bookings.md](../03-domains/bookings.md)) — optimistic locking (`row_version`) + `SELECT FOR UPDATE` барои пешгирии double-booking, айнан ҳамон invariant-и «як slot = як booking».

---

## 3. Actors

| Actor | Нақш |
|---|---|
| Fleet/Equipment manager | каталог, availability, maintenance schedule |
| Site manager / Foreman | booking барои project |
| Rental vendor (marketplace) | listing, order, таҳвил |
| Accountant | пардохт/deposit/ledger |
| Operator (BuildHub) | moderation, dispute (marketplace) |

---

## 4. Definitions

- **EquipmentAsset** — воҳиди мушаххаси техника (як кран #123 бо серийный номер).
- **EquipmentType/Model** — категория/модел (номенклатура).
- **Availability slot** — фосилаи вақт, ки asset озод/банд аст.
- **Rental booking** — резерви вақтии asset барои фосила.
- **Rental agreement** — шартномаи иҷора (marketplace: order).
- **Deposit (залог)** — маблағи кафолат то бозгашт.
- **Condition report** — акт/лог-и ҳолати техника ҳангоми check-out/check-in.

---

## 5. Business rules

- **BR-EQ-1:** Як asset дар як фосилаи вақт танҳо **як booking-и фаъол** дошта метавонад (invariant, ба монанди Unit booking — [../05-data/invariants.md](../05-data/invariants.md)). Double-booking = хатои CRITICAL.
- **BR-EQ-2:** Booking overlap санҷиши `[start, end)` бо тамоми booking-ҳои `RESERVED|ACTIVE`-и ҳамон asset; резерв бо `SELECT FOR UPDATE` + `row_version` (optimistic locking, [../DECISIONS.md](../DECISIONS.md)).
- **BR-EQ-3:** Нарх = функсияи давомнокӣ × rate (соат/рӯз/ҳафта) + deposit; ҳама Decimal, currency-aware.
- **BR-EQ-4:** Check-in бе condition report манъ (барои damage claim асос).
- **BR-EQ-5:** Deposit танҳо пас аз check-in ва набудани damage claim бармегардад (reversal дар ledger).
- **BR-EQ-6:** Asset дар ҳолати `MAINTENANCE` bookable нест.
- **BR-EQ-7 (marketplace):** payout/commission/dispute → сарраёни [./marketplace.md](./marketplace.md).

---

## 6. Data model (эскиз)

```
EquipmentType     (id, company_id?, name, category, unit_of_pricing[HOUR|DAY|WEEK])
EquipmentAsset    (id, company_id? / vendor_id?, type_id, serial_no, status
                     [AVAILABLE|RESERVED|IN_USE|MAINTENANCE|RETIRED], location, row_version)
RentalRate        (id, asset_id|type_id, period[HOUR|DAY|WEEK], price, currency, min_period)
RentalBooking     (id, asset_id→EquipmentAsset, booked_by, project_ref?, start_at, end_at,
                     status[DRAFT|RESERVED|ACTIVE|RETURNED|CANCELLED|OVERDUE],
                     price_total, deposit_amount, currency, row_version, created_at)
ConditionReport   (id, booking_id, phase[CHECKOUT|CHECKIN], notes, photos[], fuel_level,
                     damages[], recorded_by, recorded_at)
DamageClaim       (id, booking_id, description, cost_estimate, status, resolved_by)
```

> `company_id` (internal) ё `vendor_id` (marketplace) — mutually exclusive вобаста ба модел. Барои internal → tenant-scoped; барои marketplace → plane-и cross-tenant (§2, ва [./marketplace.md](./marketplace.md) §14).

---

## 7. Workflow

**Asset lifecycle:** `AVAILABLE → RESERVED → IN_USE → RETURNED(→AVAILABLE) | MAINTENANCE | RETIRED`.

**Booking lifecycle (state table):**

| Ҳолат | Маъно | Гузариш |
|---|---|---|
| DRAFT | сабза | → RESERVED / CANCELLED |
| RESERVED | slot банд, deposit hold | → ACTIVE (check-out) / CANCELLED |
| ACTIVE | техника дар кор (check-out шуд) | → RETURNED / OVERDUE |
| OVERDUE | муддат гузашт, бознагашт | → RETURNED (бо ҷарима) |
| RETURNED | check-in шуд, deposit settle | (terminal) |
| CANCELLED | пеш аз check-out бекор | (terminal) |

**Check-out:** condition report (CHECKOUT) + deposit hold → ACTIVE. **Check-in:** condition report (CHECKIN) → damage дида → deposit release/claim → RETURNED.

## 8. Permissions

`equipment.asset.manage`, `equipment.booking.create/cancel`, `equipment.checkout`, `equipment.checkin`, `equipment.deposit.settle`. Scope: internal = `company/branch/project`; marketplace = `vendor_account`.

## 9. API

`GET /api/v1/equipment/assets?available_from=&to=`, `POST /equipment/bookings` (Idempotency-Key — money/booking op), `POST /equipment/bookings/{id}/checkout`, `POST /equipment/bookings/{id}/checkin`, `POST /equipment/bookings/{id}/cancel`. Availability query бо overlap check дар DB. Error envelope → [../06-api/errors.md](../06-api/errors.md).

## 10. Events

`equipment.booking.reserved/activated/returned/overdue`, `equipment.damage.claimed`. Overdue detection тавассути Celery Beat (scheduled scan) → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md).

## 11–13. Validation / Edge cases / Failure

- Overlap booking → `409 CONFLICT` (double-booking пешгирӣ).
- `end_at ≤ start_at` рад.
- Asset дар MAINTENANCE ҳангоми booking → рад.
- Overdue → auto-status + ҷарима (пеня) ҳисоб.
- Concurrent reserve дар ду request → optimistic lock (`row_version` mismatch → retry).
- Deposit hold fail (provider) → booking дар RESERVED намонад бе hold (compensating).

## 14. Security

- Internal → tenant isolation (`company_id`); marketplace → cross-tenant plane ҷудо ([../08-security/threat-model.md](../08-security/threat-model.md)).
- Deposit/пул → ledger immutable, reversal.
- Condition report photos → private bucket + signed URL.

## 15. Audit

Check-out/check-in, deposit settle, damage claim → append-only audit ([../03-domains/audit.md](../03-domains/audit.md)) бо actor/reason/photos ref.

## 16–17. Performance & Testing

Availability query бо index дар `(asset_id, start_at, end_at)`; барои bulk calendar — range/GiST index. Concurrency test: N request-и ҳамзамон ба як slot → танҳо як RESERVED (property-based).

## 18. Risks

- **R1:** Concurrency/double-booking — вале паттерн аз Unit booking маълум ва санҷидашуда.
- **R2:** Damage/deposit dispute — ниёз ба condition report қавӣ.
- **R3:** Модели internal vs marketplace омехта шавад → boundary §2 бояд нигоҳ дошта шавад.
- **R4:** Оператор/ронанда бо техника → пайванди [./experts-crews.md](./experts-crews.md), scope creep.

## 19. Open questions

- **O-EQ-1:** Internal fleet (Operations) ё танҳо marketplace? Оё техника «asset»-и warehouse-inventory аст ё домени ҷудо? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- **O-EQ-2:** Иҷора бо оператор — ин equipment ё crew? (сарҳад бо [./experts-crews.md](./experts-crews.md)).
- **O-EQ-3:** Overdue penalty policy ва deposit forfeiture.
- **O-EQ-4:** Maintenance scheduling — дохили ин домен ё ҷудо?

## 20. Acceptance

- [ ] O-EQ-1 (internal vs marketplace) ҳал шуд.
- [ ] Double-booking invariant (BR-EQ-1) бо тест исбот.
- [ ] Deposit/damage дар ledger immutable + reversal.
- [ ] Condition report ҳатмӣ пеш аз check-in.

> **Assumption A-EQ-1:** Паттерни concurrency айнан аз [../03-domains/bookings.md](../03-domains/bookings.md) гирифта мешавад. Номаълумҳо → Open Questions боло.
