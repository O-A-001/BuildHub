"""Муҳофиз: ҳар task-и Celery бояд дар worker-и ВОҚЕӢ сабт шавад.

Autodiscovery-и Celery танҳо ``tasks.py``-ро дар ҳар app меёбад. Task-и дар
модули дигар (``tasks_imports.py``, ``tasks_exports.py``) эълоншуда бе
import-и ошкоро дар ``tasks.py`` ба registry-и worker НАМЕРАСАД. Web онро
``.delay()`` карда метавонад — ном ба паём меравад — вале worker бо
``KeyError`` рад мекунад ва job абадӣ дар ``processing`` мемонад.

Тестҳои муқаррарӣ инро ҲЕҶ ГОҲ намегиранд: онҳо task-ро мустақим import
мекунанд (ки худи ҳамин сабти тарафи тестро месозад) ё бо
``CELERY_TASK_ALWAYS_EAGER`` даъват мекунанд. Ин тест маҳз роҳи worker-ро
тақлид мекунад: танҳо autodiscovery + import-и ``tasks.py``-и ҳар app.

Маҳз ҳамин камбудӣ бо ``process_crm_import`` дар stack-и зинда рух дод.
"""

from __future__ import annotations

import importlib
from pathlib import Path

import pytest

#: Ҳар task-е, ки ягон ҷои код `.delay()` ё beat онро даъват мекунад.
EXPECTED_TASKS = [
    # crm — tasks.py
    "apps.crm.tasks.send_activity_reminders",
    "apps.crm.tasks.send_showing_reminders",
    "apps.crm.tasks.mark_overdue_activities",
    "apps.crm.tasks.cleanup_orphan_uploads",
    # crm — модулҳои иловагӣ (маҳз ҳаминҳо камбудӣ дошта буданд)
    "apps.crm.tasks_imports.process_crm_import",
    "apps.crm.tasks_imports.expire_stale_import_jobs",
    "apps.crm.tasks_exports.run_export_job",
    "apps.crm.tasks_exports.cleanup_expired_exports",
    # files — давраи ҳаёти файл (W2-A). `cleanup_pending_uploads` тозакунии
    # УМУМИИ боркуниҳои нотамом аст (CRM-и боло танҳо `CRMAttachment`-ро
    # мебинад), `purge_deleted_files` — retention-и байтҳо.
    "apps.files.tasks.delete_orphaned_object",
    "apps.files.tasks.cleanup_pending_uploads",
    "apps.files.tasks.purge_deleted_files",
    # reservations
    "apps.reservations.tasks.expire_reservations",
    # construction — модули иловагӣ `tasks_maintenance`, бинобар ин ҳамон
    # доми `process_crm_import`: бе re-export дар `tasks.py` worker онҳоро
    # намебинад ва beat ба номи мавҷуднабуда ишора мекунад.
    "apps.construction.tasks_maintenance.mark_overdue_construction_tasks",
    "apps.construction.tasks_maintenance.notify_due_tasks",
    "apps.construction.tasks_maintenance.notify_upcoming_milestones",
    "apps.construction.tasks_maintenance.mark_missed_milestones",
    "apps.construction.tasks_maintenance.find_missing_daily_reports",
    "apps.construction.tasks_maintenance.notify_overdue_defects",
    "apps.construction.tasks_maintenance.notify_pending_inspections",
    "apps.construction.tasks_maintenance.notify_pending_document_reviews",
    "apps.construction.tasks_maintenance.refresh_construction_analytics_cache",
    # phase 6 — procurement/warehouse/equipment (tasks.py barrel-ҳо)
    "apps.procurement.tasks.mark_overdue_purchase_orders",
    "apps.procurement.tasks.notify_expected_deliveries",
    "apps.procurement.tasks.notify_pending_procurement_approvals",
    "apps.warehouse.tasks.notify_low_stock",
    "apps.warehouse.tasks.notify_expiring_batches",
    "apps.equipment.tasks.notify_overdue_equipment_returns",
    "apps.equipment.tasks.notify_due_maintenance",
    # phase 7 — finance (tasks.py barrel)
    "apps.finance.tasks.notify_overdue_invoices",
    "apps.finance.tasks.notify_budget_thresholds",
    "apps.finance.tasks.refresh_finance_analytics",
    # phase 8 — workforce (tasks.py barrel)
    "apps.workforce.tasks.detect_worker_absences",
    "apps.workforce.tasks.detect_missing_checkouts",
    "apps.workforce.tasks.notify_expiring_certifications",
    "apps.workforce.tasks.notify_expiring_worker_documents",
    "apps.workforce.tasks.refresh_worker_availability",
    "apps.workforce.tasks.notify_pending_timesheet_approvals",
    # phase 9 — портали муштарӣ (tasks.py barrel)
    "apps.portal.tasks.mark_overdue_installments",
    "apps.portal.tasks.notify_installments_due_soon",
    # phase 10 — Маркази назорати роҳбарият (tasks.py barrel рӯи tasks_alerts)
    "apps.executive.tasks.evaluate_executive_alert_rules",
    "apps.executive.tasks.refresh_project_health",
    "apps.executive.tasks.refresh_executive_snapshots",
    # phase 11 — платформаи SaaS (tasks.py barrel рӯи tasks_billing)
    # phase 13 — маркази ҳуҷҷат (tasks.py barrel рӯи tasks_index)
    "apps.documents.tasks.rebuild_document_index",
    "apps.subscriptions.tasks.expire_trials",
    # W2-C — иҷрокунандаи бекоркунии «дар охири давра». То ин мавҷ
    # `cancel_at_period_end` дар тамоми система ҲЕҶ хонандае надошт, ки обунаро
    # хотима диҳад: парчам гузошта мешуд ва обуна абадӣ фаъол мемонд.
    "apps.subscriptions.tasks.expire_subscriptions",
    "apps.subscriptions.tasks.notify_trials_ending",
    "apps.subscriptions.tasks.generate_recurring_invoices",
    "apps.subscriptions.tasks.notify_invoices_due",
    "apps.subscriptions.tasks.process_past_due",
    "apps.subscriptions.tasks.capture_usage_snapshots",
    "apps.subscriptions.tasks.reconcile_storage_usage",
    # phase 12 — муҳаррики webhook (tasks.py barrel рӯи tasks_webhook).
    # Ҳамон доми `process_crm_import`: task-ҳо дар `tasks_webhook.py` эълон
    # шудаанд ва бе re-export дар `tasks.py` worker онҳоро НАМЕБИНАД — beat ба
    # `sweep_webhook_retries` ишора мекард ва ҳар таҳвили гумшуда абадӣ дар
    # `pending` мемонд.
    "apps.integrations.tasks_webhook.deliver_webhook",
    "apps.integrations.tasks_webhook.sweep_webhook_retries",
    "apps.integrations.tasks_webhook.purge_webhook_deliveries",
    # phase 14 — маркази иртибот (W0-B).
    #
    # `purge_notifications` аз `CELERY_BEAT_SCHEDULE` даъват мешавад — ҳамон
    # шарти рӯйхат.
    #
    # `send_notification` ИСТИСНОи ошкори қоидаи docstring аст: ҳеҷ ҷои код
    # ҳанӯз онро `.delay()` намекунад ва маҳз ҳамин камбудӣ буд — вазифа аз
    # Phase 1 вуҷуд дошт, вале ҳеҷ гоҳ иҷро намешуд, бинобар ин email аз
    # огоҳиномаҳо умуман намерафт ва `DeliveryAttempt` як сатр ҳам надошт.
    # Даъваткунандаи он ҳамроҳи дарвозаи розигӣ меояд (мавҷи W1). То он вақт
    # ин сатр кафолат медиҳад, ки вазифа дар registry-и worker БОШАД — вагарна
    # рӯзи васлшавӣ `.delay()` номро ба брокер мефиристод ва worker онро бо
    # `KeyError` рад мекард, яъне ҳамон доми `process_crm_import` такрор
    # мешуд.
    "apps.notifications.tasks.send_notification",
    "apps.notifications.tasks.purge_notifications",
    # phase 14 — W1-A: иҷрои таъхири соатҳои хомӯшӣ.
    #
    # ДУ task ва ҳарду ҳатмианд. `release_deferred_delivery` аз `send_notification`
    # бо `eta` партофта мешавад (роҳи асосӣ), `flush_deferred_deliveries` бошад
    # аз `CELERY_BEAT_SCHEDULE` меояд ва мудофиаи ДУЮМ аст: `eta` дар брокер
    # зиндагӣ мекунад ва restart-и Redis онро гум мекунад — паёми ба таъхир
    # афтода он гоҳ АБАДӢ намерафт. Агар яке аз ин ду ном ба registry-и worker
    # нарасад, ҳамон доми `process_crm_import` такрор мешавад: ном ба брокер
    # меравад ва worker онро бо `KeyError` рад мекунад.
    "apps.notifications.tasks.release_deferred_delivery",
    "apps.notifications.tasks.flush_deferred_deliveries",
    # phase 17 — доменҳои фармоишӣ ва ду ваъдаи иҷронашудаи КӮҲНА.
    #
    # Ҳар се аз ҷадвали beat даъват мешаванд. Ду тои охирин РӮЗИ ИЛОВАШАВӢ ба ин
    # рӯйхат аллакай солҳо вуҷуд доштанд — дуруст навишта, дар барели `tasks.py`
    # эълоншуда ва бо тести воҳиди худ — вале дар ҲЕҶ ҷадвал набуданд, яъне ҳеҷ
    # гоҳ иҷро намешуданд. Ниг. шарҳи `_tasks_that_run_on_demand` дар поён.
    "apps.public_site.tasks.recheck_pending_domains",
    "apps.public_site.tasks.run_content_schedule",
    "apps.audit.retention.cleanup_audit_events",
    # phase 17.5 — риояи қонун. Ҳар се дар барели `apps/compliance/tasks.py`
    # эълон шудаанд. `run_data_export_job` бо `.delay()` меравад, ду тои дигар
    # аз beat.
    "apps.compliance.tasks.run_data_export_job",
    "apps.compliance.tasks.cleanup_expired_data_exports",
    "apps.compliance.tasks.process_due_account_deletions",
    # phase 18.2 — ҷадвали `token_blacklist`-и SimpleJWT.
    #
    # 【ЧАРО ИН ҶО】Ин ягона ҷадвали беназорати боқимонда буд: ҳар вуруд як
    # `OutstandingToken` месозад, ҳар баромад як `BlacklistedToken`, ва ҳеҷ чиз
    # онҳоро намебардошт (10 057 сатр дар базаи dev, чени 2026-08-16).
    # SimpleJWT танҳо фармони
    # management-и `flushexpiredtokens` дорад — фармон task НЕСТ, бинобар ин
    # `test_every_declared_task_is_reachable` онро дида НАМЕТАВОНИСТ. Ҳоло
    # тозакунӣ task аст ва ҳамон посбон онро мебинад.
    "apps.authentication.tasks.cleanup_expired_refresh_tokens",
    # --- тозакунии хидматӣ: ҳар се дар `CELERY_BEAT_SCHEDULE` буданд, вале дар
    # ҳамин рӯйхат НЕ.
    #
    # 【ЧАРО ИН МУҲИМ АСТ】Ин ҳолат маҳз доми `process_crm_import` аст, танҳо аз
    # тарафи дигар: beat номро сар медиҳад, ва агар task ба registry-и worker
    # нарасад, worker онро бо `KeyError` рад мекунад — бе ҳеҷ хатои намоён,
    # зеро beat танҳо паём мефиристад ва ҷавоб намепурсад. Натиҷа: OTP-ҳои
    # кӯҳна, даъватномаҳои мӯҳлаташ гузашта ва сабтҳои idempotency АБАДӢ
    # мемонданд ва ҷадвалҳо беохир меафзуданд.
    #
    # `test_every_beat_entry_points_to_a_registered_task` инро гирифта
    # НАМЕТАВОНИСТ: он аз ҷадвал ба registry менигарад ва ҳар се ҳозир сабт
    # мешаванд. Вале он ба ҳамин рӯйхати ДАСТӢ такя намекунад, бинобар ин
    # набудани онҳо ин ҷо хомӯш мемонд — ва ҳамин рӯйхат ба «ҳуҷҷати нопурра»
    # табдил меёфт, ки ба он бовар кардан мумкин нест.
    "apps.authentication.tasks.cleanup_expired_otp",
    "apps.memberships.tasks.cleanup_expired_invitations",
    "apps.common.tasks.cleanup_idempotency_records",
]

