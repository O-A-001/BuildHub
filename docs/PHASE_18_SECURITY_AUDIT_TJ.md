# Phase 18.7 — Ҳисоботи аудити амният

**Сана:** 2026-08-16
**Стек:** истеҳсоли зинда дар `http://localhost:8081` (nginx → backend/frontends), `docker compose` local.
**Ҳадаф:** ЁФТАН ва ИСБОТ КАРДАН — на тавсиф. Ҳар бозёфт бо probe-и иҷрошуда.

> **Эзоҳ оид ба усул.** Ҳамаи probe-ҳо бехатар буданд ва ҳеҷ маълумоти корӣ нест
> нашуд. Як санҷиши бори DoS (боло) пули пайвасти Postgres-ро муваққатан тамом
> кард; стек бо `docker compose restart backend celery-worker celery-beat`
> барқарор шуд (`down -v`/rebuild НЕСТ). Сирри воқеӣ дар ин ҳисобот чоп нашуд.

---

## 1. Ҷадвали бозёфтҳо

> **ҲОЛАТИ БОЗЁФТҲО — санҷиши 19 августи 2026.** Ҷадвал сабти таърихии
> аудит аст ва тағйир дода намешавад. **F1 ва F2 БАСТА ШУДАНД** — далел дар
> сутуни охир ва дар §5. F3–F8 то ҳол кушодаанд.
>
> | # | Ҳолати имрӯз |
> |---|---|
> | F1 | ✅ **баста** — `apps/files/views.py:132` `throttle_classes = [CompanyScopedRateThrottle]` + `throttle_scope_map` барои `presign_upload`/`complete_upload`/`download_url`/`destroy`; scope `file_write` дар `apps/common/throttling.py:138`, ҳад `240/min` дар `config/settings/base.py:1220` |
> | F2 | ✅ **баста** — `apps/files/services.py:195` `actual_size = storage.stat(file_object.object_key)` пеш аз `READY`; `stat()` = `head_object` (`apps/files/storage.py:126`); объекти набуда → хато. Маркерҳои `xfail(strict)`-и ҳарду тест дар `tests/test_security_file_upload.py` бардошта шудаанд |
> | F3–F8 | кушода |

| # | Дараҷа | Сарҳад | Мушкил | Исботи иҷрошуда |
|---|--------|--------|--------|-----------------|
| F1 | ~~**HIGH**~~ ✅ баста | `/api/v1/files/presign-upload/` | Throttle НЕСТ → DoS + анбори партов | 150 дархости ҳамзамон → Postgres «sorry, too many clients already», backend пурра ба 500 афтод; ягон `429` набаромад |
| F2 | ~~**HIGH**~~ ✅ баста | `/api/v1/files/complete-upload/` | Мавҷудияти объект тасдиқ намешавад; `checksum` ва `size` боварии клиент | `presign(size=0)` → `complete` бе боркунӣ файлро `ready` кард ва `checksum:"deadbeef"`-ро қабул кард |
| F3 | ~~**MEDIUM**~~ ✅ баста | Платформа: `.../operations/task-failures/{id}/resolve/` | Феъли навиштан бо иҷозати ХОНИШ (`platform.operations_view`), ки ба нақши `billing` ҳам дода шудааст | коди ҶУДОи `platform.operations_manage` илова шуд (`super_admin` + `support`, **на** `billing`); тестҳо: `test_billing_role_cannot_resolve_task_failure`, `test_support_role_can_resolve_task_failure`, `test_billing_role_still_reads_every_operations_list` |
| F4 | **MEDIUM** | `/api/v1/messages/bulk/{plan,execute}/` | Throttle НЕСТ ва feature-gate НЕСТ дар бебозгаштарин endpoint | код: `views_bulk.py:141-142,188-189`; scope `message_send_bulk` эълоншуда вале ба view васл нашуда |
| F5 | **MEDIUM** | `/api/v1/compliance/deletion-requests/{id}/cancel/` | Гейти навиштан нест: танҳо филтри ХОНИШ ҳимоя мекунад | код: `compliance/views.py:194-203` + `services_deletion.cancel_deletion` бе санҷиши иҷозат |
| F6 | **LOW** | `HasPermission` (умумӣ) | Fail-**OPEN**: амали дар харита набуда ба ҳар корбари tenant кушода | `OPTIONS /public-site/domains/` бо корбари БЕ ҳеҷ `public_site.*` → 200 + схемаи пурраи навиштан |
| F7 | **LOW** | `/api/v1/public-site/domains/` | Домейни IP-литерал (`127.0.0.1`, `169.254.169.254`) сабт мешавад | `POST {"domain":"127.0.0.1"}` → 201 (вале тасдиқ бехатар аст — ниг. §4) |
| F8 | **LOW** | `PublicSiteSettings` | Модел `TenantOwnedModel` нест → `lock_and_check` филтри tenant-ро хомӯш мепартояд | код: `public_site/models.py:33`; `versioning.py:79-80` (имрӯз истисморнашаванда) |

