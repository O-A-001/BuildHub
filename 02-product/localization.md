# Localization & i18n — Стратегияи забон ва маҳаллисозӣ

> **SOURCE OF TRUTH** барои i18n-и BuildHub: забонҳо, формати сана/рақам/валюта, timezone, pluralization, translation keys, fallback — ҳам **backend** ва ҳам **frontend**.
> Агар код ва ин ҳуҷҷат мухолиф бошанд — **ин ҳуҷҷат ҳақ аст**.

**Статус:** Draft v1 · **Забони пешфарз:** `tg` (тоҷикӣ, кириллӣ) · **Забони дуюм:** `ru` (русӣ) · **Timezone:** `Asia/Dushanbe` (UTC+5, бе DST)
**Марбут:** [GLOSSARY](../GLOSSARY.md) · [notification-matrix](./notification-matrix.md) · [reports-catalog](./reports-catalog.md) · [business-rules](./business-rules.md) · [errors](../06-api/errors.md) · [endpoint-catalog](../06-api/endpoint-catalog.md)

---

## 1. Purpose (Мақсад)

Ин ҳуҷҷат стратегияи ягонаи маҳаллисозиро (internationalization / i18n + localization / l10n) муайян мекунад, то:
- Ҳамаи матни ба корбар намоён (UI, email, SMS, error, notification, report) дар **тоҷикӣ (кириллӣ)** ва **русӣ** дуруст нишон дода шавад.
- Формати **сана, вақт, рақам, валюта** дар ҳама ҷо як хел ва ба locale мувофиқ бошад.
- Backend ва frontend аз **як манбаи translation key** истифода баранд (ё усули ҳамоҳанг).
- Developer донад, ки матни нав чӣ тавр илова карда мешавад ва fallback чӣ гуна кор мекунад.

---

## 2. Scope (Доира)

**Дар доира (Phase 1 / MVP):**
- Забонҳо: **`tg`** (тоҷикӣ кириллӣ) — default, **`ru`** (русӣ).
- Формати сана/вақт/рақам/валюта, timezone, pluralization.
- Translation key-ҳо, fallback, забони API response (error/notification).
- Backend (Python/Django) + Frontend (Next.js monorepo, `packages/i18n`).

**Берун аз доира (out of scope, FUTURE):**
- Забони англисӣ (`en`) барои UI — сохтор омода, вале тарҷума FUTURE (ниг. §17 Extensibility).
- Забонҳои дигар (ӯзбекӣ, форсӣ-арабӣ) — FUTURE.
- Тоҷикӣ бо **алифбои форсӣ-арабӣ** (RTL) — **дар MVP НЕ** (ниг. §11 RTL).
- Машинӣ/AI-тарҷума (auto-translate) — FUTURE (Intelligence phase).
- Локализатсияи маркетинг/контенти public website аз рӯи geo — FUTURE.

---

## 3. Locale model (Модели locale)

| Locale code | Забон | Скрипт | Ҳолат | Fallback |
|---|---|---|---|---|
| `tg` | Тоҷикӣ | Cyrillic (кириллӣ) | **Default**, ҳамеша пурра | — (охирин fallback) |
| `ru` | Русӣ | Cyrillic | Дастгирӣ | → `tg` |
| `en` | English | Latin | **FUTURE** (сохтор омода) | → `tg` |

- **Locale code = BCP-47 кӯтоҳ** (`tg`, `ru`). Region variant (`tg-TJ`) ҳозир истифода намешавад, вале store `tg-TJ`/`ru-RU`-ро қабул мекунад (Assumption A-1).
- **Locale ≠ Timezone ≠ Currency** — се чизи ҷудо. Timezone ҳамеша `Asia/Dushanbe` (§9), currency default TJS (§8), locale = забони UI.

