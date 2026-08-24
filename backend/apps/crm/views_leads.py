"""API-и Lead ва Opportunity.

Ду қоидаи ҳатмии ин файл:

1. **Ҳар action калиди худро дар ``required_permissions`` дорад.** Калиди
   набуда маънои «БЕ санҷиш»-ро дорад (ниг. ``HasPermission._required_code``) —
   яъне як action-и фаромӯшшуда фавран сӯрохи амниятӣ мешавад. Барои ҳамин
   ҳатто ``allowed_actions`` ва ``history`` дар харита ҳастанд.
2. **Ҳеҷ мантиқи домен дар view нест.** View танҳо payload-ро месанҷад,
   иҷозатро мегирад ва ба service медиҳад; матритса, қулф, таърих ва аудит дар
   қабати service мемонанд.
"""

from __future__ import annotations

from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import LEAD_THROTTLE_SCOPES, CompanyScopedRateThrottle
from apps.common.utils import safe_json
from apps.crm import meta as crm_meta
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import matching, services_leads, services_opportunities
from .filters_leads import LeadFilter, OpportunityFilter
from .models import CRMHistorySource, Lead, LeadStatusHistory, Opportunity
from .serializers_leads import (
    AssignLeadSerializer,
    AssignOpportunitySerializer,
    ChangeLeadStatusSerializer,
    ChangeStageSerializer,
    ConvertLeadSerializer,
    LeadListSerializer,
    LeadSerializer,
    LeadStatusHistorySerializer,
    LeadWriteSerializer,
    MarkLostSerializer,
    MarkWonSerializer,
    OpportunityListSerializer,
    OpportunitySerializer,
    OpportunityStageHistorySerializer,
    OpportunityWriteSerializer,
    ReopenLeadSerializer,
)
from .serializers_matching import (
    MatchUnitsRequestSerializer,
    MatchUnitsResponseSerializer,
)


class _CRMViewSetMixin(InventoryViewSetMixin):
    """Ҷузъҳои муштараки ҳарду viewset-и CRM.

    ``http_method_names`` қасдан ин ҷо эълон НАМЕШАВАД, балки дар ҳар viewset-и
    ниҳоӣ: mixin барои type checker зернавъи ``Protocol`` аст, на ``View``,
    бинобар ин эъломияи он бо ``View.http_method_names`` бархӯрд мекард.
    """

    def _has_permission(self, code: str) -> bool:
        """Иҷозати корбари ҷориро месанҷад (барои service ва allowed-actions)."""
        from apps.permissions.services import authz

        return authz.has_permission(self.request.membership, code)

    def _actor_role(self) -> str:
        """Нақши иҷрокунанда дар лаҳзаи амал — барои сатри таърих."""
        membership = getattr(self.request, "membership", None)
        if membership is None:
            return ""
        codes = membership.membership_roles.values_list("role__code", flat=True)
        return ",".join(codes)[:64]


