# BuildHub — OPEN QUESTIONS (Саволҳои кушод)

> **Мақсад.** Ин ҷо саволҳои **ҳалношуда**-ро нигоҳ медорем, ки ба меъморӣ ё скоуп таъсир доранд. Фарқи муҳим: **Assumption** = мо чизе тахмин карда, пеш меравем ([ASSUMPTIONS.md](ASSUMPTIONS.md)); **Open Question** = мо то ҷавоб гирифтан пеш рафта наметавонем ё хатари калон дорем.
>
> **Формат.** Ҳар савол: **ID** (`Q-NNN`), матн, **Чаро муҳим** (таъсир ба меъморӣ/бизнес), **Кӣ бояд ҷавоб диҳад** (нақш/тараф), **Blocker-и кадом phase** (кай ҳалли он ҳатмист), **Ҳолат** (`open|answered|deferred`).
>
> **Phase-ҳо:** `Core` (MVP, Фазаи 1) · `Operations` · `Intelligence(AI)` · `Ecosystem`.
>
> Ҳангоми ҷавоб гирифтан: савол ба [DECISIONS.md](DECISIONS.md)/[14-decisions/](14-decisions/) кӯчонида, ин ҷо `answered` (бо линки ADR) гузошта мешавад.

## Хулосаи саволҳо

| ID | Мавзӯъ | Домен | Blocker phase | Ҳолат |
|---|---|---|---|---|
| Q-001 | Provisioning/onboarding-и tenant | Multi-tenancy | Core | open |
| Q-002 | Курс ва multi-currency дар Contract | Pricing/Currency | Core | open |
| Q-003 | SMS gateway-и TJ (провайдер) | Auth/Notify | Core | open |
| Q-004 | Тафсили OTP-и Customer | Auth | Core | open |
| Q-005 | Интеграцияи пардохт (банк/шлюз) | Payments | Core→Operations | open |
| Q-006 | Эътибори ҳуқуқии e-signature дар TJ | Contracts | Operations | open |
| Q-007 | Стеки генератсияи PDF | Documents | Core | open |
| Q-008 | Интеграцияи Telegram | Notify | Operations | open |
| Q-009 | Offline режим дар mobile (Flutter) | Mobile | Ecosystem | deferred |
| Q-010 | Retention/PII мутобиқи қонуни TJ | Legal/Security | Core | open |
| Q-011 | Модели нарх ва таърихи нарх | Pricing | Core | open |
| Q-012 | Ҳадди тасдиқи тахфиф (discount) | Sales | Core | open |
| Q-013 | Custom roles ё танҳо system roles | AuthZ | Core | open |
| Q-014 | Workflow-и умумии Approval | Platform | Operations | open |
| Q-015 | Умқи муҳосиба (double-entry?) | Finance | Operations | open |
| Q-016 | Модели Supplier/Contractor | Procurement | Operations | deferred |
| Q-017 | Virus scan-и файлҳо | Security | Core→Operations | open |
| Q-018 | Экспорт/офбординги маълумоти tenant | Multi-tenancy | Core | open |

---

## Multi-tenancy

### Q-001 — Provisioning ва onboarding-и tenant чӣ гуна аст?
Ҳангоми пайдо шудани Company-и нав кӣ ва чӣ гуна онро месозад — super-admin дастӣ, худхизматрасонӣ (self-service signup), ё созишномаи фурӯш? Оё seed-и оғозӣ (нақшҳои пешфарз, config) автоматӣ аст?

- **Чаро муҳим.** Ба модели super-admin app, ҷараёни аввалияи маълумот ва изоляцияи tenant таъсир мерасонад; агар self-service бошад, verification/anti-abuse лозим.
- **Кӣ бояд ҷавоб диҳад.** Product owner + тими бизнес/фурӯш.
- **Blocker.** `Core` (super-admin ва Company setup дар MVP).

### Q-018 — Экспорт ва офбординги маълумоти tenant чӣ гуна аст?
Агар Company хоҳад системаро тарк кунад, маълумоташро чӣ гуна мегирад (экспорт)? Оё ҳазфи tenant «нарм» аст ё «сахт»? Backup-ҳо изоляцияи tenant-ро нигоҳ медоранд?

