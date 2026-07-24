# State Management & Data Fetching (BuildHub Frontend)

> Асосӣ: [`frontend-architecture.md`](./frontend-architecture.md),
> [`apps-and-packages.md`](./app-structure.md). Компонентҳо/UI дар
> [`design-system.md`](./design-system.md); форма/валидатсия дар
> [`forms-validation.md`](./forms-validation.md). Realtime backend дар
> [`../04-architecture/realtime-architecture.md`](../04-architecture/realtime-architecture.md) +
> [`../06-api/websocket-events.md`](../06-api/websocket-events.md). Concurrency (row_version,
> optimistic lock) дар [`../06-api/concurrency.md`](../06-api/concurrency.md).

---

## 1. Purpose (Мақсад)

Муайян кардани **чӣ гуна state идора мешавад** дар frontend: фарқи байни **server state** (маълумоти
аз API, ки кэш ва invalidation мехоҳад) ва **client state** (UI-и маҳаллӣ), стратегияи caching,
realtime (WebSocket) sync, ва **optimistic UI** барои Chessboard ва Booking — ду ҷои муҳимтарин, ки
concurrency ва conflict дар онҳо ҳатмист.

Package: `@buildhub/api-client` (query hooks, fetcher, WS). Истифода дар ҳамаи 4 app.

---

## 2. Scope (Доира)

Дар доира: server-state (TanStack Query), client-state, cache/invalidation, optimistic updates,
realtime WS integration, error/retry, auth-token handling дар fetch layer.