#: Task-ҳое, ки ҚАСДАН дар ҳеҷ ҷадвали beat нестанд — онҳо аз код бо ``.delay()``
#: даъват мешаванд.
#:
#: 【ЧАРО ИН РӮЙХАТ ЛОЗИМ АСТ】``test_every_declared_task_is_reachable`` талаб
#: мекунад, ки ҳар task ё дар beat бошад, ё маҳз ин ҷо ном бурда шавад. Ҳамин
#: маҷбурияти ошкор ягона чизест, ки task-и фаромӯшшударо намоён мекунад.
_TASKS_THAT_RUN_ON_DEMAND = frozenset(
    {
        # Аз API/сервис бо `.delay()`/`.apply_async()` партофта мешаванд. Ҷои
        # даъват дар қавс — он далели ин рӯйхат аст; бе он «бо дархост» даъвои
        # санҷиданашаванда мебуд ва ҳамин рӯйхат ба ҷои пинҳонгоҳи task-и мурда
        # табдил меёфт.
        #
        # 【ШАРҲҲО ДИГАР ЯГОНА ДАЛЕЛ НЕСТАНД】То ин мавҷ ин ваъда бо ДАСТ нигоҳ
        # дошта мешуд ва мисли ҳар ваъдаи дастӣ дарз гирифт: 5 аз 10 вуруд
        # умуман шарҳи ҷои даъват надоштанд, ва аз шарҳҳои мавҷуда ДУТО ба ҷои
        # НОДУРУСТ ишора мекарданд. Ҳоло
        # `test_on_demand_tasks_have_a_real_dispatch_site` худи файлҳоро
        # мекобад — шарҳ акнун барои хонанда аст, на кафолат.
        # `crm/services_imports.py:789` — пас аз қулф кардани кори воридот.
        "apps.crm.tasks_imports.process_crm_import",
        # `crm/views_exports.py:120` — ҳангоми сохтани кори содироти CRM.
        "apps.crm.tasks_exports.run_export_job",
        # `files/services.py:297` (`on_commit`) ва `files/tasks.py:261`
        # (тозакунии retention) — нест кардани байтҳои бесоҳиб дар анбор.
        "apps.files.tasks.delete_orphaned_object",
        # СЕ ҷои даъват: `notifications/services.py:315` (`.delay`, роҳи ягона),
        # `notifications/services_bulk.py:1301` (`.apply_async`, фиристодани
        # оммавӣ) ва `notifications/tasks.py:171` (`.apply_async`, баровардан
        # аз тирезаи соатҳои хомӯшӣ).
        #
        # 【ШАРҲИ КӮҲНА ҒАЛАТ БУД】Пештар навишта шуда буд, ки ин «ИСТИСНОи
        # ошкор» аст ва «ҳеҷ ҷои код ҳанӯз онро `.delay()` намекунад». Ин дар
        # мавҷи W1 бекор шуд — дарвозаи розигӣ васл шуд ва даъваткунандаҳо
        # пайдо шуданд. Шарҳ вале ҳамон тавр монд ва хонандаро бовар мекунонд,
        # ки роҳи таҳвил ҳанӯз васл нашудааст.
        "apps.notifications.tasks.send_notification",
        # `notifications/tasks.py:189` (бо `eta` — роҳи асосӣ) ва `:370`
        # (фавран, аз флеши `flush_deferred_deliveries`).
        "apps.notifications.tasks.release_deferred_delivery",
        # `integrations/services_webhook.py:439` — ҳангоми ҳар рӯйдоди домен;
        # `integrations/tasks_webhook.py:298` — кӯшиши такрорӣ бо `countdown`.
        "apps.integrations.tasks_webhook.deliver_webhook",
        # `notifications/services.py:262` (`on_commit`) — ҳангоми сохтани
        # даъватнома.
        #
        # 【ШАРҲИ КӮҲНА ҒАЛАТ БУД】Пештар ин ҷо `memberships/services.py:239`
        # навишта шуда буд. Дар он файл чунин даъват НЕСТ — фиристодани почта
        # ба `apps/notifications` кӯчонида шудааст. Хонанда ба файли нодуруст
        # мерафт ва «нест»-ро ҳамчун «task мурдааст» мефаҳмид.
        "apps.notifications.tasks.send_invitation_email",
        # `properties/views.py:1480` — оғози кори воридоти квартираҳо.
        # (шарҳи кӯҳна ба сатри 1471 ишора мекард — файл аз он вақт калон шуд.)
        "apps.properties.tasks.import_units_from_job",
        # `compliance/views.py:124` — ҳангоми сохтани кори содироти маълумот.
        #
        # 【ШАРҲИ КӮҲНА ҒАЛАТ БУД】Пештар `compliance/services_export.py`
        # навишта шуда буд. Он модул ҳеҷ гоҳ task намепартояд — вай танҳо
        # мантиқи радкунӣ дорад ва даъват дар қабати view аст.
        "apps.compliance.tasks.run_data_export_job",
        # Ping-и саломатӣ. МУРДА — ниг. `_TASKS_WITHOUT_ANY_CALLER` дар поён.
        "apps.common.tasks.health_check_task",
    }
)

