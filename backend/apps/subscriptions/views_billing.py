"""API-и биллинги платформа (Phase 11.8–11.9).

*** ДУ САРҲАДИ КОМИЛАН ГУНОГУН ДАР ЯК ФАЙЛ ***

``BillingWebhookView`` сарҳади ОММАВӢ аст: ``authentication_classes = []`` +
``AllowAny`` + throttle-и худ. Ин ҳатмист, на ороишӣ — provider ҳеҷ токени мо
надорад ва санҷиши стандартӣ ҳар дархости ӯро 401 мекард. Ҷои
аутентификатсияро ИМЗО мегирад (``verify_signature``).

Ҳамаи view-ҳои дигар сарҳади ДОХИЛианд ва ``HasPermission``-и муқаррариро
мегиранд: ``HasActiveCompany``, дарвозаи ``member_type`` ва RBAC ҳама ҷои
худро доранд.

*** ``"default": "billing.__unmapped_action__"`` ***

Ҳамон қоидаи Phase 5/10: ҳар viewset калиди ``"default"``-и ПӮШИДА дорад.
Action-и нав, ки ба ``required_permissions`` илова нашудааст, ба коди
мавҷуднабуда меафтад ва ``authz.has_permission`` онро рад мекунад — яъне
action-и фаромӯшшуда КУШОДА намемонад.

*** ИЗОЛЯТСИЯИ TENANT ***

``TenantScopedViewSetMixin`` ҳар queryset-ро ба ``request.company`` мебандад.
Ҳисобномаи ширкати дигар ҳатто бо ID-и дуруст 404 мегирад — на 403: рақами
ҳисобнома пайдарпайи ГЛОБАЛӢ аст ва 403 мавҷудияти онро тасдиқ мекард, яъне
ҳаҷми муомилоти платформаро ошкор мекард.

*** ЧАРО ``download`` HTML МЕДИҲАД, НА PDF ***

Қарори Phase 9 такрор мешавад: PDF вобастагии нави сангин (рендери HTML→PDF,
шрифтҳои кирилликӣ, cache) мехоҳад ва ҳамон натиҷаро браузер бо «Чоп → PDF»
медиҳад. Ҷавоб ``text/html`` бо ``@media print`` аст.
"""

from __future__ import annotations

from typing import ClassVar

from django.http import HttpResponse
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.mixins import TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import PublicScopedRateThrottle, ThrottleScope

from . import services_billing
from .billing_providers import provider_catalog
from .models_billing import BillingInvoice, BillingPayment
from .serializers_billing import (
    BillingCheckoutRequestSerializer,
    BillingCheckoutSerializer,
    BillingInvoiceDetailSerializer,
    BillingInvoiceSerializer,
    BillingPaymentDeclareSerializer,
    BillingPaymentSerializer,
    BillingProfileSerializer,
    BillingProfileWriteSerializer,
    BillingProviderSerializer,
)

__all__ = [
    "BillingInvoiceViewSet",
    "BillingPaymentViewSet",
    "BillingProfileView",
    "BillingWebhookView",
]

BILLING_TAG = "billing"
VIEW_PERMISSION = "billing.view"
MANAGE_PERMISSION = "billing.manage"
_PERMISSION_DENY_ALL = "billing.__unmapped_action__"


