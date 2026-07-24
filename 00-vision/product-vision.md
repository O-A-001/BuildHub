# BuildHub — Product Vision (Дурнамои маҳсулот)

> Ҳуҷҷати сатҳи болоӣ. Ин ҷо "чаро" ва "ба куҷо" муайян мешавад, на "чӣ тавр" (техникӣ).
> Истилоҳот → [../GLOSSARY.md](../GLOSSARY.md) · Қарорҳо → [../DECISIONS.md](../DECISIONS.md) · Фарзияҳо → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Саволҳои кушода → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)

---

## 1. Purpose (Мақсади ҳуҷҷат)

Ин ҳуҷҷат дурнамои маҳсулот, ваъдаи асосӣ, north-star metric ва сарҳади равшани "чӣ ҳаст / чӣ нест"-и **BuildHub**-ро муайян мекунад. Он ҳамчун нуқтаи ягонаи мувофиқат (single point of alignment) барои product, engineering ва фурӯш хизмат мекунад: ҳар як feature-и пешниҳодшуда бояд бо ин дурнамо санҷида шавад. Ҳуҷҷат ҷузъиёти техникиро такрор намекунад — онҳо дар домейнҳо ([../03-domains/](../03-domains/)) ва архитектура ([../04-architecture/](../04-architecture/)) ҳастанд.

## 2. Vision (Дурнамо)

**BuildHub** платформаи ягонаи multi-tenant SaaS барои идоракунии ширкатҳои сохтмонӣ ва девелоперони амволи ғайриманқул (real estate developers) дар Тоҷикистон ва минтақаи CIS аст.

Дурнамо: **як девелопер тамоми давраи ҳаёти объектро — аз аввалин дархости муштарӣ то супоридани калид (handover) — дар як система идора кунад**, бидуни он ки маълумот дар байни Excel, WhatsApp, дафтарҳои коғазӣ ва хотираи кормандон пароканда шавад.

Мушкилоти реша, ки моро ба вуҷуд овард, дар [problem-statement.md](problem-statement.md) муфассал шарҳ дода шудааст.

## 3. The Promise (Ваъдаи асосӣ)

> **"Аз дархости аввал то супоридани калид — ҳама дар як платформа."**
> (Русӣ: «От первой заявки до передачи ключей — всё на одной платформе».)

Ин ваъда се чизро кафолат медиҳад:

1. **Ягонагӣ (Unified).** Lead, Client, Unit, Booking, Contract, Payment — ҳама дар як database бо алоқаи возеҳ, на дар файлҳои алоҳида.
2. **Назорат (Control).** Ҳар як тағйирот сабт мешавад (audit log), ҳар як пардохт назоратшаванда, ҳар як бронь як манбаи ҳақиқат дорад.
3. **Шаффофият (Transparency).** Owner ҳолати воқеии фурӯш ва пардохтро дар вақти воқеӣ (real-time) мебинад; Customer ҳолати объект ва пардохти худро дар portal мебинад.

## 4. North Star Metric

North-star metric — ченаки ягона, ки арзиши воқеии расонидашударо ба муштарӣ инъикос мекунад ва тими маҳсулотро равона мекунад.

- **North Star (номзади асосӣ): "Adjusted GMV managed on platform"** — ҳаҷми умумии арзиши шартномаҳо (Contract value) ва пардохтҳо (Payment), ки воқеан тавассути BuildHub идора мешаванд, дар давраи муайян, барои ҳар як фаъол Company.
  - **Rationale:** Ин ченак ҳам паҳнои қабул (adoption) ва ҳам чуқурии истифодаро (depth) инъикос мекунад — ширкат вақте GMV-и худро ба система месупорад, ки воқеан ба он бовар кунад. Ин vanity metric (масалан "шумораи sign-up") нест.
  - **Trade-off:** Дер ба ҳаракат медарояд (lagging indicator) — шартнома ва пардохт баъд аз онбординг рух медиҳанд, пас барои санҷиши сареъи гипотезаҳо суст аст.
  - **Risk:** Метавонад ба чанд ширкати калон вобаста шавад (concentration risk); бояд ҳамроҳи "шумораи active companies" дида шавад.
  - **Alternative (рад/такмилӣ):** "Weekly Active Sales users" ҳамчун input metric нигоҳ дошта мешавад, зеро он зудтар аксуламал медиҳад ва пешгӯии GMV-ро таъмин мекунад — вале он ба танҳоӣ арзиши пулиро исбот намекунад.

