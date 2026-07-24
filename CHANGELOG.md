# Changelog

Ҳама тағйироти назарраси **пакети архитектураи BuildHub** (ҳуҷҷатҳо, қарорҳо, ADR-ҳо, шартномаҳои API/data) дар ин файл сабт мешаванд.

Формат ба [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) асос ёфтааст ва версиябандӣ ба [Semantic Versioning](https://semver.org/lang/ru/) мутобиқ карда шудааст барои **ҳуҷҷат** (на код). Марказ дар давраи ҷорӣ — BuildHub Core (Phase 1). Кодбазаи барнома (backend/frontend) версиябандии алоҳидаи худро хоҳад дошт.

> Ин changelog **пакети ҳуҷҷат**-ро пайгирӣ мекунад. Тағйироти дар runtime-и барнома (миграцияҳои Django, релизҳои frontend) дар changelog-и мувофиқи repository-и код сабт мешаванд, на дар ин ҷо.

---

## Қоидаи версиябандӣ (SemVer барои ҳуҷҷат)

Барои пакети ҳуҷҷат SemVer чунин тафсир мешавад:

| Ҷузъ | Маъно барои ҳуҷҷати архитектура | Мисол |
| --- | --- | --- |
| **MAJOR** (X.0.0) | Тағйири **breaking** дар қарори қабулшуда — ADR-и амалкунанда `Superseded`/`Deprecated` мешавад ё контракти data/API ба таври номутобиқ бо версияи қаблӣ иваз мешавад. | Гузариш аз modular monolith ба microservices; иваз кардани shared-schema ба schema-per-tenant. |
| **MINOR** (0.X.0) | Иловаи **backward-compatible** — домен/ҳуҷҷат/бахши нав, ADR-и нав (`Accepted`), entity/endpoint-и нав бидуни вайрон кардани мавҷуда. | Илова кардани домени нав, ADR-011, entity нав дар catalog. |
| **PATCH** (0.0.X) | Аниқсозӣ бидуни тағйири семантикӣ — ислоҳи хато, formatting, wording, илова кардани мисол ё cross-link. | Ислоҳи typo дар glossary, илова кардани мисоли JSON. |

**Категорияҳои Keep a Changelog:** `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed`, `Security`.

**Тартиб:** сабтҳои навтарин дар боло. Ҳар версия сана (`YYYY-MM-DD`) дорад. Санаҳо ба минтақаи вақти Осиё/Душанбе (UTC+5) мансубанд.

---

## [Unreleased]

Тағйироти ба релизи навбатӣ (`0.2.0`) омодашаванда дар ин ҷо ҷамъ мешаванд то он даме, ки tag гузошта шавад.

### Планҳо (in progress / planned — ҳанӯз relase нашуда)
- **Added** — Пур кардани ҳуҷҷатҳои домен дар `03-domains/` (Property, CRM, Sales, Finance) аз рӯи шаблони 20-бахш.
- **Added** — ERD ва domain diagram-ҳо дар [`05-data/domain-diagrams/`](05-data/domain-diagrams/).
- **Added** — Матни пурраи ADR-001…010 дар [`14-decisions/`](14-decisions/) (ҳоло дар [DECISIONS.md](DECISIONS.md) ҷамъбаст шудаанд).
- **Added** — `sequence diagram`-ҳои workflow дар [`07-workflows/`](07-workflows/) барои Booking→Contract→Sale ва Payment schedule.
- **Added** — Спецификацияи OpenAPI (drf-spectacular) ва мисоли контракти endpoint дар [`06-api/`](06-api/).

> Эзоҳ: сабтҳои боло **план** мебошанд ва ҳанӯз ба ягон версияи tag-шуда дохил нашудаанд. Онҳоро ба `Added` дар зери версияи мувофиқ интиқол диҳед ҳангоми релиз.

---

## [0.1.0] — 2026-07-25

Релизи аввалини **пакети ибтидоии архитектураи BuildHub** — заминаи ягона (single source of truth) барои терминология, қарорҳои архитектурӣ ва скелети ҳуҷҷат. Ин версия **фундамент**-ро мустаҳкам мекунад; ҳанӯз на ҳама бахшҳо пур карда шудаанд (ниг. [Unreleased]).

### Added
- **Скелети ҳуҷҷат** — сохтори 15-папкагӣ таъсис дода шуд: `00-vision`, `01-research`, `02-product`, `03-domains`, `04-architecture`, `05-data`, `06-api`, `07-workflows`, `08-security`, `09-frontend`, `10-infrastructure`, `11-quality`, `12-roadmap`, `13-future`, `14-decisions`, инчунин `diagrams/`.
- **Регистри қарорҳо** — [DECISIONS.md](DECISIONS.md) бо ҷадвали ID / мавзӯъ / статус / санаи баррасӣ ва ҷамъбасти ADR-001…010.
- **ADR-001 — Modular Monolith** — Django modular monolith бо dependency rule қатъӣ (cross-domain фақат тавассути service layer + domain events; direct ORM reach-in манъ). Микросервис ҳоло НЕ.
- **ADR-002 — Multi-tenancy (Shared DB + Shared Schema)** — `Company` = Tenant; ҳар сатр `company_id`; изолятсия тавассути tenant-scoped base manager + middleware. Cross-tenant query = CRITICAL, манъи қатъӣ.
- **ADR-003 — Backend stack** — Python + Django + DRF + Django Channels + Celery + Celery Beat.
- **ADR-004 — Persistence & Infrastructure** — PostgreSQL (data), Redis (cache/broker + channel layer), Celery(+Beat) барои async jobs.
- **ADR-005 — Frontend monorepo** — Next.js + React + TypeScript; apps: `web-dashboard`, `customer-portal`, `public-website`, `super-admin`; packages муштарак (ui, api-client, auth, permissions, i18n, types, forms, validation, charts, utils, config).
- **ADR-006 — Authentication** — JWT access+refresh бо rotation; staff: email/username + password (+optional TOTP 2FA); customer: phone + OTP; session/device management.
- **ADR-007 — Authorization (RBAC + scope)** — RBAC бо scope (company / branch / project / own-record); permission = string code `"domain.action"`.
- **ADR-008 — File storage** — S3-compatible / MinIO; metadata дар Postgres, binary дар object storage; private bucket + signed URL; authorization **ПЕШ** аз signing.
- **ADR-009 — API design** — REST versioned `/api/v1/`, drf-spectacular OpenAPI, unified error envelope, pagination (cursor/page), `Idempotency-Key`, optimistic locking (`row_version`) + `SELECT FOR UPDATE` барои booking & stock.
- **ADR-010 — Money & immutable ledger** — Decimal (currency-aware, default **TJS сомонӣ**, USD supported, НЕ float); correction = reversal (сторно) НЕ silent edit; payment & stock records immutable; append-only `audit_log`.
- **Терминологияи қатъӣ** — фарқи `Lead ≠ Client ≠ Customer`; иерархияи амволӣ `Project → Building → Block → Entrance (подъезд) → Floor → Unit`; фарқи `Booking ≠ Contract ≠ Sale`. Референси марказӣ: `GLOSSARY.md` (планшуда).
- **Доираи MVP (Phase 1)** — сабти ҳудуди BuildHub Core: Company, Users, Roles, Permissions, иерархияи Property, Chessboard, CRM, Leads/Clients/Activities, Bookings, Discount approval, Contracts, Payment schedules, Payments, Receipts, Public catalog, Basic dashboard, Notifications, Audit log, Excel import, Customer Portal (basic), TJ+RU localization, Responsive web, API.
- **Марзи Non-MVP** — ҷудо нигоҳ доштани AI, Ecosystem/marketplace, банкҳо/ипотека/суғурта, microservices, BIM/Digital Twin, blockchain, drone, face recognition, payment gateway, no-code, advanced accounting → [`13-future/`](13-future/).
- **Соглашенияи забон ва файл** — матни асосӣ тоҷикӣ (кириллӣ), истилоҳи техникӣ англисӣ, русӣ дар қавс ҷое ки фоиданок (подъезд, смета, сторно); номи файл/папка англисӣ; UTF-8.

### Security
- Муқаррар шудани изоляцияи tenant ҳамчун талаботи **CRITICAL** (ADR-002): ҳар query бояд company-scoped бошад; cross-tenant leak як class-и алоҳидаи таҳдид дар [`08-security/threat-model.md`](08-security/threat-model.md) (планшуда).
- Муқаррар шудани принсипи «authorization ПЕШ аз signing» барои файлҳо (ADR-008) ва private bucket ба ҷои public.
- Муқаррар шудани append-only `audit_log` ва immutability-и сабтҳои молиявӣ (ADR-010) ҳамчун асоси ledger-integrity.

---

## Эзоҳҳо

- **Ин файл ягона source-of-truth барои таърихи версия** аст. Матни ҷории қарорҳо дар [DECISIONS.md](DECISIONS.md) ва [`14-decisions/`](14-decisions/); терминология дар `GLOSSARY.md`; assumption-ҳо дар `ASSUMPTIONS.md`; open questions дар `OPEN_QUESTIONS.md`.
- Ҳангоми `Superseded` кардани ADR, дар changelog онро зери **Changed** ё **Deprecated** сабт кунед ва ба ADR-и нав link гузоред — такрори матни қарор дар ин ҷо манъ.
- Санаҳо: `YYYY-MM-DD`, минтақаи Осиё/Душанбе (UTC+5).

<!-- Reference links (Keep a Changelog style). Repo/tag URL-ҳо ҳангоми муайян шудани origin илова карда мешаванд. -->
[Unreleased]: ./CHANGELOG.md
[0.1.0]: ./CHANGELOG.md
