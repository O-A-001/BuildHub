# Phase 16 — Сафари муштарӣ: эълони оммавӣ, брендинг ва се сӯрохи амниятӣ

**Apps:** `backend/apps/notifications` (эълони оммавӣ) · `backend/apps/portal`
(брендинг, шартнома, канал) · `backend/apps/authentication` (барқарорсозии
парол) · `backend/apps/common/idempotency.py` ·
**API:** `/api/v1/messages/bulk/{plan,execute}/`, `/api/v1/portal/branding/`,
`/api/v1/portal/channels/` ·
**UI:** `/messages/announcements` (dashboard) · `customer-portal` (**26 саҳифа**)

> Ин ҳуҷҷат **19 августи 2026** аз рӯи КОД ва таърихи git навишта шуд, зеро
> Phase 16 ҳангоми иҷро ҳуҷҷат нагирифт. Commit-ҳо дар шохаи
> `feat/phase-16-customer-portal` (merge `7e6b15e`): `e0b1f95`, `fb8dfb5`,
> `c6d5f5a`, `a27fb4a`, `98d301e`, `04e9d94`, `9e76197`.

## 1. Чӣ ҳал мекунад

Phase 16 як «имконияти калон» нест. Он шаш кори алоҳидаро мебандад, ки ҳамаи
онҳо ба ЯК занҷир тааллуқ доранд: **харидор аз мактуб то экрани портал**.
Се кори он ислоҳи амниятӣ ё ислоҳи дурӯғи ҳисоботӣ мебошанд.

## 2. Эълони оммавӣ (`e0b1f95`)

### Ду endpoint, на як флаг

`apps/notifications/urls.py:62-71`:

* `POST /api/v1/messages/bulk/plan/` — ҳисоб мекунад, ҳеҷ чиз намефиристад;
* `POST /api/v1/messages/bulk/execute/` — мефиристад.

`dry_run=true` қасдан рад шуд (`views_bulk.py:17-27`): як флаг дар як endpoint
маънои онро дошт, ки хатои клиент дар як ҳарф 20 000 мактубро мефиристад.
Префикси роҳ `messages/` аст, на `notifications/` — вагарна `pk`-и router
(`[^/.]+`) `bulk`-ро ҳамчун идентификатор мехонд.

### Интихоби аудитория

`services_bulk.py::customer_recipients` (`:690`):

* **доира ҲАТМӢ аст** — бе `project`/`building`/`unit` → 400 бо
  `details.required_one_of` (`:773-778`). «Ҳамаи муштариёни ширкат» ҳамчун
  ҳолати пешфарз вуҷуд надорад.
* нақшҳои пешфарз: `BUYER`, `CO_BUYER` (`:780-784`) — `AUTHORIZED_PERSON` ва
  `FUTURE_OWNER` қасдан берунанд.
* ҳолатҳои пешфарз: ҳама ба ҷуз `cancelled`; `cancelled`-ро ошкоро талаб
  кардан ҳам МУМКИН НЕСТ (`_validated_choice_list`, `:652`).
* дедупликатсия аз рӯи `customer.pk`: харидори 5 воҳид ЯК мактуб мегирад
  (`:812-834`).
* ҷудоии tenant дар ҳар ду сатҳ такрор мешавад — ҳам дар пайванди амвол, ҳам
  дар профили муштарӣ (`:793-808`).

### Ду ҳадди бехатарӣ

`_check_limits` (`:540`) ду ҳадди мустақил дорад, ҳарду
`MessageBulkLimitExceeded` мепартоянд:

| Ҳад | Пешфарз | Танзим |
|---|---|---|
| дар як дархост | 5 000 | `base.py:1376` |
| дар як соат | 20 000 | `base.py:1385` |

Ҳадди аудитория **ду бор** санҷида мешавад: аввал рӯи `COUNT(DISTINCT
customer)` пеш аз материализатсия (`:810`), баъд дар `plan_bulk`.

### Розигӣ ва шаблон

