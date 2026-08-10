# Phase 8 — Workforce, HR, пудратчиён ва ҳозирӣ дар объект

**App:** `backend/apps/workforce` · **API:** `/api/v1/workforce/` ·
**UI:** `/workforce/**` (32 саҳифа)

## 1. Чӣ ҳал мекунад

Роҳбар фавран мебинад: имрӯз чанд нафар дар объект аст, кӣ дер омад, кӣ ғоиб,
кадом сертификат мегузарад, кадом пудратчӣ чанд корманд дорад, чанд соати корӣ
ба кадом лоиҳа рафт.

```
Корманд → Касб/Малака/Сертификат → Бригада → Таъинот → Баст → Ҳозирӣ
   → Varaqaи корвақт → Рухсатӣ/Ғоибӣ → Дастрасии сайт → Dashboard
```

## 2. Принсипи асосӣ: махфияти PII

* Танҳо маълумоти воқеан лозим нигоҳ дошта мешавад.
* Телефони шахсӣ, email-и шахсӣ, санаи таваллуд, суроға, тамоси изтирорӣ,
  рақами ҳуҷҷат/сертификат — **танҳо бо `workforce.view_sensitive`**;
  бе он ****XXXX ё пинҳон.
* PII дар log, WebSocket payload, audit-diff **ҳеҷ гоҳ** намеравад — audit
  танҳо номи майдонҳои тағйирёфтаро сабт мекунад.
* Ҳеҷ маълумоти workforce ба API-и оммавӣ намебарояд.
* Ҳеҷ GPS/биометрия/пайгирии зинда — танҳо check-in/check-out-и ихтиёрӣ.

## 3. Моделҳо аз рӯи зерфаза (7 мигратсия)

| Зерфаза | Моделҳо |
|---|---|
| 8.1 | `WorkerProfile` (WRK-000001 immutable, user-link ихтиёрӣ), `WorkerAddress`, `WorkerEmergencyContact` |
| 8.2 | `Trade`, `Skill`, `WorkerSkill`, `CertificationType`, `WorkerCertification` (статуси деривативӣ), `WorkforceQualificationRequirement` |
| 8.3 | `WorkforceContractor` (link ба Supplier-и Phase 6), `ContractorWorkerLink`, `WorkTeam`, `WorkTeamMember` |
| 8.4 | `WorkerAssignment` (иқтидор ≤100%), `TeamAssignment` (members_snapshot) |
| 8.5 | `ShiftTemplate`, `WorkShift`, `AttendanceRecord`, `AttendanceCorrection` |
| 8.6–8.7 | `Timesheet`, `TimesheetEntry`, `OvertimeRequest`, `LeaveType`, `LeaveRequest` |
| 8.8 | `WorkerDocumentType`, `WorkerDocument`, `SafetyInduction`, `PPERequirement`, `SiteAccessRule` |

## 4. Қоидаҳои ҳозирӣ

* **Check-in/check-out** бо `@idempotent`; дубора — 409; пеш аз check-in — 422.
* Дермонӣ бо `grace_minutes`-и қолиб; изофакорӣ пас аз `planned_end`.
* **Басти шабона** (20:00–05:00): `AttendanceRecord.date` = санаи оғоз;
  check-out сабти кушодаро новобаста аз санаи ҷорӣ мебандад.
* Ислоҳ **танҳо** тавассути `AttendanceCorrection` бо сабаб + audit —
  таҳрири хомӯшона вуҷуд надорад.
* Ғоибӣ = баст ҳаст + ҳозирӣ нест + рухсатии тасдиқшуда нест → танҳо **flag**
  (`absent`, source=system); ҳеҷ ҷазои худкор. Supervisor баъд ба
  excused/data_error иваз мекунад.
* Муқоиса бо ҳисоботи рӯзонаи Phase 5: фарқи шумор танҳо огоҳӣ, ҳеҷ навишт.

## 5. Varaqaи корвақт

* `generate_from_attendance` идемпотентӣ; ҷамъҳо серверӣ; ≤1440 дақиқа/рӯз.
* draft→submitted→approved→**locked** (тағйирнопазир); rejected→reopened.
* Худ-тасдиқ манъ. Ҳеҷ ҳисоби музд — танҳо соатҳо (extension point барои
  labor costing-и Phase 7 дар оянда).

## 6. Дастрасии сайт

`evaluate_site_access(worker, project)` → `{allowed, blocked[], warnings[]}`:

* суспенд/terminated → blocked;
* пудратчии blocked → blocked;
* бе таъиноти фаъол (агар қоида талаб кунад) → blocked;
* safety induction гумшуда/гузашта → blocked;
* сертификат/ҳуҷҷати required-и **expired/revoked** → blocked;
* **expiring_soon** → танҳо warning.

Ҳар сабаб бо коди мошинӣ бармегардад ва UI онро мефаҳмонад.

## 7. Ҳамгироӣ

| Аз куҷо | Чӣ |
|---|---|
| Phase 1 | `User` (link-и ихтиёрӣ — коргари сайт метавонад login надошта бошад), Branch, Files, Notifications |
| Phase 5 | `ConstructionTask` — синхронизатсияи яктарафаи таъинот бо `ConstructionTaskAssignee`; `DailySiteReport` — муқоисаи шумор; `ProgressMeasurement` — соат/миқдор дар productivity |
| Phase 6 | `Supplier` ↔ `WorkforceContractor` (link, на дубликат); Equipment operator eligibility тавассути qualification requirements |
| Phase 7 | Extension point: varaqaи тасдиқшуда → манбаи ояндаи labor cost (ҳоло транзаксияи молиявӣ сохта намешавад) |

## 8. Иҷозатҳо (23)

Хониш (`view`, `view_attendance`, `view_timesheets`, `view_analytics`) ·
идора (`manage*`, `assign`) · тасдиқҳо ҷудо (`approve_timesheets`,
`approve_leave`, `verify_certification`, `verify_documents`) · махсус
(`view_sensitive`, `correct_attendance`, `manage_site_access`, `export`).

Нақшҳо: роҳбарият пурра; HR ҳама ба ҷуз тасдиқи varaqa ва қоидаҳои дастрасӣ;
прораб амалиёт бе PII; муҳосиб хониш + export.

## 9. Productivity — эҳтиёткор

Танҳо рақамҳои фактӣ: соатҳо, ҳозирӣ, миқдори иҷрошуда (аз Phase 5, вақте
воҳид мувофиқ). **Ҳеҷ score-и фардӣ, ҳеҷ рейтинги AI, ҳеҷ тавсияи ҷазо.**
Ҷамъбандӣ асосан дар сатҳи даста/лоиҳа.

## 10. Санҷиши дастӣ

Checklist дар ҷавоби ниҳоии Phase 8. Маълумоти намоишӣ:
`python manage.py seed_workforce --demo`.

## 11. Маҳдудиятҳои маълум

1. **Payroll нест** — музд, андоз, суғурта қасдан берун аз доира.
2. **Биометрия/QR-сахтафзор нест** — танҳо web check-in; QR-и имзошудаи
   кӯтоҳмуддат extension point аст.
3. **Recruitment (ATS) нест.**
4. **Обунаи realtime дар UI** нест (backend рӯйдод мефиристад — ҳамон
   маҳдудияти Phase 6/7).
5. PPE танҳо рӯйхати талабот — додани воқеӣ тавассути анбори Phase 6 ҳанӯз
   васл нашудааст (extension point).
6. Leave quota танҳо маълумотӣ — accrual engine нест.
