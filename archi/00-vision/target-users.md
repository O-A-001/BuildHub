# Target Users — Персонаҳо ва бозори мақсаднок

> Ҷузъи `00-vision`. Ин ҳуҷҷат муайян мекунад, ки BuildHub Core **барои кӣ** сохта мешавад, дар **кадом бозор** кор мекунад ва ҳар як персона чӣ **эҳтиёҷот** ва чӣ **эътироз (objection)** дорад. Ин манбаи асосии тасмимҳои product ва UX аст.
>
> Истилоҳот → [../GLOSSARY.md](../GLOSSARY.md) · Нақшҳо (roles) → [../02-product/user-roles.md](../02-product/user-roles.md) · Иҷозатҳо → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md)

---

## 1. Purpose (Мақсад)

Муайян кардани **гурӯҳҳои истифодабарандаи ҳадаф** барои Phase 1 (BuildHub Core), то ки:
- product тасмимҳо ба воқеияти корбар асос ёбанд, на ба тахмин;
- MVP scope (нигаред [scope.md](./scope.md)) бо дарди воқеии ин персонаҳо мувофиқат кунад;
- success-metrics (нигаред [success-metrics.md](./success-metrics.md)) ба рафтори ҳамин персонаҳо баста шаванд.

Ин ҳуҷҷат **қарори бозорро (go-to-market)** намесозад ва нархгузориро муайян намекунад — он танҳо **кӣ** ва **чаро**-ро тавсиф мекунад.

## 2. Scope (Дохил / Берун)

**Дохил:** персонаҳои асосии дохилии ширкати сохтмонӣ (Company = Tenant), персонаи харидор (Customer) дар доираи Customer Portal, персонаи оператори платформа (super-admin).

**Берун:** сегментатсияи пурраи маркетингӣ, tam/sam/som ҳисоб, стратегияи нарх, каналҳои фурӯш. Инҳо ҳуҷҷатҳои ҷудогонаанд ва дар ин ҷо такрор намешаванд.

## 3. Профили ширкати ҳадаф (Ideal Customer Profile)

| Параметр | Тавсиф |
|---|---|
| Намуди бизнес | Ширкати сохтмонӣ ва девелопери амволи ғайриманқул (residential + commercial) |
| Модели фурӯш | Фурӯши unit-ҳо (квартира/офис/retail) — нақдӣ ва бо рассрочка (installment) |
| Ҳаҷми корманд | **10–500 корманд** (диапазони мақсаднок) |
| Ҳаҷми портфел | 1–20 лоиҳаи фаъол, даҳҳо то ҳазорҳо unit |
| Ҳолати ҳозира | Асосан Excel + WhatsApp/Telegram + дафтарча; CRM/ERP надоранд ё пароканда |
| Забон | Тоҷикӣ ва русӣ (bilingual), баъзан коргузории русӣ |
| Асъор | TJS (сомонӣ) асосӣ, USD барои қисме аз шартномаҳо |

### 3.1. Сегментатсия аз рӯи ҳаҷм

Диапазони 10–500 корманд якранг нест. Мо се сегмент муайян мекунем, зеро эҳтиёҷот ва тарзи харид фарқ мекунанд:

| Сегмент | Корманд | Хусусият | Дарди асосӣ |
|---|---|---|---|
| **Хурд (S)** | 10–50 | 1–3 лоиҳа, соҳиб бевосита идора мекунад, фурӯш 2–8 менеҷер | Тартиби фурӯш ва chessboard, назорати брон, гум нашудани lead |
| **Миёна (M)** | 50–150 | Якчанд лоиҳа, шӯъбаи фурӯш + маркетинг + молия ҷудо | Ҳамоҳангсозии шӯъбаҳо, назорати тахфиф, гузориши график-и пардохт |
| **Калон (L)** | 150–500 | Портфели калон, филиалҳо (branch), нақшҳои сершумор | Isolation аз рӯи branch/project, аудит, гузоришҳои муттаҳид, назорати роль |

> **Assumption A-TU-01:** Sweet spot-и аввали фурӯш сегменти **M (50–150)** аст — ба қадри кофӣ мураккабӣ доранд, ки Excel дигар кор намекунад, вале сатҳи харидашон нисбат ба enterprise зудтар аст. Ин бояд бо интервю тасдиқ шавад → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

## 4. Actors / Персонаҳои асосӣ

Ҳар персона: **нақш, ҳадафҳо, вазифаҳои рӯзмарра, эҳтиёҷот аз BuildHub, эътирозҳо (objections), метрикаи муваффақият**. Mapping-и техникии нақшҳо → [../02-product/user-roles.md](../02-product/user-roles.md).

### 4.1. Соҳиб / Директор (Owner / CEO) — «Фирӯз»

