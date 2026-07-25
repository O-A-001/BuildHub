# Forms & Validation (BuildHub Frontend)

> Асосӣ: [`frontend-architecture.md`](./frontend-architecture.md),
> [`apps-and-packages.md`](./app-structure.md). UI-и field дар
> [`design-system.md`](./design-system.md); submit/mutation state дар
> [`state-management.md`](./state-management.md). Error envelope-и сервер:
> [`../06-api/errors.md`](../06-api/errors.md); i18n:
> [`i18n.md`](../02-product/localization.md) + [`../02-product/localization.md`](../02-product/localization.md).

---

## 1. Purpose (Мақсад)

Стандарти ягона барои **форма** ва **валидатсия** дар ҳамаи app-ҳо: як механизми form-state, як
manzili validation (schema), **shared schema** байни frontend ва типҳо, mapping-и **хатоҳои сервер**
ба field, ва **паёмҳои хато** дузабона (TJ/RU). Мақсад: DRY, консистентӣ ва пешгирии divergence-и
қоидаҳо байни client ва server.

Packages: `@buildhub/forms` (RHF wrappers/`FormField` glue), `@buildhub/validation` (schema-ҳои zod),
`@buildhub/types` (типҳои TS ки аз schema ҳосил мешаванд).

---

## 2. Scope

Дар доира: интихоби form lib, schema validation, shared schema/types, server-error → field mapping,
async validation, i18n-и паёмҳо, edge cases (multi-step, dirty, file upload form).

Берун: business rule-и домен (манбаъ [`../02-product/business-rules.md`](../02-product/business-rules.md));
API contract/error format ([`../06-api/`](../06-api/)); submit caching/optimistic
([`state-management.md`](./state-management.md)).

---

## 3. Actors

Staff (форма дар dashboard/super-admin), Customer (portal — booking request, профил), меҳмон
(public-website — lead/contact form). Developer schema-ро дар `validation` менависад.

---

## 4. Definitions

- **Field-level validation** — валидатсияи як майдон (масалан formatи телефон).
- **Form-level / cross-field** — вобастагии байни майдонҳо (масалан `discount ≤ maxDiscount`).
- **Schema** — таърифи декларативии қоидаҳо (zod), манбаи ягонаи ҳам validation ҳам type.
- **Server error mapping** — гузоштани `field_errors`-и сервер ба майдони мувофиқи форма.
- Истилоҳоти домен (Lead/Client/Booking…) → [`../GLOSSARY.md`](../GLOSSARY.md).

---

## 5. Business rules (form-specific)

1. **Client-side validation ≠ security.** Ҳамеша сервер валидатсияи ниҳоӣ; client танҳо UX.
2. **Як қоида — як манбаъ.** Қоидаи такроршаванда (масалан телефони TJ) дар schema-и муштарак, на дар
   ҳар форма нусхабардорӣ.
3. **Money** дар форма Decimal-safe (string/integer-и cents), **на float** — мутобиқ ба money rules
   [`../02-product/business-rules.md`](../02-product/business-rules.md).
