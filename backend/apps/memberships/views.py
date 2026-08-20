from __future__ import annotations

from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.mixins import TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.permissions.constants import OWNER_ROLE_CODE
from apps.permissions.services import assign_role, authz

from . import services
from .models import Membership
from .serializers import (
    AssignRolesSerializer,
    InvitationAcceptSerializer,
    InvitationCreateSerializer,
    InvitationSerializer,
    MembershipSerializer,
)


class MembershipViewSet(TenantScopedViewSetMixin, viewsets.ReadOnlyModelViewSet):
    serializer_class = MembershipSerializer
    queryset = Membership.objects.select_related("user", "branch").all()
    permission_classes = [HasPermission]
    #: 【ЧАРО ФИЛТР ЛОЗИМ ШУД】Ин сарҳад ҳеҷ `filterset_fields` надошт, ва
    #: `DjangoFilterBackend` параметри эълоннашударо ХОМӮШОНА мепартояд.
    #: Дар системаи зинда ин чунин менамуд:
    #:
    #:     GET /memberships/                      → count=30
    #:     GET /memberships/?status=suspended     → count=30   ❌
    #:     GET /memberships/?status=__nodurust__  → count=30   ❌
    #:
    #: Яъне мудир «боздошташуда»-ро мепурсид ва ҲАМАИ 30 аъзоро мегирифт —
    #: рӯйхате, ки маънои тамоман муқобилро мефаҳмонад. Сарҳадҳои ҳамсоя
    #: (`construction/tasks/`, `finance/invoices/`, `audit-events/`) барои
    #: қимати нодуруст 400 медиҳанд; танҳо ин ҷо хомӯшӣ буд.
    #:
    #: Ҷадвали аъзоён `status`-ро ҳамчун СУТУН нишон медиҳад, пас филтр кардан
    #: аз рӯи он интизории табиист. `branch` низ ҳамон ҷост.
    filterset_fields = ["status", "branch"]
    required_permissions = {
        "list": "membership.view",
        "retrieve": "membership.view",
        "suspend": "membership.suspend",
        # 【ЧАРО `activate` ҲАМОН иҷозати `suspend`-ро мехоҳад】
        # Пештар ин ҷо `membership.update` (хатари `medium`) буд, дар ҳоле ки
        # `suspend` ва `revoke` `high`-анд. Дар системаи зинда исбот шуд:
        #
        #     OWNER          POST /memberships/{id}/suspend/  → 200 suspended
        #     BRANCH_MANAGER POST /memberships/{id}/activate/ → 200 active
        #
        # Яъне қарори бехатарии соҳибро нақши поёнтар бекор мекард — ва ҳамин
        # ба `hr_manager` ва `project_manager` низ дастрас буд. Бекор кардани
        # як амал бояд ҳамон салоҳиятеро талаб кунад, ки худи амал талаб мекард;
        # вагарна дарвозаи `high` танҳо як монеаи тезгузар мешавад.
        "activate": "membership.suspend",
        "revoke": "membership.revoke",
        "roles": "role.assign",
        # Бардоштан ҳамон салоҳиятро мехоҳад, ки додан: касе, ки нақшро дода
        # наметавонад, набояд онро аз каси дигар гирад.
        "remove_roles": "role.assign",
    }

    @action(detail=True, methods=["post"])
    def suspend(self, request, pk=None):
        membership = self.get_object()
        services.suspend_membership(membership, by=request.user, request=request)
        return Response(MembershipSerializer(membership).data)

    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        membership = self.get_object()
        services.activate_membership(membership, by=request.user, request=request)
        return Response(MembershipSerializer(membership).data)

    @action(detail=True, methods=["post"])
    def revoke(self, request, pk=None):
        membership = self.get_object()
        services.revoke_membership(membership, by=request.user, request=request)
        return Response(MembershipSerializer(membership).data)

    @action(detail=True, methods=["post"])
    def roles(self, request, pk=None):
        membership = self.get_object()
        data = AssignRolesSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        from apps.permissions.models import Role

        assigned: list[str] = []
        refused: list[str] = []
        for code in data.validated_data["roles"]:
            role = (
                Role.objects.filter(company=request.company, code=code).first()
                or Role.objects.filter(company__isnull=True, code=code).first()
            )
            if role is None or not authz.can_assign_role(
                request.membership, role, target_membership=membership
            ):
                refused.append(code)
                continue
            assign_role(membership, code, assigned_by=request.user)
            assigned.append(code)
        # A request that grants nothing is a denial, not a silent success.
        if refused and not assigned:
            raise err.PermissionDenied(
                details={"refused_roles": refused, "reason": "role_assignment_not_permitted"}
            )
        audit.record(
            "role.assigned",
            company=request.company,
            actor=request.user,
            membership=request.membership,
            entity_type="membership",
            entity_id=membership.pk,
            new_values={"assigned": assigned, "refused": refused},
            severity="warning",
            request=request,
        )
        return Response(MembershipSerializer(membership).data)

    @extend_schema(
        tags=["memberships"],
        request=AssignRolesSerializer,
        responses=MembershipSerializer,
        summary="Нақшҳоро аз узвият мебардорад",
    )
    @action(detail=True, methods=["post"], url_path="roles/remove")
    def remove_roles(self, request, pk=None):
        """*** ЧАРО ИН САРҲАД ЛОЗИМ ШУД ***

        Нақшро танҳо ИЛОВА кардан мумкин буд. ``DELETE``/``PATCH`` дар
        ``/memberships/{id}/roles/`` ва дар худи узвият ``405`` медоданд, ва
        ``accept_invitation`` ҳамеша ``employee``-и заминавиро медиҳад. Дар
        натиҷа нақши хато таъиншуда ҳеҷ гоҳ ислоҳ намешуд: ягона роҳ бекор
        кардани ТАМОМИ узвият ва аз нав даъват кардани одам буд.

        Дар системаи зинда ин чунин чен шуд: пудратчии беруна (``contractor``,
        10 иҷозат) воқеан 21 иҷозат дошт — ``employee`` ∪ ``contractor`` — ва
        тамоми феҳристи амлок, ҳуҷҷат ва медиаи объектҳоро мехонд, бе ҳеҷ роҳи
        паст кардани ҳуқуқ.

        Се муҳофиз:

        1. ҳамон ``can_assign_role``, ки додан талаб мекунад — вагарна нақши
           поёнтар нақши болотарро аз каси дигар мебардошт;
        2. ``protect_last_owner`` — бардоштани ``owner`` аз охирин соҳиб
           ширкатро абадан мебаст;
        3. узвият бе ҳеҷ нақш намемонад — барои «парк кардани» одам
           ``suspend`` ҳаст, ва он ҳолати ошкоро ва баргарданда аст.
        """
        from apps.permissions.models import MembershipRole, Role

        membership = self.get_object()
        data = AssignRolesSerializer(data=request.data)
        data.is_valid(raise_exception=True)

        current = set(
            MembershipRole.objects.filter(membership=membership).values_list(
                "role__code", flat=True
            )
        )
        removed: list[str] = []
        refused: list[str] = []
        for code in data.validated_data["roles"]:
            role = (
                Role.objects.filter(company=request.company, code=code).first()
                or Role.objects.filter(company__isnull=True, code=code).first()
            )
            if (
                role is None
                or code not in current
                or not authz.can_assign_role(
                    request.membership, role, target_membership=membership
                )
            ):
                refused.append(code)
                continue
            if code == OWNER_ROLE_CODE:
                authz.protect_last_owner(membership)
            removed.append(code)

        if refused and not removed:
            raise err.PermissionDenied(
                details={"refused_roles": refused, "reason": "role_removal_not_permitted"}
            )
        if removed and not (current - set(removed)):
            raise err.BusinessRuleViolation(
                "Узвият бе ҳеҷ нақш намемонад — барои маҳдуд кардани дастрасӣ "
                "``suspend`` истифода баред.",
                details={"rule": "membership.last_role_protected", "roles": sorted(current)},
            )

        MembershipRole.objects.filter(membership=membership, role__code__in=removed).delete()
        audit.record(
            "role.removed",
            company=request.company,
            actor=request.user,
            membership=request.membership,
            entity_type="membership",
            entity_id=membership.pk,
            old_values={"roles": sorted(current)},
            new_values={"removed": removed, "refused": refused},
            severity="warning",
            request=request,
        )
        membership.refresh_from_db()
        return Response(MembershipSerializer(membership).data)