- **Нақш:** соҳибмулк ё директори генералӣ; тасмимгири ниҳоии харид.
- **Ҳадафҳо:** дидани ҳолати фурӯш дар як нигоҳ; назорати пул (даромад, қарзи харидорон); эътимод, ки ҳеҷ unit «дузафъа» фурӯхта намешавад ва тахфиф бе иҷозат дода намешавад.
- **Рӯзмарра:** аз менеҷерон гузориш мепурсад (телефонӣ/Excel), брон ва тахфифро тасдиқ мекунад, ба лоиҳаҳо сармоя тақсим мекунад.
- **Эҳтиёҷот аз BuildHub:**
  - Dashboard-и содда: фурӯш, брон, қарзи пардохт (см. [../02-product/reports-catalog.md](../02-product/reports-catalog.md));
  - Discount approval workflow — ҳеҷ тахфиф бе тасдиқ;
  - Audit log — кӣ чиро тағйир дод (см. [../08-security/threat-model.md](../08-security/threat-model.md)).
- **Эътирозҳо:**
  - «Excel ройгон аст, чаро пул диҳам?» → ҷавоб: гумшавии lead ва хатои дастӣ гаронтар аст.
  - «Маълумоти ман дар абр бехатар аст?» → tenant isolation + бекап.
  - «Кормандони ман истифода намебаранд.» → соддагии MVP, i18n TJ/RU.
- **Метрика:** tenant retention, вақти воридшавӣ ба dashboard дар як ҳафта.

### 4.2. Роҳбари фурӯш (Head of Sales / РОП) — «Нилуфар»

- **Нақш:** роҳбари шӯъбаи фурӯш; масъули план ва конверсия.
- **Ҳадафҳо:** назорати воронка (funnel), тақсими lead байни менеҷерон, назорати брон ва мӯҳлаташон, фаҳмидани чаро lead-ҳо гум мешаванд.
- **Рӯзмарра:** тақсими lead, ислоҳи chessboard, тасдиқи тахфифи хурд, гузориш ба соҳиб.
- **Эҳтиёҷот:**
  - CRM funnel бо lead → client → booking (см. [../GLOSSARY.md](../GLOSSARY.md) барои фарқи Lead/Client/Customer);
  - Chessboard-и online (holat-и ҳар unit real-time);
  - Гузориши conversion (см. [success-metrics.md](./success-metrics.md)).
- **Эътирозҳо:**
  - «Кӯч кардани маълумот аз Excel дарди сар аст.» → Excel import дар MVP.
  - «Менеҷерон data-ро пур намекунанд.» → минимум майдонҳо, mobile-ready.
- **Метрика:** lead conversion, booking→contract, DAU менеҷерон.

### 4.3. Менеҷери фурӯш / брокер (Sales manager) — «Ҷамшед»

- **Нақш:** бевосита бо харидор кор мекунад.
- **Ҳадафҳо:** зуд ҷавоб додан ба lead, нишон додани unit-и озод, гузоштани брон, бастани шартнома.
- **Рӯзмарра:** зангҳо, вохӯриҳо, навиштани activity, санҷиши озод будани unit, ҳисоби нарх ва рассрочка.
- **Эҳтиёҷот:**
  - Дастрасии зуд ба chessboard ва нарх аз телефон (mobile-ready API — принсип дар [product-principles.md](./product-principles.md));
  - Гузоштани брон бе хатари конфликт (booking бо lock);
  - Ҳисоби график-и пардохт (payment schedule).
- **Эътирозҳо:**
  - «Ин вақти зиёд мегирад, ман фурӯш мекунам на дата ворид.» → форми кӯтоҳ, майдонҳои ҳатмӣ кам.
  - «Дар роҳ ҳастам, компютер надорам.» → responsive web ҳозир, Flutter оянда.
- **Метрика:** activity дар як lead, вақти ҷавоб, шумораи брон.

### 4.4. Роҳбари лоиҳа / девелопмент (Project manager) — «Саида»

- **Нақш:** сохтори физикии лоиҳаро идора мекунад.
- **Ҳадафҳо:** дуруст сохтани иерархияи амволӣ, идора кардани нарх аз рӯи floor/unit, назорати stock-и unit-ҳо.
- **Рӯзмарра:** сохтани Project → Building → Block → Entrance (подъезд) → Floor → Unit; гузоштани нарх; воридоти оммавӣ аз Excel.
- **Эҳтиёҷот:**
  - Иерархияи амволии дуруст (см. [../05-data/entity-catalog.md](../05-data/entity-catalog.md));
  - Unit pricing бо history;
  - Excel import барои шумораи зиёди unit.
- **Эътирозҳо:**
  - «Лоиҳаи ман сохтори ғайримаъмулӣ дорад (подъезд нест, retail омехта).» → модел бояд optional level-ҳоро дастгирӣ кунад → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- **Метрика:** unit-ҳои воридшуда, дурустии chessboard.