**Осебпазирии CRITICAL ёфт нашуд.** Изолятсияи tenant дар сарҳадҳои нав
(Phase 15–18) МУСТАҲКАМ аст — ниг. рӯйхати кӯшишҳои НОМУВАФФАҚ дар §5.

---

## 2. Аудити вобастагиҳо

Санҷиши ТАКРОРШАВАНДА сохта шуд: `scripts/security-audit.sh` + `make audit`
(pip-audit дар контейнер, `npm audit --omit=dev` дар `frontend/`). **CI/GitHub
Actions СОХТА НАШУД** — талаби корфармо. Скрипт rebuild намекунад.

### 2.1 `pip-audit` (контейнери backend) — 8 бозёфт дар 2 баста

| Баста | Версия | CVE | Ислоҳ |
|-------|--------|-----|-------|
| django | 5.1.15 | CVE-2026-48587, -6873, -8404 | 5.2.15 / 6.0.6 |
| django | 5.1.15 | CVE-2026-48588, -53877, -53878 | 5.2.16 / 6.0.7 |

> ✅ **НАВСОЗӢ ИҶРО ШУД (санҷиши 19 августи 2026).** `requirements/base.txt:6`
> `Django==5.2.16` ва `djangorestframework==3.16.1` — ҳар шаш CVE баста
> шуданд. Тавсияи §2.1 иҷро шудааст, на танҳо навишта.
> ⚠️ Диққат: муҳити виртуалии МАҲАЛЛӢ (`backend/.venv`) ҳанӯз Django 5.1.15
> ва DRF 3.15.2 дорад — `pip install -r requirements/dev.txt` дар он иҷро
> нашудааст. Контейнер аз `requirements` сохта мешавад, пас ин танҳо ба
> давиши маҳаллии берун аз Docker дахл дорад.
| setuptools | 79.0.1 | PYSEC-2026-3447 | 83.0.0 |

**Тавсия (версияро кӯр-кӯрона боло набаред):**
- **Django 5.1 → 5.2.16** — навсозии MINOR (5.2 LTS). Хатар: мобайнӣ. Пеш аз
  боло бурдан тамоми suite (`make test`) ва санҷиши миграцияҳо лозим; 5.2
  тағйироти рафтории хурд дорад. Инро дар шохаи ҷудо санҷед. Ин **6 CVE**-ро
  мебандад ва бузургтарин қарзи амниятист.
- **setuptools 79.0.1 → 83.0.0** — асбоби build, дар runtime-и истеҳсол
  вуҷуд надорад; хатари пасттар. Дар `requirements/*.txt` (агар pin бошад)
  ё дар image-и build нав кунед.

### 2.2 `npm audit --omit=dev` (frontend prod) — 1 бозёфт HIGH

| Баста | Роҳ | Advisory | Ислоҳ |
|-------|-----|----------|-------|
| nanoid <3.3.18 | `next@15.5.21 → postcss@8.5.23 → nanoid@3.3.16` | GHSA-2v37-7h3g-55p8 (цикли беохир ҳангоми `size=0`) | `npm audit fix` (patch-и postcss → nanoid ≥3.3.18) |

