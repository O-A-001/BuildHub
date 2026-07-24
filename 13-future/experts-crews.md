# Future: Experts & Crews Marketplace — Бозори мутахассисон ва бригадаҳо (cross-tenant, Ecosystem phase)

> **Phase: 4 — Ecosystem (дуртарин уфуқ).** Ин ҳуҷҷат ба **BuildHub Core (Phase 1, MVP) НЕ** тааллуқ дорад. Ин **чашмандоз (vision-level design)** аст — қарори сохтани он ҳанӯз **қабул нашуда** (ниг. [../DECISIONS.md](../DECISIONS.md): marketplace/микросервис ҳоло НЕ). Мақсад — аз ҳозир **сарҳади тоза (boundary)** байни домени дохилии `contractors`/`employees` ва бозори берунии cross-tenant кашидан, то дертар бе rewrite «часпонда» шавад.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок аст.

Ҳуҷҷатҳои алоқаманд:
- Домени дохилӣ: Contractors (single-tenant) → [../03-domains/contractors.md](../03-domains/contractors.md) · Employees → [../03-domains/employees.md](../03-domains/employees.md) · Construction → [../03-domains/construction.md](../03-domains/construction.md)
- Хоҳарфайлҳо: Marketplace → [./marketplace.md](./marketplace.md) · Supplier portal → [./suppliers.md](./suppliers.md) · Equipment rental → [./equipment-rental.md](./equipment-rental.md) · Ecosystem boundaries → [./ecosystem-boundaries.md](./ecosystem-boundaries.md)
- Vision/scope → [../00-vision/scope.md](../00-vision/scope.md) · Product map → [../02-product/product-map.md](../02-product/product-map.md)
- Multi-tenancy → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md) · Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Threats → [../08-security/threat-model.md](../08-security/threat-model.md)
- Терминология → [../GLOSSARY.md](../GLOSSARY.md) · Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)

---

## 1. Purpose (Мақсад)

**Experts & Crews Marketplace** — платформаи **cross-tenant** (байни ширкатҳо), ки талаботи ширкати сохтмониро ба **қувваи корӣ ва донишу маҳорати беруна** бо арзакунандагон мепайвандад. Ду синфи асосии арза:

- **Experts (мутахассисони инфиродӣ/фирмаҳо)** — engineer (муҳандис), architect (меъмор), designer (дизайнер), surveyor/geodesist (геодезист), estimator (сметачӣ), technical supervisor (техназорат). Кор — интеллектуалӣ, аксаран лоиҳавӣ/соатӣ.
- **Crews (бригадаҳо/пудратчиён)** — бригадаҳои сохтмонӣ ва subcontractor-ҳо, ки work package-и физикӣ (девор, коммуникатсия, ороиш) иҷро мекунанд. Кор — ҳаҷмӣ/этапӣ (per work package).

BuildHub ҳамчун **бозоргардон (intermediary)** амал мекунад: profile/verification, matching, hiring, шартнома/act, escrow/payout ва rating-и cross-tenant.

### Фарқи бунёдӣ аз домени дохилӣ

| | Internal `contractors`/`employees` (Operations) | Marketplace expert/crew (Ecosystem) |
|---|---|---|
| Соҳиби сабт | **Ширкат** реестри худро нигоҳ медорад | **Provider** аккаунти ягонаи худро идора мекунад |
| Дидан (visibility) | Танҳо як Tenant | Ҳама Tenant-ҳо (public profile) |
| Reputation | Рейтинги хусусӣ дар як ширкат | **Ҷамъшуда аз ҳама ширкатҳо** (cross-tenant) |
| Пул | AP ledger дохилӣ (→ [../03-domains/payments.md](../03-domains/payments.md)) | Marketplace order + commission + payout + dispute |
| Verification | Дастӣ, дохили ширкат | Марказӣ (KYC/литсензия) аз ҷониби BuildHub |

> **Сарҳад:** BuildHub Core **бе ин бозор пурра кор мекунад**. Ин **иловаи болоии opt-in** аст. Ширкат метавонад пудратчии худро дастӣ дар `contractors` нигоҳ дорад ва ҳаргиз ба marketplace дахл накунад.

