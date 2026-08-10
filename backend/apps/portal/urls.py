"""Реестри router-и портали МУШТАРӢ — ``/api/v1/portal/…`` (Phase 9).

*** ФАЙЛИ ОРКЕСТРАТОР ***

Ҳамон қарордоди Phase 5–8: агентҳои домен viewset-ҳояшонро дар ``views_*.py``
эълон мекунанд ва оркестратор МАҲЗ ИН ҶО сабт мекунад — то бархӯрди route дар
ЯК ҷо ошкор шавад, на дар runtime.

ТАРТИБ: роҳҳои СОБИТ (``me/``, ``dashboard/`` ва ғ.) ҲАТМАН пеш аз
``router.urls`` меистанд — вагарна ``DefaultRouter`` калимаи аввали роҳро
ҳамчун ``pk`` мегирад (доми Phase 4/5).

АМНИЯТ: ҲАР view-и ин router бояд ``IsCustomerMembership``-ро истифода барад
(ниг. ``apps/common/permissions_drf.py``). Корманди оддӣ ба портали муштарӣ
роҳ НАДОРАД — ин ду тарафи як дарвоза аст.

ҲОЛО ХОЛӢ: мавҷи W0 танҳо ``include``-ро кор мекунонад; router бе сабт 404
медиҳад, вале худи wiring санҷида мешавад (``tests/test_portal_foundation.py``).
"""

from __future__ import annotations

from rest_framework.routers import DefaultRouter

router = DefaultRouter()

urlpatterns = [
    # Роҳҳои СОБИТ — ҲАТМАН пеш аз router.urls (доми DefaultRouter-pk).
    *router.urls,
]
