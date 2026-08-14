"""Қабати email-и платформа — RE-EXPORT рӯи реестри ЯГОНАИ қолаб.

*** ЧАРО ИН ФАЙЛ АКНУН ХОЛӢ АСТ ***

Мазмуни аслии он (Phase 11.21) ба ``apps/notifications/templates.py`` кӯчонида
шуд. Сабаби пурра ва муқоисаи ду роҳи имконпазир дар docstring-и ҲАМОН файл
навишта шудааст; ин ҷо хулоса:

* Phase 14 ба ҳамон реестр барои паёми КОРӢ ниёз дорад. Сохтани реестри ДУЮМ
  маънои онро дошт, ки тағйири матн дар як ҷо ва фаромӯш шудани он дар ҷои
  дигар ҳеҷ хатогӣ намедиҳад;
* самти вобастагӣ бояд аз БИЛЛИНГ ба ИРТИБОТ бошад, на баръакс: ``apps.
  notifications`` ҳастаи системаест, ки ҳамаи 12 домен онро даъват мекунанд ва
  вобаста кардани он ба аппи обуна ҳар тести воҳидии огоҳиномаро маҷбур мекард
  ҷадвалҳои ``subscriptions``-ро бор кунад.

*** ЧАРО ФАЙЛ УМУМАН НИГОҲ ДОШТА ШУД ***

Чор модул онро бо номи ҷорӣ import мекунанд (``services_billing``,
``services_subscription``, ``tasks_billing``, ``tests/test_saas_billing.py``).
Гузоштани re-export бо як import-и мустақим фарқ дорад: даъваткунандагони
биллинг ҳатто намедонанд, ки реестр ҷои худро иваз кард, ва ҳашт коди биллинг
БЕТАҒЙИР мемонанд — маҳз ҳамон қарордоди ``apps/{procurement,warehouse,
equipment}/tasks.py``-и barrel.

Ҳеҷ логикаи нав ин ҷо НЕСТ ва набояд пайдо шавад: ҳар тағйири рафтори мактуб
дар ``apps/notifications/templates.py`` меравад.
"""

from __future__ import annotations

from apps.notifications.templates import (
    KNOWN_TEMPLATES,
    EmailTemplate,
    TemplateCategory,
    TemplateDefinition,
    render_email,
    send_email,
    send_email_after_commit,
)

__all__ = [
    "KNOWN_TEMPLATES",
    "EmailTemplate",
    "TemplateCategory",
    "TemplateDefinition",
    "render_email",
    "send_email",
    "send_email_after_commit",
]