4. **`reason` ҳатмӣ** барои амалҳое, ки audit мехоҳанд (discount approval, override) — форма онро
   ҷамъ мекунад ([`state-management.md`](./state-management.md#16-audit)).
5. Submit-и unsafe-repeatable (booking) → `Idempotency-Key` (аз mutation layer, на форма).

---

## 6. Data model — стек ва ҷараёни валидатсия

> **Assumption (A-FE-20):** Form lib = **React Hook Form (RHF)**; schema = **Zod**; кӯпригар =
> `@hookform/resolvers/zod`. Rationale: RHF uncontrolled → re-render кам ва performant барои форма-и
> калон (масалан pricing/booking); Zod schema → ҳам validation ҳам `z.infer` type (як манбаъ).
> Alternative (Formik + Yup) — рад: Formik re-render зиёд, Yup type-inference заифтар. Тасдиқ →
> [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).

Ҷараён:

```
zod schema (validation pkg) ──> z.infer ──> TS type (types pkg)
        │                                          │
        ▼                                          ▼
  RHF resolver  ──►  <FormField/> (ui)  ──►  onSubmit ──► mutation (api-client)
                                                              │ 4xx field_errors
                                                              ▼
                                                     setError (mapping §9)
```

---

## 7. Shared schema бо `types`/`validation` package

**Проблема:** қоидаҳо (масалан «нарх > 0», «телефон +992…») набояд дар client ва server ва байни
app-ҳо divergence кунанд.

**Ҳал:** schema-ҳо дар `@buildhub/validation`, type-ҳо аз ҳамон ҷо `z.infer`:

```ts
// packages/validation/schemas/lead.ts
export const leadCreateSchema = z.object({
  fullName: z.string().min(2, 'validation.name.min'),
  phone: z.string().regex(/^\+992\d{9}$/, 'validation.phone.tj'),
  projectId: z.string().uuid().optional(),
  source: z.enum(['website','call','walk_in','referral']),
});
export type LeadCreateInput = z.infer<typeof leadCreateSchema>;
```

```ts
// packages/types — re-export барои истифодаи умумӣ
export type { LeadCreateInput } from '@buildhub/validation/schemas/lead';
```

- Паёми хато = **калиди i18n** (`'validation.phone.tj'`), на матни сахт (§10).
- Схемаи муштарак (`money`, `phoneTJ`, `pagination`) як бор навишта, аз ҷои дигар compose мешавад.

> **Assumption (A-FE-21):** Backend (DRF) contract-ро аз drf-spectacular OpenAPI медиҳад; агар оянда
> type generation ҷорӣ шавад, zod schema манбаи UX-validation ва OpenAPI манбаи type-и API мемонад.
> Ҳамоҳангсозии ду манбаъ — Open Question §19. Ҳоло: zod манбаи ягонаи frontend.

Rationale: як schema → ду хосил (validation+type) → divergence кам. Trade-off: schema бояд бо backend
rule ҳамоҳанг нигоҳ дошта шавад (дуто система). Risk: drift байни zod ва DRF validator; mitigation:
сервер манбаи ниҳоӣ + contract test (§17).

---

## 8. Validation levels & timing

| Сатҳ | Кай | Мисол |
|---|---|---|
| Field (sync) | `onBlur` (default), `onChange` пас аз аввалин submit | format телефон, required |
| Cross-field | `onSubmit` + refine | `discount ≤ maxDiscount(unit)` |
| Async | debounce `onBlur` | уникалӣ будани телефони lead (сервер) |
| Server (ниҳоӣ) | пас аз submit | invariant, concurrency, permission |

```ts
// cross-field бо zod refine
bookingSchema.refine(v => v.discount <= v.maxDiscount,
  { path:['discount'], message:'validation.discount.exceedsMax' });
```

- **Async validation** (масалан «телефон аллакай lead аст») — debounce ~400ms, натиҷа ба field error;
  вале **дубликати ниҳоӣ дар сервер** санҷида мешавад (409/422).
- Timing: то аввалин submit — танҳо `onBlur` (озори кам); баъд — `onChange` (feedback фаврӣ).

Rationale mode: RHF `mode:'onTouched'` → тавозуни UX (на озори ҳарф-ба-ҳарф аз аввал).

---

## 9. Server error mapping (envelope → field)

Сервер хаторо бо **unified error envelope** бармегардонад
([`../06-api/errors.md`](../06-api/errors.md)). Шакли интизорӣ (schema-и кӯтоҳ):

```jsonc
// 422 Unprocessable Entity
{ "error": {
    "code": "validation_error",
    "message": "Маълумот нодуруст",
    "field_errors": {
      "phone": ["already_exists"],
      "discount": ["exceeds_max"]
    },
    "request_id": "req_..." } }
```

Mapping ба RHF:

```ts
function applyServerErrors(err: ApiError, setError) {
  if (!err.field_errors) { toast(err.message); return; }        // form-level
  for (const [field, codes] of Object.entries(err.field_errors))
    setError(field, { type:'server', message: t(`server.${codes[0]}`) }); // i18n
}
```

Қоидаҳо:
- `field_errors` → `setError(field, …)`; хатои беном (масалан conflict) → form-level banner/toast.
- **Код**-и сервер (`already_exists`, `exceeds_max`) → калиди i18n `server.*` (§10), на матни хом.
- **409 conflict** (row_version, booking) → на field error, балки banner «навсозӣ шуд, аз нав кӯшиш»
  + refetch ([`state-management.md`](./state-management.md#11-optimistic-ui--chessboard--booking)).
- **403 permission** → на форма, балки redirect/banner
  ([`../06-api/authorization.md`](../06-api/authorization.md)).
- `request_id`-ро дар error UI (барои support) нигоҳ дор.

Rationale: сервер = манбаи ниҳоии validation; mapping → корбар хаторо дар ҷои дуруст мебинад.
Trade-off: код/калидҳои сервер ва i18n бояд ҳамоҳанг бошанд. Risk: коди номаълуми сервер → fallback
message умумӣ.

---

## 10. i18n-и паёмҳои валидатсия (TJ/RU)

- **Ҳеҷ матни хом дар schema** — танҳо калиди i18n (`'validation.phone.tj'`). Тарҷума дар
  namespace-и `validation` ва `server` ([`i18n.md`](../02-product/localization.md)).

```jsonc
// tj/validation.json
{ "phone": { "tj":"Рақами телефон бояд бо +992 ва 9 рақам бошад" },
  "name":  { "min":"Ном набояд аз 2 ҳарф камтар бошад" },
  "discount": { "exceedsMax":"Тахфиф аз ҳадди иҷозатдодашуда зиёд аст" } }
// ru/validation.json — эквиваленти русӣ
{ "phone": { "tj":"Номер телефона должен быть в формате +992 и 9 цифр" }, ... }
```

- **Interpolation** (масалан `min {count}`) бо параметр: `t('validation.name.min',{count:2})`.
- **Plural/gender** камаҳамият барои TJ/RU ин ҷо, вале i18n lib pluralization-ро дастгирӣ кунад.
- Паёми хатои сервер (`server.already_exists`) низ дузабона.
- Забони ҷорӣ аз context-и i18n; матн ҳаргиз аз backend ба забони сахт (backend код медиҳад, frontend
  тарҷума) — то яклокализатсия дар як ҷо.

Rationale: калид-based → тарҷумаи марказонида, бе rebuild-и schema. Trade-off: калиди гумшуда →
fallback. Risk: матни RU дарозтар → overflow (тести дузабона, [`design-system.md`](./design-system.md#18-risks-хатарҳо)).

---

## 11. Permissions дар форма → истинод

Field/action-и муайян тибқи RBAC scope пинҳон/disabled (масалан «Discount approval» танҳо барои нақши
иҷозатдор). Логика дар package `permissions` + [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).
Client-gating = UX; сервер валидатсия/authz-и ниҳоӣ.

---

## 12. Workflow — сохтани як форма

1. Schema дар `@buildhub/validation` (калиди i18n барои message).
2. `type = z.infer<...>` дар `@buildhub/types`.
3. `useForm({ resolver: zodResolver(schema), mode:'onTouched' })`.
4. UI бо `<FormField/>` (label+control+error+hint) аз `ui`.
5. `onSubmit` → mutation аз `api-client`; `onError` → `applyServerErrors` (§9).
6. Success → invalidate/optimistic ([`state-management.md`](./state-management.md)).
7. Тарҷумаҳо дар `validation`/`server` namespace (TJ+RU).

---

## 13. Edge cases

| Ҳолат | Рафтор |
|---|---|
| Multi-step (масалан contract) | як schema ба step-ҳо тақсим (`.pick`); validation-и қадами ҷорӣ; draft нигоҳ |
| Dirty / unsaved | `formState.isDirty` → огоҳии тарк (navigation guard) |
| Double submit | `isSubmitting` disable + Idempotency-Key (booking) |
| File upload дар форма | metadata дар форма, файл ба S3/MinIO signed URL алоҳида ([`../04-architecture/file-storage.md`](../04-architecture/file-storage.md)); validation: андоза/mime client + server |
| Async validation race | debounce + бекоркунии request-и кӯҳна |
| Optional/nullable domain field | `.optional().nullable()` мутобиқ ба ER ([`../05-data/`](../05-data/)) |
| Локали рақам/сана (RU/TJ) | вуруд normalize (масалан вергул→нуқта) пеш аз zod |

---

## 14. Failure scenarios

- **Client-server rule divergence** (zod ≠ DRF) → корбар submit мекунад, сервер рад → mapping (§9)
  феҳмо; сервер манбаи ниҳоӣ. Mitigation: schema review + contract test.
- **Field name mismatch** (server field ≠ form field) → error map намешавад → fallback form-level +
  лог `request_id`.
- **Коди хатои номаълуми сервер** → `server.unknown` fallback.
- **Submit ҳангоми offline** → mutation retry OFF, toast «шабака нест», draft маҳфуз.

---

## 15. Security

- Client validation UX-only; **сервер валидатсияи ниҳоӣ ва authz** (никогда client-trust).
- Sanitize/escape — React by default; форма HTML raw namepӯшад.
- File upload: authorize пеш аз signed URL ([`../04-architecture/file-storage.md`](../04-architecture/file-storage.md)).
- Хатои сервер бе PII дар лог; `request_id` танҳо. Threat: [`../08-security/`](../08-security/) (🚧).

---

## 16. Audit

Форма `reason`-ро барои амалҳои audit-worthy (discount approval, override, cancel booking) ҳатмӣ
мегирад ва бо mutation мефиристад → backend `audit_log` (actor, old/new, reason, request_id). Форма
худ audit-log насозад.

---

## 17. Testing

| Сатҳ | Абзор | Мақсад |
|---|---|---|
| Schema unit | Vitest | zod валидатсия (valid/invalid) |
| Form interaction | Testing Library | submit, error render, disable |
| Server-error mapping | mock ApiError | `field_errors` → field |
| i18n | render TJ+RU | калид мавҷуд, overflow |
| Contract | OpenAPI diff / e2e | zod ↔ DRF ҳамоҳангӣ (drift) |

---

## 18. Risks

| Риск | Таъсир | Mitigation |
|---|---|---|
| zod ↔ DRF drift | корбар маҳлули нодуруст мебинад | сервер ниҳоӣ + contract test |
| Матни хом дар schema | тарҷуманашаванда | танҳо калиди i18n (§10) |
| Field mismatch дар mapping | хато нонамоён | naming convention + fallback banner |
| Money бо float | round error | Decimal-safe (string/cents) §5 |
| RU overflow | шикастани layout | тести дузабона |
| Form lib иваз (A-FE-20) | refactor | `FormField` glue schema-ро аз lib ҷудо |

---

## 19. Open questions

Ба [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md):

1. RHF + Zod тасдиқ (A-FE-20)?
2. Ҳамоҳангсозии zod schema ва DRF/OpenAPI type — codegen ё дастӣ (A-FE-21)?
3. Стандарти коди `field_errors`-и сервер (enum-и умумӣ) — ҳамоҳангӣ бо [`../06-api/errors.md`](../06-api/errors.md).
4. Multi-step form draft persist — client-only ё backend draft?
5. Async uniqueness (телефони lead) — endpoint махсус ё submit-time only?

---

## 20. Acceptance criteria

- [ ] Schema-ҳо дар `@buildhub/validation`; type = `z.infer` дар `@buildhub/types`.
- [ ] RHF + `zodResolver`, `mode:'onTouched'`.
- [ ] Ҳама validation message = калиди i18n (TJ+RU), ҳеҷ матни хом.
- [ ] Server `field_errors` → `setError(field)`; беном → form-level; 409/403 махсус.
- [ ] Money Decimal-safe; `reason` барои амалҳои audit; Idempotency-Key барои booking submit.
- [ ] Cross-field (discount≤max) бо `refine`; async бо debounce.
- [ ] Тест: schema unit + error mapping + i18n TJ/RU.

---

### Cross-links

- [`frontend-architecture.md`](./frontend-architecture.md) · [`design-system.md`](./design-system.md) · [`state-management.md`](./state-management.md) · [`i18n.md`](../02-product/localization.md)
- [`../06-api/errors.md`](../06-api/errors.md) · [`../06-api/idempotency.md`](../06-api/idempotency.md) · [`../06-api/authorization.md`](../06-api/authorization.md) · [`../06-api/api-principles.md`](../06-api/api-principles.md)
- [`../02-product/business-rules.md`](../02-product/business-rules.md) · [`../02-product/localization.md`](../02-product/localization.md) · [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md)
- [`../04-architecture/file-storage.md`](../04-architecture/file-storage.md) · [`../05-data/invariants.md`](../05-data/invariants.md) · [`../GLOSSARY.md`](../GLOSSARY.md) · [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)
