"""Бадани ҷавоби JSON-и БЕХАТАР барои mutation-ҳои идемпотентӣ (Phase 15).

*** ЧАРО ИН ФАЙЛ УМУМАН ЛОЗИМ ШУД ***

``apps/common/idempotency.py`` ``response.data``-ро БЕВОСИТА ба
``IdempotencyRecord.response_body`` менависад, ки ``JSONField``-и БЕ encoder-и
махсус аст. ``PrimaryKeyRelatedField`` бошад объекти ХОМИ ``UUID``
бармегардонад, на сатр: барои renderer-и HTTP ин фарқ надорад, вале
``json.dumps``-и лаҳзаи навишти сабт ``TypeError`` мепартояд ва «такрори
бехатар» ба 500 табдил меёбад. Маҳз ҳамин дар Phase 13 дар ``views_document``
рух дод — ниг. docstring-и ``ConstructionDocumentViewSet._render``.

*** ЧАРО ``safe_json``-и МАВҶУДА ИН ҶО ИСТИФОДА НАМЕШАВАД ***

``apps.common.utils.safe_json`` ёридиҳандаи АУДИТ аст: он пеш аз round-trip
``mask_sensitive``-ро иҷро мекунад ва ҳар калиди номаш ``code``, ``token``,
``secret``… -ро бо ``***`` иваз мекунад. Барои сатри audit ин дуруст аст,
барои бадани ҷавоб — не:

* ``Inspection.template_snapshot`` калиди ВОҚЕИИ ``code``-и шаблонро дорад
  (``services_inspection.build_snapshot``) ва бо ниқоб ба мизоҷ ҳамчун ``***``
  мерасид — яъне ҷавоби API вайрон мешуд;
* ҷавоби такрорӣ бояд бо ҷавоби аслӣ АЙНАН як бошад. Ниқоб фарқи хомӯшона
  медод: дархости дуюм маълумоти дигар мегирифт — маҳз он чизе, ки идемпотентӣ
  бояд пешгирӣ кунад.

Ин ҷо ҳеҷ маълумоти ҳассос гум намешавад: mutation-ҳои домени сохтмон парол,
токен ё рамзи OTP бармегардонанд.
"""

from __future__ import annotations

import json
from typing import Any

__all__ = ["jsonable"]


def jsonable(payload: Any) -> Any:
    """Натиҷаи serializer-ро ба JSON-и тозаи қобили нигоҳдорӣ табдил медиҳад.

    ``default=str`` танҳо он навъҳоеро мегирад, ки ``json`` намедонад
    (``UUID``, ``datetime``, ``Decimal``-и норасида) — маҳз ҳамон табдиле, ки
    renderer-и DRF ҳангоми фиристодани ҷавоб мекунад. Мазмуни ҷавоб тағйир
    намеёбад.
    """
    return json.loads(json.dumps(payload, default=str, ensure_ascii=False))