Берун: муайянкунии endpoint/error envelope → [`../06-api/`](../06-api/); форма state →
[`forms-validation.md`](./forms-validation.md); permission-gating logic →
[`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).

---

## 3. Actors

Frontend developer (истеъмоли hooks); backend (манбаи event/data); корбар (staff/Customer) ки амали
optimistic-ро оғоз мекунад.

---

## 4. Definitions

- **Server state** — маълумоти сервер (async, shared, метавонад «stale» шавад). Идора: TanStack Query.
- **Client state** — танҳо client (модали кушода, filter draft, tab). Идора: local/URL/Zustand.
- **Query key** — идентификатори нормализшудаи кэши як resource.
- **Optimistic update** — навсозии UI **пеш аз** тасдиқи сервер, бо rollback ҳангоми хато.
- **Invalidation** — «stale» эълон кардани кэш → refetch.
- **row_version** — ҳисобкунаки optimistic-lock аз backend; ниг.
  [`../06-api/concurrency.md`](../06-api/concurrency.md).

---

## 5. Business rules (state-specific)

1. **Server data ҳеҷ гоҳ дар client-state store такрор карда намешавад** (single source: Query cache).
2. **Ҳар query key дорои `companyId`** (multi-tenant scope) — то кэши як tenant ба tenant-и дигар
   нарасад ҳатто ҳангоми user switch. Ниг. [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md).
3. **Money/stock/booking навсозиҳо** ба invalidation ё server-confirm такя мекунанд, на ба optimistic
   cache ҳамчун ҳақиқати ниҳоӣ (ledger-like, immutable — [`../02-product/business-rules.md`](../02-product/business-rules.md)).
4. Ҳангоми logout ё tenant switch → `queryClient.clear()` (тозакунии пурраи кэш).

---

## 6. Data model — таснифи state (се навъ)

| Навъ | Мисол | Абзор | Persist? |
|---|---|---|---|
| **Server state** | units, leads, bookings, dashboard | TanStack Query | кэш (memory), ихтиёрӣ persist |
| **Client UI state** | modal open, sidebar collapse, selected row | `useState`/Zustand | не |
| **URL state** | filter, page, sort, tab, projectId | Next.js router / `searchParams` | URL (shareable) |
| **Session/auth** | access token, current user, permissions | package `auth` (§12) | memory + refresh cookie |
| **Form state** | draft-и вуруд | React Hook Form (лок) | не (draft ихтиёрӣ) |

> **Assumption (A-FE-10):** Server state = **TanStack Query (React Query) v5**; client global state
> (кам) = **Zustand**; URL state = Next.js `useSearchParams`. Rationale: Query cache/invalidation/
> retry-и тайёр; Zustand сабук барои UI-и глобалии кам. Alternative (Redux Toolkit + RTK Query) —
> рад шуд: boilerplate зиёд, TanStack барои server-state-и мо кофист. Тасдиқ →
> [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).

**Қоида (муҳим):** аксарияти state = **server state**. Zustand танҳо барои UI-и воқеан глобалӣ
(масалан theme, командаи palette). Ба Zustand маълумоти сервер нагузоред.

---

## 7. Query key convention

Query key = массиви иерархӣ, ҳамеша scoped бо tenant:

```ts
// packages/api-client/keys.ts
qk.units.list(companyId, { projectId, buildingId, status, page })
// => ['company', companyId, 'units', 'list', { projectId, buildingId, status, page }]
qk.units.detail(companyId, unitId)
qk.bookings.list(companyId, filters)
qk.chessboard(companyId, buildingId)   // grid-и як иморат
```

Rationale: prefix `['company', companyId, ...]` → invalidation-и як домен бо `predicate` осон, ва
изолятсияи tenant дар кэш. Trade-off: key-ҳо дарозтар. Alternative (string key) — рад: normalization
ва partial-invalidation душвор.

---

## 8. Caching & invalidation стратегия

### 8.1. Дефолтҳо (per resource-class)

| Ресурс | `staleTime` | invalidation trigger |
|---|---|---|
| Reference (roles, project list) | 5–10 мин | mutation ба ҳамон домен |
| List (units, leads, bookings) | 30–60 сон | mutation + WS event |
| Detail (unit, booking) | 30 сон | mutation + WS event |
| Chessboard | 0 (ҳамеша fresh-ish) + WS | WS event `unit.*` |
| Dashboard/aggregate | 60 сон | manual/interval |

### 8.2. Инвалидатсия баъд аз mutation

```ts
onSuccess: () => {
  qc.invalidateQueries({ queryKey: qk.units.detail(companyId, unitId) });
  qc.invalidateQueries({ queryKey: ['company', companyId, 'units', 'list'] }); // ҳама list
  qc.invalidateQueries({ queryKey: qk.chessboard(companyId, buildingId) });
}
```

- **Selective invalidation** бо prefix predicate → refetch-и зиёдатро кам мекунад.
- **`Idempotency-Key`** барои mutation-и unsafe-repeatable (booking, payment) — аз fetch layer;
  сарчашма [`../06-api/idempotency.md`](../06-api/idempotency.md).
- **Retry:** query — 2–3 бор бо backoff **танҳо барои network/5xx**; 4xx **retry намешавад**.
  Mutation — retry не (ба ҷои он idempotency + optimistic rollback).

Rationale: invalidation-driven (на manual cache-write) → соддатар ва ҳамеша бо сервер мувофиқ.
Trade-off: refetch-и иловагӣ (network). Барои Chessboard, ки тез-тез, WS + optimistic-ро омехта
мекунем то refetch-и доимиро кам кунем (§10, §11).

---

## 9. Fetch layer & auth-token handling

```ts
// packages/api-client/fetcher.ts (schema-и кӯтоҳ)
async function apiFetch(path, opts) {
  const token = auth.getAccessToken();
  const res = await fetch(`/api/v1${path}`, {
    ...opts,
    headers: { Authorization: `Bearer ${token}`,
               'Content-Type':'application/json', ...opts.headers },
  });
  if (res.status === 401) return auth.refreshAndRetry(() => apiFetch(path, opts)); // §12
  if (!res.ok) throw await toApiError(res); // unified error envelope → 06-api/errors.md
  return res.json();
}
```

- **Access token дар memory** (на `localStorage` — XSS риск); refresh token дар **httpOnly cookie**.
  Сарчашмаи қарор: [`../06-api/authentication.md`](../06-api/authentication.md).
- **401 → refresh + retry once**; агар refresh нашуд → logout + `queryClient.clear()`.
- **Error → `ApiError`** normalized (code, message, field errors) тибқи envelope-и
  [`../06-api/errors.md`](../06-api/errors.md). Field errors ба форма map мешаванд
  ([`forms-validation.md`](./forms-validation.md)).

> **Assumption (A-FE-11):** refresh-rotation дар fetch layer, single-flight (як refresh дар як вақт,
> бақия дар навбат). Мутобиқ ба JWT rotation-и backend.

---

## 10. Realtime (WebSocket / Django Channels)

### 10.1. Пайвастшавӣ

- Як WS connection барои як app/сессия ба Django Channels; auth бо token (query param/subprotocol) —
  тибқи [`../04-architecture/realtime-architecture.md`](../04-architecture/realtime-architecture.md).
- Канал ба **tenant + resource** scoped (масалан `company.{id}.building.{id}`). Клиент танҳо ба
  канали иҷозатдодашуда subscribe (authorization дар сервер, на клиент).
- Reconnect бо backoff; ҳангоми reconnect → **invalidate-и queries-и вобаста** (то фосилаи offline
  пур карда шавад — missed events).

### 10.2. Event → cache bridge

Event-и WS → навсозии Query cache (на state-и алоҳида):

```ts
socket.on('unit.status_changed', (e) => {
  // e: { unitId, buildingId, status, rowVersion, actorId, ts }
  qc.setQueryData(qk.units.detail(companyId, e.unitId), (old) =>
     old && e.rowVersion > old.rowVersion ? { ...old, ...e } : old);
  qc.invalidateQueries({ queryKey: qk.chessboard(companyId, e.buildingId) });
});
```

Номҳои event ва payload = манбаи ягона
[`../06-api/websocket-events.md`](../06-api/websocket-events.md) +
[`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md). Клиент
контракти онҷоро такрор намекунад — танҳо истеъмол.