Ин домен **ҷавобгар нест** барои: реестри дохилии пудратчиёни як ширкат (→ [../03-domains/contractors.md](../03-domains/contractors.md)), кормандони штатӣ (→ [../03-domains/employees.md](../03-domains/employees.md)), фурӯши масолеҳ (→ [./marketplace.md](./marketplace.md)), иҷораи техника (→ [./equipment-rental.md](./equipment-rental.md)).

## 2. Scope

**Дар доираи (in scope, Ecosystem):** provider identity/verification, public profile & portfolio, ҷустуҷӯ/matching, RFP/RFQ ба провайдер, тендер/оффер, hiring & engagement contract, milestone/act acceptance, escrow & payout, commission, rating & review, dispute.

**Берун аз доира (out of scope ҳатто дар Ecosystem):** штатбандии дохилии ширкат (payroll), омӯзиш/сертификатсияи худи BuildHub, кафолати сифати кор аз номи BuildHub (BuildHub бастаи ҳуқуқиро facilitate мекунад, на кафолат медиҳад — Open Question ҳуқуқӣ).

## 3. Actors (Актёрҳо)

- **Company (Buyer/Tenant)** — ширкати сохтмонӣ, ки эксперт/бригада меҷӯяд.
- **Provider (Expert / Crew)** — шахс ё фирмаи берунӣ бо аккаунти ягонаи cross-tenant. Нақшҳои нав: `Expert`, `Crew Lead` (ниг. [../02-product/user-roles.md](../02-product/user-roles.md) — External, future).
- **BuildHub Platform (Marketplace operator)** — verification, dispute, payout.
- Ниг. ҳамчунин Agent/Realtor ва Supplier ҳамчун провайдерҳои дигари ҳамон seam.

## 4. Definitions (Таърифҳо)

| Истилоҳ | Тавзеҳ |
|---|---|
| **Provider account** | Ҳувияти ягонаи cross-tenant (берун аз `company_id`) — ниг. §7. |
| **Engagement** | Як шартномаи кор байни Buyer ва Provider (аналоги Contract, вале cross-tenant). |
| **Work package (WP)** | Воҳиди корӣ, ки ба Crew дода мешавад (пайванд бо [../03-domains/construction.md](../03-domains/construction.md)). |
| **Act (акт)** | Санади қабули кор (акт приёмки) — асоси payout. |
| **Escrow** | Нигоҳдории муваққатии пул то қабули кор. |
| **Payout** | Пардохт ба Provider пас аз commission. |
| **Cross-tenant rating** | Рейтинги ҷамъшуда аз ҳама Buyer-ҳо. |

## 5. Business rules (Қоидаҳои асосӣ)

- **BR-EC-1.** Provider account берун аз tenant-и алоҳида аст; вале **ҳар Engagement ба як `company_id`-и мушаххас баста мешавад** ва ба Buyer-и дигар ноаён аст (изоляцияи cross-tenant ҳатто дар marketplace нигоҳ дошта мешавад — ниг. [../04-architecture/data-isolation.md](../04-architecture/data-isolation.md)).
- **BR-EC-2.** Rating cross-tenant аст, вале **матни review** метавонад PII/маълумоти ҳассоси лоиҳаро ошкор накунад (moderation/anonymization).
- **BR-EC-3.** Payout танҳо пас аз **Act-и қабулшуда** (immutable) ва бо reversal-only correction (ҳамон принсипи ledger — [../03-domains/payments.md](../03-domains/payments.md)).
- **BR-EC-4.** Verification (литсензия/дипломи муҳандис) пеш аз намоиши badge-и «verified» ҳатмист.
- **BR-EC-5.** Marketplace **бидуни** розигии ошкори Buyer маълумоти лоиҳаро ба Provider намедиҳад (data-minimization).

## 6. Boundary — чӣ гуна Core тайёр мемонад

Барои он ки ин домен дертар бе rewrite илова шавад, Core бояд аллакай инҳоро дошта бошад (ниг. [./ecosystem-boundaries.md](./ecosystem-boundaries.md)):