#: Вурудҳои `_TASKS_THAT_RUN_ON_DEMAND`, ки ҶОИ ДАЪВАТ НАДОРАНД — бо сабаб.
#:
#: 【ЧАРО ИН РӮЙХАТИ ДУЮМ ЛОЗИМ АСТ】Бе он
#: `test_on_demand_tasks_have_a_real_dispatch_site` ду интихоби бад медод: ё
#: доимо сурх мондан, ё умуман навишта нашудан. Ин ҷо истиснои НОМБАРШУДА бо
#: сабаби хонданӣ гузошта мешавад.
#:
#: 【ЧАРО ИН ПИНҲОНГОҲИ НАВ НЕСТ】Худи ҳамин рӯйхат БАРЪАКС санҷида мешавад:
#: `test_tasks_without_a_caller_really_have_none` талаб мекунад, ки вуруди ин ҷо
#: воқеан СИФР ҷои даъват дошта бошад. Яъне рӯзе, ки касе даъваткунанда илова
#: мекунад, тест СУРХ мешавад ва маҷбур мекунад номро аз ин ҷо бардоранд.
#: Истисно худаш кӯҳна шуда наметавонад.
_TASKS_WITHOUT_ANY_CALLER = {
    # Дар `config/celery.py:20` эълон шудааст ва дар ТАМОМИ repo сифр
    # даъваткунанда дорад: на `.delay()`, на `.apply_async()`, на beat, на
    # ҳуҷҷат, на скрипти ops (тафтиш: `grep -rn health_check_task` танҳо
    # таъриф, як шарҳ ва ҳамин файлро медиҳад).
    #
    # Шарҳи пештараи ин ҷо («ping-и саломатӣ … аз `/platform/…/health/`»)
    # ҒАЛАТ буд. Endpoint-и `platform_admin/views_operations.py:214`
    # `health_checks.deep_status()`-ро мехонад, ки дар навбати худ
    # `apps/health/checks.py::ping_workers` — яъне `app.control.ping`-ро
    # истифода мебарад. Худи ҳамон файл дар сатри 166 ОШКОРО менависад, ки
    # «`health_check_task`-и мавҷуда барои ин кор НАМЕШАВАД» (он ба навбат
    # мондан ва хондани result backend талаб мекунад — probe метавонист
    # дақиқаҳо биистад ва ҳар даъват як сатри партови навбат месохт).
    #
    # 【ЧАРО ҲАНӮЗ НЕСТ КАРДА НАШУД】Ҳазфи он `config/celery.py`-ро тағйир
    # медиҳад — модуле, ки берун аз доираи ин кор аст ва ҳозир агентҳои дигар
    # низ ба ҳамон шоха менависанд. Ҳазф ҳамчун қадами ҶУДОГОНА тавсия
    # мешавад; ин ҷо ҳадди ақал дурӯғ бартараф шуд — ном ҳамчун МУРДА қайд
    # шудааст, на ҳамчун «бо дархост даъват мешавад».
    "apps.common.tasks.health_check_task",
}


