"""Сериализаторҳои таъиноти нақши лоиҳа (`ConstructionRoleAssignment`).

*** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***

``ConstructionRoleAssignment`` манбаи ЯГОНАИ ҳақиқати доираи лоиҳа аст —
``apps/permissions/services/authz.py::assigned_project_ids`` маҳз ҳамин
ҷадвалро мехонад ва ҳашт домен аз он доира мегиранд. Вале то ин ҷо ҳеҷ
serializer, view ё роҳ вуҷуд надошт: сатрро танҳо ``manage.py shell`` ё
``seed_executive`` сохта метавонист.

Оқибати ченшуда: дар насби воқеӣ мудири лоиҳа, муҳандис ва усто маҳсулоти
ХОЛӢ мебинанд (``project_scope_ids`` барои онҳо ``()`` медиҳад) ва ҳеҷ кас —
ҳатто соҳиб — инро тавассути худи маҳсулот ислоҳ карда наметавонад. Ин ҷо
нимаи ДУЮМи ҳамон feature аст, на feature-и нав.
"""

from __future__ import annotations

from typing import Any, cast

from rest_framework import serializers

from apps.accounts.models import User
from apps.common.serializers import ProjectScopedPrimaryKeyRelatedField, user_display_name
from apps.projects.models import Project

from .models import ConstructionLocation, ConstructionRoleAssignment


class ConstructionRoleAssignmentSerializer(serializers.ModelSerializer):
    """Шакли ХОНИШ. Ном ҳамроҳ меравад, то UI барои ҳар сатр як дархости
    иловагии ``/accounts/users/<id>/`` назанад."""

    user_name = serializers.SerializerMethodField()
    user_email = serializers.CharField(source="user.email", read_only=True, default="")
    project_name = serializers.CharField(source="project.name", read_only=True, default="")
    project_code = serializers.CharField(source="project.code", read_only=True, default="")

    class Meta:
        model = ConstructionRoleAssignment
        fields = [
            "id",
            "project",
            "project_name",
            "project_code",
            "user",
            "user_name",
            "user_email",
            "role",
            "location",
            "is_primary",
            "assigned_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields

    def get_user_name(self, obj: ConstructionRoleAssignment) -> str:
        return user_display_name(getattr(obj, "user", None))


class ConstructionRoleAssignmentCreateSerializer(serializers.Serializer):
    """Шакли НАВИШТ.

    *** СЕ ДАРВОЗАИ ҶУДО ДАР СЕ МАЙДОН ***

    ``project`` — ``ProjectScopedPrimaryKeyRelatedField``: касе, ки худаш ба
    ду лоиҳа маҳдуд аст, ба лоиҳаи СЕЮМ таъинот сохта наметавонад. Бе ин
    майдон дарвозаи ``ProjectScopedViewSetMixin`` ҳеҷ кор намекард — он
    танҳо ``get_queryset`` (хониш)-ро танг мекунад ва ба ``create`` умуман
    намерасад. Ин ҳамон синфи «хондан баста, навиштан кушода», ки
    ``tests/test_project_scope_write_contract.py`` мебандад.

    ``user`` — queryset дар ``__init__`` ба узвиёни ФАЪОЛИ ҳамин ширкат
    маҳдуд мешавад. Бе ин корбари ширкати БЕГОНА ба лоиҳаи мо таъин мешуд ва
    дарҳол доираи лоиҳавӣ мегирифт — яъне ҷудокунии tenant аз паси дар
    вайрон мешуд. ID-и берун аз рӯйхат ``400`` мегирад, на ``404``: ҷавоб
    мавҷудияти корбари tenant-и дигарро тасдиқ намекунад.

    ``location`` — ихтиёрӣ ва низ ба доира маҳдуд (прораби блоки A).
    """

    project = ProjectScopedPrimaryKeyRelatedField(Project, project_field="id")
    user = serializers.PrimaryKeyRelatedField(queryset=User.objects.none())
    role = serializers.ChoiceField(choices=ConstructionRoleAssignment.Role.choices)
    location = ProjectScopedPrimaryKeyRelatedField(
        ConstructionLocation, project_field="project_id", required=False, allow_null=True
    )
    is_primary = serializers.BooleanField(required=False, default=False)

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        company = getattr(request, "company", None) if request else None
        # `self.fields[...]` навъи умумии `Field` дорад; `queryset` танҳо дар
        # `PrimaryKeyRelatedField` ҳаст, ва маҳз ҳамин ҷо эълон шудааст.
        user_field = cast(serializers.PrimaryKeyRelatedField, self.fields["user"])
        user_field.queryset = User.objects.filter(
            memberships__company=company,
            memberships__status="active",
            memberships__deleted_at__isnull=True,
        ).distinct()

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        location = attrs.get("location")
        # Ҷойгиршавии лоиҳаи ДИГАР сатреро месохт, ки худаш ба худаш зид аст:
        # `project` як лоиҳа, `location.project` лоиҳаи дигар. Доираи майдон
        # инро намебинад — ҳарду метавонанд дар доираи ҳамон корбар бошанд.
        if location is not None and location.project_id != attrs["project"].pk:
            raise serializers.ValidationError(
                {"location": "Ҷойгиршавӣ бояд ба ҳамон лоиҳа тааллуқ дошта бошад."}
            )
        return attrs


class ConstructionRoleAssignmentUpdateSerializer(serializers.Serializer):
    """``PATCH`` — танҳо худи нақш.

    ``project`` ва ``user`` ҚАСДАН тағйирнашавандаанд: иваз кардани онҳо
    ҳамон сатрро ба таъиноти тамоман ДИГАР табдил медод, вале ``id`` ҳамон
    мемонд — журнали аудит «нақш иваз шуд» менавишт, дар ҳоле ки воқеан
    корбари дигар ба лоиҳаи дигар дастрасӣ мегирифт. Барои ин ``DELETE`` +
    ``POST`` ҳаст ва ҳарду сатри аудити худро доранд.
    """

    role = serializers.ChoiceField(choices=ConstructionRoleAssignment.Role.choices)
    is_primary = serializers.BooleanField(required=False)
