"""Реестри router-и тарафи КОРМАНД — ``/api/v1/customers/…`` (Phase 9).

*** ЧАРО ДУ ФАЙЛИ URL ДАР ЯК APP ***

Як домен — ду сарҳади амниятӣ. ``urls.py`` порталест, ки ТАНҲО муштарӣ
мебинад (``IsCustomerMembership``); ин файл бошад мизи кории КОРМАНД аст ва бо
иҷозатҳои ``customers.*`` (RBAC) муҳофизат мешавад. Онҳоро дар як router
гузоштан маънои онро дошт, ки як хатои permission_classes фавран ду тарафро
мекушояд — ҷудо будани файлҳо ин хаторо дар review намоён мекунад.

ТАРТИБ: роҳҳои СОБИТ ҲАТМАН пеш аз ``router.urls``.

ҲОЛО ХОЛӢ: мавҷи W0 танҳо ``include``-ро кор мекунонад.
"""

from __future__ import annotations

from rest_framework.routers import DefaultRouter

router = DefaultRouter()

urlpatterns = [
    # Роҳҳои СОБИТ — ҲАТМАН пеш аз router.urls (доми DefaultRouter-pk).
    *router.urls,
]
