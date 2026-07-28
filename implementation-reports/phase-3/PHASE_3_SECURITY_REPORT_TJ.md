# Phase 3 — Ҳисоботи амният (Sales CRM)

Шоха: `feat/phase-3-frontend-integration` · HEAD `7cfe73d`
Ҳамаи бандҳо ба коди воқеӣ, тестҳои воқеан давондашуда ё гейти CI такя
мекунанд; ҳеҷ банде «бояд чунин бошад» нест.

## Хулоса

| Соҳа | Ҳолат |
|------|-------|
| Изолятсияи tenant | **PASS** — 404 барои сатри ширкати дигар, WS бо санҷиши узвият |
| RBAC / иҷозатҳо | **PASS** — 147 коди иҷозат, аз он 71 барои CRM/reservation |
| Майдонҳои ҳассос | **PASS** — ниқоб дар LIST, DETAIL ва EXPORT бо як қоида |
| Formula injection (CSV/XLSX) | **PASS** — ҳам дар воридот, ҳам дар содирот |
| XLSM / macro | **PASS** — 415 аз рӯи extension, MIME ва мазмуни архив |
| Замимаҳо (MinIO presigned) | **PASS** — файли хусусӣ, URL-и имзошудаи кӯтоҳумр |
| Нигоҳдории токен | **PASS** — мероси Phase 1+2: access танҳо дар хотира |
| WebSocket auth | **PASS** — 4401 бе корбар, 4403 бе узвияти фаъол |

## 1. Изолятсияи tenant

Ҳар viewset-и CRM танҳо сатрҳои ширкати ҷории корбарро мебинад; сатри бегона
на 403, балки **404** медиҳад (мавҷудияти он ошкор намешавад):

```
backend/tests/test_crm_contacts.py::test_contact_of_another_company_is_404
```

Се нуқтаи махсус, ки берун аз CRUD-и оддӣ месанҷанд:

- **Луғатҳои глобалӣ** (`company IS NULL`) танҳо хонда мешаванд — ширкат
  наметавонад номи сатри платформаро тағйир дода, ҳисоботи ширкатҳои дигарро
  вайрон кунад; override тавассути сатри ХУДи ширкат бо ҳамон `code` мешавад
  (`apps/crm/services_dictionaries.py`).
- **Содирот** танҳо он чиро дар бар мегирад, ки корбар мебинад: scope ҳангоми
  ИҶРО аз иҷозатҳои ҷории `created_by` ҳисоб мешавад, на аз snapshot-и вақти
  сохтани job (`apps/crm/services_exports.py`).
- **Smoke-и зинда** (`infrastructure/scripts/phase3-smoke.ps1`) изолятсияи
  tenant-ро дар stack-и воқеӣ ҳамчун қадами занҷир месанҷад.

## 2. WebSocket: auth бо санҷиши узвият

`apps/notifications/consumers.py` — пайвастшавӣ бе корбар бо коди **4401**
баста мешавад; бо корбар, вале бе узвияти ФАЪОЛ дар ширкати талабшуда — **4403**:

```python
if not company_id or not await self._has_active_membership(user, company_id):
    await self.close(code=4403)

Membership.objects.filter(
    user=user, company_id=company_id, status=Membership.Status.ACTIVE
)
```

Гурӯҳҳо per-user ва per-company мебошанд (`company.<id>`), бинобар ин рӯйдоди
як ширкат ба ширкати дигар намерасад. Клиенти realtime ба токени сессия васл
шудааст (commit `c4e6500`), на ба токени дар storage нигоҳдошта.

## 3. RBAC ва иҷозатҳо

Аз `apps/permissions/constants.py` (ҳисоби мустақим): **147** коди иҷозат,
аз он **71** барои доменҳои Phase 3:

| Модул | Шумора | Модул | Шумора |
|-------|:------:|-------|:------:|
| `crm_contact` | 9 | `crm_note` | 5 |
| `crm_opportunity` | 9 | `crm_showing` | 4 |
| `crm_lead` | 8 | `crm_analytics` | 3 |
| `reservation` | 8 | `crm_dictionary` / `crm_team` / `crm_unit_interest` | 2+2+2 |
| `crm_activity` | 7 | `crm_settings` | 6 |
| `crm_attachment` | 6 | | |

Нуқтаҳои калидӣ:

- **Гузариши ҳолат дар serializer нест.** `status`-и lead дар write serializer
  умуман мавҷуд нест — матритсаи гузариш танҳо дар service аст, `PATCH`-и
  оддӣ онро тағйир дода наметавонад.
- **Идораи ҳар луғат иҷозати ҶУДО дорад** (`crm_settings.manage_sources`,
  `manage_stages`, `manage_lost_reasons`, `manage_teams`,
  `manage_activity_types`) — тағйири `DealStage` шакли тамоми қубурро иваз
  мекунад ва набояд бо иловаи манбаи оддии lead як иҷозат бошад.