class BillingProfileView(APIView):
    """``GET/PUT /api/v1/billing/profile/`` — реквизитҳои ҳисобу китоб.

    ХОНИШ ``billing.view``, НАВИШТАН ``billing.manage``. Ин ҷудоӣ маънои
    амалӣ дорад: муҳосиб ҳисобномаҳоро мебинад, вале суроғаи ҳисобномаро
    иваз карда наметавонад — ивази ``billing_email`` роҳи хомӯшонаи гардонидани
    ҳамаи ҳуҷҷатҳои молиявӣ ба почтаи бегона мебуд.
    """

    permission_classes = [HasPermission]

    def get_required_permission(self, request) -> str:
        return (
            VIEW_PERMISSION if request.method in ("GET", "HEAD", "OPTIONS") else MANAGE_PERMISSION
        )

    @extend_schema(tags=[BILLING_TAG], responses=BillingProfileSerializer)
    def get(self, request):
        profile = services_billing.get_profile(request.company)
        if profile is None:
            # 422 бо коди ҶУДО (``billing_profile_required``), на 404-и умумӣ:
            # «профил ҳанӯз пур нашудааст» ҳолати МУНТАЗИРАИ ширкати нав аст ва
            # UI бояд ҳамон формаро кушояд, на «ёфт нашуд» нишон диҳад.
            raise err.BillingProfileRequired(details={"field": "billing_profile"})
        return Response(BillingProfileSerializer(profile).data)

    @extend_schema(
        tags=[BILLING_TAG],
        request=BillingProfileWriteSerializer,
        responses=BillingProfileSerializer,
    )
    def put(self, request):
        serializer = BillingProfileWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        # `expected_version` ОШКОРО ҷудо карда мешавад: он майдони МОДЕЛ нест,
        # ва бо `**validated_data` рафтанаш ба як номивазкунии оянда вобаста
        # мешуд — он гоҳ он хомӯшона ба `fields` меафтод ва қулф нест мешуд.
        payload = dict(serializer.validated_data)
        expected_version = payload.pop("expected_version")
        profile = services_billing.upsert_profile(
            request.company,
            expected_version=expected_version,
            actor=request.user,
            request=request,
            **payload,
        )
        return Response(BillingProfileSerializer(profile).data)


