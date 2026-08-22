"""Каталоги амалҳо барои интихобкунандаи филтр.

Реестр (``actions.py``) ба Django вобаста НЕСТ — он рӯйхати кодҳои маълумро
эълон мекунад ва бас. Ин файл ягона ҷоест, ки реестрро бо ПОЙГОҲ мепайвандад.

*** ЧАРО РӮЙХАТ АЗ ПОЙГОҲ МЕОЯД, НА АЗ РЕЕСТР ***

Реестр 533 код дорад, вале як ширкати воқеӣ ҳамагӣ як қисми онро истифода
мебарад (модули хомӯшкардашуда ҳеҷ сатр намесозад). Интихобкунандаи 533-сатра
аз майдони матни озод беҳтар набуд: оператор ҳамоно бояд мегашт ва аксари
сатрҳо ҳатман ``count=0`` медоданд. Аз ин рӯ рӯйхат аз ``DISTINCT action``-и
ҲАМОН queryset сохта мешавад, ки худи журналро медиҳад — яъне ҳар сатри
интихобкунанда КАФОЛАТ дорад, ки натиҷа медиҳад.

Тарафи дигараш: коде, ки дар реестр НЕСТ, вале дар пойгоҳ ҲАСТ, ҳамоно
бармегардад (``known=false``). Филтркунии он маънои пинҳон кардани рӯйдоди
воқеиро дошт.
"""

from __future__ import annotations

from django.db.models import Count, QuerySet

from .actions import ACTION_MODULES, describe_action, is_known_action, module_label_key


def action_options(queryset: QuerySet) -> list[dict]:
    """``DISTINCT action`` + шумора + метамаълумоти реестр.

    Тартиб ДУзина аст: аввал модул бо тартиби ЭЪЛОН (``ACTION_MODULES``), баъд
    код бо алифбо. Тартиби алифбоии соф ``auth.login``-ро дар байни
    ``attendance_record.*`` ва ``audit.viewed`` мегузошт ва гурӯҳбандии
    ``<optgroup>`` дар UI ғайриимкон мешуд.

    Кодҳои номаълум ба ОХИР меафтанд (гурӯҳи ``unknown``) — оператор фарқи
    «реестр инро медонад» ва «ин сатр нав аст»-ро мебинад.
    """
    order = {module: index for index, module in enumerate(ACTION_MODULES)}
    unknown_rank = len(order)

    rows = (
        queryset.values("action")
        .annotate(total=Count("id"))
        .order_by()  # тартиби пешфарзи модел (``-occurred_at``) GROUP BY-ро мешиканад
    )

    options: list[dict] = []
    for row in rows:
        code = row["action"]
        if not code:
            # Сатри бе амал вуҷуд надорад (``action`` ҳатмист), вале сатри холӣ
            # ба филтр гузошта шавад, ҳамаи сатрҳоро мебурид.
            continue
        definition = describe_action(code)
        options.append(
            {
                "code": code,
                "label_key": definition.label_key,
                "object_key": definition.object_key,
                "verb_key": definition.verb_key,
                "module": definition.module,
                "module_label_key": module_label_key(definition.module),
                "known": is_known_action(code),
                "count": row["total"],
            }
        )

    options.sort(key=lambda item: (order.get(item["module"], unknown_rank), item["code"]))
    return options
