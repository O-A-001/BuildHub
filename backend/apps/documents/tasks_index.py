"""Вазифаҳои даврии индекси ҳуҷҷат (Phase 13).

*** ЧАРО ТАСК ВА НА ТАНҲО СИГНАЛ ***

Аз мавҷи W1-B сигнал ба ҳамаи моделҳои реестр васл шудааст
(``apps/documents/signals.py``) ва индекс дигар то шаб кӯҳна намемонад. Вале
ин таск ҲАМОНО зарур аст: сигнал ҳар роҳи навсозиро намепӯшонад
(``queryset.update()``, ``bulk_update``, мигратсияи маълумот, барқарорсозии
базаи эҳтиётӣ, ҳар нокомии фурӯбурдашудаи ``on_commit``), бинобар ин reindex-и
шабона ягона кафолати «индекс ба ҳақиқат рост меояд» боқӣ мемонад — ҳоло на
ҳамчун роҳи АСОСӢ, балки ҳамчун тӯри бехатарӣ ва тозакунандаи сатрҳои ятим.

*** ЧАРО ҲАР ШИРКАТ ҶУДО ***

Reindex дар ҳалқаи ширкатҳо меравад ва хатои ЯК ширкат task-ро намекушад.
Бе ин ҷудокунӣ як сатри вайрони як tenant reindex-и ҳамаи tenant-ҳои дигарро
бекор мекард — маҳз ҳамон доме, ки дар кори даврии дигар аллакай дида шудааст.
"""

from __future__ import annotations

import logging
from typing import Any

from celery import shared_task

log = logging.getLogger("buildhub.documents")

__all__ = ["rebuild_document_index"]


@shared_task(name="apps.documents.tasks.rebuild_document_index")
def rebuild_document_index(company_id: Any = None) -> dict[str, int]:
    """Индекси ҳуҷҷатро аз нав месозад. Бе ``company_id`` — ҳамаи ширкатҳо.

    Идемпотент: иҷрои такрорӣ ҳамон натиҷаро медиҳад ва сатри дубора намесозад
    (``update_or_create`` рӯи маҳдудияти ``(company, kind, object_id)``).
    """
    from apps.companies.models import Company

    from .services_index import reindex_company

    companies = Company.objects.all()
    if company_id is not None:
        companies = companies.filter(pk=company_id)

    totals: dict[str, int] = {}
    for company in companies.iterator():
        try:
            counts = reindex_company(company)
        except Exception:
            log.exception("documents_reindex_failed", extra={"company_id": str(company.pk)})
            continue
        for code, count in counts.items():
            totals[code] = totals.get(code, 0) + count
    log.info("documents_reindex_done", extra={"indexed": sum(totals.values())})
    return totals
