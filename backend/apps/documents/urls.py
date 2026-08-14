"""Роҳҳои маркази ҳуҷҷат — ``/api/v1/documents/…`` (Phase 13).

*** ТАРТИБ ***

Роҳҳои СОБИТ (``kinds/``, ``search/``, ``delegations/``, ``approvals/…``)
ҲАТМАН ПЕШ аз ҳар ``DefaultRouter`` меистанд. Ҳоло router нест, вале қарордоди
Phase 5–10 ошкоро нигоҳ дошта мешавад: рӯзе, ки router илова шавад, ин калимаҳо
ҳамчун ``pk`` хонда намешаванд (доми Phase 4/5). Роҳи «холӣ» (реестр) ҳамеша
ОХИРИН меистад.

АМНИЯТ: ҳар view ``HasPermission`` дорад ва ``allow_customer_membership``
эълон НАМЕКУНАД — узвияти муштарӣ ба маркази ҳуҷҷат роҳ надорад. Ин ҳатмист:
индекс сатрҳои ҳамаи модулҳоро дар як ҷадвал ҷамъ мекунад ва як истиснои
фаромӯшшуда порталро ба тамоми феҳристи дохилӣ мекушод.
"""

from __future__ import annotations

from django.urls import path

from .views import (
    DocumentExportView,
    DocumentKindListView,
    DocumentRegistryViewSet,
    DocumentSearchView,
)
from .views_inbox import (
    ApprovalDecideView,
    ApprovalDelegationViewSet,
    ApprovalInboxView,
    ApprovalKindListView,
)

_registry = DocumentRegistryViewSet.as_view({"get": "list"})
_search = DocumentSearchView.as_view({"get": "list"})
_delegations = ApprovalDelegationViewSet.as_view({"get": "list", "post": "create"})
_delegation = ApprovalDelegationViewSet.as_view(
    {"get": "retrieve", "patch": "partial_update", "delete": "destroy"}
)
_delegation_revoke = ApprovalDelegationViewSet.as_view({"post": "revoke"})

urlpatterns = [
    # Роҳҳои СОБИТ — ҲАТМАН пеш аз ҳар router (ниг. docstring).
    path("kinds/", DocumentKindListView.as_view(), name="document-kinds"),
    path("search/", _search, name="document-search"),
    path("export/", DocumentExportView.as_view(), name="document-export"),
    # ``approval-kinds/`` реестри навъҳои САБАД аст (нӯҳ код), на реестри
    # ФЕҲРИСТ-и ``kinds/`` (25 навъи файлдор). Ду калимаи ҷудо қасдан аст:
    # як роҳи «kinds/?with_approval=true» ду маънои тамоман гуногунро дар як
    # ҷавоб омехта мекард — ниг. docstring-и ``ApprovalKindListView``.
    path("approval-kinds/", ApprovalKindListView.as_view(), name="approval-kinds"),
    # --- Делегатсияи тасдиқ (Phase 13, W1-A) ---------------------------------
    path("delegations/", _delegations, name="approval-delegation-list"),
    path("delegations/<uuid:pk>/", _delegation, name="approval-delegation-detail"),
    path("delegations/<uuid:pk>/revoke/", _delegation_revoke, name="approval-delegation-revoke"),
    # --- Сабади ягонаи тасдиқ ------------------------------------------------
    # ``inbox/`` ПЕШ аз шаблони ``<str:kind>`` меистад: вагарна «inbox» ҳамчун
    # коди навъ хонда мешуд — ҳамон доми ``kinds``/``search``.
    path("approvals/inbox/", ApprovalInboxView.as_view(), name="approval-inbox"),
    path(
        "approvals/<str:kind>/<uuid:document_id>/decide/",
        ApprovalDecideView.as_view(),
        name="approval-decide",
    ),
    path("", _registry, name="document-registry"),
]