class LeadViewSet(_CRMViewSetMixin, viewsets.ModelViewSet):
    """Lead: сохтан, таҳрир, гузариши ҳолат, таъин, конверсия ва таърих."""

    audit_entity = services_leads.LEAD_ENTITY
    detail_serializer_class = LeadSerializer
    queryset = Lead.objects.select_related(
        "contact", "source", "team", "assigned_to", "preferred_project"
    ).all()
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CRM
    #: Танҳо ``match_units`` маҳдуд мешавад — ниг. ``LEAD_THROTTLE_SCOPES``.
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope_map = LEAD_THROTTLE_SCOPES
    #: ҲАР action калид дорад — калиди набуда = бе санҷиши иҷозат.
    required_permissions = {
        "list": "crm_lead.view",
        "retrieve": "crm_lead.view",
        "create": "crm_lead.create",
        "update": "crm_lead.update",
        "partial_update": "crm_lead.update",
        "change_status": "crm_lead.change_status",
        "assign": "crm_lead.assign",
        "convert": "crm_lead.create",
        "reopen": services_leads.REOPEN_PERMISSION,
        "allowed_actions": "crm_lead.view",
        "history": "crm_lead.view",
        # ``match_units`` ДУ иҷозат мехоҳад: ``crm_lead.view`` ин ҷо санҷида
        # мешавад, ``unit.view`` бошад дар дохили худи action — ``HasPermission``
        # барои як action танҳо як код дастгирӣ мекунад.
        "match_units": matching.VIEW_PERMISSION,
    }
    http_method_names = ["get", "post", "patch", "head", "options"]
    filterset_class = LeadFilter
    search_fields = ["title", "source_detail", "campaign_reference", "preferred_location"]
    ordering_fields = ["created_at", "next_follow_up_at", "score", "estimated_budget_max"]
    ordering = ["-created_at"]

    def get_serializer_class(self):
        if self.action == "list":
            return LeadListSerializer
        if self.action in ("create", "update", "partial_update"):
            return LeadWriteSerializer
        return LeadSerializer

    def perform_create(self, serializer):
        """Lead-и нав + сатри ибтидоии таърих.

        Сатри аввали таърих ҳатмист: бе он «lead кай ва аз куҷо пайдо шуд» дар
        ҷадвали таърих нест ва ҷадвал аз миёна сар мешавад.
        """
        # Ваъдаи ошкори форма (`crm.leads.help.title`): «Холӣ монад — сарлавҳа
        # аз номи муштарӣ сохта мешавад». То ин ҷо ҳеҷ кас онро иҷро намекард
        # ва lead-и нав дар ҳама рӯйхатҳо «Бе сарлавҳа» мемонд (чени зинда).
        extra = {
            "company": self.request.company,
            "created_by": self.request.user,
            "updated_by": self.request.user,
        }
        title = (serializer.validated_data.get("title") or "").strip()
        contact = serializer.validated_data.get("contact")
        if title == "" and contact is not None:
            extra["title"] = contact.display_name
        with transaction.atomic():
            instance = serializer.save(**extra)
            LeadStatusHistory.objects.create(
                company=instance.company,
                lead=instance,
                from_status="",
                to_status=instance.status,
                reason="",
                source=CRMHistorySource.API,
                metadata={"created": True},
                actor_role=self._actor_role(),
                version_before=None,
                version_after=instance.row_version,
                changed_by=self.request.user,
            )
        self._record("created", instance, new=safe_json(serializer.data), severity="notice")

    @extend_schema(tags=["crm-leads"], request=ChangeLeadStatusSerializer, responses=LeadSerializer)
    @action(detail=True, methods=["post"], url_path="change-status")
    def change_status(self, request, pk=None):
        """Гузариши ҳолат — матритса ва қулф дар қабати service."""
        lead = self.get_object()
        payload = ChangeLeadStatusSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        lead, _history = services_leads.change_lead_status(
            lead,
            to_status=data["to_status"],
            expected_version=self.get_expected_version(),
            actor=request.user,
            reason=data.get("reason", ""),
            source=CRMHistorySource.API,
            actor_role=self._actor_role(),
        )
        return Response(LeadSerializer(lead).data)

    @extend_schema(tags=["crm-leads"], request=AssignLeadSerializer, responses=LeadSerializer)
    @action(detail=True, methods=["post"])
    def assign(self, request, pk=None):
        """Таъини масъул — узвияти фаъол дар service тафтиш мешавад."""
        lead = self.get_object()
        payload = AssignLeadSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        lead, _history = services_leads.assign_lead(
            lead,
            assignee=data["assigned_to"],
            actor=request.user,
            expected_version=self.get_expected_version(),
            reason=data.get("reason", ""),
            source=CRMHistorySource.API,
            actor_role=self._actor_role(),
        )
        return Response(LeadSerializer(lead).data)

    @extend_schema(tags=["crm-leads"], request=ConvertLeadSerializer, responses=None)
    @action(detail=True, methods=["post"])
    def convert(self, request, pk=None):
        """Конверсия ба deal — ИДЕМПОТЕНТ.

        Дархости такрорӣ ҳамон deal-ро бо ``201`` не, балки ``200`` бармегардонад
        ва deal-и дуюм намесозад: клиенти дубора пахшкарда набояд ду deal гирад.
        """
        lead = self.get_object()
        payload = ConvertLeadSerializer(data=request.data, context=self.get_serializer_context())
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        lead, opportunity, created = services_leads.convert_lead(
            lead=lead,
            actor=request.user,
            expected_version=self.get_expected_version(),
            title=data.get("title", ""),
            estimated_value=data.get("estimated_value"),
            expected_close_date=data.get("expected_close_date"),
            probability_percent=data.get("probability_percent") or 0,
            sales_team=data.get("sales_team"),
            primary_project=data.get("primary_project"),
            primary_unit=data.get("primary_unit"),
            reason=data.get("reason", ""),
            actor_role=self._actor_role(),
        )
        body = {
            "created": created,
            "lead": LeadSerializer(lead).data,
            "opportunity": OpportunitySerializer(opportunity).data,
        }
        return Response(body, status=201 if created else 200)

    @extend_schema(tags=["crm-leads"], request=ReopenLeadSerializer, responses=LeadSerializer)
    @action(detail=True, methods=["post"])
    def reopen(self, request, pk=None):
        """Аз нав кушодани lead-и гумшуда — иҷозати алоҳида ва сабаби ҳатмӣ."""
        lead = self.get_object()
        payload = ReopenLeadSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        lead, _history = services_leads.reopen_lead(
            lead,
            expected_version=self.get_expected_version(),
            reason=data["reason"],
            actor=request.user,
            source=CRMHistorySource.API,
            actor_role=self._actor_role(),
        )
        return Response(LeadSerializer(lead).data)

    @extend_schema(
        tags=["crm-leads"],
        request=MatchUnitsRequestSerializer,
        responses=MatchUnitsResponseSerializer,
    )
    @action(detail=True, methods=["post"], url_path="match-units")
    def match_units(self, request, pk=None):
        """Объектҳои мувофиқи ин lead-ро бо хол ва шарҳ бармегардонад.

        Ҳеҷ чиз тағйир намеёбад — ин амали ХОНИШ аст, бинобар ин
        ``expected_version`` талаб карда намешавад. Тамоми мантиқ дар
        ``apps.crm.matching`` аст; view танҳо иҷозат, payload ва render.

        ``unit.view`` маҳз ин ҷо санҷида мешавад ва ПЕШ аз хондани lead:
        натиҷа маълумоти инвентарро (нарх, масоҳат, ҳолат) ошкор мекунад,
        бинобар ин корбари дорои ``crm_lead.view``-и танҳо набояд онро бинад.
        """
        if not self._has_permission(matching.UNIT_VIEW_PERMISSION):
            raise err.PermissionDenied(
                details={"required_permission": matching.UNIT_VIEW_PERMISSION}
            )
        lead = self.get_object()
        payload = MatchUnitsRequestSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        page = matching.match_units(
            lead=lead,
            company=request.company,
            has_permission=self._has_permission,
            project=data.get("project"),
            building=data.get("building"),
            statuses=data.get("statuses"),
            limit=data.get("limit"),
            page=data.get("page"),
            page_size=data.get("page_size"),
            weights=data.get("weights"),
        )
        return Response(
            MatchUnitsResponseSerializer(page, context=self.get_serializer_context()).data
        )

    @extend_schema(tags=["crm-leads"], responses=None)
    @action(detail=True, methods=["get"], url_path="allowed-actions")
    def allowed_actions(self, request, pk=None):
        """Амалҳои имконпазир — frontend бояд маҳз ҳаминро истифода барад."""
        lead = self.get_object()
        return Response(services_leads.allowed_actions(lead, has_permission=self._has_permission))

    @extend_schema(tags=["crm-leads"], responses=LeadStatusHistorySerializer(many=True))
    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        lead = self.get_object()
        qs = lead.status_history.for_company(request.company).order_by("-created_at")
        page = self.paginate_queryset(qs)
        serializer = LeadStatusHistorySerializer(page, many=True)
        return self.get_paginated_response(serializer.data)