@pytest.fixture(scope="module")
def discovered_registry():
    """Registry-ро мисли worker месозад: танҳо autodiscovery, бе import-и тест.

    ``force=True`` кафолат медиҳад, ки autodiscovery ҳозир иҷро шавад, на
    lazily — вагарна натиҷа аз тартиби иҷрои тестҳои дигар вобаста мешуд.
    """
    from config.celery import app

    app.autodiscover_tasks(force=True)
    # Ҳамон коре, ки worker ҳангоми боркунӣ мекунад: import-и tasks.py-и ҳар app.
    for module in ("apps.crm.tasks", "apps.reservations.tasks", "apps.common.tasks"):
        importlib.import_module(module)
    return app.tasks


@pytest.mark.parametrize("task_name", EXPECTED_TASKS)
def test_task_is_registered_for_the_worker(discovered_registry, task_name):
    """Task бояд бо номи пуррааш дар registry бошад, вагарна worker KeyError медиҳад."""
    assert task_name in discovered_registry, (
        f"{task_name} дар registry нест — worker онро бо KeyError рад мекунад. "
        "Агар task дар модули ғайри tasks.py бошад, онро дар tasks.py-и ҳамон "
        "app ошкоро import кунед."
    )


#: Task-ҳое, ки навбати онҳо қисми ҚАРОРДОД аст, на танзимоти дилхоҳ.
#:
#: `webhooks` навбати ҶУДОСТ, зеро ин ягона кори фонии мост, ки ба шабакаи
#: БЕГОНА мебарояд ва то `WEBHOOK_DELIVERY_TIMEOUT` сония меистад. Агар он ба
#: `default` афтад, як endpoint-и сустҷавоби мизоҷ worker-ро банд мекунад ва
#: огоҳиномаву файлҳо дар навбат мемонанд — маҳз ҳамон сабабе, ки дар
#: `CELERY_TASK_QUEUES_NAMES` шарҳ дода шудааст.
#:
#: Ҳамин мулоҳиза навбати task-ҳои файлро низ муайян мекунад:
#: `purge_deleted_files` ХУДАШ ба анбор (S3/MinIO) муроҷиат мекунад ва то
#: ҷавоб интизор мешавад — зеро `purged_at` танҳо пас аз муваффақияти воқеӣ
#: гузошта мешавад. Ҷои он `files` аст; дар `maintenance` як endpoint-и
#: сустҷавоби анбор OTP, idempotency ва мӯҳлати бандҳоро банд мекард.
#: `cleanup_pending_uploads` баръакс сканкунандаи БАЗАст ва кори анборро ба
#: `delete_orphaned_object` вогузор мекунад — ҷои он дар қатори ҳамаи
#: `cleanup-*`-ҳои `maintenance` аст.
EXPECTED_QUEUES = {
    "apps.integrations.tasks_webhook.deliver_webhook": "webhooks",
    "apps.integrations.tasks_webhook.sweep_webhook_retries": "webhooks",
    "apps.integrations.tasks_webhook.purge_webhook_deliveries": "maintenance",
    "apps.files.tasks.delete_orphaned_object": "files",
    "apps.files.tasks.cleanup_pending_uploads": "maintenance",
    "apps.files.tasks.purge_deleted_files": "files",
    # `send_notification` ба навбати `notifications` меравад, зеро он ба
    # шабакаи БЕРУНӢ мебарояд (SMTP, дарвозаи SMS) ва то timeout меистад —
    # ҳамон мулоҳизаи `webhooks`. `purge_notifications` баръакс сканкунандаи
    # БАЗАст ва ҷои он дар қатори ҳамаи `purge-*`/`cleanup-*`-ҳои
    # `maintenance`: як SMTP-и сустҷавоб набояд тозакунии шабонаро банд кунад
    # ва тозакунии шабона набояд огоҳиномаи фавриро ба навбат гузорад.
    "apps.notifications.tasks.send_notification": "notifications",
    "apps.notifications.tasks.purge_notifications": "maintenance",
    # Ҳарду вазифаи таъхир дар навбати `notifications`, на `maintenance`:
    # онҳо худи ТАҲВИЛРО ба ҳаракат меоранд ва набояд паси кори вазнини
    # хидматӣ (тозакунӣ, reindex) дар навбат истанд — паёме, ки тирезаи
    # хомӯшии он баста шуд, ҳозир лозим аст, на пас аз reindex-и шабона.
    "apps.notifications.tasks.release_deferred_delivery": "notifications",
    "apps.notifications.tasks.flush_deferred_deliveries": "notifications",
}


