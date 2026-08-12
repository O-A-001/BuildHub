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
    required_permissions = {
        "list": "membership.view",
        "retrieve": "membership.view",
        "suspend": "membership.suspend",
        "activate": "membership.update",
        "revoke": "membership.revoke",
        "roles": "role.assign",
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