### 4.5. Молия / муҳосиб (Finance) — «Умед»

- **Нақш:** пардохтҳо, график, receipt-ҳо.
- **Ҳадафҳо:** сабти дурусти пардохт, назорати қарз (просрочка), ҳисоботи бехато, ҳеҷ гоҳ «пул гум нашавад».
- **Рӯзмарра:** сабти пардохт, чоп/содироти receipt, назорати график, ислоҳи хатогиҳо (танҳо тавассути reversal/сторно).
- **Эҳтиёҷот:**
  - Money = Decimal, currency-aware (TJS/USD), **НЕ float** (принсип);
  - Payment records immutable, ислоҳ = reversal (сторно), НЕ silent edit;
  - Payment schedule + on-time tracking (см. [success-metrics.md](./success-metrics.md)).
- **Эътирозҳо:**
  - «Ман бояд account-и худро (1С) нигоҳ дорам.» → MVP accounting-и пурра нест; export/интеграция оянда (см. [scope.md](./scope.md) Anti-scope).
  - «Хато кардам, чӣ мешавад?» → сторно, ҳама чиз дар audit.
- **Метрика:** payment on-time rate, шумораи reversal.

### 4.6. Маркетолог (Marketing) — «Мадина»

- **Нақш:** ҷалби lead, каталоги оммавӣ (public catalog).
- **Ҳадафҳо:** намоиши unit-ҳои озод дар сайт, ҷамъоварии lead, назорати манбаъ (source).
- **Эҳтиёҷот:** public catalog аз ҳамон дата, lead capture form, гузориши lead source.
- **Эътирозҳо:** «Каталог бояд ба брэнди мо монанд бошад.» → public-website дар monorepo, конфигуратсия имконпазир (см. [scope.md](./scope.md)).
- **Метрика:** lead аз каталог, конверсияи lead аз рӯи source.

### 4.7. Харидор / Мизоҷ (Customer, portal) — «Далер»

- **Нақш:** шахс/ташкилоте, ки unit брон/харид кард ва portal access дорад (Client → Customer, см. [../GLOSSARY.md](../GLOSSARY.md)).
- **Ҳадафҳо:** дидани unit-и худ, график-и пардохт, қарзи боқимонда, receipt-ҳо.
- **Эҳтиёҷот:**
  - Customer Portal (basic): auth бо телефон + OTP;
  - График ва таърихи пардохт, receipt;
  - Забони TJ/RU.
- **Эътирозҳо:**
  - «Компютер надорам.» → mobile responsive, login-и содда бо OTP.
  - «Маълумоти пулии ман дида мешавад?» → секюрити, дастрасӣ танҳо ба маълумоти худ (own-record scope).
- **Метрика:** login-и portal, санҷиши график.

### 4.8. Оператори платформа (Super-admin, BuildHub-side) — «Тим»

- **Нақш:** кормандони BuildHub, ки tenant-ҳоро тавассути super-admin app идора мекунанд.
- **Ҳадафҳо:** provision-и ширкати нав, дастгирӣ, назорати саломатии платформа.
- **Эҳтиёҷот:** super-admin app (monorepo), но **бе** дастрасии оддӣ ба маълумоти tenant (аудит + сатҳи дастрасии махсус).
- **Эътирозҳо (аз ҷониби tenant):** «Кормандони шумо дата-и моро мебинанд?» → сиёсати дастрасии super-admin бояд дар [../08-security/threat-model.md](../08-security/threat-model.md) равшан бошад.
- **Метрика:** вақти provision, SLA-и дастгирӣ.

## 5. Контексти бозор — Тоҷикистон ва минтақа

| Омил | Ҳолат | Таъсир ба product |
|---|---|---|
| Сатҳи автоматизатсия | Паст; Excel + мессенҷер бартарӣ дорад | UX бояд аз Excel сода/зудтар бошад; Excel import ҳатмист |
| Забон | TJ + RU (bilingual), баъзан коргузории RU | i18n TJ/RU аз рӯзи аввал (принсип) |
| Асъор ва пул | TJS (сомонӣ) асосӣ, USD дар қисме аз шартномаҳо; рассрочка (installment) маъмул | Money currency-aware; payment schedule ядрои MVP |
| Дастгоҳ | Mobile-first интернет; десктоп камтар | Responsive web ҳозир, mobile-ready API, Flutter оянда |
| Пардохт | Асосан нақдӣ/интиқоли бонкӣ дастӣ; эквайринги online кам | MVP payment gateway надорад; сабти дастии пардохт (см. [scope.md](./scope.md)) |
| Эътимод ба cloud | Эҳтиёткорӣ нисбат ба дата дар абр | Tenant isolation + audit ҳамчун нуқтаи фурӯш |
| Танзим/ҳуҷҷат | Талаботи ҳуҷуқии амволи ғайриманқул минтақавӣ | Contract модели умумӣ; шаклҳои ҳуқуқии мушаххас → Open Question |
| Минтақа (CIS) | Ӯзбекистон, Қазоқистон, Қирғизистон — бозори шабеҳ | Multi-currency + i18n архитектураро барои экспансия омода нигоҳ медорад |