@pytest.mark.parametrize(("task_name", "queue"), sorted(EXPECTED_QUEUES.items()))
def test_task_declares_the_expected_queue(discovered_registry, task_name, queue):
    """Навбат дар худи task эълон шавад, вагарна он ба `default` меафтад."""
    task = discovered_registry[task_name]
    assert task.queue == queue, f"{task_name} бояд дар навбати «{queue}» бошад"


def test_the_worker_actually_consumes_every_declared_queue():
    """``docker-compose.yml`` бояд ҲАМАИ навбатҳои эълоншударо бардорад.

    *** НУҚСИ ВОҚЕӢ, КИ ИН ТЕСТРО ТАВЛИД КАРД ***

    Навбати ``webhooks`` дар ``CELERY_TASK_QUEUES_NAMES`` ва дар худи task-ҳо
    дуруст эълон шуда буд, вале дар парчами ``-Q``-и коргар набуд. Натиҷа:
    ҳар таҳвили webhook навбат мегирифт ва ҲЕҶ ГОҲ бардошта намешуд — сатр
    абадӣ дар ҳолати ``pending`` мемонд.

    Ҳеҷ як тести дигар инро дида наметавонад: дар муҳити тест Celery режими
    ``ALWAYS_EAGER`` дорад ва task дарҳол дар ҳамон раванд иҷро мешавад,
    яъне навбат умуман истифода намешавад. Танҳо муқоисаи МАТНИИ танзимот бо
    фармони воқеии контейнер ин холигоҳро мебандад.
    """
    import re
    from pathlib import Path

    import pytest
    from django.conf import settings

    # *** ЧАРО ҶУСТУҶӮ, НА ЯК РОҲИ СОБИТ ***
    #
    # Ин тест файли берун аз бастаи Django-ро мехонад, бинобар ин ба ҶОЙГИРШАВӢ
    # вобаста аст. Дар контейнер `BASE_DIR` = `/app` аст ва волидаш `/` —
    # `/docker-compose.yml` вуҷуд надорад, пас `read_text` бо `FileNotFoundError`
    # меафтод. Ин бадтарин рафтор аст: тест на «сабз», на «гузаронидашуда», балки
    # ХАТО медиҳад ва дар байни натиҷаҳо ҳамчун вайроншавии код менамояд.
    #
    # Ҳоло аз ҳар волид ҷустуҷӯ мешавад ва набудани файл САБАБИ ошкори skip аст.
    # Ин муҳим аст: тест бояд БЕСАДО «сабз» нашавад, вагарна маҳз ҳамон холигоҳе,
    # ки барои бастани он навишта шудааст (навбати бардоштанашуда), дубора
    # ноаён мемонад.
    compose = None
    for parent in Path(settings.BASE_DIR).resolve().parents:
        candidate = parent / "docker-compose.yml"
        if candidate.is_file():
            compose = candidate
            break
    if compose is None:
        pytest.skip(
            "docker-compose.yml дастрас нест (иҷро дар контейнер, ки танҳо "
            "`backend/`-ро дорад) — ин санҷиш аз host иҷро шавад"
        )

    text = compose.read_text(encoding="utf-8")
    match = re.search(r'"-Q",\s*"([^"]+)"', text)
    assert match is not None, f"фармони коргар дар {compose} парчами -Q надорад"

    consumed = {name.strip() for name in match.group(1).split(",") if name.strip()}
    declared = set(settings.CELERY_TASK_QUEUES_NAMES)
    assert declared <= consumed, (
        "навбатҳои эълоншуда, вале бардошта нашуда: "
        f"{sorted(declared - consumed)} — онҳоро ба -Q-и docker-compose.yml илова кунед"
    )