> **Assumption A-VIS-1:** GMV-ро мо аз рӯи Contract value ва Payment records-и дохили система ҳисоб мекунем; интеграцияи бонкӣ дар MVP нест, пас пардохт бо тасдиқи дастӣ (manual confirmation) ворид мешавад. Ниг. [../ASSUMPTIONS.md](../ASSUMPTIONS.md).
> **Open Question OQ-VIS-1:** Оё north-star бояд бо TJS ба USD табдил шавад ё ба воҳиди "нормализатсияшуда"? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

## 5. Product Phases (Марҳилаҳои маҳсулот)

Рушд дар чор марҳила сохта мешавад. **Марҳилаи 1 (Core) = MVP.** Ҳар марҳилаи баъдӣ бар марҳилаи қаблӣ бунёд мешавад; марҳилаҳо ба ҳам омехта намешаванд.

### Phase 1 — BuildHub Core (система дохилӣ) — MVP
Асос: multi-tenancy, домейни амволи ғайриманқул (Project → Building → Block → Entrance → Floor → Unit), CRM, Booking/Contract/Payment, Customer Portal (basic), audit ва localization (TJ/RU).

- **Ҳадаф:** Ширкат Excel/WhatsApp-ро барои фурӯш ва CRM бо BuildHub иваз кунад.
- **Value proof:** гум нашудани lead, набудани double-booking, назорати пардохт. Ниг. [value-proposition.md](value-proposition.md).
- **Scope-и пурра:** ниг. бахши §7 ва roadmap → [../12-roadmap/](../12-roadmap/).

### Phase 2 — Operations (иҷрои сохтмон)
Идоракунии иҷрои воқеии сохтмон: наврӯзи корҳо, прогресси сохтмон (construction progress), смета (смета / estimate), масолеҳ ва анбор (materials & warehouse), пудратчиён (contractors), acts of work.

- **Ҳадаф:** пайвастани фурӯш ба воқеияти майдони сохтмон (site) — Owner прогресси ҳақиқиро дар баробари фурӯш мебинад.
- **Вобастагӣ:** Core бояд стабил бошад; Unit ва Project аллакай манбаи ҳақиқат бошанд.

### Phase 3 — Intelligence (AI / таҳлил)
Таҳлили пешгӯишаванда: pipeline forecasting, sales analytics, price optimization, lead scoring, anomaly detection дар пардохтҳо.

- **Ҳадаф:** аз "сабти маълумот" ба "тавсияи қарор" гузаштан.
- **Вобастагӣ:** Phase 1+2 бояд ҳаҷми кофии маълумоти тоза дошта бошанд — AI бе data foundation кор намекунад. AI дар MVP **нест**.

### Phase 4 — Ecosystem (экосистема)
Кушодани платформа ба берун: marketplace, интеграцияи бонкӣ ва ипотека (mortgage), суғурта (insurance), public API барои шарикон, mobile app (Flutter).

- **Ҳадаф:** BuildHub-ро аз "система" ба "платформа"-и минтақавӣ табдил додан.
- **Ҳамаи ин дар MVP нест** ва дар [../13-future/](../13-future/) нигоҳ дошта мешавад.

| Phase | Ном | Диққати асосӣ | Дар MVP? |
|-------|-----|----------------|----------|
| 1 | Core | CRM + фурӯши амлок + пардохт + portal | **Ҳа (MVP)** |
| 2 | Operations | иҷрои сохтмон, смета, анбор | Не |
| 3 | Intelligence | AI, forecasting, analytics | Не |
| 4 | Ecosystem | marketplace, bank, mortgage, public API, mobile | Не |