**Тавсия:** `nanoid` вобастагии ТРАНЗИТИВӢ аст (тавассути `postcss`-и `next`).
`npm audit fix` онро бе шикастани API боло мебарад (танҳо patch). Хатар: паст.

> **Бо dev низ (`npm audit`):** боз 7 бозёфт (esbuild/vite/vitest/js-yaml/
> brace-expansion) — ҳама дар вобастагиҳои **DEV/тест** ва ба бандлаи истеҳсол
> намераванд. `esbuild`-и dev-server дар истеҳсол вуҷуд надорад. Ислоҳ ихтиёрӣ.

### 2.3 Иҷрои такрорӣ

```bash
make audit                    # ҳар ду сканер
scripts/security-audit.sh --python   # танҳо pip-audit
scripts/security-audit.sh --node     # танҳо npm audit
scripts/security-audit.sh --json out/  # натиҷаи JSON-и мошинхон
```

---

## 3. Санҷиши сарлавҳа ва cookie (стеки зинда)

Ҳамаи 5 роҳ (`/`, `/customer`, `/platform`, `/c/demo`, `/field`) сарлавҳаҳои
ЯКХЕЛА ва дурустро медиҳанд:

- `Content-Security-Policy: default-src 'self'; ... frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'` ✅
- `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: same-origin`, `Cross-Origin-Opener-Policy: same-origin`,
  `Permissions-Policy: camera=(self), microphone=(), geolocation=(self), payment=()` ✅

**Cookie-ҳо (аз `POST /api/v1/auth/login/`):**

| Cookie | HttpOnly | Secure | SameSite | Path | Баҳо |
|--------|----------|--------|----------|------|------|
| `bh_refresh` | ✅ | ✳️ | Lax | `/api/v1/auth/` | Path танг — refresh танҳо ба auth мерасад. Хуб. |
| `bh_csrf` | ❌ (қасдан) | ✳️ | Lax | `/` | Double-submit CSRF — JS бояд хонад. Хуб. |

✳️ `Secure` дар HTTP-и локалӣ нест; дар истеҳсол (HTTPS) `production.py` онро
илова мекунад — ин муҳити dev аст, бинобар ин **тасдиқ дар истеҳсол лозим**
(ин ҷо probe нашуд, зеро стек HTTP-и локалист).

---

## 4. Ҷустуҷӯи фаъол — кӯшишҳои НОМУВАФФАҚ (ин ҳам натиҷа аст)

Ин рӯйхат нишон медиҳад, ки чӣ санҷида шуд ва **бехатар баромад**:

- **IDOR-и compliance export:** ширкати B ба `GET/POST download-url`-и export-и
  ширкати A → **404** (на 200, на маълумот). ✅
- **IDOR-и домейн:** ширкати B ба `GET/PATCH/DELETE/verify`-и домейни ширкати A
  → ҳама **404**; `is_primary` тағйир НАЁФТ. ✅
- **Баландшавии имтиёз дохилӣ:** корбари `acc-a` (бе `message.send_bulk`,
  `compliance.export_company`) → `messages/bulk/plan` **403**,
  `compliance/exports` (POST) **403** бо `required_permission` дуруст. ✅
- **Дастрасии платформа бо токени tenant:** `owner-a` → `/platform/operations/`,
  `/platform/companies/` **404** (на 403 — мавҷудият ошкор намешавад). ✅
- **Ихроҷи корбар (user enumeration):** вуруд (парол/платформа) ва
  `password/reset/` барои корбари МАВҶУД ва НОМАВҶУД ҷавоби ЯКХЕЛА медиҳанд
  (`invalid_credentials` / «Агар ин e-mail дар система бошад…»). ✅
- **Ихроҷи токен:** `password/reset/` ҷавоб, лог ва audit — токени барқарорсозӣ
  дар ҳеҷ куҷо намебарояд. ✅