**Қоидаи муҳим — `rowVersion` guard:** event-ро танҳо ҳангоме татбиқ кун, ки `rowVersion` аз кэши
ҷорӣ калонтар аст (пешгирии out-of-order/stale event).

---

## 11. Optimistic UI — Chessboard & Booking

Ду ҷои критикӣ. Ҳарду ба **optimistic locking (`row_version`) + server confirm** такя мекунанд;
сарчашмаи қоида [`../06-api/concurrency.md`](../06-api/concurrency.md) ва
invariants [`../05-data/invariants.md`](../05-data/invariants.md).

### 11.1. Chessboard — тағйири ҳолати Unit

Ҷараён (масалан «block» ё оғози reserve):

```ts
useMutation({
  mutationFn: (v) => api.updateUnitStatus(unitId, { status, rowVersion }),
  onMutate: async (v) => {
    await qc.cancelQueries({ queryKey: qk.chessboard(companyId, buildingId) });
    const prev = qc.getQueryData(key);
    qc.setQueryData(key, patchUnitStatus(prev, unitId, v.status)); // optimistic
    return { prev };
  },
  onError: (err, v, ctx) => {
    qc.setQueryData(key, ctx.prev);           // rollback
    if (err.code === 'conflict') showConflictToast(); // 409 row_version
  },
  onSettled: () => qc.invalidateQueries({ queryKey: key }), // server truth
});
```