> **Decision (rationale/trade-off/risk/alternative):**
> - **Rationale:** Ширкатҳои сохтмонии TJ/CIS аввал ба назорати фурӯш ва пардохт эҳтиёҷ доранд, на ба AI. Аввал арзиши равшан, баъд мураккабӣ.
> - **Trade-off:** Рақибони калонтар метавонанд "AI-first" эълон кунанд ва диққати бозорро гиранд; мо суст оғоз мекунем, вале мустаҳкам.
> - **Risk:** Ширкат метавонад Phase 2-ро "хеле дер" ҳисоб кунад ва аз рақиби ERP-и мукаммал истифода барад.
> - **Alternative (рад шуд):** "Ҳамаро якбора" (big-bang ERP) — рад шуд, зеро хатари ноком, буҷаи калон ва набудани focus дорад.

## 6. Target market & tenant model

- **Муштарӣ (ICP):** девелоперон ва ширкатҳои сохтмонии хурду миёна дар TJ ва CIS, ки объектҳои бисёрхонагӣ (residential/commercial) месозанд ва мефурӯшанд.
- **Модели tenancy:** Company = Tenant. Як instance-и BuildHub ба бисёр ширкат хизмат мекунад (multi-tenant, shared database + shared schema). Ҷудокунии маълумот бо `company_id` кафолат дода мешавад; cross-tenant дастрасӣ = хатари CRITICAL. Ниг. [../04-architecture/](../04-architecture/) ва [../08-security/threat-model.md](../08-security/threat-model.md).

> **Terminology reminder:** Lead ≠ Client ≠ Customer; Booking ≠ Contract ≠ Sale. Ин фарқиятҳо дар тамоми маҳсулот қатъӣ нигоҳ дошта мешаванд → [../GLOSSARY.md](../GLOSSARY.md).

## 7. What it IS (Чӣ ҳаст) — Phase 1 scope

BuildHub Core (MVP) инҳоро дар бар мегирад:

- **Multi-tenancy & идоракунии ширкат:** Company, филиалҳо (branches), Users, Roles, Permissions (RBAC + scope). Ниг. [../02-product/user-roles.md](../02-product/user-roles.md), [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).
- **Домейни амволи ғайриманқул:** Project → Building → Block → Entrance (подъезд) → Floor → Unit; нархгузории Unit; **Chessboard (шахматка)** — намоиши визуалии ҳолати ҳамаи Unit-ҳо.
- **CRM:** Lead, Client, Activities (занг/вохӯрӣ/вазифа), воронкаи фурӯш (sales funnel).
- **Фурӯш:** Booking (нигоҳдории муваққатӣ), тасдиқи тахфиф (discount approval), Contract, Payment schedule, Payment, Receipt (квитансия).
- **Каталоги оммавӣ (Public catalog)** ва **Customer Portal (basic)** — Customer ҳолати объект ва графики пардохти худро мебинад.
- **Асосҳо:** Dashboard, Notifications, Audit log, Excel import, localization (TJ + RU), responsive web, REST API (`/api/v1/`).

Рӯйхати пурраи entity → [../05-data/entity-catalog.md](../05-data/entity-catalog.md); endpoint → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md).

## 8. What it is NOT (Чӣ нест) — сарҳади равшан

Барои нигоҳ доштани focus, инҳо **дар MVP нестанд** ва набояд ба Phase 1 дохил карда шаванд:

- AI, machine learning, forecasting, lead scoring (→ Phase 3).
- Ecosystem/marketplace, интеграцияи бонкӣ, ипотека (mortgage), суғурта (insurance) (→ Phase 4).
- Microservices — меъморӣ **Modular Monolith** аст, на microservices (→ ниг. [../DECISIONS.md](../DECISIONS.md)).
- BIM, Digital Twin, blockchain, drone, face recognition.
- Payment gateway-и худӣ (own payment gateway) — пардохт бо тасдиқи дастӣ сабт мешавад.
- No-code builder ва advanced accounting (бухгалтерияи пурраи молиявӣ).
- Mobile app (Flutter) — future; вале ҳамон API-ро истифода мебарад.