`plan_announcement` (`:927`) талаб мекунад, ки шаблон
`TemplateCategory.MARKETING` бошад (`:966-980`). Ин муҳим аст: то Phase 16
ҳамаи 8 шаблон `transactional` буданд — яъне дарвозаи розигии Phase 14
ҳеҷ гоҳ дар амал кор накарда буд. `portal.announcement`
(`templates.py:166,308`) аввалин шаблони воқеии маркетингӣ аст.

### Ду қабати идемпотентӣ

1. HTTP: `@idempotent("message_bulk_execute_api")` дар view (`views_bulk.py:197`);
2. домен: `IdempotencyRecord` бо калиди `plan_id` ва
   `request_hash = plan.fingerprint()` (`services_bulk.py:118,995`).

Калиди клиент ба `plan_id` баста мешавад, на ба клик
(`announcement-view.tsx:215-216`) — вагарна ду клик ду фиристодан мешуд.

### ⚠️ Ду холигии кушода

`views_bulk.py` **на `throttle_classes` ва на `throttle_scope`** эълон
намекунад, гарчанде scope-и `message_send_bulk` вуҷуд дорад
(`apps/common/throttling.py:230`) ва ҳад танзим шудааст (`base.py:1298`,
`5/min`). Ҳамчунин **дарвозаи план (`RequiresFeature`) нест**.
Ин ҳамон бозёфти **F4 (MEDIUM)**-и
[PHASE_18_SECURITY_AUDIT_TJ.md](./PHASE_18_SECURITY_AUDIT_TJ.md) аст ва то
19 августи 2026 **ислоҳ НАШУДААСТ**.

## 3. E-mail бе лентаи дохилӣ (`fb8dfb5`)

Мушкил: агар харидор `in_app`-ро хомӯш мекард, вале `email`-ро мехост, ҳеҷ
чиз намерафт — зеро `DeliveryAttempt` ба `Notification` `ForeignKey` дорад ва
бе сатри лангар таҳвил умуман сохта намешуд.

Ҳал майдони нав аст, на дарвозаи нав:
`Notification.hidden_in_app = BooleanField(default=False)`
(`apps/notifications/models.py:45`, мигратсия
`0005_w1b_hidden_in_app.py` — танҳо `AddField`, бе backfill).

* `services.py:94,124` — `notify(..., hidden_in_app=False)`; сатр ҳамеша
  навишта мешавад, вале push-и realtime сарфи назар мешавад.
* `apps/portal/notifications.py:268-276` — нуқтаи қарор:
  `hidden_in_app = not wants_in_app`. Агар ҳеҷ канал фаъол набошад — ҳамоно
  ҳеҷ сатр навишта намешавад (рафтори кӯҳна).
* Филтри рӯйхати портал: `views_portal_request.py:351-354`
  (`hidden_in_app=False`) — як ҷой ҳам `list`, ҳам `unread-count`, ҳам
  `read-all`-ро мепӯшонад.

UI ҷуфти «in-app хомӯш + email фаъол»-ро **манъ намекунад**, танҳо шарҳ
медиҳад (`ProfileSettings.tsx:402-403`).

## 4. Ранги портал вақте ки ширкат ҳеҷ рангро интихоб накард (`a27fb4a`)

`apps/portal/views_portal_branding.py::_chosen_primary_color` (`:88-128`):
ранг хонда мешавад, сипас бо **пешфарзи ҷории модел** муқоиса мешавад — бо
сохтани як объекти НАЗАБТШУДАИ `PublicSiteSettings()`, то рақами собит дар код
такрор нашавад. Агар баробар бошад → `None`, ва портал ранги худро нигоҳ
медорад.

* пешфарзи модел: `#1D4ED8` (`apps/public_site/models.py:101`);
* акценти портал: `#1d6fd6` (`customer-portal/app/globals.css:36`).

`build_branding` (`:131-174`) сатрро **лозим шавад ҳам намесозад**
(`ensure_site_settings` даъват намешавад) — `GET`-и муштарӣ набояд ба база
нависад.