- **SSRF-и тасдиқи домейн:** `localhost`/`minio`/`postgres` дар сатҳи validator
  рад мешаванд (**400**); IP-литерал сабт мешавад (F7) вале худи тасдиқ пеш аз
  ягон пайваст бо `_is_public_ip` (`dns_check.py:309-327`) ба IP-и хусусӣ/
  loopback/link-local роҳ намедиҳад — `verify` барои `127.0.0.1`
  «`domain_not_found`» дод, ҳеҷ пайваст ба хидмати дохилӣ нашуд. ✅
- **SSRF-и webhook:** `apps/integrations/ssrf.py` схема/userinfo/порт/ҳамаи
  IP-ҳои ҳалшуда/redirect-ро мебандад (`follow_redirects=False`). ✅
- **Presigned upload — калиди бегона:** калид сервер-ҷониб сохта мешавад
  (`companies/{company_id}/{category}/{uuid}`); `filename` ба калид намеояд;
  `../../../etc/passwd` дар filename → калид ҳанӯз зери `companies/<uuid>/`. ✅

---

## 5. Тафсили бозёфтҳои ТАСДИҚШУДА + ислоҳи дақиқ

### F1 (HIGH) — presign-upload throttle надорад → DoS  ✅ **БАСТА ШУД**

> **19 августи 2026:** ислоҳ ворид шуд ва аз тавсияи поён ФАРҚ мекунад —
> `throttle_scope`-и СОБИТ кофӣ набуд. `apps/files/views.py:132`:
> `throttle_classes = [CompanyScopedRateThrottle]` **плюс** `throttle_scope_map`
> (сатрҳои 133-138), зеро `ScopedRateThrottle`-и пешфарзи DRF `throttle_scope_map`-ро
> УМУМАН намебинад ва бе сатри ошкори `throttle_classes` харита хомӯшона
> бетаъсир мемонд. Ҳад: `file_write = 240/min` (`base.py:1220`), на `60/min`.

**Исбот:** 150 `POST /api/v1/files/presign-upload/` (`owner-a`) ҳамзамон →
114×`201`, 36×`500`; лог: `psycopg.OperationalError: ... FATAL: sorry, too many
clients already`. Ягон `429` набаромад. Пас аз он backend то restart 500 монд.
Ҳар даъват сатри `FileObject(pending)` + калиди S3 месозад → анбори партов.

**Ислоҳ (файли `apps/files/`, БЕГОНА барои ин агент — интегратор татбиқ кунад):**

`apps/files/views.py`, дар `FileViewSet`:
```python
from apps.common.throttling import ThrottleScope, CompanyScopedRateThrottle
# ...
class FileViewSet(TenantScopedViewSetMixin, ...):
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope = ThrottleScope.FILE_WRITE  # ниг. ThrottleScope-и нав
```
`apps/common/throttling.py` — scope-и нав илова кунед (мисли `PORTAL_UPLOAD`).
`config/settings/base.py` `DEFAULT_THROTTLE_RATES`:
```python
"file_write": env("THROTTLE_FILE_WRITE", default="60/min"),
```
(Роҳи портал маҳз ҳамин usus-ро дорад: `portal_upload = 60/min`, `base.py:1121`.)

**Регрессия:** `backend/tests/test_security_file_upload.py::test_presign_upload_is_throttled`
(ҳозир `xfail(strict)`; пас аз ислоҳ маркерро бардоред).

### F2 (HIGH) — complete-upload объектро тасдиқ намекунад  ✅ **БАСТА ШУД**

> **19 августи 2026:** `apps/files/services.py:195` пеш аз гузоштани `READY`
> `storage.stat(...)`-ро даъват мекунад; `stat()` маҳз `head_object` аст
> (`apps/files/storage.py:126`). Объекти набуда хато медиҳад, ва андозаи
> ВОҚЕӢ ба ҷои даъвои клиент гирифта мешавад.

