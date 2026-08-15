"""Сарҳади HTTP-и фиристодани ОММАВӢ (Phase 16).

*** МАСЪАЛАЕ, КИ ИН ФАЙЛ ҲАЛ МЕКУНАД ***

``services_bulk`` пурра навишта шуда буд — пешнамоиши ҳатмӣ, ду ҳадди fan-out,
дарвозаи розигии дукарата, идемпотентии сатҳи база ва аудиторияи харидорони
портал. Вале ба ҳеҷ view, ҳеҷ URL ва ҳеҷ вазифаи Celery васл нашуда буд:
``customer_recipients`` танҳо аз ТЕСТ даъват мешуд. Яъне тамоми ин ҳимоя дар
маҳсулот вуҷуд надошт ва «эълон ба харидорони лоиҳа» ҳамон роҳи КӮҲНА мемонд —
содироти дастӣ ба CSV ва фиристодан аз клиенти почта, ки дар он на розигӣ
санҷида мешавад, на ҳад, на такрор.

Ҳимояи навишташуда, вале васл нашуда, аз набудани ҳимоя БАДТАР аст: код
ҳисоботро сабз нишон медиҳад ва ҳеҷ кас намепурсад, ки чаро маркетолог то
ҳол CSV содир мекунад.

*** ЧАРО ДУ САРҲАДИ ҶУДО, НА ЯК ***

``/plan/`` ҳеҷ сатр наменависад ва ҳеҷ паём намефиристад — вай танҳо рақам
медиҳад. ``/execute/`` танҳо ``plan_id`` қабул мекунад ва рӯйхати гирандаро
УМУМАН намепурсад. Ин ду хосият якҷоя маънои онро доранд, ки фиристодан бе
пешнамоиш имконнопазир аст — на «UX-и хуб», балки маҳз ҳамон таваққуф, ки
хатои як кликро мегирад (ниг. docstring-и ``services_bulk``).

Як endpoint бо байрақи ``dry_run=true`` ҳамон таваққуфро ба ПАРАМЕТР табдил
медод — ва параметри пешфарзаш фаромӯшшуда рӯзе ба ``false`` мерасид.

*** ЧАРО ИЗОЛЯТСИЯИ TENANT ИН ҶО 404 МЕДИҲАД ***

``customer_recipients`` барои лоиҳаи ширкати бегона рӯйхати ХОЛӢ медиҳад ва ин
дар қабати СЕРВИС дуруст аст (ҳимояи дуюм, ки ҳеҷ сатри бегонаро намегузаронад).
Вале дар қабати API ҳамон рӯйхати холӣ ҷавоби ХАТО буд: «лоиҳа аз они шумо
нест» аз «дар лоиҳа харидор нест» ҳеҷ фарқ намекард. Маркетолог рақами ``0``-ро
мебинад, филтрро иваз мекунад, боз ``0`` мегирад — ва ҳеҷ гоҳ намефаҳмад, ки
идентификаторро аз ҳуҷҷати ширкати дигар нусхабардорӣ кардааст.

Аз ин рӯ view доираро худаш ҳал мекунад — ``objects.for_company(request.company)``
— ва набудани сатр ``404`` медиҳад. ``404`` (на ``403``) қасдан аст: он оракули
мавҷудият намесозад, ҳамон қарордоди тамоми портал.

*** ЧАРО SCOPE-и ``@idempotent`` АЗ ``IDEMPOTENCY_SCOPE``-и СЕРВИС ФАРҚ МЕКУНАД ***

``services_bulk._claim`` сабти идемпотентиро бо ``scope="message_bulk_execute"``
ва ``key=plan_id`` месозад. Агар декоратори view ҲАМОН scope-ро мегирифт,
мизоҷе, ки ``Idempotency-Key: <plan_id>`` мефиристад (кори тамоман табиӣ),
калиди якхеларо дар ҳамон scope банд мекард — ва даъвати худи ``_claim``
ба ``IntegrityError`` мерасид, сабти ``in_progress``-и худро медид ва
``409 idempotency_in_progress`` бармегардонд. Партия ҳеҷ гоҳ намерафт.
Ду scope-и ҷудо ин бархӯрдро номумкин мекунанд.
"""

