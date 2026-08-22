# Phase 17 — Амалиёти платформа: риояи қонун, пардохти воқеӣ ва панели оператор

**Apps:** `backend/apps/compliance` (нав) · `backend/apps/platform_admin`
(амалиёт + мутатсияи биллинг) · `backend/apps/subscriptions` (provider-и
воқеӣ) · `backend/apps/public_site` (тасдиқи домен) · `backend/apps/health` ·
**API:** `/api/v1/compliance/**` (**7 роҳ**) · `/api/v1/platform/operations/**`
(**7 роҳ**) ·
**UI:** `super-admin` → `operations`, `analytics` (+ саҳифаҳои биллинг)

> Ин ҳуҷҷат **19 августи 2026** аз рӯи КОД ва таърихи git навишта шуд, зеро
> Phase 17 ҳангоми иҷро ҳуҷҷат нагирифт. Commit-ҳо дар шохаи
> `feat/phase-17-platform-operations` (merge `a0159fa`): `bbdce69`, `33a89e1`,
> `d2d70f4`, `a46bae0`, `66e3292`, `d6ca94f`.

## 1. Чӣ ҳал мекунад

Се кори калон, ки ҳамаашон як хусусият доранд — то ин фаза системаи SaaS
чизеро **ваъда медод, ки иҷро намекард**:

| Ваъда | Ҳолати воқеӣ то Phase 17 |
|---|---|
| «Ширкат метавонад маълумоти худро бигирад ва ҳисобро бандад» | танҳо боздоштан буд; ҳазф ва содирот НАБУД |
| «Пардохт» | танҳо `ManualProvider` бо `is_demo=True`; ҳеҷ `checkout_url` |
| «Оператор системаро мебинад» | ҳеҷ рӯйхати нокомии вазифа, ҳеҷ таҳвили webhook, ҳеҷ саломатии амиқ |
| «Домени фармоишӣ тасдиқ мешавад» | токени тасдиқ ба корбар НИШОН ДОДА НАМЕШУД — яъне тасдиқ ғайриимкон буд |

## 2. `apps/compliance` — содирот ва ҳазфи ҳисоб (`d6ca94f`)

11 файл, ~2 886 сатр. Мигратсияи ягона: `0001_initial.py`.

### Ду модел

* **`DataExportJob`** (`models.py:66`) — `scope` (`company`/`user`), ҳолат
  (pending/processing/completed/failed/expired), `result_file` FK ба
  `files.FileObject` бо **`PROTECT`**, `expires_at`, `truncated`, `row_count`,
  `error_note` (КОД мемонад, на `str(exc)`).
* **`AccountDeletionRequest`** (`:127`) — `effect` ЯГОНА қимат дорад:
  `anonymize`. Ду **`UniqueConstraint`-и қисмӣ** (`:187-204`) кушода будани
  ду дархостро дар як вақт манъ мекунанд.

### Содирот

* Формат: **ZIP (`ZIP_DEFLATED`)** бо `data/<key>.csv` + `manifest.json` +
  `README.txt` (`services_export.py:235-293`). CSV: `QUOTE_ALL`, `\r\n`,
  кодировкаи **`utf-8-sig`** (BOM) — вагарна Excel кириллро вайрон мекард.
* **TTL** `COMPLIANCE_EXPORT_TTL_HOURS`, пешфарз **24** соат
  (`base.py:1692`); URL-и имзошуда — `FILE_SIGNED_URL_TTL` (300с).
* Ҳадҳо: 50 000 сатр дар як dataset, 500 000 ҳамагӣ, **512 МиБ** архив
  (`base.py:1693-1700`). Ҳадди сатр → `truncated=True` + рақами ВОҚЕӢ дар
  манифест ва баннер дар README. Ҳадди андоза → вазифа **баланд меафтад**
  (`compliance_export_too_large`, 422) — файли нопурра дода намешавад.