def test_beat_routes_webhook_tasks_to_their_queue():
    """Сабти beat низ навбатро ошкоро гӯяд — `options.queue`."""
    from config.celery import app

    routed = {
        entry["task"]: (entry.get("options") or {}).get("queue")
        for entry in app.conf.beat_schedule.values()
    }
    assert routed.get("apps.integrations.tasks_webhook.sweep_webhook_retries") == "webhooks"
    assert routed.get("apps.integrations.tasks_webhook.purge_webhook_deliveries") == "maintenance"


def test_every_declared_task_is_reachable(discovered_registry):
    """Ҳар task бояд ё дар ҷадвал бошад, ё ОШКОРО «бо дархост» эълон шавад.

    *** НУҚСИ ВОҚЕӢ, КИ ИН ТЕСТРО ТАВЛИД КАРД ***

    Се task-и мукаммал навишташуда солҳо ҲЕҶ ГОҲ иҷро намешуданд:

    * ``run_content_schedule`` — ``publish_at``/``unpublish_at`` дар модел,
      serializer, api-client ва саҳифаи CMS ПУРРА дастрас буданд. Маркетолог
      «пагоҳ соати 09:00 нашр кун» мегузошт ва саҳифа ҳеҷ гоҳ нашр намешуд.
    * ``cleanup_audit_events`` — тамоми сиёсати нигоҳдорӣ бо batch, dry-run ва
      амалҳои ҳимояшуда навишта шуда буд.
    * ``recheck_pending_domains`` — (нав, Phase 17).

    【ЧАРО ҲАМСОЯИ ИН ФАЙЛ ОНҲОРО НАГИРИФТ】``test_every_task_is_registered``
    самти ЯКУМро мебандад: «номи дар ``EXPECTED_TASKS`` буда бояд дар registry
    бошад». Вале он рӯйхат ДАСТӢ аст — task-е, ки касе ба он илова накард,
    комилан берун мемонад. ``test_every_beat_entry_points_to_a_registered_task``
    низ аз ҷадвал ба registry менигарад, на баръакс.

    Ин тест самти СЕЮМро мебандад: аз registry ба ҷадвал. Ҳоло фаромӯш кардани
    сабти beat имконнопазир аст — task-и нав ё ҷадвал мегирад, ё муаллиф
    маҷбур мешавад ошкоро бинависад «он бо дархост даъват мешавад».
    """
    from django.conf import settings

    scheduled = {entry["task"] for entry in settings.CELERY_BEAT_SCHEDULE.values()}
    ours = {name for name in discovered_registry if name.startswith("apps.")}
    unreachable = sorted(ours - scheduled - _TASKS_THAT_RUN_ON_DEMAND)
    assert not unreachable, (
        "Task-и сабтшуда, ки ҳеҷ гоҳ иҷро намешавад: "
        f"{unreachable} — ё онро ба `CELERY_BEAT_SCHEDULE` илова кунед, ё "
        "дар `_TASKS_THAT_RUN_ON_DEMAND` ошкоро эълон кунед, ки он бо "
        "`.delay()` даъват мешавад."
    )