- Тақсимоти нақшҳо бе escalation (агент hold месозад, вале тасдиқ намекунад)
  дар `PHASE_3_PROGRESS_TJ.md` бо ҷадвал сабт шудааст ва бо тестҳо пӯшида аст.

## 4. Майдонҳои ҳассос — як қоида дар се ҷо

`apps/crm/serializers_contacts.py` — иҷозати `crm_contact.view_sensitive`:

| Контекст | Бе иҷозат | Бо иҷозат |
|----------|-----------|-----------|
| LIST | ҳамеша ниқоб («+992•••••6161») | ҳамеша ниқоб (қасдан) |
| DETAIL | ниқоб | пурра |
| EXPORT | телефон/email ниқоб; `document_reference` ва `notes` ТАМОМАН нест (ҳатто сутун нест) | пурра |

Ҷавоб байрақи «пурра ё ниқобшуда» дорад, то frontend тугмаи нусхабардориро
дар ҳолати ниқобшуда нишон надиҳад. Фаъолияти `is_private` бе
`crm_activity.view_private` содир намешавад.

## 5. Formula injection (CSV/XLSX)

`apps/crm/services_exports.py::sanitize_export_cell` — ҳамон усули
`import_units.sanitize_cell`-и Phase 2: ҳар қимати МАТНӢ, ки бо `=`, `+`, `-`,
`@` (ё tab/CR) сар мешавад, пешванди апостроф мегирад — Excel онро матн
мехонад ва формула иҷро намешавад. Муҳим: қиматҳои Decimal/datetime/UUID, ки
худи система месозад, даст намехӯранд — вагарна `-5.00` ба матни `'-5.00`
табдил ёфта, рақам буданашро гум мекард. Ҳамаи 6 навъи содирот аз ҳамин
`render_cell` мегузаранд; тестҳо: `backend/tests/test_crm_exports.py`.

## 6. Воридот: XLSM/macro ва zip-bomb

`apps/crm/services_imports.py` — се қабати рад бо **415**
(`file_type_not_allowed`, `reason=macros_not_allowed`):

1. Extension: `.xlsm`, `.xlsb`, `.xltm` — ҳамеша рад.
2. MIME: се навъи `macroenabled` — новобаста аз extension.
3. Мазмун: мавҷудияти `vbaProject` дар дохили архив (XLSM-и бо номи дигар)
   — санҷиш ПЕШ аз кушодани файл бо openpyxl; ҳамон ҷо муҳофизи zip-bomb.

Стратегияи дубликат (4 варианти CSV/XLSX) ва checkpoint-и retry дар ҳамон
модул; тестҳо: `backend/tests/test_crm_imports.py`.

## 7. Замимаҳо ва файли содирот (MinIO)

- Боркунӣ тавассути **presigned PUT** (`files.initiate_upload`) — калиди MinIO
  ҳеҷ гоҳ ба клиент намерасад; сатри pending то `complete` дар база мемонад ва
  task-и даврии `cleanup_orphan_uploads` ятимҳоро тоза мекунад.
- Файли натиҷаи содирот **хусусӣ** аст (`FileObject.is_private=True`) ва танҳо
  бо URL-и имзошудаи кӯтоҳумр боргирӣ мешавад; баъди `expires_at` — **410**
  `export_expired`.
- `phase3-smoke.ps1` ҳеҷ гоҳ токен, URL-и пурраи presigned (имзо дар query
  аст), почта ва телефони контактро чоп намекунад — ҳар URL пеш аз чоп бо
  `Hide-Query` бурида мешавад.

## 8. Нигоҳдории токен

Мероси тасдиқшудаи Phase 1+2 бе тағйир: `refresh` дар cookie-и HttpOnly
(`bh_refresh`), `access` танҳо дар хотираи модул — ҳеҷ storage-и нав дар
Phase 3 илова нашудааст ва ҳеҷ компоненти CRM токенро ба localStorage
наменависад (ниг. `PHASE_1_2_FINAL_SECURITY_REPORT_TJ.md`).

## Ҳукм

Ҳашт соҳаи санҷидашуда — ҳама PASS дар сатҳи код + тест; изолятсияи tenant ва
занҷири пурраи фурӯш илова бар ин дар stack-и ЗИНДА тавассути
`phase3-smoke.ps1` санҷида мешавад. Натиҷаи иҷрои ниҳоии он дар
`PHASE_3_PRODUCTION_REPORT_TJ.md` сабт мешавад
throttled 58/58 (23.4m, 0 flaky); smoke PASS — 66 қадам, ду иҷрои пайдарпай.
