from __future__ import annotations

from typing import ClassVar

from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.mixins import TenantScopedViewSetMixin
from apps.common.permissions_drf import HasActiveCompany, HasPermission
from apps.common.throttling import PublicScopedRateThrottle, ThrottleScope

from . import services, services_consent
from .channels import channel_catalog_payload
from .filters import NotificationFilterSet
from .models import Notification, NotificationPreference
from .serializers import (
    NotificationChannelSerializer,
    NotificationPreferenceSerializer,
    NotificationReadAllSerializer,
    NotificationSerializer,
    NotificationUnreadCountSerializer,
    PreferenceUpsertSerializer,
    UnsubscribeRequestSerializer,
    UnsubscribeStatusSerializer,
    WsTicketSerializer,
)
from .ws_tickets import issue_ticket

NOTIFICATIONS_TAG = "notifications"
VIEW_PERMISSION = "notification.view"

#: Калиди «ҳеҷ гоҳ иҷозат надеҳ» барои action-и ба харита нарасида — ҳамон
#: намунаи ``apps/documents/views.py`` ва ``apps/integrations/views_overview.py``.
#: Ин код ба ҳеҷ нақш дода намешавад, бинобар ин ``authz.has_permission``
#: ҳамеша ``False`` медиҳад.
_PERMISSION_DENY_ALL = "notification.__unmapped_action__"


