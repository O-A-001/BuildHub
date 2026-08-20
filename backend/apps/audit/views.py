from __future__ import annotations

from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema
from rest_framework import filters
from rest_framework.generics import ListAPIView

from apps.audit import services as audit
from apps.common.permissions_drf import HasPermission

from .filters import AuditEventFilter
from .models import AuditEvent
from .serializers import AuditEventSerializer

#: Параметрҳое, ки дар сабти ``audit.viewed`` нигоҳ дошта мешаванд.
#:
#: 【ЧАРО РӮЙХАТИ САФЕД, НА ``request.query_params`` ПУРРА】``metadata``-и
#: ``AuditEvent`` JSON-и бемаҳдуд аст ва мустақим аз мизоҷ пур кардани он
#: маънои онро дошт, ки ҳар кас метавонад ҳар қадар матни дилхоҳро ба ҷадвали
#: ТАҒЙИРНОПАЗИРи аудит ворид кунад — ҳам варам, ҳам ифлосшавии журнал. Рӯйхат
#: маҳз ҳамон калидҳоеро дорад, ки филтр воқеан мефаҳмад.
_LOGGED_QUERY_KEYS: tuple[str, ...] = (
    "action",
    "category",
    "entity_type",
    "severity",
    "actor",
    "occurred_after",
    "occurred_before",
)


class AuditEventListView(ListAPIView):
    """Read-only, company-scoped audit log. There is no create/update/delete."""

    serializer_class = AuditEventSerializer
    permission_classes = [HasPermission]
    required_permission = "audit.view"
    filter_backends = [DjangoFilterBackend, filters.OrderingFilter]
    filterset_class = AuditEventFilter
    ordering_fields = ["occurred_at"]
    ordering = ["-occurred_at"]

    def get_queryset(self):
        # Ҳангоми тавлиди схема drf-spectacular view-ро бе request-и воқеӣ
        # эҷод мекунад, бинобар ин ``request.company`` вуҷуд надорад. Дар ин
        # ҳолат queryset-и холии ҳамон модел бармегардонем — рафтори runtime
        # тағйир намеёбад, зеро парчам танҳо ҳангоми introspection гузошта
        # мешавад.
        if getattr(self, "swagger_fake_view", False):
            return AuditEvent.objects.none()
        # ``select_related("actor")``: ``AuditEventSerializer.actor_name`` ба
        # объекти корбар муроҷиат мекунад. Бе он ҳар САҲИФА як query-и иловагӣ
        # ба ҳар сатр медод (N+1 дар ҷадвале, ки 46 000+ сатр дорад).
        return AuditEvent.objects.filter(company=self.request.company).select_related("actor")

    @extend_schema(tags=["audit"])
    def get(self, request, *args, **kwargs):
        # Viewing the audit log is itself an audited action.
        #
        # Филтрҳо ба худи сабт дохил мешаванд: «кӣ журналро дид» бе «чиро ҷуст»
        # ба назорати мутобиқат кам чиз мегӯяд — маҳз пурсиши мақсаднок
        # (масалан ҳамаи амалҳои ЯК корбар) он чизест, ки бояд намоён бошад.
        # Қимат бурида мешавад: параметри дархост дарозии маҳдуд надорад ва бе
        # ин сатр ҳар кас метавонист як сатри мегабайтӣ ба сабти ТАҒЙИРНОПАЗИР
        # ҷойгир кунад. 200 аломат аз ҳар филтри воқеӣ (UUID, коди амал, ISO-и
        # сана) хеле зиёд аст.
        query = {
            key: value[:200]
            for key in _LOGGED_QUERY_KEYS
            if (value := request.query_params.get(key))
        }
        audit.record(
            "audit.viewed",
            company=request.company,
            actor=request.user,
            membership=request.membership,
            entity_type="audit",
            request=request,
            metadata={"filters": query} if query else None,
        )
        return super().get(request, *args, **kwargs)
