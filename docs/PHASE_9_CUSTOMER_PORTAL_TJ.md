# Phase 9 — Портали муштарӣ, ҳисоби харидор, қистҳо ва супоридан

**App:** `backend/apps/portal` · **API:** `/api/v1/portal/` (43 роҳ, муштарӣ) ва
`/api/v1/customers/` (70 роҳ, корманд) ·
**UI:** `/customer/**` дар порти 8081 (25 саҳифа) + 3 саҳифаи кормандӣ

## 1. Чӣ ҳал мекунад

Харидор бе занг задан мебинад: квартираам чӣ ҳолат дорад, чанд қарздорам, кай
қисти навбатӣ, сохтмон чанд фоиз тайёр, кай калид мегирам.

```
Харидор → Ҳисоб (даъват) → Объект → Шартнома → Нақшаи қистҳо
   → Пардохт → Пешрафт → Ҳуҷҷат → Дархост → Супоридан → Кафолат
```

## 2. Auth: чаро системаи дуюм сохта нашуд

Муштарӣ ҳамон `User` ва ҳамон tenant аст; фарқ танҳо
`Membership.member_type == "customer"`.

* Дарвоза ЯК ҷой — `HasActiveCompany._check_member_type`; истисно бояд ошкоро
  `allow_customer_membership` эълон кунад. Акси он `IsCustomerMembership`
  кормандро ба портал роҳ намедиҳад.
* Сессия ҶУДО: `bh_portal_refresh` бо `path=/api/v1/portal/auth/` +
  `bh_portal_csrf`. Ҳамном будан cookie-и кормандро дар ҳамон браузер пахш
  мекард; фолбэки «токен дар бадан» ҚАСДАН нест.
* `ROLE_TEMPLATES["customer"] = []` — **ХОЛӢ**: ҳар иҷозати додашуда фардо ба
  endpoint-и нав низ мерасид. Дастрасӣ **эгадорӣ** аст, на RBAC.
* PII дар `crm.CRMContact` мемонад — `CustomerProfile` танҳо `OneToOne`.

## 3. Изолятсияи муштарӣ

* `CustomerScopedViewSetMixin` ДУ филтр мегузорад: `for_company()` (tenant) ва
  `filter(customer=profile)` (эгадорӣ). Яктааш нисфи ҳимоя аст.
* Сатри муштарии дигар ба queryset НАМЕОЯД → **404**, на 403: 403 мавҷудиятро
  тасдиқ мекард ва бо санҷиши UUID мешуд фаҳмид, кадом квартираҳо фурӯхта
  шудаанд.
* Хониш низ ҳамчун ФИЛТР баста мешавад (`customer_visible_contracts`,
  `customer_visible_publications`) — `draft` барои муштарӣ вуҷуд надорад.
* Serializer allowlist аст. Муштарӣ ҲЕҶ ГОҲ намебинад: маржа, буҷет, хароҷот,
  номи пудратчӣ, `variance`/`at_risk`/`schedule_delay_days`, ёддошти дохилӣ,
  матни blocker (танҳо ШУМОРА) — `FORBIDDEN_DASHBOARD_KEYS` инро ҳамчун ТЕСТ
  нигоҳ медорад.

## 4. Моделҳо аз рӯи зерфаза (38 модел, 4 мигратсия)

| Зерфаза | Моделҳо |
|---|---|
| 9.1 | `CustomerProfile`, `CustomerPreference`, `CustomerInvitation` |
| 9.2 | `CustomerProperty` (як модел, на сето; `reservation`/`opportunity` FK-и ихтиёрии Phase 3) |
| 9.3 | `CustomerContract`, `…Party`, `…Version`, `…Document`, `…Approval` |
| 9.4 | `InstallmentPlan`, `InstallmentScheduleItem`, `InstallmentPlanVersion`, `InstallmentAdjustment` |
| 9.5 | `CustomerPayment`, `CustomerPaymentAllocation`, `CustomerReceipt`, `PaymentProof` |
| 9.6 | `CustomerProgressPublication`, `…Translation`, `…Media` |
| 9.7 | `CustomerRequest`, `…Message`, `…Attachment`, `…StatusHistory` |
| 9.8 | `PortalHandoverPolicy`, `PropertyHandover`, `HandoverAppointment`, `HandoverChecklistTemplate(+Item)`, `HandoverChecklist(+Item)`, `HandoverDefect`, `HandoverDocument`, `HandoverAcceptance`, `WarrantyPeriod`, `WarrantyRequest`, `…Evidence`, `WarrantyStatusHistory` |

## 5. Қоидаҳои қистҳо ва пардохт

