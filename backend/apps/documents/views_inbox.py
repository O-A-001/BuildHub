"""Сарҳади делегатсия ва сабади тасдиқ (Phase 13, W1-A).

*** ЧОР ҚОИДАИ ИН ФАЙЛ ***

1. **Ҳар action калиди худро дар ``required_permissions`` дорад**, ва калиди
   ``default`` ба коди «ҳеҷ кас надорад» баста аст — action-и фаромӯшшуда
   ПӮШИДА мемонад (доми Phase 4/5).
2. **Ҳеҷ мантиқи домен дар view нест.** View payload месанҷад ва ба
   ``services_delegation``/``services_inbox`` медиҳад.
3. **``allow_customer_membership`` эълон НАМЕШАВАД.** Сабад рӯи ҳамаи модулҳо
   кор мекунад ва як истиснои фаромӯшшуда порталро ба навбати тасдиқи дохилӣ
   мекушод — ҳамон қоидаи ``apps/documents/urls.py``.
4. **``approval.inbox_view`` танҳо дари ВУРУД аст.** Ҳар банд илова бар он аз
   ``InboxKind.view_permission``-и навъи ХУДАШ мегузарад, ва қарор аз
   ``decide_permission``. Бе ин қоида як иҷозати сатҳи ``low`` ба маблағи
   ҳамаи ҳисобномаҳо ва шартномаҳо роҳ мекушод.
"""

from __future__ import annotations

from typing import Any, ClassVar

from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.permissions_drf import HasPermission

from . import services_delegation, services_inbox
from .models_approval import ApprovalDelegation
from .serializers_inbox import (
    ApprovalDecideSerializer,
    ApprovalDelegationCreateSerializer,
    ApprovalDelegationRevokeSerializer,
    ApprovalDelegationSerializer,
    ApprovalDelegationUpdateSerializer,
    ApprovalInboxSerializer,
    ApprovalKindSerializer,
    approval_kind_catalog,
    inbox_payload,
)
from .views import DOCUMENTS_TAG

__all__ = [
    "ApprovalDecideView",
    "ApprovalDelegationViewSet",
    "ApprovalInboxView",
    "ApprovalKindListView",
]

INBOX_PERMISSION = "approval.inbox_view"
DELEGATE_PERMISSION = services_delegation.MANAGE_PERMISSION
FOR_OTHERS_PERMISSION = services_delegation.FOR_OTHERS_PERMISSION

#: Ҳамон намунаи ``views.py``: коди мавҷуднабуда ба ҳеҷ нақш дода намешавад.
_PERMISSION_DENY_ALL = "approval.__deny_all__"


def _permission_checker(request: Request):
    """``(code) -> bool`` барои узвияти дархост — ЯГОНА ҷои ҳисоби иҷозат."""
    from apps.permissions.services import authz

    membership = getattr(request, "membership", None)
    return lambda code: bool(authz.has_permission(membership, code))