Дар клиент ранг ҳамеша аз санҷиши контраст мегузарад: `luminance` (WCAG 2.1
§1.4.3), `MIN_TEXT_CONTRAST = 4.5`, то 24 қадами торик кардан
(`customer-portal/app/(portal)/layout.tsx:89-151`). Се тағйирёбанда
(`--accent`, `--accent-fg`, `--accent-text`) ҳамеша якҷоя гузошта мешаванд.

**Ҳамон commit nginx-ро низ ислоҳ кард:** `location ~` рӯи `$uri`-и
ДЕКОДИРОНИДАШУДА кор мекард, яъне `/portal/a%3Fb=1` ба `Location: /customer/a?b=1`
табдил меёфт (ва `%0d` ба `\r`-и хом). Ҳоло `map $request_uri` бо
редиректи **308** истифода мешавад.

## 5. Як шартнома дар ду экран (`c6d5f5a`)

Экрани воҳид ва рӯйхати шартномаҳо шартномаҳои ГУНОГУН нишон медоданд.
Сабаб: тартиби `-version` дар пеш буд. Вале `version` мавқеъ дар ЯК занҷир
аст (`create_version: version = old.version + 1`), на нишони навӣ — пас
занҷири дарозтар аз ҳуҷҷати НАВтар боло меомад.

Ислоҳ (`apps/portal/services_property.py:411`):

```python
CONTRACT_ORDER: tuple[str, ...] = ("-created_at", "-contract_number")
```

Меҳвари якум акнун бо `PortalContractViewSet.ordering = ["-created_at"]`
(`views_portal_billing.py:87`) АЙНАН мувофиқ аст. Ҳарду экран аз ҳамон
`build_contract_row` истифода мебаранд — ҳеҷ рӯйхати дуюми майдонҳо.

Гейт: `tests/test_portal_property.py:663`
`test_property_contract_order_shares_the_axis_of_the_contracts_list`.

## 6. Барқарорсозии парол ба сарлавҳаи `Host` бовар намекунад (`98d301e`)

**Ин ислоҳи амниятӣ аст.** Пеш аз ин линки барқарорсозӣ аз
`request.build_absolute_uri("/")` сохта мешуд — яъне ҳамлагар бо сарлавҳаи
сохта метавонист линки токендорро ба домени худ равона кунад.
`ALLOWED_HOSTS` ҳимоя набуд, зеро лоиҳа wildcard-и зердоменҳои tenant-ро
талаб мекунад.

Ҳоло:

* `PASSWORD_RESET_URL_BASE` — калиди ЯГОНАИ пурра (`base.py:1478-1480`);
* `password_reset_url_base()` (`apps/authentication/services.py:459-477`)
  ТАНҲО ҳамин танзимотро мехонад; `_password_reset_link` (`:533-548`)
  умуман аргументи `request` надорад;
* production бе ин калид сар **намешавад** ва `localhost`-ро рад мекунад
  (`config/settings/production.py:134-155`);
* агар калид набошад, лог `password_reset_url_base_missing` навишта мешавад,
  вале хато партофта НАМЕШАВАД — 503-и танҳо дар шохаи «корбар ҳаст» оракули
  комил мебуд (`:564-571`).

Ҳамон commit ду сӯрохи дигарро баст:

1. `password_reset` аз `OTP_PUBLIC_PURPOSE_CHOICES` бароварда шуд
   (`serializers.py:28`) — коди 6-рақама дигар ҷои токенро гирифта
   наметавонад;
2. дар қабати сервис `PRIVATE_OTP_PURPOSES` ва `_reject_private_purpose`
   (`services.py:390,864-885`) ҳам `request_otp`, ҳам `verify_otp`-ро
   мебанданд.

Гейтҳо: `tests/test_auth_password_reset.py:466`
`test_a_forged_host_header_never_reaches_the_mail`, `:481`
`test_the_base_comes_from_settings_only`, `:593`
`test_a_six_digit_code_can_never_replace_the_token`.