- **Visual:** unit ҳамон замон ранги нав мегирад (`StatusPill` tone, [`design-system.md`](./design-system.md#83-domain-status--tone-map-муштарак)) + микро-loading.
- **Conflict (409):** агар server `row_version`-и куҳна гӯяд → rollback + toast «Ин unit-ро корбари
  дигар навсозӣ кард» + refetch-и Chessboard (маълумоти нав).
- **WS:** ҳамзамон event-и корбарони дигар cache-ро навсозӣ мекунад (§10).

### 11.2. Booking — эҷоди booking (муваққатӣ)

Booking ҳассостар (money/stock-adjacent):

- **Optimistic сабук:** unit фавран «reserved (pending)» намоиш дода мешавад (UI feedback), вале
  **тасдиқи ниҳоӣ танҳо аз server-response**. Payment/contract ҳеҷ гоҳ optimistic-and-final нест.
- `Idempotency-Key` ҳатмӣ (double-submit пешгирӣ) — [`../06-api/idempotency.md`](../06-api/idempotency.md).
- Backend `SELECT FOR UPDATE` + `row_version` → race-и ду корбар роҳ намедиҳад
  ([`../06-api/concurrency.md`](../06-api/concurrency.md)); клиент танҳо натиҷаро (success/409/422)
  идора мекунад.
- Ҳолати «Booking≠Contract≠Sale» — status transition, на танҳо ранг; ниг.
  [`../05-data/status-transitions.md`](../05-data/status-transitions.md).

Rationale optimistic: UX-и фаврӣ дар Chessboard-и серкор. Trade-off: мураккабии rollback/conflict.
Risk: optimistic-ро барои booking «ниҳоӣ» ҳисобидан → фурӯши дукарата; mitigation: server confirm +
idempotency + row_version. Alternative (танҳо pessimistic loading spinner) — рад: UX-и суст барои
grid-и калон.

---

## 12. Permissions & session state → истинод

- Auth/permissions дар package `auth` + `permissions`. UI-gating (Button/route) тибқи RBAC scope
  (company/branch/project/own) — [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md),
  [`../06-api/authorization.md`](../06-api/authorization.md).
- Permission-ҳо ба Query cache андохта мешаванд (як маротиба fetch, invalidate ҳангоми role-change WS
  event). **Client gating = UX**, назорати воқеӣ backend.

---

## 13. Edge cases

| Ҳолат | Рафтор |
|---|---|
| Offline / WS drop | reconnect backoff; ҳангоми online → invalidate-и вобаста |
| Out-of-order WS event | `rowVersion` guard (§10.2) event-и кӯҳнаро рад мекунад |
| Tenant switch | `queryClient.clear()`; ҳама key бо `companyId` дигар |
| 409 conflict booking/unit | rollback + refetch + toast; корбар аз нав кӯшиш |
| Duplicate submit | Idempotency-Key → сервер ҳамон натиҷа бармегардонад |
| Stale detail пас аз list update | detail invalidate дар mutation onSettled |
| Token refresh ноком | logout + clear cache + redirect login |

---

## 14. Failure scenarios

- **Refetch storm** (invalidate-и васеъ дар Chessboard-и серкор) → истифодаи selective key +
  `staleTime` + WS-driven update ба ҷои polling.
- **Memory leak WS** → cleanup дар unmount, як connection singleton.
- **Cross-tenant cache leak** → key ҳатман `companyId`; clear дар switch (риск CRITICAL, §17).
- **Optimistic бе rollback** → ҳамеша `onError` context `prev`-ро баргардонад.

---

## 15. Security

- Token дар memory, refresh дар httpOnly cookie (§9); ҳеҷ token дар `localStorage`.
- WS канал server-authorized (клиент subscribe-и озод надорад).
- Cross-tenant cache isolation (companyId дар ҳар key) — мутобиқ ба
  [`../04-architecture/data-isolation.md`](../04-architecture/data-isolation.md).
- Error payload логи ба сервер бе PII/token. Threat model:
  [`../08-security/`](../08-security/) (🚧).

---

## 16. Audit

Frontend audit event намесозад; амалҳо (status change, booking) дар backend `audit_log` сабт (actor,
reason, request_id…). UI `reason`/`Idempotency-Key`/`request_id`-ро мефиристад то trail пурра шавад.

---

## 17. Performance

- `staleTime` танзимшуда → refetch-и зиёдатро кам.
- WS-driven update ба ҷои polling барои Chessboard/dashboard.
- Chessboard virtualization ([`design-system.md`](./design-system.md#16-performance)).
- `select` дар useQuery → танҳо field-и лозим ба компонент (кам re-render).
- Prefetch дар hover/route барои navigation-и тез.
- Persist cache (ихтиёрӣ, `persistQueryClient`) барои reference data байни reload.

---

## 18. Risks

| Риск | Таъсир | Mitigation |
|---|---|---|
| Cross-tenant cache leak | CRITICAL (изолятсия) | companyId дар key + clear дар switch |
| Optimistic booking «ниҳоӣ» ҳисобида шавад | double-sell | server confirm + idempotency + row_version |
| Server-state дар Zustand такрор шавад | drift, stale | қоида §6: танҳо Query барои server data |
| WS event out-of-order | ҳолати нодуруст | rowVersion guard |
| Retry-и mutation | амали дукарата | mutation retry OFF + idempotency |

---

## 19. Open questions

Ба [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md):

1. TanStack Query v5 + Zustand тасдиқ (A-FE-10) ё RTK Query?
2. Persist cache (reference data) — ниёз ба MVP?
3. Стратегияи reconnect/replay-и WS event-ҳои гумшуда (server replay ё client invalidate-only)?
4. Формати auth ба WS (subprotocol vs query param) — ҳамоҳангӣ бо backend.
5. Оё permission cache бо WS role-change event invalidate шавад?

---

## 20. Acceptance criteria

- [ ] Server state танҳо дар TanStack Query; client global танҳо Zustand (UI).
- [ ] Ҳар query key дорои `companyId`; `clear()` дар logout/tenant switch.
- [ ] Mutation → selective invalidation (detail+list+chessboard).
- [ ] Fetch layer: token memory, 401→refresh single-flight+retry-once, error normalized.
- [ ] WS event → Query cache bridge бо `rowVersion` guard.
- [ ] Chessboard optimistic + rollback + 409 conflict toast + refetch.
- [ ] Booking: optimistic-feedback вале server-confirm ниҳоӣ + Idempotency-Key.
- [ ] Retry: query network/5xx only; mutation no-retry.

---

### Cross-links

- [`frontend-architecture.md`](./frontend-architecture.md) · [`design-system.md`](./design-system.md) · [`forms-validation.md`](./forms-validation.md) · [`i18n.md`](../02-product/localization.md)
- [`../06-api/concurrency.md`](../06-api/concurrency.md) · [`../06-api/idempotency.md`](../06-api/idempotency.md) · [`../06-api/errors.md`](../06-api/errors.md) · [`../06-api/authentication.md`](../06-api/authentication.md) · [`../06-api/websocket-events.md`](../06-api/websocket-events.md)
- [`../04-architecture/realtime-architecture.md`](../04-architecture/realtime-architecture.md) · [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md) · [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md) · [`../04-architecture/data-isolation.md`](../04-architecture/data-isolation.md)
- [`../05-data/status-transitions.md`](../05-data/status-transitions.md) · [`../05-data/invariants.md`](../05-data/invariants.md) · [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)