> Ин рӯйхат "ҳеҷ гоҳ" нест — балки "ҳоло не". Идеяҳо дар [../13-future/](../13-future/) захира мешаванд, то scope-и MVP тоза монад.

## 9. Guiding principles (Принсипҳои роҳнамо)

1. **Ягонагии маълумот пеш аз ҳама.** Як entity — як манбаи ҳақиқат. Такрори маълумот манъ.
2. **Ledger-like ва immutable дар ҷои муҳим.** Payment ва stock — иваз намешаванд; ислоҳ = reversal (сторно), на таҳрири хомӯш.
3. **Tenant isolation муқаддас.** Ҳеҷ гоҳ маълумоти байни Company-ҳо омехта намешавад.
4. **Арзиши равшан пеш аз мураккабӣ.** Ҳар feature бояд ба ваъдаи §3 хизмат кунад.
5. **Developer-usable docs.** Ҳуҷҷат амалӣ, аниқ, cross-linked — на матни умумии холӣ.

## 10. Risks (Хатарҳо)

| Хатар | Таъсир | Коҳиш (mitigation) |
|-------|--------|---------------------|
| Ширкатҳо ба тарки Excel омода нестанд (change resistance) | Adoption паст | Excel import осон; онбординги роҳбаладишуда; ба ҷои "ҳама якбора" қадам ба қадам |
| Scope creep аз Phase 2/3 ба MVP | Дер шудани launch | Сарҳади §8 қатъӣ; идеяҳо → [../13-future/](../13-future/) |
| Хатои tenant isolation | Фаъолиятро нобуд мекунад (trust) | Tenant-scoped manager + тест; ниг. [../08-security/threat-model.md](../08-security/threat-model.md) |
| Вобастагӣ ба чанд ширкати калон (GMV concentration) | North-star ноустувор | Пайгирии active companies ҳамроҳ бо GMV |
| Рақиб бо "AI-first" маркетинг | Дарки бозор | Позитсиякунӣ дар назорати воқеӣ, на ваъдаи AI; ниг. [value-proposition.md](value-proposition.md) |

## 11. Open questions

- **OQ-VIS-1:** Воҳиди north-star (TJS/USD/normalized)? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- **OQ-VIS-2:** Оё Phase 2 (Operations) барои баъзе ICP пеш аз Phase 3 ҳатмист, ё модулӣ фурӯхта мешавад?
- **OQ-VIS-3:** Модели нархгузории SaaS (per-seat / per-Company / per-Unit managed) — то launch муайян нашуда.

## 12. Acceptance criteria (Меъёри қабули ин ҳуҷҷат)

Ин ҳуҷҷат "хуб" ҳисоб мешавад, агар:

- [ ] Ваъдаи ягона (§3) ба ҳар як тими маҳсулот равшан бошад ва дар маркетинг такрор шавад.
- [ ] Ҳар як feature-и пешниҳодшуда бо §7/§8 санҷида шавад (in-scope ё out-of-scope).
- [ ] North-star (§4) дар dashboard-и дохилӣ ченшаванда бошад.
- [ ] Ҳеҷ марҳила (§5) бидуни стабилии марҳилаи қаблӣ оғоз нашавад.
- [ ] Ҳамаи истилоҳот ба [../GLOSSARY.md](../GLOSSARY.md) мувофиқ бошанд.

## 13. Related documents

- Мушкилот → [problem-statement.md](problem-statement.md)
- Арзиши пешниҳодӣ → [value-proposition.md](value-proposition.md)
- Роҳҳо (roles) → [../02-product/user-roles.md](../02-product/user-roles.md)
- Қоидаҳои бизнес → [../02-product/business-rules.md](../02-product/business-rules.md)
- Роҳнамо (roadmap) → [../12-roadmap/](../12-roadmap/)
- Қарорҳо → [../DECISIONS.md](../DECISIONS.md) · ADR → [../14-decisions/](../14-decisions/)
