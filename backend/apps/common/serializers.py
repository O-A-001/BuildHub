"""Reusable serializer fields."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any, cast

from rest_framework import serializers

if TYPE_CHECKING:  # pragma: no cover - танҳо барои типҳо
    from apps.accounts.models import User


def user_display_name(user: User | None) -> str:
    """Номи намоишии корбар: «Ном Насаб», вагарна ``email``, вагарна сатри холӣ.

    Таъриф ЯГОНА нигоҳ дошта мешавад ва маҳз дар ``apps.common`` зиндагӣ
    мекунад, зеро ҳам CRM ва ҳам ``reservations`` ба он ниёз доранд: маҳз ҳамин
    мантиқ ``display_name``-и ``AgentRefSerializer``-ро месозад
    (``analytics_crm.agents``). Бе ин ҷои ягона як одам дар ҷадвали lead
    «Ali Karimov», дар ҷадвали фаъолият сатри ХОЛӢ ва дар ҳисоботи agent
    «ali@example.com» менамуд — яъне корбари ҳанӯз профилпуркарданашуда дар
    нисфи экранҳо умуман ноаён мешуд.
    """
    if user is None:
        return ""
    full = f"{user.first_name} {user.last_name}".strip()
    return full or (user.email or "")


class UserNameField(serializers.CharField):
    """Майдони read-only-и номи корбар барои FK-и nullable.

    ``CharField(source="assigned_to.full_name")`` ду камбудӣ дорад: он
    fallback-и ``email`` надорад (корбари бе ном сатри холӣ медиҳад) ва барои
    FK-и ``NULL`` ба ``default`` такя мекунад. Ин ҷо табдил дар
    ``get_attribute`` иҷро мешавад — ``source`` ба ХУДИ FK ишора мекунад,
    бинобар ин ``None`` то ба қабати намоиш расидан ба сатри холӣ мубаддал
    мегардад.

    Худи корбар аз объекти аллакай ``select_related``-шуда гирифта мешавад,
    бинобар ин майдон ЯГОН query-и иловагӣ намеорад.
    """

    def __init__(self, **kwargs: Any) -> None:
        kwargs.setdefault("read_only", True)
        kwargs.setdefault("default", "")
        super().__init__(**kwargs)

    def get_attribute(self, instance: Any) -> str:
        # ``cast`` лозим аст, зеро stub-и ``CharField`` ваъда медиҳад, ки
        # атрибут сатр аст; ин ҷо бошад ``source`` ба худи FK ишора мекунад ва
        # объекти ``User`` (ё ``None``) меояд.
        user = cast("User | None", super().get_attribute(instance))
        return user_display_name(user)


# Таърифи ЯГОНА. Пеш аз ин чор нусхаи АЙНАН якхела дар
# ``crm.serializers_activities``, ``crm.serializers_showings``,
# ``crm.serializers_interests`` ва ``reservations.serializers`` мавҷуд буданд;
# drf-spectacular онҳоро ҳамчун чор компоненти ҳамноми ``AllowedActionItem``
# мебинад ва огоҳии «components with identical names» медиҳад. Азбаски шакли
# ҳар чор нусха айнан мутобиқ буд, муттаҳидкунӣ схемаро ТАҒЙИР НАМЕДИҲАД:
# ҳамон як компонент бо ҳамон ном ва ҳамон майдонҳо боқӣ мемонад.
class AllowedActionItemSerializer(serializers.Serializer):
    """Як амали иҷозатдодашуда бо талаботи он."""

    action = serializers.CharField()
    requires_reason = serializers.BooleanField()
    required_permission = serializers.CharField()


class ProjectScopedPrimaryKeyRelatedField(serializers.PrimaryKeyRelatedField):
    """FK-и ба доираи ЛОИҲАИ корбар маҳдудшуда, на танҳо ба ширкат.

    *** ХАТОИ ВОҚЕӢ, КИ ИН СИНФ МЕБАНДАД ***

    ``TenantPrimaryKeyRelatedField`` танҳо ``for_company`` мезанад. Барои
    корбари ба ЯК лоиҳа маҳдуд ин маънои онро дошт, ки ӯ волиди лоиҳаи
    БЕГОНАРО ҳамчун FK нишон дода метавонад — гарчанде ҳамон волидро дида
    наметавонад.

    Дар аудити мустақил чунин чен шуд::

        GET  /finance/budgets/<буҷети лоиҳаи бегона>/       -> 404
        POST /finance/budget-lines/ {"budget": <ҳамон буҷет>, "amount": …} -> 201
        POST /finance/invoice-lines/ {"invoice": <ҳисобномаи бегона>, …}   -> 201
        # ҳисобномаи лоиҳаи бегона аз 99.00 ба 100.00 расид

    Яъне хондан баста буд ва НАВИШТАН кушода — ва натиҷаи навишт ба ҳисоби
    молиявии лоиҳаи дигар меафтод.

    *** ЧАРО 400, НА 404 ***

    ID-и берун аз доира дар queryset НЕСТ, пас DRF онро ҳамчун ``invalid``
    рад мекунад. Ин ҳамон рафторест, ки ``TenantPrimaryKeyRelatedField``
    барои tenant дорад: мавҷудияти сатр фош намешавад, зеро ҷавоб бо ID-и
    тамоман набуда ЯКХЕЛА аст.

    ``project_field`` роҳи лоиҳа дар ҳамон модел аст (``project_id``,
    ``building__project_id``, ``budget__project_id`` ва ғ.).
    ``nullable=True`` барои моделҳое, ки лоиҳаи ихтиёрӣ доранд: сатри бе
    лоиҳа умумиширкатист ва барои ҳама дастрас мемонад.
    """

    def __init__(
        self, model, *, project_field: str = "project_id", nullable: bool = False, **kwargs
    ):
        self._model = model
        self._project_field = project_field
        self._nullable = nullable
        kwargs.setdefault("queryset", model._default_manager.none())
        super().__init__(**kwargs)

    def get_queryset(self):
        from django.db.models import Q

        from apps.permissions.services import authz

        request = self.context.get("request")
        company = getattr(request, "company", None) if request else None
        manager = self._model.objects
        queryset = (
            manager.for_company(company)
            if company is not None and hasattr(manager, "for_company")
            else manager.all()
        )

        membership = getattr(request, "membership", None) if request else None
        scope = authz.project_scope_ids(membership)
        if scope is None:
            return queryset

        condition = authz.project_scope_q(scope, self._project_field)
        if self._nullable:
            # Роҳи `__isnull` аз худи майдон сохта мешавад: `warehouse__project_id`
            # -> `warehouse__project__isnull`. Ҳамон намунаи
            # `ProjectScopedViewSetMixin`.
            base = (
                self._project_field[:-3]
                if self._project_field.endswith("_id")
                else self._project_field
            )
            condition = condition | Q(**{f"{base}__isnull": True})
        return queryset.filter(condition)


class TenantPrimaryKeyRelatedField(serializers.PrimaryKeyRelatedField):
    """A PK related field scoped to ``request.company``.

    A foreign key id belonging to another tenant simply isn't in the queryset,
    so it fails validation (400) instead of leaking existence — no cross-tenant
    reference can be created.
    """

    def __init__(self, model, **kwargs):
        self._model = model
        kwargs.setdefault("queryset", model._default_manager.none())
        super().__init__(**kwargs)

    def get_queryset(self):
        request = self.context.get("request")
        company = getattr(request, "company", None) if request else None
        manager = self._model.objects
        if company is not None and hasattr(manager, "for_company"):
            return manager.for_company(company)
        return manager.all()