**Қарор (Decision):** `tg` (кириллӣ) default, `ru` дуюм.
- **Rationale:** Бозори асосӣ Тоҷикистон; забони давлатӣ тоҷикӣ, вале русӣ дар тиҷорат/бонк васеъ истифода мешавад.
- **Trade-off:** Нигоҳдории ду тарҷума (маблағи тарҷума ва синхрон).
- **Risk:** Матни нав танҳо дар як забон илова шавад → фарқи забонҳо. → CI-санҷиши "missing key" (§14).
- **Alternative (рад):** Танҳо русӣ — рад, зеро талаботи забони давлатӣ ва корбарони тоҷикзабон; танҳо тоҷикӣ — рад, зеро қисми корбарон русиро авлотар медонанд.

---

## 4. Locale resolution (Муайян кардани locale-и корбар)

Тартиби афзалият (аввалин мавҷуд ғолиб):

1. **Explicit user preference** — `User.locale` / `Customer.locale` дар profile (агар гузошта).
2. **Request override** — query `?lang=ru` ё header `Accept-Language` (танҳо агар корбар preference надошта бошад).
3. **Company default** — `Company.default_locale` (ширкат метавонад default гузорад).
4. **System default** — `tg`.

- **API:** сервер locale-ро аз ҳамин занҷир муайян мекунад ва дар response header `Content-Language` бармегардонад.
- **Persisted preference** ба сервер сабт мешавад (то дар ҳама дастгоҳ як хел бошад), НЕ танҳо cookie.
- **Notification/email/SMS** locale-ро аз **recipient preference** мегиранд (НЕ аз locale-и фиристанда) — ниг. [notification-matrix](./notification-matrix.md) §9.

**Edge:** locale-и дархостшуда дастгирӣ намешавад (масалан `en` дар MVP) → fallback ба занҷир (§6), лог ҳамчун Open Question.

---

## 5. Translation keys (Калидҳои тарҷума)

**Naming convention:** namespaced, точка-ҷудо, `<domain>.<entity>.<field/message>`:
```
crm.lead.status.new              → "Нав"        / "Новый"
crm.lead.status.qualified        → "Салоҳиятдор" / "Квалифицирован"
booking.action.confirm           → "Тасдиқи бронь" / "Подтвердить бронь"
payment.error.insufficient       → "Маблағ нокифоя" / "Недостаточно средств"
common.button.save               → "Нигоҳ доштан" / "Сохранить"
unit.type.apartment              → "Квартира" / "Квартира"
validation.required              → "Ҳатмӣ" / "Обязательно"
```

**Қоидаҳо:**
- Key **ҳамеша англисӣ**, snake/dot, стабил (тағйири key = migration).
- **Ҳеҷ гоҳ** матни хом (hard-coded string) дар код ба корбар — ҳама тавассути key.
- **Enum → key:** ҳолати status/type-и domain (Lead stage, Unit type, Booking status) **дар DB бо code** (англисӣ, стабил) нигоҳ дошта, дар UI тавассути key тарҷума мешавад. Ниг. [status-transitions](../05-data/status-transitions.md) — **code = source of truth**, тарҷума = presentation.
- **Namespace-ҳо:** `common`, `validation`, `error`, `crm`, `sales`, `booking`, `contract`, `payment`, `unit`, `project`, `notification`, `report`, `auth`, `portal`.
- **Interpolation:** `{name}`, `{count}`, `{amount}` — named placeholder, НЕ позиционӣ (`%s`), то тартиби калима дар забонҳо фарқ кунад.

---

## 6. Fallback strategy (Стратегияи fallback)

Занҷири fallback барои **як key**:
```
requested locale (ru) → tg (default) → key itself (dev fallback, лог)
```
- Агар `ru`-тарҷума набошад → `tg` нишон дода мешавад (**НЕ** key-и хом ба корбар).
- Агар `tg` ҳам набошад → key намоиш + **лог/alert ба dev** (ин набояд дар production рӯй диҳад; CI бояд пеш гирад — §14).
- **Backend ва frontend** ҳамин занҷирро истифода мебаранд (ҳамоҳанг).
- **Trade-off:** fallback ба `tg` метавонад ба корбари русзабон матни тоҷикӣ нишон диҳад — беҳтар аз key-и хом, вале нишони "тарҷума нопурра".
- **Risk:** fallback-и хомӯш → missing translation пинҳон мемонад. → CI coverage-check (§14).