> **Assumption A-TU-02:** Бозори минтақавӣ (Ӯзбекистон, Қазоқистон) сохтори шабеҳ дорад (Excel-based, bilingual, installment). Ин экспансияро асоснок мекунад, вале дар Phase 1 **берун аз scope** аст → [scope.md](./scope.md).
>
> **Assumption A-TU-03:** Талаботи қонунии ҳуҷҷатгузории амволи ғайриманқул дар TJ модели Contract-ро мураккаб карда метавонад. Ҳамчун Open Question нигоҳ дошта мешавад → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md), НЕ ҳамчун факт.

## 6. Ҷадвали ҷамъбастии эҳтиёҷот ↔ MVP

| Персона | Эҳтиёҷи асосӣ | Фичаи MVP | Ҳуҷҷат |
|---|---|---|---|
| Соҳиб | Назорат ва аудит | Dashboard, Audit log, Discount approval | [scope.md](./scope.md) |
| Head of Sales | Воронка ва конверсия | CRM, Leads, Chessboard, Reports | [../02-product/business-rules.md](../02-product/business-rules.md) |
| Менеҷер | Зуд фурӯхтан | Chessboard, Booking, Payment schedule | [../05-data/status-transitions.md](../05-data/status-transitions.md) |
| Project manager | Сохтори амволӣ | Property hierarchy, Pricing, Excel import | [../05-data/entity-catalog.md](../05-data/entity-catalog.md) |
| Молия | Пули дуруст | Payments, Receipts, Reversal, Schedules | [product-principles.md](./product-principles.md) |
| Маркетолог | Ҷалби lead | Public catalog, Lead capture | [scope.md](./scope.md) |
| Харидор | Шаффофият | Customer Portal (basic) | [../02-product/user-roles.md](../02-product/user-roles.md) |
| Super-admin | Provision | super-admin app | [../08-security/threat-model.md](../08-security/threat-model.md) |

## 7. Эътирозҳои умумӣ (Objection handling — сатҳи product)

| Эътироз | Пайдоиш | Ҷавоби product |
|---|---|---|
| «Excel кофист» | Соҳиб, S-сегмент | Гумшавии lead, хатои дастӣ, набуди аудит гаронтар аст |
| «Мураккаб аст» | Менеҷер | MVP-focus, форми кӯтоҳ, TJ/RU (нигаред [product-principles.md](./product-principles.md)) |
| «Дата бехатар?» | Соҳиб | Tenant isolation first + secure-by-default + audit |
| «Кӯч кардан душвор» | Head of Sales | Excel import дар MVP |
| «Интернет суст» | Ҳама | Responsive, payload сабук; offline = оянда (Open Question) |
| «1С-ро иваз мекунад?» | Молия | Не — MVP accounting-и пурра нест; интеграция оянда |

## 8. Assumptions

- **A-TU-01** — Sweet spot = сегменти M (50–150). Санҷиш лозим.
- **A-TU-02** — Бозори минтақавӣ сохтори шабеҳ дорад; экспансия оянда.
- **A-TU-03** — Талаботи ҳуқуқии TJ метавонад Contract-ро мураккаб кунад.
- **A-TU-04** — Корбарон mobile-first ҳастанд; responsive web барои Phase 1 кофист, Flutter оянда.

Ҳамаи Assumption-ҳо → [../ASSUMPTIONS.md](../ASSUMPTIONS.md).

## 9. Open Questions

- Кадом сегмент (S/M/L) бояд аввалин design partner бошад?
- Сатҳи дастрасии super-admin ба маълумоти tenant чӣ гуна маҳдуд мешавад?
- Оё модели Contract бояд шаклҳои ҳуқуқии мушаххаси TJ-ро дастгирӣ кунад дар MVP?
- Оё offline mode барои менеҷерони саҳроӣ дар Phase 1 лозим аст?

Ҳама → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

## 10. Пайвандҳо

- [product-principles.md](./product-principles.md) — принсипҳое, ки аз ин эҳтиёҷот бармеоянд
- [scope.md](./scope.md) — MVP scope барои ин персонаҳо
- [success-metrics.md](./success-metrics.md) — метрикаҳои муваффақият барои ҳар персона
- [../02-product/user-roles.md](../02-product/user-roles.md) · [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md)
- [../12-roadmap/mvp.md](../12-roadmap/mvp.md)