| Қоида | Ҷои татбиқ |
|---|---|
| `financed_amount = total − down` — сервер мебарорад, вуруди корбар қабул НЕСТ | `create_plan` |
| `Σ(items) == financed_amount` — **баробарӣ**, на `<=` | `ensure_schedule_balanced` |
| Яклухткунӣ дар сатри ОХИРИН ҷамъ мешавад (вагарна ҷамъ то `n × 0.005` фарқ мекард) | `build_schedule_rows` |
| Танҳо пардохти `confirmed` ба тавозун таъсир мекунад | `recalc_item_paid` |
| `Σ(allocations) == payment.amount`; тақсими холӣ = пешпардохт | `services_payment` |
| **Ҳеҷ гоҳ `+=`** — ҳамеша `Sum` аз НАВ | `recalc_item_paid` |
| Сторно сатри НАВи манфӣ месозад; сатри тасдиқшуда тағйирнопазир | `reverse_payment` |
| Нақшаи фаъол танҳо бо реструктуризатсия, сабаб ҲАТМӢ; `v2` аз қарзи БОҚИМОНДА, на аз ҷамъи аслӣ | `restructure_plan` |
| Қулфи детерминистӣ (`sorted(pk)`) — зидди deadlock | `services_payment` |

Манбаи ҳақиқати тавозун **сервер** аст — frontend ҳеҷ ҷамъ намекунад.

## 6. Нашри пешрафт

Flag дар `ProgressUpdate` рад шуд: он леджери append-only бо бозгардонист ва
рақами «нашршуда» метавонист бесадо бекор шавад. Ба ҷои он snapshot-и **яхкарда**
(намунаи `BuildingPublicProfile`-и Phase 4).

* Дар snapshot: сарлавҳа, давра, сана, марҳила, тарҷумаҳо (tg/ru/en), фоизи
  лоиҳа/бино, марҳилаҳои расида, ID-и аксҳо, **моҳи** пешгӯӣ.
* ҚАСДАН нест: `variance`, `at_risk`, `is_stale`, `schedule_delay_days`, санаи
  ДАҚИҚи пешгӯӣ (ӯҳдадории шартномавӣ менамуд), ID-и WBS, номи пудратчӣ,
  хароҷот, нуқс. Blocker-ҳо: файли хусусӣ, матни набуда, фоизи набуда.
* **Акс:** ҳамаи акси Phase 5 маҷбурӣ `is_private=True`-анд (чеҳраи коргар,
  рақами техника, саҳифаи шартнома). Кушодани файли мавҷуда МАМНӮЪ — корманд
  файли ОММАВИИ ҷудогона бор мекунад. Қоида ду бор филтр мешавад: ҳангоми
  `publish` ва ҳангоми сохтани snapshot.

## 7. Дастрасии қабул (handover readiness)

`evaluate_handover_readiness(link)` → `{ready, blockers[], warnings[], policy}`.
Рӯйхат ҳамеша ПУРРА ҳисоб мешавад; `ready` танҳо аз ҳамин функсия меояд —
«дастӣ ready кардан» нест.

| Дарвоза | Blocker |
|---|---|
| Шартнома | `contract_missing` |
| Пардохт | `payment_outstanding` (сиёсати `fully_paid`) ё `payment_overdue` (`no_overdue`); дар `none` танҳо warning |
| Сохтмон | `construction_not_ready` — фоизи **нашршуда** < ҳадди сиёсат (ҷамъбасти зинда истифода намешавад: он ҳар рӯз тағйир меёбад ва қарори инсонӣ нест) |
| Ҳуҷҷат | `documents_missing` — ҳолати ВОҚЕИИ файл санҷида мешавад, на мавҷудияти сатр |
| Нуқс | `open_defects` |

Сиёсат: сатри `PortalHandoverPolicy`-и tenant → пешфарзи
`settings.PORTAL_HANDOVER_*`; ҳеҷ константаи сахт. Қабули такрорӣ **409**
медиҳад, на 200: қабул амали ҳуқуқист ва ҳамхаридори дуюм бояд фарқро бинад.

## 8. Ҳамгироӣ