---

## 7. Number & date/time format (Формати рақам ва сана/вақт)

**Қарор:** Формат аз рӯи **locale**, вале store ҳамеша канонӣ (ISO/UTC/Decimal).

### 7.1 Рақам (Number)
| Ҷанба | `tg` | `ru` | Store |
|---|---|---|---|
| Ҷудокунандаи ҳазор (thousands) | фосила ` ` (1 234 567) | фосила ` ` (1 234 567) | raw Decimal |
| Ҷудокунандаи касрӣ (decimal) | вергул `,` ё нуқта `.` — **Open Question OQ-1** | вергул `,` | нуқта `.` (canonical) |
| Дараҷаи касрӣ (пул) | 2 | 2 | Decimal(…, 2) |

> **Assumption A-2:** Тоҷикӣ ва русӣ ҳарду одатан **фосила** барои ҳазор ва **вергул** барои касрро истифода мебаранд (стандарти пасошӯравӣ). Барои устуворӣ — thousands = фосила, decimal = вергул дар ҳарду. **OQ-1** тасдиқ.

### 7.2 Сана (Date)
| Формат | `tg` | `ru` | Store |
|---|---|---|---|
| Санаи кӯтоҳ | `ДД.ММ.СССС` (25.07.2026) | `ДД.ММ.ГГГГ` (25.07.2026) | ISO-8601 `2026-07-25` |
| Санаи дароз | `25 июли 2026` | `25 июля 2026` | — |
| Вақт | `HH:mm` (14:30), 24-соата | `HH:mm` (14:30), 24-соата | ISO time |
| Сана+вақт | `25.07.2026 14:30` | `25.07.2026 14:30` | ISO-8601 UTC + offset |

- **24-соата** дар ҳарду забон (AM/PM истифода намешавад).
- Номи моҳ ба забон тарҷума мешавад (`crm`-independent key: `common.month.7` → "июл"/"июль").
- **API** ҳамеша ISO-8601 бо timezone бармегардонад (`2026-07-25T14:30:00+05:00`); **форматкунӣ дар frontend** (presentation layer), НЕ дар API.

---

## 8. Currency & money (Валюта ва пул)

**Қарор:** Пул ҳамеша **Decimal, currency-aware**; default **TJS (сомонӣ)**, USD дастгирӣ. **НЕ float** (ниг. Money decision, [invariants](../05-data/invariants.md)).

| Currency | Код | Рамз/намоиш | Дараҷаи касрӣ | Намунаи намоиш (`tg`/`ru`) |
|---|---|---|---|---|
| Сомонӣ | `TJS` | сомонӣ / c. | 2 | `1 250 000,00 сомонӣ` |
| Доллар | `USD` | $ / долл. | 2 | `45 000,00 $` |

**Қоидаҳо:**
- Ҳар маблағ = `{amount: Decimal, currency: "TJS"}`. Намоиш = формати locale + рамз/номи валюта.
- **Ҷои рамз:** барои TJS — номи "сомонӣ" баъд аз рақам (постфикс); барои USD — метавонад `$` пеш ё "долл." баъд (Assumption A-3, UI-ро content-и i18n муайян мекунад).
- **Aggregate байни валютаҳо** — ҷудо по currency ё convert бо rate (ниг. [reports-catalog](./reports-catalog.md) §5). НЕ ҷамъи кӯр.
- **Rounding:** Decimal, `ROUND_HALF_UP` (Assumption A-4) — тасдиқ дар [business-rules](./business-rules.md).
- **SMS/notification** — маблағ ҳамеша тавассути формати currency-aware, НЕ raw (ниг. [notification-matrix](./notification-matrix.md) §9).

---

## 9. Timezone (Минтақаи вақт)

**Қарор:** Store ҳама timestamp дар **UTC** (tz-aware); намоиш/bucket дар **`Asia/Dushanbe`** (UTC+5).