class NotificationViewSet(
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """``/api/v1/notifications/`` — огоҳиномаҳои ХУДИ корбар.

    *** ЧАРО ``unread-count`` ВА ``read-all`` ИН ҶО ПАЙДО ШУДАНД (§W1-C) ***

    То ин мавҷ ҳарду танҳо дар ``apps/portal`` буданд, яъне кабинети МУШТАРӢ
    зангӯлаи дурустро дошт ва кабинети КОРМАНД — не. Мизоҷ маҷбур буд «ҳамаро
    хондам» -ро дар ҳалқаи худ бо ``POST …/read/`` иҷро кунад ва он ҳалқа бо
    ҳадди 100 маҳдуд шуда буд: корбари 400 огоҳиномаи нохонда дошта тугмаро
    се бор мезад ва ҳар бор 100 дархост мефиристод.

    Қарордод (номи роҳ ва калидҳои ҷавоб) АЙНАН ҳамон портал аст — ду шакли
    ҷавоб барои як амал ду коди мизоҷ ва ду ҷои хато мебуд.
    """

    serializer_class = NotificationSerializer
    queryset = Notification.objects.all()
    permission_classes = [HasPermission]
    required_permissions: ClassVar[dict[str, str]] = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "read": VIEW_PERMISSION,
        "unread_count": VIEW_PERMISSION,
        "read_all": VIEW_PERMISSION,
    }
    #: ЯГОНА backend — ниг. docstring-и ``filters.py``: ``OrderingFilter``-и
    #: DRF қимати ношиносро хомӯшона мепартояд, ва мо намехоҳем дар ҳамон
    #: сарҳад ду қоидаи гуногуни «қимати нодуруст» дошта бошем.
    filter_backends = [DjangoFilterBackend]
    filterset_class = NotificationFilterSet
    #: Огоҳинома аз API сохта ва таҳрир НАМЕШАВАД — вай натиҷаи ҳодисаи домен
    #: аст. ``post`` танҳо барои ``read``/``read-all`` лозим аст.
    http_method_names = ["get", "post", "head", "options"]

    def get_required_permission(self, request):
        """Ҳар action-и ба харита НАРАСИДА рад мешавад (fail-closed).

        Бе ин ``HasPermission._required_code`` барои калиди набуда ``None``
        медиҳад ва ``None`` маънои «иҷозат лозим нест» дорад — яъне
        ``@action``-и нав, ки касе фардо илова мекунад ва ба ``required_permissions``
        нанавиштааст, ба ҳар узви фаъоли ширкат КУШОДА мебуд.

        ``metadata`` (яъне ``OPTIONS``) ошкоро ҳамон дарвозаи хонишро мегирад:
        ҷавоби ``OPTIONS`` схемаи майдонҳоро нишон медиҳад, бинобар ин он ба
        ``GET`` баробар аст — ҳамон қарори ``NotificationPreferenceView`` дар
        бораи ``HEAD``. (``HEAD``-ро худи DRF ба ``list`` мебарад ва он
        аллакай дар харита ҳаст.)
        """
        action_name = getattr(self, "action", None)
        if action_name == "metadata":
            return VIEW_PERMISSION
        if not isinstance(action_name, str):
            # Методи ба ҳеҷ action нарасида — рад.
            return _PERMISSION_DENY_ALL
        return self.required_permissions.get(action_name, _PERMISSION_DENY_ALL)

    def get_queryset(self):
        # Company-scoped AND restricted to the current user's own notifications.
        #
        # 【ЧАРО ``hidden_in_app`` ИН ҶО ФИЛТР МЕШАВАД】
        # ``Notification.hidden_in_app`` сатри «ЛАНГАРИ ТАҲВИЛ»-ро аз сатри
        # намоён ҷудо мекунад: он вақте гузошта мешавад, ки гиранда канали
        # in-app-ро ХОМӮШ карда, вале почтаро фаъол мондааст — сатр танҳо
        # барои он вуҷуд дорад, ки ``DeliveryAttempt`` ба чизе банд шавад.
        # ``apps/portal/views_portal_request.py`` онро аз ҳамон рӯзи пайдоиш
        # филтр мекунад ва ин ҷо фаромӯш шуда буд: сатри лангар ҳам ба рӯйхат
        # меафтод, ҳам ба ``unread-count`` — яъне зангӯла рақами дурӯғ нишон
        # медод ва корбар паёмеро мехонд, ки худаш дидан НАХОСТ.
        return super().get_queryset().filter(recipient=self.request.user, hidden_in_app=False)

    @extend_schema(
        tags=[NOTIFICATIONS_TAG],
        summary="Огоҳиномаҳои корбар",
        responses={200: NotificationSerializer(many=True)},
    )
    def list(self, request, *args, **kwargs):
        """``?status=``/``?type=``/``?ordering=`` — ниг. ``filters.py``.

        Параметрҳо ҚАСДАН бо ``OpenApiParameter``-и дастӣ эълон НАМЕШАВАНД:
        ``DjangoFilterBackend`` онҳоро аз худи ``NotificationFilterSet``
        мебарорад ва ``status``/``ordering``-ро ҳамчун **enum** менависад.
        Эълони дастӣ ҳамон сатрҳоро ба ``type: string``-и оддӣ табдил медод —
        яъне схема қимати иҷозатдодашударо гум мекард ва мизоҷи аз схема
        сохташуда ҳамон хатои имлоро, ки ин мавҷ мебандад, дар вақти компиляция
        намедид.
        """
        return super().list(request, *args, **kwargs)

    @extend_schema(
        tags=[NOTIFICATIONS_TAG],
        summary="Хондашуда кардани як огоҳинома",
        request=None,
        responses={200: NotificationSerializer},
    )
    @action(detail=True, methods=["post"])
    def read(self, request, pk=None):
        notification = self.get_object()
        services.mark_read(notification)
        return Response(NotificationSerializer(notification).data)

    @extend_schema(
        tags=[NOTIFICATIONS_TAG],
        summary="Шумораи огоҳиномаҳои хонданашуда",
        responses={200: NotificationUnreadCountSerializer},
    )
    @action(detail=False, methods=["get"], url_path="unread-count")
    def unread_count(self, request):
        """ЯК ``COUNT`` — бе пагинатсия ва бе кашидани сатрҳо.

        Қасдан ``get_queryset()``, на ``filter_queryset(...)``: зангӯла ҳамеша
        ҳамаи нохондаҳоро мешуморад ва набояд аз ``?type=``-и тасодуфан дар
        URL мондаи саҳифа вобаста бошад.
        """
        count = self.get_queryset().filter(status=Notification.Status.UNREAD).count()
        return Response(NotificationUnreadCountSerializer({"count": count}).data)

    @extend_schema(
        tags=[NOTIFICATIONS_TAG],
        summary="Хондашуда кардани ҳамаи огоҳиномаҳо",
        request=None,
        responses={200: NotificationReadAllSerializer},
    )
    @action(detail=False, methods=["post"], url_path="read-all")
    def read_all(self, request):
        """ЯК ``UPDATE`` барои ҳамаи нохондаҳои ҲАМИН корбар.

        *** СЕ ХОСИЯТИ ҲАТМӢ ***

        1. **Як пурсиш, на ҳалқа.** ``.update()`` дар сатҳи SQL кор мекунад:
           корбари 5 000 огоҳиномаи нохонда дошта ҳамон як пурсишро медиҳад.
           Ҳалқаи ``mark_read`` дар ин ҷо 5 000 ``UPDATE`` мешуд.
        2. **Танҳо огоҳиномаи ХУДИ корбар.** ``get_queryset()`` ду филтрро
           якҷоя дорад — ``for_company(request.company)`` ва
           ``recipient=request.user``. Ҳеҷ яке аз онҳо ин ҷо такрор навишта
           намешавад: нусхаи дуюми филтри бехатарӣ маҳз ҳамон ҷоест, ки рӯзе
           аз аслаш дур мешавад.
        3. **Идемпотент.** ``filter(status=UNREAD)`` даъвати дуюмро ба ``0``
           сатр мерасонад — бе хато ва бе ивази ``read_at``-и қаблӣ.

        ``updated_at`` ошкоро гузошта мешавад: ``.update()`` ``save()``-ро
        даъват намекунад ва бе ин сатр мӯҳри вақти тағйир кӯҳна мемонд.
        """
        now = timezone.now()
        updated = (
            self.get_queryset()
            .filter(status=Notification.Status.UNREAD)
            .update(status=Notification.Status.READ, read_at=now, updated_at=now)
        )
        return Response(NotificationReadAllSerializer({"updated": updated}).data)


