"""Қулфи маслиҳатии PostgreSQL барои сериализатсияи ҷудокунии рақам.

*** КАДОМ КАМБУДӢ ИН МОДУЛРО ТАВЛИД КАРД ***

Аксари ҷойҳои лоиҳа рақами ҳуҷҷатро аз сатри ҶУДОГОНАИ ``*Sequence`` мегиранд
ва ҳамон сатрро ``select_for_update()`` мекунанд — ин дуруст аст, зеро сатр
ҲАМЕША вуҷуд дорад ва қулфи он ду transaction-ро воқеан аз ҳам ҷудо мекунад
(``BillingSequence``, ``ReservationNumberSequence``, ``PublicRequestNumberSequence``).

Ду ҷой ин намунаро надоштанд ва ба ҷои он ҷадвали ХУДРО скан мекарданд:
``next_worker_number`` ва ``next_supplier_code``. ``SELECT ... FOR UPDATE``
танҳо сатрҳои МАВҶУДАро қулф мекунад ва вориди НАВРО НАМЕБАНДАД — ин масъалаи
классикии «phantom». Дар натиҷа ду transaction метавонанд ҳамон сатрҳоро қулф
кунанд, ҳарду ``max + 1``-и ЯКХЕЛАро ҳисоб кунанд ва ҳарду вориди нав кунанд;
яке бо ``IntegrityError`` меафтад.

Ҳангоми валидатсияи ниҳоӣ маҳз ҳамин дар PostgreSQL ошкор шуд: панҷ thread ×
чор сохтан → чор ``WorkerNumberConflict``, гарчанде се кӯшиши такрор вуҷуд
дошт. Дар SQLite ин ноаён буд, зеро он ҷо ``select_for_update`` no-op аст ва
тест пай дар пай иҷро мешавад.

*** ЧАРО ҚУЛФИ МАСЛИҲАТӢ, НА ҶАДВАЛИ SEQUENCE ***

Ҷадвали нав миграция, модел ва сатри оғозӣ барои ҳар ширкат талаб мекунад — ва
худи ҳамон сатрро низ касе бояд бе race созад. Қулфи маслиҳатии PostgreSQL
объекти воқеӣ талаб намекунад: он рӯи як адад кор мекунад ва маҳз он чизеро
медиҳад, ки ин ҷо лозим аст — нуқтаи сериализатсия, ки ҳатто дар ҷадвали ХОЛӢ
вуҷуд дорад.

``pg_advisory_xact_lock`` истифода мешавад, на ``pg_advisory_lock``: варианти
``xact`` ҳангоми commit ё rollback ХУДКОР озод мешавад. Варианти оддӣ озодкунии
ошкорро талаб мекунад ва ҳар роҳи истисно қулфро то анҷоми пайваст нигоҳ
медошт — яъне як хато метавонист тамоми ширкатро банд кунад.
"""

from __future__ import annotations

import hashlib

from django.db import connection, transaction

__all__ = ["company_number_lock"]


def _lock_key(namespace: str, company_id) -> int:
    """Калиди устувори 63-битӣ аз ``namespace`` ва ID-и ширкат.

    Қулфи маслиҳатӣ фазои номи ҷудогона надорад — тамоми база ЯК фазо аст.
    Бинобар ин ``namespace`` ба hash дохил мешавад: вагарна қулфи рақами
    корманд ва қулфи коди таъминотчии ҲАМОН ширкат ба ҳам мерасиданд ва ду
    амали комилан алоқаманднабуда якдигарро интизор мекарданд.

    ``blake2b`` бо 8 байт ва сипас маҳдудкунӣ то 63 бит: PostgreSQL ``bigint``-и
    ИМЗОДОР мегирад ва қимати аз ``2**63 - 1`` калон хато медиҳад.
    """
    material = f"{namespace}:{company_id}".encode()
    digest = hashlib.blake2b(material, digest_size=8).digest()
    return int.from_bytes(digest, "big") & 0x7FFFFFFFFFFFFFFF


def company_number_lock(namespace: str, company_id) -> None:
    """Ҷудокунии рақамро барои ин ширкат сериализатсия мекунад.

    Дар PostgreSQL қулфи маслиҳатии сатҳи TRANSACTION мегирад; дар backend-и
    дигар (SQLite-и тест) ҳеҷ коре намекунад — он ҷо навиштан аллакай пай дар
    пай аст.

    ДАР ДОХИЛИ ``transaction.atomic`` даъват шавад, вагарна қулф фавран озод
    мешавад ва ҳеҷ чизро ҳимоя намекунад. Ин талаб дар вақти иҷро санҷида
    мешавад: хатои хомӯш маънои бозгашти ҳамон race-и пинҳонро дошт.
    """
    if connection.vendor != "postgresql":
        return
    if not transaction.get_connection().in_atomic_block:
        raise RuntimeError(
            "company_number_lock бояд дар дохили transaction.atomic даъват шавад — "
            "вагарна қулф фавран озод мешавад ва race боқӣ мемонад"
        )
    with connection.cursor() as cursor:
        cursor.execute("SELECT pg_advisory_xact_lock(%s)", [_lock_key(namespace, company_id)])
