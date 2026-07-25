# BuildHub Frontend (Next.js monorepo)

npm workspaces. Next.js 14 (App Router) · React 18 · TypeScript.

## Layout

```
apps/
  dashboard/        real, runnable company dashboard (login, company-select, dashboard,
                    members, branches, audit; tg/ru i18n; permission-aware nav)
  customer-portal/  minimal runnable shell (Phase 2+)
  public-site/      minimal runnable shell (Phase 2+)
  super-admin/      minimal runnable shell (Phase 2+)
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
- The dashboard is the fully-implemented app; the other three are minimal shells that share the
  same `/api/v1` backend and packages — real screens land in later phases
  (see `09-frontend/screens-catalog.md`).
- Permission gating in the UI is **defense-in-depth only**; the server re-authorizes every request.
- `NEXT_PUBLIC_API_BASE_URL` points the client at the backend.