1. **Stable public ID** барои `Contractor`/`WorkPackage`/`Engagement`-и дохилӣ — то бо реестри marketplace map шаванд.
2. **Provider identity seam** — абстраксияи «counterparty», ки метавонад дохилӣ (single-tenant) ё маркетплейсӣ (cross-tenant) бошад (пайванд бо Open Question [Q-016](../OPEN_QUESTIONS.md) — Supplier/Contractor як модел ё ду).
3. **Event contracts** — `workpackage.assigned`, `act.accepted`, `contractor.rated` ҳамчун domain event, то marketplace ба онҳо subscribe кунад (→ [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)).
4. **Ledger seam** — пардохти пудратчии дохилӣ ва payout-и marketplace ҳарду ба ҳамон ledger-и append-only менависанд.

## 7. Data model (эскиз, FUTURE — на MVP)

```text
ProviderAccount            # cross-tenant; НЕ company_id
  id, kind(expert|crew), legal_type(individual|firm),
  display_name, specializations[], verified, kyc_status, created_at
ProviderProfile            # public
  provider_id, bio, portfolio[], service_area, rate_model(hourly|per_wp|fixed)
Engagement                 # ба ЯК company_id баста
  id, company_id, provider_id, project_ref, scope, price, currency,
  status(draft|offered|active|delivered|closed|disputed), created_at
EngagementMilestone / Act  # асоси payout; act immutable
MarketplaceOrder / Payout / Commission   # ledger cross-tenant
Rating                     # cross-tenant, moderated
  provider_id, company_id(scored_by), score, review, moderated
```

> Диққат: `ProviderAccount` **бе `company_id`** аст — ин истиснои қоидаи умумии tenant-isolation аст ва бояд дар сатҳи алоҳидаи schema/сервис ҷойгир шавад, на дар доираи tenant-scoped manager-и Core (ниг. [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md)).

## 8. Security & Audit

- **Cross-tenant leakage = CRITICAL** (→ [../08-security/threat-model.md](../08-security/threat-model.md)): Provider набояд маълумоти Buyer-и Аро ба Buyer-и Б интиқол диҳад; hiring/act/rating бояд scope-и tenant-ро нигоҳ доранд.
- Verification/KYC → хатари жалолати ҳувият; audit-и ҳатмии verification decision.
- Payout/commission/dispute → ҳамаи амалҳои молиявӣ audited ва reversal-only (→ [../03-domains/audit.md](../03-domains/audit.md)).

## 9. Risks (Хатарҳо)

| Хатар | Severity | Камкунӣ |
|---|---|---|
| Изоляцияи cross-tenant дар marketplace вайрон шавад | Critical | Provider identity-ро аз tenant scope ҷудо; тестҳои isolation-и махсус |
| Масъулияти ҳуқуқии BuildHub барои сифати кор | High | BuildHub = facilitator, на кафил; шартҳои истифода; Open Question ҳуқуқӣ |
| Marketplace liquidity (тухму мурғ) кам | High | Аввал дар доираи internal contractors арзиш дод; opt-in |
| Over-engineering-и Core барои bozori ҳанӯз ноисбот | Medium | Танҳо seam/boundary, НЕ implementation дар Core |

## 10. Open questions

- Q-016 (Supplier/Contractor як модел ё ду) → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) — бевосита ба provider identity seam таъсир мекунад.
- Эътибори ҳуқуқии engagement/act cross-tenant дар TJ (пайванд бо [Q-006](../OPEN_QUESTIONS.md) e-signature).
- Модели commission/payout ва data-residency барои пули cross-tenant.
- Оё rating бояд public-и пурра бошад ё танҳо ба Buyer-и потенсиалӣ?

## 11. Acceptance criteria (барои оғози Ecosystem phase, НЕ ҳозир)

- [ ] Provider identity аз tenant scope ҷудо тарҳрезӣ шудааст.
- [ ] Engagement ба `company_id` баста ва cross-tenant isolation тест шудааст.
- [ ] Payout/commission ба ledger-и append-only менависад.
- [ ] Core seam-ҳо (stable ID, events, ledger) аллакай мавҷуданд ва rewrite лозим нест.

> **Ёдрас:** ҳоло implementation НЕ. Ин файл танҳо boundary-ро сабт мекунад, то Core-ро дар оянда набандад.