#: Ҷузвдонҳое, ки дар онҳо ҷои даъват ҶУСТУҶӮ мешавад — коди МАҲСУЛОТ.
#:
#: `tests/` ҚАСДАН берун аст: тест метавонад ҳар task-ро `.delay()` кунад ва
#: ҳамин як сатр «исбот» месохт, ки вазифа зинда аст. Маҳз ҳамин навъи далели
#: худсохт доме буд, ки ин файл барои гирифтани он навишта шудааст.
_PRODUCTION_CODE_ROOTS = ("apps", "config")


def _dispatch_sites(task_name: str) -> list[str]:
    """Ҳамаи ҷойҳои коди маҳсулот, ки ин task-ро ба навбат мепартоянд.

    Се шакли партофтани Celery ҷустуҷӯ мешавад — ``.delay(``, ``.apply_async(``
    ва ``send_task("<номи пурра>")``. Ҷустуҷӯ матнист, на AST: он бояд ҳамон
    чизеро бинад, ки ОДАМ ҳангоми `grep` мебинад, ва ҳеҷ гоҳ аз сабаби
    import-и ғайримустақим ё alias «зиндагӣ»-и хаёлӣ насозад.
    """
    from django.conf import settings

    short = task_name.rsplit(".", 1)[-1]
    needles = (f"{short}.delay(", f"{short}.apply_async(")
    sites: list[str] = []

    for root in _PRODUCTION_CODE_ROOTS:
        base = Path(settings.BASE_DIR) / root
        if not base.is_dir():
            continue
        for module in sorted(base.rglob("*.py")):
            # Файлҳо ва ҷузвдонҳои тестӣ дар дохили app-ҳо низ ҳисоб намешаванд.
            if module.name.startswith("test_") or "tests" in module.parts:
                continue
            text = module.read_text(encoding="utf-8")
            if not any(needle in text for needle in needles) and task_name not in text:
                continue
            for lineno, line in enumerate(text.splitlines(), start=1):
                hit = any(needle in line for needle in needles) or (
                    "send_task(" in line and task_name in line
                )
                if hit:
                    sites.append(f"{module.relative_to(settings.BASE_DIR).as_posix()}:{lineno}")
    return sites