from __future__ import annotations

from typing import Any, Final

from django.apps import apps
from django.conf import settings
from drf_spectacular.utils import extend_schema
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.permissions_drf import HasPermission

from . import services_bulk
from .serializers import (
    MessageBulkExecuteRequestSerializer,
    MessageBulkPlanRequestSerializer,
    MessageBulkPlanSerializer,
    MessageBulkResultSerializer,
)

MESSAGES_TAG = "notifications"

#: Ҳамон коди Phase 2 — ``apps/permissions/constants.py``. Сатҳи он ``high``
#: аст ва он ба нақши ``manager``/``owner`` дода мешавад; коди НАВ сохта
#: намешавад, вагарна харитаи иҷозат ду ҷои ҳақиқат мегирифт.
BULK_PERMISSION: Final = "message.send_bulk"

#: Доираи ``@idempotent``-и HTTP — ҚАСДАН аз ``services_bulk.IDEMPOTENCY_SCOPE``
#: фарқ мекунад, ниг. docstring-и модул.
API_IDEMPOTENCY_SCOPE: Final = "message_bulk_execute_api"

#: Майдони доира → модел. ``apps.get_model`` истифода мешавад, на ``import``:
#: ``apps.notifications`` қабати ИРТИБОТ аст ва набояд дар вақти бор шудан ба
#: ``projects``/``properties`` вобаста бошад (ҳамон қоидаи ``templates.py``
#: дар бораи вобастагӣ ба биллинг).
_SCOPE_MODELS: Final[dict[str, tuple[str, str]]] = {
    "project": ("projects", "Project"),
    "building": ("properties", "Building"),
    "unit": ("properties", "Unit"),
}


def _resolve_scope(company: Any, data: dict[str, Any]) -> dict[str, Any]:
    """Идентификатори хом → объекти ҲАМИН ширкат; бегона → ``404``.

    ``objects`` (на ``all_objects``) қасдан аст: лоиҳаи нарм-нестшуда дигар
    доираи фиристодан нест ва он низ ``404`` мегирад.
    """
    resolved: dict[str, Any] = {}
    for field, (app_label, model_name) in _SCOPE_MODELS.items():
        raw = data.get(field)
        if raw is None:
            continue
        model = apps.get_model(app_label, model_name)
        row = model.objects.for_company(company).filter(pk=raw).first()
        if row is None:
            raise err.NotFound(
                "Доираи эълон ёфт нашуд.",
                details={"field": field, "id": str(raw)},
            )
        resolved[field] = row
    return resolved


def _plan_payload(plan: services_bulk.BulkPlan) -> dict[str, Any]:
    """``BulkPlan`` → бадани ҷавоб. ``targets`` (PII) БЕРУН мемонад."""
    payload = plan.as_payload()
    payload.pop("targets", None)
    payload["will_send"] = plan.will_send
    payload["expires_in"] = int(
        getattr(settings, "BULK_PLAN_TTL_SECONDS", services_bulk.DEFAULT_PLAN_TTL_SECONDS)
    )
    return payload


class MessageBulkPlanView(APIView):
    """``POST /api/v1/messages/bulk/plan/`` — пешнамоиши ҲАТМӢ.

    Ҷавоб рақамҳои ВОҚЕИРО медиҳад: чанд нафар мегиранд, чанд нафар аз рӯи
    розигӣ рад шуданд, чанд нафар аз рӯи танзимот, чанд нафар то охири соатҳои
    хомӯшӣ мемонанд. Ҳеҷ сатр навишта намешавад.

    ``@idempotent`` ин ҷо НЕСТ ва ин қасдан: план ҳеҷ чизро тағйир намедиҳад,
    такрори он бехатар аст ва ҳар даъват маҳз бояд рӯйхати НАВРО бихонад —
    байни ду пешнамоиш харидори нав метавонад пайдо шавад.
    """

    permission_classes = [HasPermission]
    required_permission = BULK_PERMISSION

    @extend_schema(
        tags=[MESSAGES_TAG],
        summary="Пешнамоиши эълони оммавӣ ба харидорон",
        request=MessageBulkPlanRequestSerializer,
        responses={200: MessageBulkPlanSerializer},
    )
    def post(self, request):
        payload = MessageBulkPlanRequestSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        scope = _resolve_scope(request.company, data)
        plan = services_bulk.plan_announcement(
            company=request.company,
            template=data["template_code"],
            roles=data.get("roles"),
            link_statuses=data.get("link_statuses"),
            actor=request.user,
            **scope,
        )
        return Response(MessageBulkPlanSerializer(_plan_payload(plan)).data)