**Исбот:** `presign(size=0)` → `complete-upload {"checksum":"deadbeef"}` бе
боркунии ягон байт → `200 {"status":"ready","size":0,"checksum":"deadbeef"}`.
Оқибат: (а) файлҳои «арвоҳ» ки downstream (ҳуҷҷат/замима/export) ҳамчун воқеӣ
меҳисобад; (б) гузаштан аз квота — `entitlements.require_capacity` ба `size`-и
даъвогии клиент бовар мекунад, пас `size=0` + боркунии GB квотаро мешиканад;
(в) `checksum` тамғаи клиент аст, санҷиши яклухтӣ нест.

**Ислоҳ (`apps/files/services.py::complete_upload`):** пеш аз `status=READY`
`head_object`-и анборро даъват кунед, мавҷудиятро тасдиқ ва `ContentLength`-и
воқеиро гиред; `FileObject.size`-ро бо он навсозӣ кунед ва квотаро бо андозаи
ВОҚЕӢ (на даъвогӣ) муқоиса кунед; агар объект набошад — `AppError(...,404)`.

**Регрессия:** `test_security_file_upload.py::test_complete_upload_requires_real_object`
(`xfail(strict)`).

### F3 (MEDIUM) — платформа: навиштан бо иҷозати хониш

`OPERATIONS_VIEW` ба ҳар се нақши платформа (super_admin, support, **billing**)
дода мешавад (`constants.py:93,100,108`), вале ягона феъли навиштани саҳифа
(`task-failures/{id}/resolve/`) низ маҳз ҳаминро талаб мекунад
(`views_operations.py:176-178`). Яъне `billing` метавонад реестри ops-ро тағйир
диҳад. **Ислоҳ:** коди нав `OPERATIONS_MANAGE` дар `PLATFORM_PERMISSION_CODES`
илова кунед (танҳо ба super_admin ± support) ва дар `resolve`-view истифода
баред.

### F4 (MEDIUM) — bulk messages throttle/feature-gate надорад

`MessageBulkPlan/ExecuteView` ягон `throttle_scope` эълон намекунанд, пас
`ScopedRateThrottle`-и пешфарз **бе-таъсир** аст. Scope-и `message_send_bulk`
(`5/min`) дар `base.py:1199` эълон шуда, вале ба ягон view васл нашуда.
Изолятсияи tenant-и худи ин view-ҳо ДУРУСТ аст (plan аз рӯи `company_id` дубора
баста мешавад). **Ислоҳ:** `throttle_classes = [CompanyScopedRateThrottle]` +
`throttle_scope = ThrottleScope.MESSAGE_SEND_BULK` ба ҳарду view.

### F5 (MEDIUM) — cancel deletion гейти навиштан надорад

`AccountDeletionRequestViewSet.cancel` ягон коди иҷозат талаб намекунад ва
`services_deletion.cancel_deletion` танҳо `row=self.get_object()`-ро мегирад —
намоён шудан аз `get_queryset` меояд, ки ба ҳар дорандаи `compliance.request_
deletion` тамоми дархостҳои ширкатро медиҳад. Яъне `cancel` бо филтри ХОНИШ
ҳимоя мешавад, на бо authz. **Ислоҳ:** дар `services_deletion.cancel_deletion`
санҷиши `compliance.request_deletion` (ё моликияти subject) илова кунед.

### F6 (LOW) — `HasPermission` fail-OPEN

`apps/common/permissions_drf.py:120`: `if not code: return True`. Амали дар
`required_permissions` набуда (масалан `metadata`/`OPTIONS`, ё ҳар `@action`-и
оянда) ба ҳар корбари фаъоли tenant кушода мемонад. **Исбот:** `OPTIONS
/api/v1/public-site/domains/` бо `acc-a` (бе ҳеҷ `public_site.*`) → `200` +
схемаи пурраи `POST`. Имрӯз таъсираш паст (танҳо схема), вале доми оянда аст —
5 viewset дар `public_site` `default`/deny-all надоранд
(`views_manage.py:171,247,419`, `views_content.py:337`, `views_office.py:116`).
**Ислоҳ:** ё `permissions_drf.py:120`-ро fail-**closed** кунед (raise), ё ба он
5 харита калиди `"default": "<app>.__unmapped__"` монед — ҳамон намунаи
`_PERMISSION_DENY_ALL`, ки `field` ва `notifications` аллакай доранд.

