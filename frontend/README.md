# BuildHub Frontend (Next.js monorepo)

npm workspaces. Next.js 15.5.21 (App Router) · React · TypeScript.

Four apps, **354 pages** in total (measured 2026-08-19).

## Layout

```
apps/
  dashboard/        main company app - 288 pages (CRM, properties, construction,
                    procurement, warehouse, equipment, finance, workforce, portal staff,
                    executive, documents, notifications, integrations, settings, field)
  customer-portal/  buyer account - 26 pages (contract, installments, payments,
                    progress, handover, warranty, requests)
  public-site/      per-tenant public website - 23 pages (catalogue, unit detail, CMS, contact)
  super-admin/      platform console - 17 pages (dashboard, companies, plans, subscriptions,
                    invoices, payments, usage, analytics, operations, support sessions, audit)
packages/
  types/            shared API types (mirrors backend)
  api-client/       fetch client: error-envelope parsing, request_id, one-shot refresh
  i18n/             tg/ru dictionaries + code-based error messages (+ vitest tests)
  auth/             AuthProvider/useAuth (tokens, login, select-company, logout)
  permissions/      useHasPermission + <PermissionGate> (UI gating only; server authoritative)
  ui/               minimal shared components (Button, Card, Field)
```

## Commands

```bash
npm install              # sets up workspaces
npm run dev              # dashboard on :3000
npm run build            # production build (dashboard)
npm run start
npm run typecheck        # tsc --noEmit across apps
npm run lint             # next lint
npm run test             # vitest (i18n / error mapping)
```

## Notes

- Workspace packages are consumed as TS source via `transpilePackages` (no separate build).
- All four apps are implemented and share the same `/api/v1` backend and packages.
  The dashboard is the largest by far; the other three are narrower by design, not unfinished.
- Permission gating in the UI is **defense-in-depth only**; the server re-authorizes every request.
- `NEXT_PUBLIC_API_BASE_URL` points the client at the backend.