* **Ҷудоии tenant сохторӣ аст:** `_dataset_queryset` (`:111-143`) ягона
  созандаи queryset аст ва ҳамеша `filter(company=…)` мегузорад; dataset-и
  бе роҳи ширкат `ValidationError` мегирад.
* Редаксия: `REDACTED_PLACEHOLDER`, плюс рӯйхати глобалӣ
  `{token_hash, secret_hash, ip_hash, fingerprint, password}`
  (`registry_export.py:110`).
* Ҳимоя аз формула-инъексия: ҳар катак аз
  `apps.crm.services_exports.render_cell` мегузарад — коди мавҷуд, такрор
  нашуд.
* **Иҷозат дар вақти ИҶРО аз нав санҷида мешавад** (`:527`), на дар лаҳзаи
  сохтани вазифа.

### Ҳазф = анонимизатсия

Сабаб дар `models.py:11-32` навишта шудааст: ҳуҷҷатҳои молиявӣ, аудити
танҳо-иловашаванда ва `PROTECT`-и FK-ҳо дар мобайни схема ҳазфи ҷисмониро
ғайриимкон мекунанд. Пас:

* 20 қоидаи `AnonymizeRule` (`registry_anonymize.py:82-297`): 5 ҷадвали
  сирф-PII `DELETE` мешаванд, 15-тои дигар `UPDATE`;
* ҳисоби корбар: `email = deleted-<16hex>@deleted.invalid` (RFC 2606),
  телефон/ном холӣ, `is_active=False`, парол бекор — вале ТАНҲО агар корбар
  дар ширкати ДИГАР узвияти зинда надошта бошад
  (`services_deletion.py:325-339,423-454`);
* ширкат ба `ARCHIVED` мегузарад, ном → `Ҳисоби нестшуда (<12hex>)`;
* файлҳо soft-delete мешаванд ва **`apps.files.tasks.purge_deleted_files`-и
  МАВҶУД** байтҳоро мебарад — системаи дуюми нигоҳдорӣ сохта нашуд.

**Флаги хомӯш:** `COMPLIANCE_DELETION_ENABLED` пешфарз **`False`**
(`base.py:1705`). То он даме, ки хомӯш аст, `request_deletion` **503**
`compliance_deletion_unavailable` бармегардонад — қасдан, зеро `201`-и
ҳеҷ гоҳ иҷронашаванда дурӯғ мебуд. Мӯҳлати имтиёзӣ 30 рӯз (`base.py:1702`).

### Роҳҳо, иҷозатҳо, вазифаҳо

7 роҳ (`apps/compliance/urls.py`, васл дар `apps/common/api/urls_v1.py:76`):
`exports/` (GET, POST) · `exports/{id}/` · `exports/{id}/download-url/` ·
`deletion-requests/` (GET, POST) · `deletion-requests/{id}/` ·
`deletion-requests/{id}/cancel/` · `deletion-requests/disclosure/`.

Се иҷозат (`apps/permissions/constants.py:1207-1222`):
`compliance.export_company`, `compliance.export_user`,
`compliance.request_deletion`. Дар ҳеҷ бастаи нақш нестанд — `owner` онҳоро
тавассути `"*"` мегирад.

Се вазифа (`apps/compliance/tasks.py`), ду дар beat:

| Вазифа | Навбат | Ҷадвал |
|---|---|---|
| `run_data_export_job` | `files` | бо талаб (аз view) |
| `cleanup_expired_data_exports` | `maintenance` | `crontab(minute="40", hour="*/1")` (`base.py:779-786`) |
| `process_due_account_deletions` | `maintenance` | `crontab(minute="50", hour="3")` (`base.py:787-795`) |

Ҳафт коди хато (`apps/common/api/errors.py:812-826`):
`compliance_export_not_ready` (409) · `compliance_export_expired` (**410**) ·
`compliance_export_failed` (409) · `compliance_export_too_large` (422) ·
`compliance_deletion_exists` (409) · `compliance_deletion_not_cancellable`
(409) · `compliance_last_member` (409).

## 3. Провайдери воқеии пардохт (`bbdce69`)