class NotificationChannelListView(APIView):
    """``GET /api/v1/notifications/channels/`` — каталоги каналҳои таҳвил.

    *** ЧАРО ИН ENDPOINT ЛОЗИМ АСТ ***

    ``channels.py`` (§W0-B) реестри ЗИНДА сохт, ки ``is_available``/``is_demo``-ро
    аз танзимоти ҶОРӢ ҳисоб мекунад, вале он ба ҳеҷ view васл нашуда буд.
    Натиҷа: UI аз куҷо мефаҳмид, ки SMS дар ин насб намоишӣ аст? Аз ҳеҷ ҷо —
    вай чекбокси ваъдадиҳандаро нишон медод, корбар онро мезад ва муштарӣ ҳеҷ
    гоҳ SMS намегирифт. Маҳз ҳамон дурӯғи ҳуҷҷатӣ, ки худи реестр манъ мекунад.

    *** ЧАРО ``APIView``-и ҷудо, на ``@action`` дар ``NotificationViewSet`` ***

    Каталог ба НАСБ тааллуқ дорад, на ба корбар ва на ба ширкат: ҳамон се сатр
    барои ҳама якхелаанд. ``@action`` онро ба viewset-и бо ``for_company`` ва
    ``recipient=user`` басташуда мебаст ва хонандаро водор мекард фикр кунад,
    ки каталог ба tenant вобаста аст. Ҳамон қарори
    ``integrations.ProviderCatalogView``.

    Auth ҳамоно ҳатмист (``notification.view``): рӯйхати имкониятҳои маҳсулот
    ба меҳмон ҳеҷ фоида надорад.

    Throttle-и ҶУДО надорад ва ин қарзи ОШКОР аст: scope-и нав калиди нав дар
    ``DEFAULT_THROTTLE_RATES`` (``config/settings/**``) талаб мекунад ва он
    файл дар ин мавҷ ба агенти дигар тааллуқ дорад — ниг. ҳамон эзоҳ дар
    ``MarketingUnsubscribeView``. Ҷавоб ҳеҷ пурсиши база надорад, бинобар ин
    хароҷоти он ба throttle-и умумии дархост баробар аст.
    """

    permission_classes = [HasPermission]
    required_permission = VIEW_PERMISSION

    @extend_schema(
        tags=[NOTIFICATIONS_TAG],
        summary="Каталоги каналҳои таҳвил",
        responses={200: NotificationChannelSerializer(many=True)},
    )
    def get(self, request):
        return Response(NotificationChannelSerializer(channel_catalog_payload(), many=True).data)


class WsTicketView(APIView):
    """Ticket-и якдафъаинаи WebSocket медиҳад (ниг. ``ws_tickets.py``).

    Чаро permission махсус лозим нест: WS-ро ҳар узви фаъоли ширкат кушода
    метавонад — айнан ҳамон шарте, ки ``HasActiveCompany`` месанҷад. Ticket
    ҳамон scope-ро мегирад, ки худи дархост дошт (user + company) — бо он
    ба ширкати дигар пайваст шудан номумкин аст.
    """

    permission_classes = [HasActiveCompany]

    @extend_schema(tags=["notifications"], request=None, responses=WsTicketSerializer)
    def post(self, request):
        ticket, expires_in = issue_ticket(str(request.user.id), str(request.company.id))
        # ЭҲТИЁТ: ticket ҳеҷ гоҳ log нашавад — танҳо дар ҷавоб бармегардад.
        return Response({"ticket": ticket, "expires_in": expires_in})