- Тоҷикистон **DST надорад** (доимӣ UTC+5) — ҳисоб содда, вале код набояд DST-ро "ҳисоб кунад" (истифодаи `zoneinfo`/IANA `Asia/Dushanbe`, НЕ hard-coded `+5`).
- **Company timezone override:** `Company.timezone` метавонад дигар бошад (агар ширкат берун аз ТҶ) — Assumption A-5; вагарна `Asia/Dushanbe`.
- **User timezone** барои namoish/quiet-hours (ниг. [notification-matrix](./notification-matrix.md) §7): user → company → `Asia/Dushanbe`.
- **Boundary "имрӯз/ҳафта/моҳ"** дар timezone-и company ҳисоб мешавад (ниг. [reports-catalog](./reports-catalog.md) §6) — то "фурӯши имрӯз" ба нисфи шаби маҳаллӣ мувофиқ бошад.
- **Рӯзи аввали ҳафта:** душанбе (Monday) — Assumption A-6, тасдиқ дар [business-rules](./business-rules.md).

- **Rationale:** UTC store = ягонагӣ ва муқоисапазирӣ; local display = UX.
- **Risk:** намоиши raw UTC ба корбар (bug) → ҳамеша convert дар presentation.

---

## 10. Pluralization (Ҷамъбандӣ)

**Муаммо:** Русӣ **3 форма**-и plural дорад (one/few/many), тоҷикӣ ба таври грамматикӣ plural-и калимаро тағйир намедиҳад (одатан **1 форма** — исм баъд аз рақам тағйир намеёбад).

**Қарор:** Истифодаи **CLDR plural rules** (ICU MessageFormat-услуб) — ҳар key метавонад категорияҳо дошта бошад:

| Locale | Категорияҳои CLDR | Мисол |
|---|---|---|
| `ru` | `one`, `few`, `many`, `other` | 1 объект / 2 объекта / 5 объектов |
| `tg` | `other` (аслан 1 форма) | 1 объект / 2 объект / 5 объект |

**Мисоли key бо plural:**
```
unit.count:
  ru: { one: "{count} объект", few: "{count} объекта", many: "{count} объектов", other: "{count} объекта" }
  tg: { other: "{count} воҳид" }
```
- **Frontend:** `Intl.PluralRules` (браузер CLDR-ро дорад) + i18n library (масалан `next-intl`/`i18next` ICU).
- **Backend:** Django `ngettext` кофӣ нест барои русии 3-форма; истифодаи library бо CLDR (масалан `babel`) тавсия — Assumption A-7.
- **Risk:** русии нодуруст (1 файл / 2 файла / 5 файлов) → UI ғайрипрофессионалӣ. → тести plural.

> **Assumption A-8:** Барои `tg` category `other` кофӣ (исм тағйир намеёбад); агар зарурати грамматикии махсус пайдо шавад → OQ.

---

## 11. RTL / скрипт (Ростхат/чап)

**Қарор:** **RTL дар MVP НЕ.** Ҳар ду забон (`tg`, `ru`) **кириллӣ ва LTR** (аз чап ба рост).

- Тоҷикӣ бо **алифбои форсӣ-арабӣ** (RTL) FUTURE (§17). Барои همин UI ҳозир танҳо LTR.
- **Trade-off:** Ҳоло сарфаи вақт (RTL layout мушкил аст); FUTURE илова кардани RTL кори иловагӣ мешавад.
- **Recommendation:** Аз ҳозир **logical CSS properties** (`margin-inline-start`, `padding-inline-end`) истифода бар, то гузариш ба RTL дар оянда осон бошад (бе rewrite).
- **Risk:** Агар пас `fa`/`ar` илова шавад ва layout hard-coded `left/right` бошад → rework. → logical props пешакӣ.

---

## 12. Backend i18n (Django/DRF)