@pytest.mark.parametrize("task_name", sorted(_TASKS_THAT_RUN_ON_DEMAND - _TASKS_WITHOUT_ANY_CALLER))
def test_on_demand_tasks_have_a_real_dispatch_site(task_name):
    """«Бо дархост даъват мешавад» бояд ҶОИ ДАЪВАТИ воқеӣ дошта бошад.

    *** НУҚСИ ВОҚЕӢ, КИ ИН ТЕСТРО ТАВЛИД КАРД ***

    Docstring-и ``_TASKS_THAT_RUN_ON_DEMAND`` ваъда медиҳад: «Ҷои даъват дар
    қавс — он далели ин рӯйхат аст». Ин ваъда бо ДАСТ нигоҳ дошта мешуд ва
    ҳангоми аудит маълум шуд, ки вай дарз гирифтааст:

    * 5 аз 10 вуруд умуман ҳеҷ шарҳи ҷои даъват НАДОШТАНД;
    * ``send_invitation_email`` ба ``memberships/services.py:239`` ишора мекард,
      дар ҳоле ки даъвати воқеӣ дар ``notifications/services.py:262`` аст;
    * ``run_data_export_job`` ба ``compliance/services_export.py`` ишора мекард,
      ки умуман ҳеҷ task намепартояд.

    Яъне рӯйхат маҳз ба он чизе табдил ёфта буд, ки docstring-аш манъ мекард —
    «пинҳонгоҳи task-и мурда». ``test_every_declared_task_is_reachable`` инро
    дида НАМЕТАВОНАД: барои он ҳар номи ин ҷо буда худ ба худ «расида» ҳисоб
    мешавад, новобаста аз он ки даъваткунанда вуҷуд дорад ё не.

    Ин тест самти ЧОРУМро мебандад: аз рӯйхат ба КОДИ ВОҚЕӢ.
    """
    sites = _dispatch_sites(task_name)
    assert sites, (
        f"{task_name} ҳамчун «бо дархост даъватшаванда» эълон шудааст, вале дар "
        f"{list(_PRODUCTION_CODE_ROOTS)} ҳеҷ ҷои `.delay()`/`.apply_async()`/"
        "`send_task()` нест. Ё даъваткунандаи воқеиро ёбед, ё task мурда аст: "
        "онро ба `_TASKS_WITHOUT_ANY_CALLER` бо сабаб гузоред ё аз registry "
        "бардоред."
    )


@pytest.mark.parametrize("task_name", sorted(_TASKS_WITHOUT_ANY_CALLER))
def test_tasks_without_a_caller_really_have_none(task_name):
    """Истиснои «даъваткунанда надорад» набояд кӯҳна шавад.

    Бе ин санҷиш ``_TASKS_WITHOUT_ANY_CALLER`` худаш ҳамон пинҳонгоҳе мешуд, ки
    барои бартараф кардани он сохта шудааст: task-и мурда даъваткунанда пайдо
    мекард, ба ҳаёт бармегашт ва номаш абадӣ дар рӯйхати «мурда» мемонд.

    Ҳоло истисно ЯКТАРАФА аст: он танҳо то замоне мемонад, ки воқеан ҳеҷ
    даъваткунанда набошад.
    """
    assert task_name in _TASKS_THAT_RUN_ON_DEMAND, (
        f"{task_name} дар `_TASKS_WITHOUT_ANY_CALLER` аст, вале дар "
        "`_TASKS_THAT_RUN_ON_DEMAND` не — рӯйхати истисно бояд ЗЕРМАҶМӮА бошад."
    )
    sites = _dispatch_sites(task_name)
    assert not sites, (
        f"{task_name} ҳамчун МУРДА қайд шудааст, вале акнун даъваткунанда дорад: "
        f"{sites}. Номро аз `_TASKS_WITHOUT_ANY_CALLER` бардоред — вазифа зинда шуд."
    )


def test_on_demand_list_has_no_stale_names(discovered_registry):
    """Рӯйхати «бо дархост» набояд номи мурда дошта бошад.

    Бе ин санҷиш иштибоҳи имлоӣ дар ``_TASKS_THAT_RUN_ON_DEMAND`` task-и
    ВОҚЕИРО аз санҷиши болоӣ хомӯшона озод мекард — яъне ҳимоя худаш сӯрохӣ
    мегирифт.
    """
    missing = sorted(_TASKS_THAT_RUN_ON_DEMAND - set(discovered_registry))
    assert not missing, f"Дар рӯйхати «бо дархост» номи мавҷуднабуда: {missing}"


def test_every_beat_entry_points_to_a_registered_task(discovered_registry):
    """Ҳар сабти beat бояд ба task-и воқеан сабтшуда ишора кунад."""
    from config.celery import app

    missing = {
        name: entry["task"]
        for name, entry in app.conf.beat_schedule.items()
        if entry["task"] not in discovered_registry
    }
    assert not missing, f"Сабтҳои beat бо task-и сабтнашуда: {missing}"