## 7. Дархости ноком дигар калиди идемпотентиро заҳролуд намекунад (`04e9d94`)

`apps/common/idempotency.py` — ду тағйир:

**(а)** `:112-116` — ҳангоми истисно сатри `in_progress` **нест карда
мешавад** ва истисно бетағйир аз нав партофта мешавад. Пеш аз ин сатр 24 соат
мемонд ва ҳар такрори ҳамон калид `409 idempotency_in_progress` мегирифт —
маҳз навбати офлайни Phase 15 қурбонӣ мешуд.

**(б)** `:134` — тани ҷавоб бо `rest_framework.utils.encoders.JSONEncoder`
нормализатсия мешавад, на бо `default=str`. Пеш аз ин `UUID`/`Decimal`/
`datetime`-и хом `JSONField.save()`-ро мешикаст: амал муваффақ мешуд, вале
**такрори** он 500 медод. Ин доми якхела қаблан дар Phase 13, 14 ва 15 се бор
алоҳида ислоҳ шуда буд — ҳоло дар ЯК ҷой аст.

## 8. Портали муштарӣ — 26 саҳифа

`frontend/apps/customer-portal`, `basePath: "/customer"`.

* Берун аз восити портал (4): `/`, `/login`, `/activate`, **`/reset-password`**
  (нав дар Phase 16).
* Дар `(portal)` (22): `dashboard`, `properties`, **`properties/[propertyId]`**,
  `properties/[propertyId]/progress`, `contracts`, `contracts/[contractId]`,
  `installments`, `payments`, `payments/[paymentId]/receipt`, `documents`,
  `progress`, `handover`, `handover/[handoverId]`, `requests`, `requests/new`,
  `requests/[requestId]`, `warranty`, `warranty/new`, `warranty/[requestId]`,
  `notifications`, `profile`, `settings`.

## 9. Тестҳо

| Файл | Тест |
|---|---|
| `tests/test_notifications_bulk.py` | **43** |
| `tests/test_auth_password_reset.py` | **40** |
| `tests/test_portal_property.py` | **28** |
| `tests/test_portal_branding.py` | **21** |
| `tests/test_portal_notifications_delivery.py` | **16** |
| `tests/test_nginx_portal_alias.py` | **12** |
| `tests/test_idempotency.py` | **8** |

Frontend: `customerPortal` contract — **80** тест; `notifications` contract —
**52**; `announcement.test.tsx` — 18; `portalLayout.test.tsx` — 15;
`profile.test.tsx` — 13; `resetPassword.test.tsx` — 9;
`contractBlock.test.tsx` — 5.

## 10. Маҳдудиятҳои маълум (ҳолати 19 августи 2026)

1. **`/messages/bulk/{plan,execute}/` throttle ва дарвозаи план надоранд** —
   бозёфти F4-и аудити Phase 18, ҳанӯз кушода.
2. **`/portal/branding/` ва `/portal/channels/` scope-и ҷудои throttle
   надоранд** (`views_portal_branding.py:23-30`, қарзи ошкор). Асос: ҳарду
   ҷавоб арзон — `channels` ба база умуман намерасад.
3. **Ширкате, ки ҚАСДАН маҳз `#1D4ED8`-ро интихоб мекунад, ҳамчун «ҳеҷ рангро
   интихоб накарда» шумурда мешавад** (`views_portal_branding.py:111-117`) —
   қабулшуда, зеро ду ранг қариб якхелаанд.
4. **Дар payload-и тафсили амвол `installment_plan`, `balance`,
   `construction_progress`, `handover` доимо `None`-анд**
   (`services_property.py:470-478`) — портал онҳоро аз endpoint-ҳои ҷудо
   мегирад; такрор манбаи дуюми ҳақиқат месохт.
5. **Маркази огоҳинома дарвозаи план надорад** — ошкоро эълоншуда
   (`app/(protected)/messages/announcements/page.tsx:17-18`).