- **Store:** `User.locale`, `Customer.locale`, `Company.default_locale`, `Company.timezone`.
- **Middleware:** locale-ро аз занҷир (§4) муайян ва `request.locale` мегузорад; `activate(locale)` барои Django `gettext`.
- **Enum → тарҷума:** status/type code дар DB (англисӣ), тарҷума дар serializer (presentation) ё дар frontend (тавсия — то API нейтралӣ бошад).
- **Error messages** ([errors](../06-api/errors.md)): error envelope **`code`** (стабил, англисӣ, machine-readable) + **`message`** (тарҷумашуда по request locale). Frontend метавонад аз `code` тарҷумаи худро гирад — **`code` ҳамеша сарчашма**.
- **Notification/email/SMS:** render дар locale-и **recipient** (Celery task locale-ро set мекунад), НЕ locale-и request.
- **Reports:** рақам/сана/валюта дар locale, вале дар API raw (ISO/Decimal) — format дар frontend.
- **Библиотека:** Django `gettext`/`.po` барои матни backend; `babel` барои plural/number/date format (Assumption A-7).

**Кӯтоҳ намунаи error envelope (locale-aware):**
```json
{
  "error": {
    "code": "booking.unit_already_booked",
    "message": "Ин воҳид аллакай бронь шудааст.",
    "locale": "tg",
    "details": {"unit_id": "..."}
  }
}
```

---

## 13. Frontend i18n (Next.js monorepo)

- **Пакет:** `packages/i18n` (monorepo) — манбаи ягонаи translation барои `web-dashboard`, `customer-portal`, `public-website`, `super-admin`.
- **Library:** `next-intl` ё `i18next` бо ICU MessageFormat (plural, interpolation) — Assumption A-9.
- **Формат:** `Intl.NumberFormat`, `Intl.DateTimeFormat`, `Intl.PluralRules` бо locale + timezone (`Asia/Dushanbe`).
- **Файлҳои тарҷума:** `packages/i18n/locales/{tg,ru}/{namespace}.json` (per-namespace split, lazy-load).
- **Type-safe keys:** генератсияи type аз key-ҳо (Assumption A-10) — то key-и нодуруст compile-time хато диҳад (ба `packages/types` пайваст).
- **Locale switch:** UI toggle → сабт ба сервер (user preference) + client cache; SSR locale аз занҷир (§4).
- **Sana/пул** ҳамеша тавассути helper (`formatMoney`, `formatDate`) дар `packages/utils` — НЕ inline `toLocaleString` парешон.

---

## 14. Validation & CI (Санҷиш ва CI)

- **Missing key check:** CI муқоиса мекунад — ҳар key дар `tg` бояд дар `ru` низ бошад (ва баръакс). Набудан → CI fail (пеш аз production).
- **Placeholder parity:** placeholder-ҳои `{name}` дар ҳарду забон мувофиқ (набудани `{amount}` дар як забон → fail).
- **No hard-coded string:** lint-rule (масалан `no-literal-string`) барои JSX/serializer — матни хом ба корбар манъ.
- **Plural completeness:** `ru` бояд ҳамаи категорияҳои лозим (`one/few/many/other`) дошта бошад.
- **ICU syntax valid:** parse-check.
- **Тести format:** number/date/currency snapshot барои ҳар locale.

---

## 15. Edge cases (Ҳолатҳои канорӣ)

- Locale-и корбар номаълум/дастгирӣнашуда (`en` дар MVP) → занҷири fallback → `tg`.
- Тарҷумаи `ru` барои key нав нест → `tg` намоиш + CI бояд гирад.
- Notification recipient locale номаълум → `tg`.
- Раками хеле калон (пул) дар SMS → формати кӯтоҳ, вале дурустии Decimal нигоҳ.
- Санаи таърихӣ пеш аз тағйири формат → формат ҳамеша аз locale-и ҷорӣ (presentation), store бетағйир.
- Корбар locale-ро дар миёни session иваз кард → matni нав фавран, cache invalidate.
- Матни тарҷума аз UI дарозтар (ru аксар дарозтар) → layout бояд flexible (overflow тест).
- Timezone-и company берун аз ТҶ → namoish дар company tz, вале store UTC.

---

## 16. Security & correctness (Амният ва дурустӣ)