class InvitationCreateView(APIView):
    permission_classes = [HasPermission]
    required_permission = "membership.invite"
    throttle_scope = "invitation"

    @extend_schema(
        tags=["memberships"], request=InvitationCreateSerializer, responses=InvitationSerializer
    )
    @idempotent("invitation_create")
    def post(self, request):
        # *** ДАРВОЗАИ МУЛОИМИ ТАСДИҚИ EMAIL (Phase 11.2) ***
        # Маҳз ҲАМИН ҳалқа то тасдиқи email баста мемонад ва ҳеҷ ҳалқаи дигар:
        # ин ягона ҷоест, ки ҳисоби ҳанӯз тасдиқнашуда метавонад аз номи
        # BuildHub ба шахси СЕЮМ мактуб фиристад. Дарвоза танҳо ба ҳисобҳое
        # дахл дорад, ки аз роҳи signup омадаанд — ниг.
        # ``services_signup._email_verification_pending``, вагарна ҳамаи
        # ширкатҳои то Phase 11 якбора даъватро гум мекарданд.
        from apps.companies.services_signup import require_verified_email

        require_verified_email(request.user)

        data = InvitationCreateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        # An invitation must not be a back door around can_assign_role: the
        # inviter can only pre-assign roles they are allowed to grant.
        from apps.permissions.models import Role

        for code in data.validated_data.get("roles", []):
            role = (
                Role.objects.filter(company=request.company, code=code).first()
                or Role.objects.filter(company__isnull=True, code=code).first()
            )
            if not authz.can_invite_with_role(request.membership, role):
                raise err.PermissionDenied(
                    details={"role": code, "reason": "role_assignment_not_permitted"}
                )
        invitation, _token = services.create_invitation(
            request.company,
            invited_by=request.user,
            channel=data.validated_data["channel"],
            email=data.validated_data.get("email", ""),
            phone=data.validated_data.get("phone", ""),
            roles=data.validated_data.get("roles", []),
            ttl_hours=data.validated_data["ttl_hours"],
            request=request,
        )
        return Response(InvitationSerializer(invitation).data, status=201)


class InvitationAcceptView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_scope = "invitation"

    @extend_schema(
        tags=["memberships"],
        request=InvitationAcceptSerializer,
        responses={201: OpenApiResponse(description="membership_id + company_id")},
    )
    @idempotent("invitation_accept")
    def post(self, request):
        data = InvitationAcceptSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        membership = services.accept_invitation(
            data.validated_data["token"],
            first_name=data.validated_data.get("first_name", ""),
            last_name=data.validated_data.get("last_name", ""),
            password=data.validated_data.get("password") or None,
            request=request,
        )
        return Response(
            {"membership_id": str(membership.id), "company_id": str(membership.company_id)},
            status=201,
        )