class BillingInvoiceViewSet(TenantScopedViewSetMixin, viewsets.ReadOnlyModelViewSet):
    """``/api/v1/billing/invoices/`` — ҲУҶҶАТ танҳо хониш.

    Ҳисобномаро муштарӣ намесозад ва тағйир намедиҳад: он ҳуҷҷати МО аст.
    Сохтан аз ``tasks_billing.generate_recurring_invoices`` ва аз панели
    платформа меояд. Аз ин рӯ ``ReadOnlyModelViewSet``, на ``ModelViewSet``.

    *** ЧАРО ДУ ACTION-И ``POST`` ИН ҚОИДАРО НАМЕШИКАНАНД (17.1/17.2) ***

    ``checkout`` ва ``declare-payment`` ҲАР ДУ ба ҳисобнома ҳеҷ чиз
    наменависанд:

    * ``checkout`` умуман ҳеҷ сатри маҳаллӣ намесозад — вай саҳифаи пардохти
      provider-ро мекушояд (ниг. ``services_billing.create_checkout``);
    * ``declare-payment`` сатри ``BillingPayment``-и ``pending`` месозад ва
      ``pending`` ба ``amount_paid`` ва ба ``status``-и ҳисобнома ДАХЛ
      НАДОРАД. Инварианти «муштарӣ ҳуҷҷати моро тағйир намедиҳад» пурра
      нигоҳ дошта мешавад — маҳз аз ин рӯ эъломия ва тасдиқ ду амали ҷудоянд.

    ``issue``/``void``-и ҳисобнома ин ҷо ҚАСДАН НЕСТАНД: ``void``-и дастраси
    муштарӣ ба ӯ имкони пок кардани қарзи ХУДРО медод, ``issue`` бошад аз
    нигоҳи ӯ маъно надорад. Ҳарду дар ``services_billing`` тайёранд ва ба
    панели платформа (``apps/platform_admin``) тааллуқ доранд.
    """

    queryset = BillingInvoice.objects.all().prefetch_related("lines")
    serializer_class = BillingInvoiceSerializer
    permission_classes = [HasPermission]
    filterset_fields = ["status", "currency", "plan_code"]
    search_fields = ["number"]
    ordering_fields = ["issued_at", "due_date", "total", "created_at"]
    ordering = ["-issued_at", "-created_at"]
    required_permissions: ClassVar[dict[str, str]] = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "download": VIEW_PERMISSION,
        # Кушодани пардохт ва эълони боҷ амали ПУЛанд — ``billing.manage``.
        # ``billing.view`` (муҳосиби танҳо-хониш) набояд ҷараёни пардохтро
        # оғоз кунад ва набояд эъломияи боҷ созад: ҳарду ба навбати кории
        # оператори платформа мераванд.
        "checkout": MANAGE_PERMISSION,
        "declare_payment": MANAGE_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "retrieve":
            return BillingInvoiceDetailSerializer
        return BillingInvoiceSerializer

    @extend_schema(
        tags=[BILLING_TAG],
        responses={200: OpenApiResponse(description="HTML-и барои чоп омода.")},
    )
    @action(detail=True, methods=["get"], url_path="download")
    def download(self, request, pk=None):
        """HTML-и ҳисобнома барои ЧОП — ниг. docstring-и модул (PDF насохта шуд)."""
        invoice = self.get_object()  # tenant scoping + 404-и cross-tenant
        html = services_billing.invoice_html(invoice)
        response = HttpResponse(html, content_type="text/html; charset=utf-8")
        # ``inline``, на ``attachment``: корбар онро дар браузер мекушояд ва
        # маҳз аз он ҷо «Чоп → PDF» мекунад.
        response["Content-Disposition"] = f'inline; filename="{invoice.number}.html"'
        return response

    @extend_schema(
        tags=[BILLING_TAG],
        request=BillingCheckoutRequestSerializer,
        responses=BillingCheckoutSerializer,
    )
    @action(detail=True, methods=["post"], url_path="checkout")
    def checkout(self, request, pk=None):
        """``POST /billing/invoices/{id}/checkout/`` — оғози пардохт.

        ``get_object()`` изолятсияи tenant-ро медиҳад: ҳисобномаи ширкати
        дигар 404 мегирад ва ҳеҷ гоҳ 403 — рақами ҳисобнома пайдарпайи
        ГЛОБАЛӢ аст ва 403 мавҷудияти онро тасдиқ мекард.
        """
        invoice = self.get_object()
        serializer = BillingCheckoutRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = services_billing.create_checkout(
            invoice,
            company=request.company,
            provider_code=serializer.validated_data.get("provider", ""),
            return_path=serializer.validated_data.get("return_path", ""),
            actor=request.user,
            request=request,
        )
        return Response(BillingCheckoutSerializer(result).data)

    @extend_schema(
        tags=[BILLING_TAG],
        request=BillingPaymentDeclareSerializer,
        responses=BillingPaymentSerializer,
    )
    @action(detail=True, methods=["post"], url_path="declare-payment")
    @idempotent(scope="billing_declare_payment")
    def declare_payment(self, request, pk=None):
        """``POST /billing/invoices/{id}/declare-payment/`` — эъломияи боҷи бонкӣ.

        Ин ЭЪЛОМИЯ аст, на тасдиқ (ниг. ``services_billing.declare_payment``).
        Ҷавоб ҳамеша ``status="pending"`` дорад ва ҳисобнома кушода мемонад.

        ``@idempotent`` ҳамон қарори ``change-plan`` аст: зеркунии дукаратаи
        тугма набояд ду эъломияи ҳамон боҷро созад. Қабати ДУЮМИ ҳимоя дар
        база аст — ``external_id`` детерминистӣ (ҳисобнома + рақами боҷ), яъне
        эъломияи такрорӣ ҳатто бо калиди дигар 409 мегирад.
        """
        invoice = self.get_object()
        serializer = BillingPaymentDeclareSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payment = services_billing.declare_payment(
            request.company,
            invoice=invoice,
            amount=serializer.validated_data["amount"],
            reference=serializer.validated_data["reference"],
            actor=request.user,
            request=request,
        )
        return Response(BillingPaymentSerializer(payment).data, status=201)


class BillingPaymentViewSet(TenantScopedViewSetMixin, viewsets.ReadOnlyModelViewSet):
    """``/api/v1/billing/payments/`` — таърихи пардохтҳо (танҳо хониш).

    ``providers`` як action-и иловагӣ дорад, ки каталоги provider-ҳоро бо
    парчами ``is_demo`` бармегардонад. Он ҷои ХУДРО дорад, зеро UI бояд
    ошкоро бигӯяд: «эквайринги худкор ҳанӯз нест, пардохт дастӣ тасдиқ
    мешавад» (§11.9).
    """

    queryset = BillingPayment.objects.all().select_related("invoice")
    serializer_class = BillingPaymentSerializer
    permission_classes = [HasPermission]
    filterset_fields = ["status", "provider", "currency"]
    ordering_fields = ["received_at", "amount", "created_at"]
    ordering = ["-received_at", "-created_at"]
    required_permissions: ClassVar[dict[str, str]] = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "providers": VIEW_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    @extend_schema(tags=[BILLING_TAG], responses=BillingProviderSerializer(many=True))
    @action(detail=False, methods=["get"], url_path="providers")
    def providers(self, request):
        return Response(BillingProviderSerializer(provider_catalog(), many=True).data)