- **Interpolation ҳамеша escape** — placeholder-и корбар (`{name}`) набояд HTML/injection иҷозат диҳад (XSS дар email/in-app).
- **Locale аз input** валидатсия (whitelist `tg`/`ru`) — НЕ raw ба `activate()` (path/locale injection).
- **`code` дар error = машинӣ**, тарҷума презентатсионӣ — клиент набояд ба матни тарҷумашуда логика бандад.
- **Currency/Decimal** ҳеҷ гоҳ ба float табдил нашавад ҳангоми формат (round-off).
- Матни тарҷума аз тарафи корбар/tenant таҳрирнашаванда (танҳо platform) — то injection/tenant-tampering набошад (Assumption A-11: custom per-tenant labels FUTURE).

---

## 17. Extensibility / Future (Тавсеапазирӣ)

- **`en` (English):** сохтор омода (locale model, fallback), тарҷума илова карда мешавад — маҳал: `packages/i18n/locales/en/`. Танҳо контент лозим.
- **Тоҷикии форсӣ-арабӣ (RTL):** нав locale (`tg-Arab`?) + RTL layout (logical CSS аз ҳозир). FUTURE.
- **Per-tenant custom terminology** (масалан ширкат "Unit"-ро "Хона" номад) — override layer болои base translation. FUTURE, Open Question.
- **Мобилӣ (Flutter):** ҳамин translation key-ҳо/API-ро истифода мебарад (ARB/JSON export аз `packages/i18n`) — ниг. Mobile decision.

---

## 18. Open Questions & Assumptions

- **A-1:** Region variant (`tg-TJ`/`ru-RU`) store, вале UI танҳо `tg`/`ru`.
- **A-2:** thousands = фосила, decimal = вергул (пасошӯравӣ). **OQ-1** тасдиқ.
- **A-3:** Ҷои рамзи валюта (пеш/пас) — content-driven, тасдиқ дар дизайн.
- **A-4:** Rounding `ROUND_HALF_UP` → [business-rules](./business-rules.md).
- **A-5:** Company метавонад timezone override кунад (агар берун аз ТҶ).
- **A-6:** Рӯзи аввали ҳафта = душанбе.
- **A-7/A-9/A-10:** Library-ҳо (babel / next-intl|i18next / type-gen) → тасдиқ дар [DECISIONS](../DECISIONS.md).
- **OQ-1:** Ҷудокунандаи касрӣ дар `tg` — вергул ё нуқта? → [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- **OQ-2:** Оё `en` ба MVP наздик илова мешавад ё комилан FUTURE?
- **OQ-3:** Per-tenant custom terminology лозим аст?
- **OQ-4:** Номҳои моҳ ба тоҷикӣ — русӣ (январ/феврал) ё тоҷикии суннатӣ? → content.

---

## 19. Acceptance criteria (Меъёри қабул)

- [ ] Ҳамаи матни ба корбар намоён тавассути translation key (ҳеҷ hard-coded).
- [ ] `tg` (default) ва `ru` барои ҳар key мавҷуд; CI missing-key check сабз.
- [ ] Fallback: `ru`→`tg`→key(+лог), ҳеҷ key-и хом ба корбар дар production.
- [ ] Сана/вақт/рақам/валюта аз рӯи locale формат, store канонӣ (ISO/UTC/Decimal).
- [ ] Timezone store UTC, namoish `Asia/Dushanbe` (ё company tz).
- [ ] Русии plural дуруст (one/few/many) тавассути CLDR.
- [ ] Пул Decimal, currency-aware, НЕ float.
- [ ] RTL дар MVP нест, вале CSS logical props истифода мешавад.
- [ ] Error envelope: `code` стабил + `message` тарҷумашуда.
- [ ] Backend ва frontend занҷири fallback ва форматро ҳамоҳанг иҷро мекунанд.

---
*Марбут:* [GLOSSARY](../GLOSSARY.md) · [notification-matrix](./notification-matrix.md) · [reports-catalog](./reports-catalog.md) · [errors](../06-api/errors.md) · [business-rules](./business-rules.md) · [DECISIONS](../DECISIONS.md)