# =============================================================================
# 1. Делегатсия
# =============================================================================
class ApprovalDelegationViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """``/documents/delegations/`` — CRUD-и делегатсияи тасдиқ.

    ``TenantScopedViewSetMixin`` истифода НАМЕШАВАД: филтри ин сарҳад аз
    филтри оддии ``company`` сахттар аст — корбари бе
    ``approval.delegate_for_others`` ТАНҲО сатрҳои худро мебинад (чӣ ҳамчун
    делегатор, чӣ ҳамчун делегат). Рӯйхати делегатсияҳои тамоми ширкат маънои
    «кӣ дар кадом ҳафта ба рухсатӣ меравад»-ро дорад ва ин маълумоти кадрист.
    """

    queryset = ApprovalDelegation.objects.none()
    serializer_class = ApprovalDelegationSerializer
    permission_classes = [HasPermission]
    required_permissions: ClassVar[dict[str, str]] = {
        "list": DELEGATE_PERMISSION,
        "retrieve": DELEGATE_PERMISSION,
        "create": DELEGATE_PERMISSION,
        "partial_update": DELEGATE_PERMISSION,
        "destroy": DELEGATE_PERMISSION,
        "revoke": DELEGATE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    ordering = ["-starts_at"]

    def get_queryset(self) -> Any:
        request = self.request
        queryset = services_delegation.delegation_queryset(request.company)
        if _permission_checker(request)(FOR_OTHERS_PERMISSION):
            return queryset
        membership = request.membership
        from django.db.models import Q

        return queryset.filter(Q(delegator_id=membership.pk) | Q(delegate_id=membership.pk))

    def _instance(self) -> ApprovalDelegation:
        row = self.get_queryset().filter(pk=self.kwargs["pk"]).first()
        if row is None:
            # 404, на 403: сатри ширкати бегона умуман дар queryset нест ва
            # мавҷудияти он худаш маълумот аст (ҳамон қоидаи tenant-isolation).
            raise err.NotFound(
                "Делегатсия ёфт нашуд.",
                details={"entity": "approval_delegation", "id": str(self.kwargs["pk"])},
            )
        return row

    @extend_schema(
        tags=[DOCUMENTS_TAG],
        summary="Рӯйхати делегатсияҳои тасдиқ",
        parameters=[
            OpenApiParameter("is_active", bool, description="Танҳо фаъол / танҳо бекоршуда"),
        ],
        responses={200: ApprovalDelegationSerializer(many=True)},
    )
    def list(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        queryset = self.filter_queryset(self.get_queryset())
        raw = request.query_params.get("is_active")
        if raw is not None:
            queryset = queryset.filter(is_active=str(raw).lower() in ("1", "true", "yes"))
        page = self.paginate_queryset(queryset)
        serializer = self.get_serializer(page if page is not None else queryset, many=True)
        if page is not None:
            return self.get_paginated_response(serializer.data)
        return Response(serializer.data)

    @extend_schema(
        tags=[DOCUMENTS_TAG],
        summary="Сохтани делегатсияи тасдиқ",
        request=ApprovalDelegationCreateSerializer,
        responses={201: ApprovalDelegationSerializer},
    )
    @idempotent("approval_delegation_create", required=False)
    def create(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        payload = ApprovalDelegationCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        row = services_delegation.create_delegation(
            company=request.company,
            delegator_id=data.get("delegator") or request.membership.pk,
            delegate_id=data["delegate"],
            starts_at=data["starts_at"],
            ends_at=data["ends_at"],
            document_types=list(data.get("document_types") or []),
            reason=data.get("reason", ""),
            actor=request.user,
            actor_membership=request.membership,
            request=request,
        )
        return Response(ApprovalDelegationSerializer(row).data, status=201)

    @extend_schema(
        tags=[DOCUMENTS_TAG],
        summary="Як делегатсия",
        responses={200: ApprovalDelegationSerializer},
    )
    def retrieve(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        return Response(ApprovalDelegationSerializer(self._instance()).data)

    @extend_schema(
        tags=[DOCUMENTS_TAG],
        summary="Таҳрири тиреза ва доираи делегатсия",
        request=ApprovalDelegationUpdateSerializer,
        responses={200: ApprovalDelegationSerializer},
    )
    def partial_update(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        payload = ApprovalDelegationUpdateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        row = services_delegation.update_delegation(
            self._instance(),
            expected_version=data["expected_version"],
            starts_at=data.get("starts_at"),
            ends_at=data.get("ends_at"),
            document_types=data.get("document_types"),
            reason=data.get("reason"),
            actor=request.user,
            actor_membership=request.membership,
            request=request,
        )
        return Response(ApprovalDelegationSerializer(row).data)

    @extend_schema(
        tags=[DOCUMENTS_TAG],
        summary="Бекор кардани делегатсия (сатр нест намешавад)",
        request=None,
        responses={204: None},
    )
    def destroy(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """``DELETE`` = БЕКОРКУНӢ, на ҳазф.

        Сатр дар база мемонад: маҳз он мефаҳмонад, чаро қарори дирӯза аз номи
        каси дигар гирифта шудааст. ``204`` бармегардад, то қарордоди HTTP
        вайрон нашавад, вале ``GET`` пас аз он сатрро бо ``is_active=false``
        медиҳад — ва ин дар тест сабт шудааст.
        """
        services_delegation.revoke_delegation(
            self._instance(),
            actor=request.user,
            actor_membership=request.membership,
            request=request,
        )
        return Response(status=204)

    @extend_schema(
        tags=[DOCUMENTS_TAG],
        summary="Бекор кардани делегатсия бо сабаб",
        request=ApprovalDelegationRevokeSerializer,
        responses={200: ApprovalDelegationSerializer},
    )
    @action(detail=True, methods=["post"], url_path="revoke")
    @idempotent("approval_delegation_revoke", required=False)
    def revoke(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        payload = ApprovalDelegationRevokeSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        row = services_delegation.revoke_delegation(
            self._instance(),
            expected_version=payload.validated_data.get("expected_version"),
            reason=payload.validated_data.get("reason", ""),
            actor=request.user,
            actor_membership=request.membership,
            request=request,
        )
        return Response(ApprovalDelegationSerializer(row).data)


# =============================================================================
# 2. Сабад
# =============================================================================
class ApprovalInboxView(APIView):
    """``GET /documents/approvals/inbox/`` — ЯК рӯйхат рӯи се манбаъ."""

    permission_classes = [HasPermission]
    _METHOD_PERMISSIONS: ClassVar[dict[str, str]] = {
        "GET": INBOX_PERMISSION,
        "HEAD": INBOX_PERMISSION,
        "OPTIONS": INBOX_PERMISSION,
    }

    def get_required_permission(self, request: Request) -> str:
        return self._METHOD_PERMISSIONS.get(request.method or "", _PERMISSION_DENY_ALL)

    @extend_schema(
        tags=[DOCUMENTS_TAG],
        summary="Сабади ягонаи тасдиқ (муҳаррики марказӣ + сохтмон + портал)",
        parameters=[
            OpenApiParameter("module", str, description="procurement|finance|construction|portal"),
            OpenApiParameter("kind", str, description="Коди навъ аз банди ``kind``"),
            OpenApiParameter("overdue", bool, description="Танҳо супоришҳои дермонда"),
        ],
        responses={200: ApprovalInboxSerializer},
    )
    def get(self, request: Request) -> Response:
        raw_overdue = str(request.query_params.get("overdue", "")).lower()
        items = services_inbox.inbox_items(
            request.company,
            membership=request.membership,
            has_permission=_permission_checker(request),
            module=request.query_params.get("module", "") or "",
            kind=request.query_params.get("kind", "") or "",
            overdue=raw_overdue in ("1", "true", "yes"),
        )
        return Response(inbox_payload(items, generated_at=timezone.now()))


class ApprovalKindListView(APIView):
    """``GET /documents/approval-kinds/`` — навъҳое, ки ВОҚЕАН тасдиқ доранд.

    *** КАДОМ ХОЛИГОҲРО ИН САРҲАД МЕБАНДАД ***

    ``ApprovalDelegation.document_types`` майдони «доираи делегатсия» дорад,
    вале UI онро пур карда НАМЕТАВОНИСТ: реестри навъҳои САБАД
    (``services_inbox.inbox_kinds()``) сарҳади оммавӣ надошт, ва
    ``GET /documents/kinds/`` реестри ФЕҲРИСТ аст — 25 навъи файлдор, ки аз
    онҳо ҳафт навъи муҳаррики марказӣ умуман нестанд. Натиҷа: ``document_types``
    ҳамеша холӣ мемонд, яъне майдони эълоншуда, вале истифоданашаванда.

    *** ЧАРО ``approval.inbox_view``, ВА ЧАРО ``delegate_manage`` ҲАМ РОҲ ДОРАД ***

    Ин каталог ДУ истеъмолкунанда дорад:

    * экрани САБАД — филтри ``?kind=`` бояд аз ҷое пур шавад;
    * экрани ДЕЛЕГАТСИЯ — рӯйхати ``document_types``.

    ``approval.delegate_manage`` сатҳи ``high`` дорад ва дар шаблонҳои нақши
    оддӣ НЕСТ. Агар каталог танҳо ба он баста мешуд, корманди муқаррарӣ
    филтри сабади ХУДРО пур карда наметавонист — яъне мо як «имконияти холӣ»-ро
    бо дигараш иваз мекардем. Бинобар ин дари АСОСӢ ``approval.inbox_view``
    аст (ҳамон коди худи сабад, ``low``).

    Вале ``inbox_view`` ба нақше, ки танҳо делегатсияро идора мекунад, кафолат
    дода намешавад (нақши фармоишӣ метавонад ``delegate_manage``-ро бе
    ``inbox_view`` дошта бошад). Барои чунин корбар дари ДУЮМ кушода мешавад.
    Ҳангоми набудани ҳарду ном дар хатои 403 ҳамеша коди ПАСТТАРин меравад,
    то корбар нафаҳмад, ки «иҷозати high лозим аст» ва аз маъмур зиёдатӣ
    напурсад.
    """

    permission_classes = [HasPermission]
    _READ_METHODS: ClassVar[frozenset[str]] = frozenset({"GET", "HEAD", "OPTIONS"})

    def get_required_permission(self, request: Request) -> str:
        if (request.method or "") not in self._READ_METHODS:
            return _PERMISSION_DENY_ALL
        check = _permission_checker(request)
        if check(DELEGATE_PERMISSION) and not check(INBOX_PERMISSION):
            return DELEGATE_PERMISSION
        return INBOX_PERMISSION

    @extend_schema(
        tags=[DOCUMENTS_TAG],
        operation_id="documents_approval_kinds",
        summary="Навъҳои ҳуҷҷате, ки занҷири тасдиқ доранд (бо supports_delegation)",
        responses={200: ApprovalKindSerializer(many=True)},
    )
    def get(self, request: Request) -> Response:
        return Response(
            approval_kind_catalog(
                services_inbox.inbox_kinds(), has_permission=_permission_checker(request)
            )
        )


class ApprovalDecideView(APIView):
    """``POST /documents/approvals/{kind}/{document_id}/decide/``.

    Мантиқи тасдиқро ТАКРОР НАМЕКУНАД — сервиси домен даъват мешавад
    (ниг. ``services_inbox.decide``).
    """

    permission_classes = [HasPermission]
    _METHOD_PERMISSIONS: ClassVar[dict[str, str]] = {"POST": INBOX_PERMISSION}

    def get_required_permission(self, request: Request) -> str:
        return self._METHOD_PERMISSIONS.get(request.method or "", _PERMISSION_DENY_ALL)

    @extend_schema(
        tags=[DOCUMENTS_TAG],
        summary="Қарори тасдиқ аз сабад (ба сервиси домен фиристода мешавад)",
        request=ApprovalDecideSerializer,
        responses={200: None},
    )
    @idempotent("approval_inbox_decide", required=False)
    def post(self, request: Request, kind: str, document_id: Any) -> Response:
        payload = ApprovalDecideSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        result = services_inbox.decide(
            request.company,
            membership=request.membership,
            kind=kind,
            document_id=document_id,
            decision=data["decision"],
            reason=data.get("reason", ""),
            expected_version=data.get("expected_version"),
            has_permission=_permission_checker(request),
            request=request,
        )
        return Response(result)