| Аз куҷо | Чӣ reuse шуд / чӣ ҷудо монд |
|---|---|
| Phase 1 | `User`, `Membership`, `FileObject`, audit, `UserSession` — `CustomerPortalAccess`/`CustomerSessionAudit` сохта НАШУДАНД |
| Phase 2 | `Unit`/`Building`/`Project` — ҳадафи `CustomerProperty` |
| Phase 3 | `CRMContact` ягона манбаи PII; `Reservation`/`Opportunity` FK-и ихтиёрӣ; дархост дар timeline-и CRM бо `ActivityType.message` + `metadata.channel="portal"` (навъи нав сохта нашуд) |
| Phase 4 | Намунаи `published_snapshot` + `publication_status`; дарси `basePath` |
| Phase 5 | `rollup_project` барои фоиз; `services_defect.create_defect` барои нуқс (`HandoverDefect` танҳо проексия); ҳастаи `tasks_maintenance` |
| Phase 6 | `NumberSequence` — навъҳои нав ба реестри ЯГОНА илова шуданд |
| Phase 7 | **AR ⟂ AP.** `CustomerPayment` (пули ВОРИД) бо `PaymentRecord` (пули БАРОМАД) ҳеҷ ҷадвал, ҳеҷ ledger ва ҳеҷ ҷамъ намекунад — қистҳои харидор ба `ProjectCostTransaction` намераванд |
| Phase 8 | Ҳеҷ вобастагӣ — қасдан |

## 9. Иҷозатҳо (14)

```
customers.view           customers.manage            customers.invite
customers.view_sensitive customers.manage_contracts  customers.manage_installments
customers.manage_payments customers.confirm_payments customers.manage_documents
customers.manage_requests customers.manage_handover  customers.manage_warranty
customers.manage_progress_publication                customers.export
```

`confirm_payments` аз `manage_payments` ҷудост: сабт ва тасдиқ дар як даст
набошанд. Роҳбарият пурра; муҳосиб молия + export; фурӯш профил/даъват/ҳуҷҷат/
дархост. Нақши `customer` — **холӣ**.

## 10. Файлҳо ва боркунӣ

`POST /portal/uploads/presign/` → `complete/`. `/api/v1/files/**` ҚАСДАН кушода
нашуд: он бо ЯК иҷозат се амалро мебандад, `category`-и озод, MIME-и фарох ва
25 MiB қабул мекунад — ҳар васеъшавии оянда худ ба худ ба портал мерафт.

* Категорияи сафед: `payment_proof`, `request_attachment`, `warranty_evidence`;
  MIME — png/jpeg/webp/pdf; ҳаҷм `min(PORTAL_UPLOAD_MAX_BYTES,
  FILE_MAX_UPLOAD_BYTES)` = 10 MiB; `size=0` рад мешавад (роҳи гурез аз ҳад).
* `is_private=True` ҲАМЕША — параметр қабул намешавад. Худи боркунӣ ҳамон
  `apps.files.services` аст — нусхабардорӣ нест.
* `ensure_customer_file` се зина месанҷад (tenant → МУАЛЛИФ → категория) ва ҳар
  се нокомӣ ЯК хатои 404 медиҳад. Бе он муштарии A ID-и файли B-ро тахмин зада,
  онро ба `PaymentProof`-и худ васл карда метавонист.

## 11. Маълумоти намоишӣ

`python manage.py seed_portal --demo`
(`apps/portal/management/commands/seed_portal.py`). Пеш аз он
`seed_foundation --demo` лозим аст — корманд ва тасдиқкунанда аз он ҷо меоянд
(`owner@demo.buildhub.local`, `approver@demo.buildhub.local`). Ҳисобҳои
ХАРИДОРро худи фармон дар охири иҷро чоп мекунад; паролҳо дар ҷавоби ниҳоии
Phase 9 дода мешаванд ва дар ҳуҷҷат нигоҳ дошта намешаванд.

## 12. Маҳдудиятҳои маълум

1. **PDF-и воқеии расид нест** — `receipt_document` HTML/JSON барои ЧОП медиҳад;
   рақами ККМ ва имзои фискалӣ нест ва нахоҳад буд.
2. **E-signature-и ҳуқуқӣ нест** — ягона далели имзо скани санади имзошуда
   (гузариш ба `signed` бе файл манъ).
3. **Пардохти онлайн нест** — на bank API, на эквайринг, на crypto.
4. **SMS/email-и воқеӣ нест** (console/Mailpit); **OTP-login барои муштарӣ низ
   нест** — парол + даъватномаи якдафъаина.
5. **Обунаи realtime дар UI-и портал нест** — backend рӯйдод мефиристад, вале
   саҳифаҳо худкор навсозӣ намешаванд (ҳамон маҳдудияти Phase 6/7/8).
6. **Луғати саҳифаҳои кормандии `/customers`** дар худи app аст
   (`app/features/customers/shared/labels.ts`), на дар `packages/i18n` — **қарзи
   ошкор** (сабаб: бархӯрди merge-и ду агент дар як мавҷ).
7. **ATS, ипотека ва реестри давлатӣ нест** — бонк/нотариус/кадастр берун аз
   доира.
8. **Валютаи ягона** — `currency` ҳаст, конверсия нест; **гейти axe** низ
   худкор нест (ҳамон маҳдудиятҳои Phase 7/8).