class BillingWebhookView(APIView):
    """``POST /api/v1/billing/webhooks/{provider}/`` — сарҳади ОММАВӢ.

    Се дарвоза, ҳар кадом бо сабаби ХУДАШ:

    1. **provider** — коди ношинос → 422. Ҷавоб танҳо рӯйхати кодҳои маълумро
       дорад (маълумоти оммавӣ), ҳеҷ секрет;
    2. **имзо** — ``verify_signature`` нодуруст → 400 БЕ ҳеҷ тафсилот. Ҳар
       тафсилот («имзо кӯтоҳ аст», «сарлавҳа нест») ба ҳамлагар усули дурустро
       меомӯхт;
    3. **replay** — ``BillingWebhookEvent.external_id`` бо ``provider`` ЯГОНА
       аст. Такрор → 200-и ИДЕМПОТЕНТӢ бе ҳеҷ таъсири дуюм. Маҳз 200, на 409:
       provider ҳар 4xx-ро ҳамчун «нарасид» мехонад ва абадӣ retry мекунад.

    ``request.body`` ХОМ гирифта мешавад: имзо ба маҳз ҳамон байтҳо ҳисоб
    мешавад ва ``request.data``-и аз нав сериализатсияшуда (тартиби калид,
    фосила) ҳамеша имзои дигар медод.
    """

    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes = [PublicScopedRateThrottle]
    throttle_scope = ThrottleScope.SAAS_WEBHOOK

    @extend_schema(
        tags=[BILLING_TAG],
        request=None,
        responses={200: OpenApiResponse(description="Қабул шуд (ё такрори идемпотентӣ).")},
    )
    def post(self, request, provider: str):
        # *** ТАРТИБ ҚАТЪИСТ: БАЙТҲОИ ХОМ АВВАЛ, PARSE БАЪД ***
        #
        # ``Request._load_stream``-и DRF, вақте ки ҷараён ҳанӯз хонда нашудааст,
        # ХУДИ ``HttpRequest``-ро ҳамчун stream мегирад ва онро МАСРАФ мекунад,
        # бе он ки ``_body`` кэш шавад. Пас аз ``request.data`` даъвати
        # ``request.body`` ба ``RawPostDataException`` мебарояд — яъне имзо
        # умуман санҷида намешавад.
        #
        # Даъвати ``request.body`` АВВАЛ ``_body``-ро кэш мекунад ва ҳарду
        # дастрас мемонанд: байтҳои хом барои имзо, ва ``request.data`` барои
        # мантиқ. Ин ду сатрро ҷой иваз кардан МАНЪ аст.
        raw_body = _raw_body(request)
        payload = request.data if isinstance(request.data, dict) else {}
        result = services_billing.process_webhook(
            provider,
            raw_body=raw_body,
            headers=dict(request.META),
            payload=payload,
        )
        return Response(result)


def _raw_body(request) -> bytes:
    """Байтҳои ХОМи дархост; ҳангоми дастнорас будан — ``b""`` (fail-CLOSED).

    Имзо ба маҳз ҳамон байтҳо ҳисоб мешавад: ``request.data``-и аз нав
    сериализатсияшуда (тартиби калид, фосила, ҷойгиршавии Unicode) ҳамеша
    имзои дигар медод.

    Агар ҷараён бо ягон сабаб аллакай масраф шуда бошад (middleware-и оянда,
    proxy-и streaming), сатри холӣ бармегардад — ва он ҳатман имзои НОДУРУСТ
    медиҳад, яъне дархост 400 мегирад. Ин қасдан аст: набудани байтҳои хом
    ҳеҷ гоҳ набояд ба ГУЗАШТАНИ webhook-и тасдиқнашуда оварда расонад.
    """
    from django.http.request import RawPostDataException

    try:
        return request.body or b""
    except (RawPostDataException, AttributeError):  # pragma: no cover — роҳи муҳофизатӣ
        return b""
