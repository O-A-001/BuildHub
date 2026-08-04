# Phase 5 — Ҳисоботи frontend

**Шоха:** `feat/phase-5-construction-management`
Апп: `frontend/apps/dashboard` · пакетҳо: `packages/api-client`, `packages/i18n`,
`packages/types`, `packages/permissions`.

**Рақамҳо:** api-client **337** тест · i18n **179** тест · component **493** тест.

---

## 1. API client — `packages/api-client/src/construction/`

Ҳар домен як файл дорад: `wbs.ts`, `tasks.ts`, `schedule.ts`, `progress.ts`,
`daily-reports.ts`, `inspections.ts`, `defects.ts`, `documents.ts`,
`analytics.ts`, плюс `http.ts` ва `index.ts` (`createConstructionApi`).

Дастрасӣ: `api.construction.tasks.list()`, `api.construction.wbs.reorder(...)` ва ғ.
Ҳар mutation `expected_version`-ро мефиристад. Реестр дар `src/index.ts`:
файл → `createConstructionApi` → майдон дар `ApiClient` → adapter дар constructor.
Тести `index.test.ts` мавҷудияти доменро ва набудани factory-и ЯТИМро талаб мекунад.

## 2. i18n — `packages/i18n/src/construction/`

Луғати пурраи tg/ru/en бо намунаҳо (`tasks`, `wbs`, `schedule`, `progress`,
`dailyReports`, `inspections`, `defects`, `documents`, `analytics`, `approval`,
`audit`, `errors`, `pickers`, `status`, `timeline`, `validation`, `common`).
Namespace-и `construction` дар `DOMAIN_DICTIONARIES` (`src/index.ts`) васл шудааст.
`useLocale().t(key)` матни ВОҚЕИРО бармегардонад (на калиди хом). Реестр аз ДИСК
тавассути `import.meta.glob` санҷида мешавад — фаромӯшии сабт тестро СУРХ мекунад.

## 3. Саҳифаҳо — `apps/dashboard/app/(protected)/construction/**`

26 саҳифаи `page.tsx`. Мисолҳо: `construction/page.tsx` (обзор),
`projects/[projectId]/wbs/`, `.../schedule/`, `.../milestones/`, `templates/`.
Мантиқ дар `app/features/construction/**` тақсим шуда:
`plan/`, `work/`, `quality/`, `docs/`, `shared/`.

Ҳар саҳифа гейти иҷозат дорад (`<PermissionGate>` / `useHasPermission` аз
`packages/permissions`) ва ҳолатҳои loading/error/empty/filtered-ро идора мекунад.

## 4. 409 — обработкаи ихтилофи версия

Файли `shared/errors.ts` фарқи муҳимро нигоҳ медорад:

* `isStaleVersionError` — **ТАНҲО** `code === "stale_version"` (`errors.ts:171`).
* Дигар 409-ҳо (`daily_report_already_exists` ва ғ.) — `isDomainConflictError`
  (`CONSTRUCTION_DOMAIN_CONFLICT_CODES`, `errors.ts:93`), онҳо диалоги версияро
  НАМЕКушоянд, балки паёми домениро нишон медиҳанд.

Ҷараён: `hooks/useConstructionMutation.ts` → ҳангоми `stale_version`
`ConstructionVersionConflictDialog`-ро мекушояд (нусхаи ҷории сервер + имкони
refresh/overwrite). Ин намунаи `useCrmMutation({onStale})`-и CRM-ро такрор мекунад.

## 5. Компонентҳои муштарак — `shared/components/`

13+ компоненти домен: `ConstructionStatusBadge`, `ConstructionPriorityBadge`,
`ConstructionProgressBar`, `ConstructionAssigneePicker`,
`ConstructionLocationPicker`, `ConstructionDateRange`, `ConstructionFilters`,
`ConstructionDialog`, `ConstructionPageHeader`, `ConstructionTimeline`,
`ConstructionApprovalPanel`, `ConstructionEvidenceGallery`,
`ConstructionAuditSummary`, `ConstructionVersionConflictDialog`.

## 6. Типҳо — `packages/types/src/construction/`

Папкаи `construction/` бо `export *` дар `src/index.ts`. Типҳо аз қарордоди
backend бармеоянд (status enum, error code, DTO).

---

## 7. Гейтҳо (frontend)

```bash
cd frontend
npx vitest run --root apps/dashboard app/features/construction
npx tsc --noEmit -p apps/dashboard
npm run --workspace=@buildhub/dashboard lint
```

Ҳама сабз. Эзоҳ: vitest дар `2.1.8` мемонад (қарори carryover §3.2 — ниг. HANDOFF
ва DISCOVERY §13): migration ба vitest 4 инфрасохтори тестро мешиканд
(`jsx: preserve` + Rolldown/oxc).