- **Чаро муҳим.** Ба GDPR-монанди талаботи ҳуқуқӣ ([Q-010](#q-010--retentionpii-мутобиқи-қонуни-tj-чӣ-гуна-аст)), эътимоди муштарӣ ва меъмории backup таъсир мекунад.
- **Кӣ бояд ҷавоб диҳад.** Product owner + ҳуқуқшинос + DevOps.
- **Blocker.** `Core` (ҳадди ақал сиёсати ҳазф/экспорт ҳангоми go-live).

---

## Pricing / Currency

### Q-002 — Курси асъор ва multi-currency дар як Contract чӣ гуна коркард мешавад?
Нарх бо USD муайян, вале пардохт бо TJS (бо курс) — оё лозим аст? Агар ҳа, курс дар кадом лаҳза «қулф» мешавад (Booking? Contract? ҳар Payment?)? Оё snapshot-и курс нигоҳ дошта мешавад?

- **Чаро муҳим.** Ба модели PaymentPlan/Payment/Allocation, ҳисоби қарз ва гузоришот бевосита таъсир мекунад; бо принсипи Decimal/immutable-ledger алоқаманд → [ASSUMPTIONS A-005](ASSUMPTIONS.md), [GLOSSARY §5](GLOSSARY.md#5-молия).
- **Кӣ бояд ҷавоб диҳад.** Муҳосиб/CFO-и муштарӣ + product owner.
- **Blocker.** `Core` (Contract ва Payment дар MVP).

### Q-011 — Модели нарх ва таърихи тағйири нарх чӣ гуна аст?
Нарх per-Unit собит аст ё per-m²? Оё нархнома (price list) версиядор аст? Ҳангоми тағйири нарх Booking/Contract-и мавҷуд snapshot-и нархро нигоҳ медоранд (бешубҳа ҳа), вале каталог чӣ? Оё нарх аз рӯи ошёна/навъ формулавӣ аст?

- **Чаро муҳим.** Ба модели Unit pricing, Chessboard ва гузориши даромад таъсир мекунад.
- **Кӣ бояд ҷавоб диҳад.** Тими фурӯш/ценообразование-и муштарӣ + product.
- **Blocker.** `Core` (Unit pricing дар MVP).

### Q-012 — Ҳадди тасдиқи тахфиф (discount approval) чӣ гуна муайян мешавад?
То кадом % / маблағ тахфиф бе Approval иҷозат аст, аз кадом сарҳад тасдиқ лозим, ва кӣ тасдиқ мекунад (нақш/scope)? Оё ҳадҳо per-Company танзимшавандаанд?

- **Чаро муҳим.** Асоси модули discount approval-и MVP; ба permission-ҳо ва Approval workflow таъсир мекунад → [GLOSSARY Approval](GLOSSARY.md#approval--тасдиқ), [02-product/business-rules.md](02-product/business-rules.md).
- **Кӣ бояд ҷавоб диҳад.** Product owner + тими фурӯши муштарӣ.
- **Blocker.** `Core` (discount approval дар MVP).

---

## Auth / Notifications

### Q-003 — Кадом SMS gateway-и TJ истифода мешавад?
Барои OTP ва огоҳиномаҳои SMS кадом провайдери маҳаллӣ (масалан оператор/агрегатори TJ)? Нарх, delivery rate, латентӣ, API, дастгирии рақамҳои TJ?

- **Чаро муҳим.** Портали Customer (phone + OTP) аз ин вобаста аст; агар боэътимод набошад, ба Telegram/email fallback гузаштан лозим → [ASSUMPTIONS A-009](ASSUMPTIONS.md), [A-020](ASSUMPTIONS.md).
- **Кӣ бояд ҷавоб диҳад.** Тими техникӣ + бизнес (шартнома бо провайдер).
- **Blocker.** `Core` (Customer Portal login дар MVP).

### Q-004 — Тафсилоти OTP-и Customer чӣ гуна аст?
Дарозии код (4/6 рақам), мӯҳлати эътибор (TTL), шумораи кӯшишҳо, rate-limit/anti-brute-force, cooldown байни resend, fallback ҳангоми нарасидани SMS?

- **Чаро муҳим.** Ба амният (brute-force OTP) ва UX-и login-и Customer таъсир мекунад → [08-security/threat-model.md](08-security/threat-model.md), [GLOSSARY Customer](GLOSSARY.md#customer--харидор-бо-портал-mvp).
- **Кӣ бояд ҷавоб диҳад.** Security architect + product.
- **Blocker.** `Core`.

### Q-008 — Оё интеграцияи Telegram лозим аст?
Telegram барои огоҳиномаҳо (пардохт, статуси Booking) ё ҳатто OTP/бот-портал? Ин дар TJ маъмул аст. Оё дар MVP ё баъд?

- **Чаро муҳим.** Метавонад вобастагӣ ба SMS-ро кам кунад; ба notification-matrix ва integration layer таъсир мекунад → [02-product/notification-matrix.md](02-product/notification-matrix.md).
- **Кӣ бояд ҷавоб диҳад.** Product owner.
- **Blocker.** `Operations` (пешбинишуда берун аз MVP; тасдиқ лозим).

---

## Payments

### Q-005 — Интеграцияи пардохт (банк/шлюз) чӣ гуна ва кай?
Дар MVP пардохтҳо дастӣ сабт мешаванд (cash/bank). Оё дар оянда интеграцияи бонкӣ (виписка/statement import) ё эквайринг лозим аст? Кадом банкҳои TJ? Гейти пардохти худӣ дар NOT-IN-MVP аст.

- **Чаро муҳим.** Ба модели Payment/Cashbox/reconciliation ва roadmap таъсир мекунад; акнун сабт кардан меъмориро тайёр нигоҳ медорад.
- **Кӣ бояд ҷавоб диҳад.** Product + бизнес + бонкҳои шарик.
- **Blocker.** `Operations` (дар Core пардохт дастӣ; интеграция баъд).

---

## Contracts / Documents

### Q-006 — Эътибори ҳуқуқии имзои электронӣ (e-signature) дар TJ чӣ гуна аст?
Оё имзои электронӣ/рақамӣ дар Тоҷикистон барои Contract эътибори ҳуқуқӣ дорад? Кадом стандарт (ЭЦП миллӣ)? Ё Contract бояд коғазӣ имзо ва баъд скан карда шавад?

- **Чаро муҳим.** Ба ҷараёни Contract (signed_at, ҳолати `signed`) ва модули ҳуҷҷат таъсир мекунад → [GLOSSARY Contract](GLOSSARY.md#contract--шартнома-mvp).
- **Кӣ бояд ҷавоб диҳад.** Ҳуқуқшинос-и TJ + product.
- **Blocker.** `Operations` (дар Core эҳтимол scan-и имзои дастӣ кофист).

### Q-007 — Кадом стеки генератсияи PDF истифода мешавад?
Барои Receipt (квитанция) ва Contract PDF кадом равиш — server-side (масалан WeasyPrint/wkhtmltopdf/ReportLab) ё service-и алоҳида? Дастгирии шрифтҳои кириллӣ (тоҷикӣ) ва template-ҳои бисёрзабона?

- **Чаро муҳим.** Receipt-и MVP PDF талаб мекунад; интихоб ба Celery task, шрифт ва template таъсир мекунад → [GLOSSARY Receipt](GLOSSARY.md#receipt-квитанция--квитансия-mvp).
- **Кӣ бояд ҷавоб диҳад.** Тими техникӣ (backend).
- **Blocker.** `Core` (Receipts дар MVP).

### Q-017 — Оё virus scan-и файлҳои боркардашуда лозим аст ва кай?
Ҳангоми upload-и Document (паспорт, PDF) сканкунии вирус (масалан ClamAV) татбиқ мешавад? Дар MVP ё баъд? Синхронӣ (пеш аз дастрасӣ) ё async?

- **Чаро муҳим.** Хатари амниятӣ (malware дар storage-и муштарак); ҳоло recommended/future → [GLOSSARY Document](GLOSSARY.md#document--ҳуҷҷат--файл-mvp), [08-security/threat-model.md](08-security/threat-model.md).
- **Кӣ бояд ҷавоб диҳад.** Security architect.
- **Blocker.** `Core→Operations` (хатарро дар go-live баҳо додан).

---

## Legal / Security

### Q-010 — Retention/PII мутобиқи қонуни TJ чӣ гуна аст?
Қонунгузории Тоҷикистон оид ба ҳифзи маълумоти шахсӣ (PII) ва нигоҳдории ҳуҷҷатҳои молиявӣ чӣ талаб мекунад — мӯҳлати ҳатмии нигоҳдорӣ, ҳуқуқи «фаромӯшӣ», ризоияти (consent) коркард, data residency?

- **Чаро муҳим.** Ба retention-и audit/Payment, ҳазфи Client ва ҷойгиршавии storage таъсир мекунад → [ASSUMPTIONS A-013](ASSUMPTIONS.md), [A-017](ASSUMPTIONS.md).
- **Кӣ бояд ҷавоб диҳад.** Ҳуқуқшинос-и TJ + security architect.
- **Blocker.** `Core` (ҳадди ақал сиёсати consent/retention ҳангоми go-live).

---

## AuthZ / Platform

### Q-013 — Ширкат метавонад Role-и custom созад ё танҳо system roles?
Оё Company танҳо нақшҳои пешфарзи система-ро истифода мебарад, ё метавонад нақшҳои дилхоҳ бо маҷмӯи permission-и худ созад? Ин ба UI-и идоракунии нақш ва модели маълумот таъсир мекунад.

- **Чаро муҳим.** Custom roles мураккабии RBAC ва экрани идоракуниро зиёд мекунад → [GLOSSARY Role](GLOSSARY.md#role--нақш-mvp), [02-product/user-roles.md](02-product/user-roles.md).
- **Кӣ бояд ҷавоб диҳад.** Product owner + architect.
- **Blocker.** `Core` (Roles/Permissions дар MVP).

### Q-014 — Workflow-и умумии Approval лозим аст ё танҳо discount?
Дар MVP танҳо discount approval ҳаст. Оё дертар workflow-и умумии бисёрзинагӣ (масалан барои PurchaseRequest, Refund, тағйири Contract) лозим мешавад? Агар ҳа, акнун абстраксияи умумӣ созем ё не?

- **Чаро муҳим.** Тарҳи бармаҳали абстраксия аз refactor-и калон эмин медорад; вале over-engineering-и MVP хатар аст → [GLOSSARY Approval](GLOSSARY.md#approval--тасдиқ).
- **Кӣ бояд ҷавоб диҳад.** Architect + product.
- **Blocker.** `Operations` (дар Core танҳо discount).

---

## Finance / Procurement (асосан баъд аз MVP)

### Q-015 — Умқи муҳосиба чӣ қадар аст (double-entry?)
Оё BuildHub ба муҳосибаи пурраи дукарата (double-entry) мегузарад, ё танҳо ledger-и содаи пардохт/касса кофист? Интеграция бо системаи муҳосибии беруна (1С ва ғ.)?

- **Чаро муҳим.** Ба модели Ledger таъсири бунёдӣ дорад; advanced accounting дар NOT-IN-MVP аст → [GLOSSARY Ledger](GLOSSARY.md#ledger--дафтари-муҳосибӣ-mvp-базавӣ--later-пурра), [ASSUMPTIONS A-013](ASSUMPTIONS.md).
- **Кӣ бояд ҷавоб диҳад.** CFO-и муштарӣ + product.
- **Blocker.** `Operations` (дар Core ledger-и сода).

### Q-016 — Supplier ва Contractor як модел ё ду модели ҷудогона?
Оё Supplier (таъминкунандаи мол) ва Contractor (пудратчии кор) навъҳои як модели умумии `Counterparty`/`Partner` мебошанд ё моделҳои алоҳида? Client ҳам ба ин умумият дохил мешавад?

- **Чаро муҳим.** Ба модели маълумоти procurement/HR ва такрори код таъсир мекунад → [GLOSSARY Supplier/Contractor](GLOSSARY.md#contractor--пудратчӣ-later).
- **Кӣ бояд ҷавоб диҳад.** Architect + domain expert.
- **Blocker.** `Operations` (procurement берун аз MVP).

---

## Mobile

### Q-009 — Режими offline дар mobile (Flutter) лозим аст?
Аппликацияи Flutter (оянда) — оё режими offline (масалан ворид кардани DailyReport дар майдони бе интернет, баъд sync) лозим аст? Ин ба conflict resolution ва API таъсири калон дорад.

- **Чаро муҳим.** Offline-sync яке аз мураккабтарин талаботҳост; агар лозим бошад, API-ро аз аввал ба он омода кардан беҳтар аст → [ASSUMPTIONS A-011](ASSUMPTIONS.md).
- **Кӣ бояд ҷавоб диҳад.** Product owner (пас аз тасдиқи скоуп-и mobile).
- **Blocker.** `Ecosystem` (mobile оянда; ҳозир deferred).

---

## Робита бо ҳуҷҷатҳои дигар

- Фарзияҳо → [ASSUMPTIONS.md](ASSUMPTIONS.md)
- Истилоҳот → [GLOSSARY.md](GLOSSARY.md)
- Қарорҳо → [DECISIONS.md](DECISIONS.md) · [14-decisions/](14-decisions/)
- Қоидаҳои корӣ → [02-product/business-rules.md](02-product/business-rules.md)
- Нақшҳо/иҷозатҳо → [02-product/user-roles.md](02-product/user-roles.md) · [02-product/permissions-matrix.md](02-product/permissions-matrix.md)
- Инвариантҳо → [05-data/invariants.md](05-data/invariants.md)
- Амният → [08-security/threat-model.md](08-security/threat-model.md)
- Хатоҳо/idempotency → [06-api/errors.md](06-api/errors.md)
- Огоҳиномаҳо → [02-product/notification-matrix.md](02-product/notification-matrix.md)