class NotificationPreferenceView(APIView):
    permission_classes = [HasPermission]
    required_permissions = {"GET": "notification.view", "PATCH": "notification.manage_preferences"}

    def get_required_permission(self, request):
        # HEAD must enforce the same permission as GET (DRF routes HEAD->get).
        method = "GET" if request.method == "HEAD" else request.method
        return self.required_permissions.get(method)

    @extend_schema(tags=["notifications"], responses=NotificationPreferenceSerializer(many=True))
    def get(self, request):
        prefs = NotificationPreference.objects.filter(user=request.user, company=request.company)
        return Response({"results": NotificationPreferenceSerializer(prefs, many=True).data})

    @extend_schema(
        tags=["notifications"],
        request=PreferenceUpsertSerializer,
        responses=NotificationPreferenceSerializer,
    )
    def patch(self, request):
        data = PreferenceUpsertSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        values = data.validated_data
        defaults = {
            "in_app_enabled": values["in_app_enabled"],
            "email_enabled": values["email_enabled"],
            "sms_enabled": values["sms_enabled"],
        }
        # Соатҳои хомӯшӣ танҳо ҳангоми ОШКОРО фиристодан навишта мешаванд.
        # Бе ин шарт ҳар PATCH-и оддии «email-ро хомӯш кун» тирезаи қаблан
        # гузошташударо хомӯшона пок мекард — мизоҷони кӯҳна ин ду майдонро
        # умуман намефиристанд.
        for field in ("quiet_hours_start", "quiet_hours_end"):
            if field in values:
                defaults[field] = values[field]
        pref, _ = NotificationPreference.objects.update_or_create(
            user=request.user,
            company=request.company,
            event_type=values["event_type"],
            defaults=defaults,
        )
        return Response(NotificationPreferenceSerializer(pref).data)


class MarketingUnsubscribeView(APIView):
    """Бекоркунии обунаи маркетингӣ бо токен — сарҳади ОММАВӢ (бе auth).

    *** ЧАРО БЕ АУТЕНТИФИКАТСИЯ ***

    Истиноди «бекор кардани обуна» дар паёме меояд, ки ба одаме мерасад, ки
    метавонад ҳеҷ ҳисоби корбар надошта бошад — контакти CRM, гиранда аз
    рӯйхати воридотӣ, муштарии ҳанӯз фаъолнашуда. Талаби вуруд ин истинодро
    барои аксарият кор нашаванда мекард ва маҳз он ҳолатест, ки қонун онро
    «роҳи осон ва бемонеаи даст кашидан» меномад. Ҷои auth-ро токени
    32-байтаи тасодуфӣ мегирад.

    *** ЧАРО ``GET`` ВА ``POST`` ҶУДОЯНД ***

    ``GET`` танҳо ТАСДИҚ мекунад (токен эътибор дорад? аллакай бекор шуда?) ва
    ҳеҷ чизро тағйир намедиҳад. Амали воқеӣ ``POST`` аст. Ин ҷудоӣ ҳатмист:
    сканери зиддивируси почта ва пешбор кардани истинод дар мизоҷи почта ҳар
    ``GET``-ро худ ба худ мекушоянд — агар ``GET`` бекор мекард, обунаи одам
    бе хости ӯ қатъ мешуд.

    *** THROTTLE ***

    Scope-и ``public_inquiry`` истифода мешавад — ягона scope-и НАВИШТАНи
    сарҳади бе auth, ки дар ``DEFAULT_THROTTLE_RATES`` аллакай rate дорад.
    Scope-и ҷудогонаи ``notifications_unsubscribe`` дурусттар мебуд, вале он
    калиди нав дар ``config/settings/**`` талаб мекунад ва он файл дар ин
    мавҷ ба агенти дигар тааллуқ дорад; бе калид ``check_throttle_scopes``
    (system check) deploy-ро мешикаст. Ин қарзи ошкор аст.
    """

    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes = [PublicScopedRateThrottle]
    throttle_scope = ThrottleScope.PUBLIC_INQUIRY

    @extend_schema(
        tags=["notifications"],
        parameters=[
            OpenApiParameter(
                name="token",
                type=str,
                location=OpenApiParameter.QUERY,
                required=True,
                description="Токени бекоркунӣ аз истиноди паём.",
            )
        ],
        responses=UnsubscribeStatusSerializer,
    )
    def get(self, request):
        """Тасдиқи токен — ҳеҷ чизро тағйир намедиҳад."""
        status = services_consent.confirm_unsubscribe_token(request.query_params.get("token", ""))
        return Response(UnsubscribeStatusSerializer(status).data)

    @extend_schema(
        tags=["notifications"],
        request=UnsubscribeRequestSerializer,
        responses=UnsubscribeStatusSerializer,
    )
    def post(self, request):
        """Бекоркунии воқеӣ — идемпотент, такрор бехатар аст."""
        data = UnsubscribeRequestSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        services_consent.unsubscribe(token=data.validated_data["token"])
        return Response(UnsubscribeStatusSerializer({"valid": True, "unsubscribed": True}).data)