class OpportunityViewSet(_CRMViewSetMixin, viewsets.ModelViewSet):
    """Opportunity (deal): марҳилаҳо, таъин, mark-won/mark-lost ва таърих."""

    audit_entity = services_opportunities.OPPORTUNITY_ENTITY
    detail_serializer_class = OpportunitySerializer
    queryset = Opportunity.objects.select_related(
        "contact", "lead", "stage", "assigned_to", "sales_team", "primary_project", "primary_unit"
    ).all()
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CRM
    required_permissions = {
        "list": "crm_opportunity.view",
        "retrieve": "crm_opportunity.view",
        "create": "crm_opportunity.create",
        "update": "crm_opportunity.update",
        "partial_update": "crm_opportunity.update",
        "change_stage": "crm_opportunity.change_stage",
        "assign": "crm_opportunity.assign",
        "mark_won": "crm_opportunity.mark_won",
        "mark_lost": "crm_opportunity.mark_lost",
        "allowed_actions": "crm_opportunity.view",
        "history": "crm_opportunity.view",
    }
    http_method_names = ["get", "post", "patch", "head", "options"]
    filterset_class = OpportunityFilter
    search_fields = ["title", "next_action", "external_reference"]
    ordering_fields = [
        "created_at",
        "expected_close_date",
        "estimated_value",
        "weighted_value",
        "stage_entered_at",
    ]
    ordering = ["-created_at"]

    def get_serializer_class(self):
        if self.action == "list":
            return OpportunityListSerializer
        if self.action in ("create", "update", "partial_update"):
            return OpportunityWriteSerializer
        return OpportunitySerializer

    def perform_create(self, serializer):
        """Deal-и нав: марҳилаи ибтидоӣ ва ``weighted_value`` аз ҷониби server.

        ``stage`` дар serializer-и навишт нест, бинобар ин он ҳамеша аз луғати
        худи ширкат гирифта мешавад — клиент наметавонад deal-ро фавран дар
        марҳилаи «омода барои шартнома» созад ва ҳамаи талаботро гузарад.
        """
        company = self.request.company
        data = serializer.validated_data
        stage = services_opportunities.resolve_initial_stage(company)
        with transaction.atomic():
            instance = serializer.save(
                company=company,
                created_by=self.request.user,
                updated_by=self.request.user,
                stage=stage,
                stage_entered_at=timezone.now(),
                weighted_value=services_opportunities.compute_weighted_value(
                    data.get("estimated_value"), data.get("probability_percent") or 0
                ),
            )
            services_opportunities.record_stage_history(
                instance,
                from_stage=None,
                to_stage=stage,
                from_status="",
                to_status=instance.status,
                reason="",
                source=CRMHistorySource.API,
                metadata={"created": True},
                actor_role=self._actor_role(),
                version_before=None,
                actor=self.request.user,
            )
        self._record("created", instance, new=safe_json(serializer.data), severity="notice")

    def perform_update(self, serializer):
        """``weighted_value`` ҳамеша аз нав ҳисоб мешавад.

        Агар онро танҳо дар ``change-stage`` ҳисоб мекардем, таҳрири оддии
        ``estimated_value`` арзиши вазншударо кӯҳна мемонд ва ҷамъи қубур хато
        мешуд.
        """
        instance = serializer.instance
        data = serializer.validated_data
        estimated = data.get("estimated_value", instance.estimated_value)
        probability = data.get("probability_percent", instance.probability_percent)
        serializer.validated_data["weighted_value"] = services_opportunities.compute_weighted_value(
            estimated, probability
        )
        super().perform_update(serializer)

    @extend_schema(
        tags=["crm-opportunities"], request=ChangeStageSerializer, responses=OpportunitySerializer
    )
    @action(detail=True, methods=["post"], url_path="change-stage")
    def change_stage(self, request, pk=None):
        """Ҳаракати марҳила — талаботи марҳила дар service санҷида мешавад."""
        opportunity = self.get_object()
        payload = ChangeStageSerializer(data=request.data, context=self.get_serializer_context())
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        opportunity, _history = services_opportunities.change_stage(
            opportunity=opportunity,
            to_stage=data["to_stage"],
            actor=request.user,
            expected_version=self.get_expected_version(),
            reason=data.get("reason", ""),
            source=CRMHistorySource.API,
            actor_role=self._actor_role(),
        )
        return Response(OpportunitySerializer(opportunity).data)

    @extend_schema(
        tags=["crm-opportunities"],
        request=AssignOpportunitySerializer,
        responses=OpportunitySerializer,
    )
    @action(detail=True, methods=["post"])
    def assign(self, request, pk=None):
        opportunity = self.get_object()
        payload = AssignOpportunitySerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        opportunity, _history = services_opportunities.assign_opportunity(
            opportunity=opportunity,
            assignee=data["assigned_to"],
            actor=request.user,
            expected_version=self.get_expected_version(),
            reason=data.get("reason", ""),
            source=CRMHistorySource.API,
            actor_role=self._actor_role(),
        )
        return Response(OpportunitySerializer(opportunity).data)

    @extend_schema(
        tags=["crm-opportunities"], request=MarkWonSerializer, responses=OpportunitySerializer
    )
    @action(detail=True, methods=["post"], url_path="mark-won")
    def mark_won(self, request, pk=None):
        """Қайди бурд — ``reason`` ВА ``external_reference`` ҳатмиянд."""
        opportunity = self.get_object()
        payload = MarkWonSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        opportunity, _history = services_opportunities.mark_won(
            opportunity=opportunity,
            actor=request.user,
            expected_version=self.get_expected_version(),
            reason=data["reason"],
            external_reference=data["external_reference"],
            source=CRMHistorySource.API,
            actor_role=self._actor_role(),
        )
        return Response(OpportunitySerializer(opportunity).data)

    @extend_schema(
        tags=["crm-opportunities"], request=MarkLostSerializer, responses=OpportunitySerializer
    )
    @action(detail=True, methods=["post"], url_path="mark-lost")
    def mark_lost(self, request, pk=None):
        """Қайди бохт — ``reason`` ВА ``lost_reason`` ҳатмиянд."""
        opportunity = self.get_object()
        payload = MarkLostSerializer(data=request.data, context=self.get_serializer_context())
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        opportunity, _history = services_opportunities.mark_lost(
            opportunity=opportunity,
            actor=request.user,
            expected_version=self.get_expected_version(),
            reason=data["reason"],
            lost_reason=data["lost_reason"],
            lost_comment=data.get("lost_comment", ""),
            source=CRMHistorySource.API,
            actor_role=self._actor_role(),
        )
        return Response(OpportunitySerializer(opportunity).data)

    @extend_schema(tags=["crm-opportunities"], responses=None)
    @action(detail=True, methods=["get"], url_path="allowed-actions")
    def allowed_actions(self, request, pk=None):
        opportunity = self.get_object()
        return Response(
            services_opportunities.allowed_actions(
                opportunity,
                has_permission=self._has_permission,
                locale=crm_meta.resolve_locale(request),
            )
        )

    @extend_schema(
        tags=["crm-opportunities"], responses=OpportunityStageHistorySerializer(many=True)
    )
    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        opportunity = self.get_object()
        qs = opportunity.stage_history.for_company(request.company).order_by("-created_at")
        page = self.paginate_queryset(qs)
        serializer = OpportunityStageHistorySerializer(page, many=True)
        return self.get_paginated_response(serializer.data)