class MessageBulkExecuteView(APIView):
    """``POST /api/v1/messages/bulk/execute/`` — фиристодани ВОҚЕӢ.

    *** ЧАРО ``Idempotency-Key`` ҲАТМИСТ (``required=True``) ***

    Ин аз ҳама амали бебозгаштаи система аст: паёми фиристодашуда пас гирифта
    намешавад. Дукарата пахши тугма, retry-и мизоҷ ва reload-и саҳифа ҳама
    воқеӣ мебошанд. ``services_bulk._claim`` такрорро дар БАЗА аллакай
    мебандад, вале он ҳимоя пас аз расидан ба сервис кор мекунад — калиди
    ҳатмии HTTP ҳамон ҷавоби АЙНАН ҳамонро бармегардонад ва мизоҷ ҳеҷ гоҳ ду
    натиҷаи гуногун намебинад. Сарҳад НАВ аст, бинобар ин ҳеҷ мизоҷи кӯҳна
    намешиканад — ҳамон қарори ``saas_signup``.

    *** ЧАРО ЭГАДОРИИ ПЛАН АЗ НАВ САНҶИДА МЕШАВАД ***

    ``plan_id`` ``uuid4`` аст ва план дар кэши МУШТАРАК зиндагӣ мекунад.
    ``execute_bulk`` ширкатро аз ХУДИ план мегирад — яъне бе ин санҷиш
    корманди ширкати A, ки ба ``plan_id``-и ширкати B расидааст, партияи
    бегонаро ба кор меандохт (ва аудит онро ба ширкати B менавишт).
    Идентификатори тасодуфӣ ҳимоя нест — сарҳад бояд бипурсад.
    """

    permission_classes = [HasPermission]
    required_permission = BULK_PERMISSION

    @extend_schema(
        tags=[MESSAGES_TAG],
        summary="Иҷрои плани эълони оммавӣ",
        request=MessageBulkExecuteRequestSerializer,
        responses={200: MessageBulkResultSerializer},
    )
    @idempotent(API_IDEMPOTENCY_SCOPE)
    def post(self, request):
        payload = MessageBulkExecuteRequestSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        plan_id = payload.validated_data["plan_id"]

        plan = services_bulk.load_plan(plan_id)
        if plan is None or str(plan.company_id) != str(request.company.id):
            # Ҳамон ``404`` барои «нест» ва барои «аз они шумо нест» — сарҳад
            # набояд ба оракули «чунин план вуҷуд дорад» табдил ёбад.
            raise err.MessageNotFound(
                "Плани фиристодан ёфт нашуд ё мӯҳлаташ гузашт.",
                details={"plan_id": str(plan_id)},
            )

        result = services_bulk.execute_bulk(plan_id=plan_id, actor=request.user)
        body = dict(result.as_payload())
        # ``as_payload`` онро надорад — вай маҳз ҳамон луғатест, ки ба
        # ``IdempotencyRecord.response_body``-и сервис менишинад ва набояд
        # байрақи «ин ҷавоб такрор аст»-ро дар худ нигоҳ дорад.
        body["already_executed"] = result.already_executed
        return Response(MessageBulkResultSerializer(body).data)


__all__ = [
    "API_IDEMPOTENCY_SCOPE",
    "BULK_PERMISSION",
    "MESSAGES_TAG",
    "MessageBulkExecuteView",
    "MessageBulkPlanView",
]