### F7 (LOW) — домейни IP-литерал сабт мешавад

`POST {"domain":"127.0.0.1"}` ва `169.254.169.254` → `201`. Худи тасдиқ бехатар
аст (§4), пас таъсир маҳдуд; вале беҳтар аст, ки `validators.py::validate_domain
_name` IP-литералро рад кунад (домейни воқеӣ ҳаргиз IP нест).

### F8 (LOW) — `PublicSiteSettings` `TenantOwnedModel` нест

`versioning.py:79-80` барои модели бе `for_company` ба `.all()`-и бе-scope
меафтад — имрӯз истисморнашаванда, зеро `get_object` pk-ро аз URL намегирад,
балки `ensure_site_settings(request.company)`-ро истифода мебарад. Қарзи
сохторӣ. **Ислоҳ:** ё моделро `TenantOwnedModel` кунед, ё
`versioning.py`-ро барои манагери бе `for_company` fail-closed кунед.

---

## 6. Мушкилоти маълуми боқимонда — тасдиқ/рад

- **`/api/v1/files/**` throttle надорад → ТАСДИҚ (F1), истисморшаванда (DoS-и
  воқеӣ дар probe).**
- **`/admin/` бе allow/deny** — шабакаи операторӣ дар repo нест; probe нашуд
  (берун аз ихтиёр). Дар истеҳсол бо `limit_req` (nginx) маҳдуд аст.
- **`_deliver_otp` fail-open** (`apps/authentication/services.py`
  `except Exception: pass`) — тасдиқ (мавҷуд). Ин ҚАСДАН аст: нокомии SMS/email
  набояд ҷараёни OTP-ро бишиканад. Хатар: паст (кор namefail мешавад вале
  корбар рамз намегирад). Тавсия: ҳадди ақал лог/метрика бимонад.
- **`absolute_redirect`-и nginx (`/platform` → бе порт)** — берун аз ихтиёр
  (`nginx.conf` ламснашаванда); тасдиқ нашуд.

---

## 7. Тестҳои нав (иҷрошуда)

- `backend/tests/test_security_new_surface_isolation.py` — қулфи изолятсияи
  tenant дар compliance exports ва домейнҳо (cross-tenant → 404). **Мегузарад.**
- `backend/tests/test_security_file_upload.py` — регрессияи F1 (throttle) ва
  F2 (complete-upload арвоҳ). **`xfail(strict)`** то ислоҳи интегратор.

---

## 8. Он чи интегратор бояд ислоҳ кунад (бо матни дақиқ)

1. **F1** — `FileViewSet`-ро throttle кунед (§5 F1) — HIGH, зудтарин.
2. **F2** — `complete_upload`-ро бо `head_object` + санҷиши квотаи ВОҚЕӢ
   мустаҳкам кунед (§5 F2) — HIGH.
3. **F4** — throttle ба bulk messages (§5 F4) — MEDIUM.
4. **F3** — `OPERATIONS_MANAGE`-и ҷудо (§5 F3) — MEDIUM.
5. **F5** — гейти authz дар `cancel_deletion` (§5 F5) — MEDIUM.
6. **F6** — `HasPermission`-ро fail-closed кунед (§5 F6) — LOW вале сохторӣ.
7. **Вобастагиҳо:** Django 5.1→5.2.16 (дар шохаи ҷудо, бо suite), setuptools,
   `npm audit fix` барои nanoid (§2).

## 9. Қарзи боқимонда

- Санҷиши cookie `Secure`/HSTS дар истеҳсоли ВОҚЕИИ HTTPS (ин ҷо HTTP-и локалӣ).
- DNS-rebinding/TOCTOU дар webhook (ҳуҷҷатнок дар `ssrf.py:34-51`) — қарзи
  маълум, pin-to-IP нест.
- `/admin/` allow/deny ва `absolute_redirect`-и nginx — берун аз ихтиёри ин
  аудит (файлҳои infra ламснашаванда).