`apps/subscriptions/billing_stripe.py` (562 сатр) —
`class StripeProvider` (`:95`), `is_demo = False` (`:105`).

**Провайдер бе калид УМУМАН вуҷуд надорад:** `from_settings()` (`:114-125`)
ҳангоми холӣ будани `STRIPE_SECRET_KEY` **`None`** бармегардонад, пас дар
реестр пайдо намешавад. «Реҷаи демо»-и провайдери воқеӣ маҳз ҳамон доме буд,
ки лоиҳа мехост аз он гурезад.

* Stripe Checkout-и **мизбонӣ** (на Elements/iframe) — CSP-и nginx дар ин
  мавҷ дар доира набуд;
* `Idempotency-Key`-и детерминистӣ:
  `f"checkout:{invoice.pk}:{invoice.amount_due}"` (`:179`);
* **SDK-и Stripe истифода намешавад** — даъватҳои дастии `httpx` бо
  `follow_redirects=False` ва **бе retry** (`:381-397`), зеро даъват дар
  дохили транзаксия бо қулфи сатр иҷро мешавад;
* санҷиши имзои webhook (`:195-222`): сарлавҳаи `Stripe-Signature`,
  **fail-closed** ҳангоми набудани `STRIPE_WEBHOOK_SECRET`, HMAC ба
  `apps.integrations.signing.verify_signature`-и МАВҶУД вогузор мешавад
  (татбиқи дуюм навишта нашуд), ҳар `v1`-и мувофиқ кофист — то гардиши сирр
  имкон дошта бошад;
* `refund` (`:356`): `payment_intent`, **бе `amount`** → баргардонидани
  ПУРРА, `Idempotency-Key = f"refund:{payment.pk}"`.

Реестр акнун **функсия** аст, на луғати вақти import
(`billing_providers.py:295`) — луғати собит зери `override_settings`
ях мекард.

Роҳи баргардонидан: `services_billing.refund_payment` (`:1050-1113`) —
даъвати провайдер ПЕШ аз навиштани маҳаллӣ; идемпотент агар аллакай
`REFUNDED`; `recalculate_invoice_paid(..., refunding=True)`. Refund-и
webhook қасдан аз ин роҳ намегузарад (`_apply_webhook_refund`, `:1347`) —
вагарна пул ду бор бармегашт.

Мигратсия `0004_w17_billing_provider.py`: `plan.provider_price_ids`,
`subscription.provider`, `subscription.provider_subscription_id`,
`billingpayment.refunded_at`, `billingpayment.refund_reason`, ва
`billingpayment.provider` акнун `manual|demo|stripe`.

Дарвозаҳои production (танҳо агар калид гузошта шуда бошад):
`config/settings/production.py:187-220` — калиди `sk_test_` рад мешавад,
`STRIPE_WEBHOOK_SECRET` ҳатмист, `STRIPE_API_BASE` бояд `https://` бошад,
`return-url` бо `localhost` рад мешавад.

## 4. Панели амалиёт (`d2d70f4` + `66e3292`)

### Ҳафт endpoint

`apps/platform_admin/views_operations.py` (215 сатр), ҳама зери
`platform.operations_view`:

| Роҳ | Мазмун |
|---|---|
| `operations/` | хулосаи равзана (16 калид, 5 запроси аггрегатсия) |
| `operations/attention/` | феҳристи мушкилот — **бе саҳифабандӣ**, қасдан |
| `operations/health/` | саломатии амиқ |
| `operations/webhook-deliveries/` | таҳвили webhook |
| `operations/notification-deliveries/` | таҳвили огоҳинома |
| `operations/task-failures/` | нокомии вазифаҳо |
| `operations/task-failures/{id}/resolve/` | POST, throttle-и WRITE |

`attention_feed` мантиқи `apps.integrations.services_overview.attention_rows`-ро
**аз нав менависад**, балки ҳамонро даъват мекунад.

**PII қасдан берун аст** ва рӯйхат дар код навишта шудааст
(`services_operations.py:33-44`): `WebhookDelivery.payload`,
`response_snippet`, `Notification.title/body/data`, e-mail-и гиранда,
аргументҳои вазифа.

### `TaskFailure` — агрегат, на журнал

`apps/platform_admin/models.py:218-287`. Калид:
`fingerprint = sha256(task_name + "|" + exception_class)` — яъне як хатои
такроршаванда ЯК сатр мемонад ва `occurrences` меафзояд; нокомии нав сатри
ҳалшударо **аз нав мекушояд** (`signals_celery.py:101`).

`exception_message` пеш аз сабт тоза мешавад: `key=value`-и сирр → e-mail →
токенҳои 24+ ҳарф, сипас буриш то 500 (`signals_celery.py:75`).

Васл: `celery.signals.task_failure` бо `dispatch_uid` ва `weak=False`
(`:175`), аз `PlatformAdminConfig.ready()`. `is_connected()` (`:182`) танҳо
барои он мавҷуд аст, ки тест васлшударо исбот кунад —
`test_task_failure_signal_is_actually_connected`.

**Қарзи ошкор:** `args` ва traceback ҚАСДАН нигоҳ дошта намешаванд
(`models.py:230-241`) — оқибат: **аз ин ҷадвал вазифаро аз нав ба навбат
мондан МУМКИН НЕСТ**. Инчунин ҷадвал `company` FK надорад.

### Саломатии амиқ

`apps/health/checks.py`: `readiness()` танҳо аз рӯи се чиз дарвоза мезанад —
`database`, `cache`, `broker` (`GATING_CHECKS`, `:66`); `storage` танҳо
маслиҳатист. `deep_status()` (`:221`), ки `operations/health/` истифода
мебарад, `storage` ва `celery_workers`-ро низ илова мекунад ва аз рӯи
ҲАМААШОН дарвоза мезанад. `ping_workers` `app.control.ping` истифода мебарад,
на `health_check_task`-и мавҷуд (сабаб дар `:166-169`).

Ҳангоми `FILE_STORAGE_BACKEND != "s3"` ҷавоб ростқавлона мегӯяд:
`"backend=local (ченкунии шабакавӣ иҷро нашуд)"` — на `ok` бардурӯғ.

### Иҷозати нав

`OPERATIONS_VIEW = "platform.operations_view"`
(`apps/platform_admin/constants.py:63`). Ҳамагӣ **11** коди платформа.
`support` ва `billing` ҳарду онро мегиранд, зеро амалиёт «моликияти» як нақш
нест.

### UI

`frontend/apps/super-admin/app/(platform)/operations/page.tsx` ва
`analytics/page.tsx`; мантиқ дар `app/features/OperationsView.tsx`
(995 сатр, равзанаҳои `[1,6,24,72,168,720]` соат, пешфарз 24) ва
`AnalyticsView.tsx`. График бо `MonthBars.tsx` — SVG-и дастӣ + ҷадвали ҳатмии
паҳлӯӣ; қоидаи лоиҳа: ҳеҷ китобхонаи chart.

`packages/api-client/src/platform/billing.ts` акнун мутатсия дорад:
`changePlan`, `cancelSubscription`, `reactivateSubscription`, `createInvoice`,
`issueInvoice`, `voidInvoice`, `recordPayment`.

## 5. Се вазифае, ки ҳеҷ гоҳ намедавиданд (`a46bae0`)

Кашфи ин фаза: се вазифа `@shared_task` доштанд, аз barrel-и `tasks.py`
содир мешуданд, тест доштанд — ва дар **ҳеҷ** ҷадвали beat набуданд:

1. `apps.public_site.tasks.run_content_schedule` — `publish_at`/`unpublish_at`
   пурра сохта шуда буданд ва ҳеҷ гоҳ фаъол намешуданд;
2. `apps.audit.retention.cleanup_audit_events` — тамоми сиёсати нигоҳдорӣ;
3. `apps.public_site.tasks.recheck_pending_domains` (нав дар ҳамин фаза).

Сабаб: гейти мавҷуд ду самтро месанҷид (рӯйхати дастӣ → реестр, beat →
реестр). Вазифае, ки касе ба рӯйхати дастӣ намеовард, **ноаён** мемонд.

Ислоҳ дар ду қисм:

* сабтҳои beat: `public-site-recheck-domains` (`*/15`),
  `public-site-content-schedule` (`*/5`), `audit-cleanup-events` (`3:40`) —
  `config/settings/base.py:760-777`, `:809-818`;
* **самти СЕЮМИ гейт**: `tests/test_celery_task_registry.py:419-453`
  `test_every_declared_task_is_reachable` — ҳар вазифаи `apps.*` бояд ё дар
  beat бошад, ё дар `_TASKS_THAT_RUN_ON_DEMAND` ошкоро номбар шавад.
  Ҳамон гейт фавран се номи дигари гумшударо ошкор кард.

Дар ҳамин ислоҳ як доми танзимот низ баста шуд: `base.py` `WEBHOOK_ALLOW_LOCAL`-ро
дар вақти **import** аз `DEBUG` ҳисоб мекард, пас `DEBUG = False`-и
`test.py` таъсир надошт ва дар контейнери `DJANGO_DEBUG=true` гейти SSRF
хомӯшона мегузашт. Ҳоло `config/settings/test.py:51` онро ошкоро `False`
мегузорад.

## 6. Тасдиқи домени фармоишӣ (`33a89e1`)

Мушкили аслӣ: токени тасдиқ ба корбар **нишон дода намешуд** — яъне ӯ
сабти TXT-ро сохта наметавонист.

`apps/public_site/dns_check.py` (403 сатр):

* сабт: `TXT _buildhub-verify.<domain>` = `buildhub-site-verification=<token>`
  (`:78,82`);
* `build_instructions(row)` (`:279-305`) ягона манбаи ин матн аст ва акнун
  токенро ОШКОРО бармегардонад, ҳамроҳи `CNAME`-и мақсад ва
  `apex_requires_a_record`;
* буҷети SSRF: `DNS_QUERY_TIMEOUT = 2.0`, `DNS_TOTAL_BUDGET = 4.0`,
  `TLS_TIMEOUT = 2.0`; санҷиши TLS **танҳо пас аз исботи DNS** ва танҳо ба
  IP-и глобалӣ роҳ дода мешавад (`_is_public_ip`, `:309-327`), бо
  handshake-и пурра ва **сифр байт** фиристодан;
* луғати нокомӣ устувор аст (`FailureReason`, `:86-111`):
  `txt_missing`, `txt_mismatch`, `domain_not_found`, `dns_timeout`,
  `dns_error`, `resolver_unavailable`, `not_applicable`;
* `verify_domain` (`services.py:401-434`) **аргументи `token` надорад** ва
  ҳеҷ гоҳ `ACTIVE`-ро паст намекунад; муваффақият `VERIFIED` медиҳад, на
  `ACTIVE`;
* view `POST .../verify` **бе тани дархост** аст ва ҳангоми нокомӣ **200 бо
  сабаб** бармегардонад, на 400 (`views_manage.py:209-225`);
* аз нав санҷиш ҳар 15 дақиқа (`tasks.py:42-97`), то 20 кӯшиш, дастаи 50.

`verified` аз `active` ҷудо мемонад, зеро платформа **сертификат намедиҳад**
(ҳеҷ ACME/certbot; nginx танҳо ба 80 гӯш медиҳад) — `dns_check.py:117-122`.

Мигратсия `0006_domain_dns_verification.py`: `failure_reason`,
`last_checked_at`, `check_attempts`, `tls_status`, `tls_checked_at` +
индекси `ix_domain_recheck`. Вобастагии нав: `dnspython`.

## 7. Тестҳо

| Файл | Тест |
|---|---|
| `tests/test_saas_billing_providers.py` | **41** |
| `tests/test_compliance_deletion.py` | **33** |
| `tests/test_public_site_domains.py` | **30** |
| `tests/test_compliance_export.py` | **26** |
| `tests/test_platform_operations.py` | **25** |
| `tests/test_platform_billing_ops.py` | **19** |
| `tests/test_health_checks.py` | **11** |

Frontend (`super-admin`): `operations.test.tsx` 10 · `billingLists.test.tsx`
14 · `payments.test.tsx` 8 · `analytics.test.tsx` 7 · `usage.test.tsx` 6 ·
`platformNavigation.test.tsx` 8. Contract-и `platform` — **53** ҳолат.

## 8. Маҳдудиятҳои маълум (ҳолати 19 августи 2026)

1. **Иҷрокунандаи ҳазф пешфарз ХОМӮШ аст** (`COMPLIANCE_DELETION_ENABLED=False`).
   То фаъол шудан ҳар дархост 503 мегирад.
2. **«Ҳазф» = анонимизатсия.** Сатрҳои молиявӣ ва аудит доимӣ мемонанд —
   ин дар худи ҷавоби `disclosure/` ошкоро гуфта мешавад.
3. **Реестри 46 dataset-и содирот ДАСТӢ аст** (`registry_export.py:1-31`) —
   ҳар модели нав бояд бо даст илова шавад; ҳеҷ скани худкор нест.
4. **`_write_bytes`-и содирот такрори эълоншудаи**
   `apps/crm/services_exports._write_bytes` аст (`services_export.py:300-305`).
5. **Ҳеҷ endpoint-и HTTP барои refund вуҷуд надорад.** Ягона роҳ фармони
   `manage.py billing_payment --refund --reason …` аст.
6. **Refund танҳо ПУРРА аст** (`services_billing.py:1044-1049`) — refund-и
   қисман дафтари алоҳида талаб мекунад.
7. **Пропоратсия ҳанӯз нест** — `proration_behavior: "none"` қасдан ба
   провайдер низ дода мешавад (`billing_stripe.py:343-347`).
8. **Чор коди `BILLING_PROVIDER_*` эълон шудаанд, вале ҳеҷ даъваткунанда
   надоранд** (`errors.py:798-804`; синфҳо дар `exceptions.py:2162-2199`).
   `billing_stripe._call` ҳамоно `err.ServiceUnavailable`/`err.Conflict`-и
   умумӣ мепартояд. **Ин холигии кушода аст.**
9. **Платформа сертификат намедиҳад** — гузариши `verified → active` эъломияи
   ИНСОНӢ аст (`dns_check.py:117-122`).
10. **`TaskFailure` `args` нигоҳ намедорад** — такрори вазифа аз панел
    ғайриимкон (`models.py:239-240`).
11. **`storage` ва `celery_workers` аз дарвозаи `/health/ready/` берунанд**
    (`apps/health/checks.py:33-42`) — қасдан, вагарна афтиши MinIO тамоми
    API-ро аз балансировщик мебаровард.
12. **Тестҳои HTTP-и `compliance` ҳамоно `ROOT_URLCONF="tests.compliance_urls"`
    истифода мебаранд**, гарчанде васли воқеӣ дар
    `apps/common/api/urls_v1.py:76` вуҷуд дорад. Префикс якхела аст, пас
    рафтор фарқ намекунад — вале URLconf-и истеҳсолӣ санҷида намешавад.
13. **Шарҳҳои кӯҳнашуда дар код** (ислоҳ нашуданд, зеро таҳрири код дар
    доираи ин ҳуҷҷат нест): `apps/platform_admin/constants.py:113-121`
    менависад, ки scope-ҳои throttle дар `settings` нестанд — онҳо ҳастанд
    (`base.py:1257-1260`); `apps/public_site/dns_check.py:256-260` менависад,
    ки `PUBLIC_SITE_DOMAIN_TARGET` нест — он ҳаст (`base.py:1684`);
    `apps/subscriptions/billing_stripe.py:46-48` менависад, ки кодҳои
    `billing_provider_*` вуҷуд надоранд — онҳо ҳастанд.
