"""Филтрҳои сарҳади БЕРУНӢ ``/api/ext/v1/`` (Phase 12, §W1-A).

*** ЧАРО ҲАР РӮЙХАТ ``updated_since`` ДОРАД ***

Ин ягона майдонест, ки БЕ он интегратсия умуман сохта намешавад. Мизоҷ
маълумотро як бор пурра мекашад ва баъд ҳар 5 дақиқа бояд БАРОБАРСОЗИИ
ИНКРЕМЕНТАЛӢ кунад. Бе ``updated_since`` ягона роҳ кашидани ТАМОМИ ҷадвал дар
ҳар давр аст — яъне мизоҷ квотаи худро дар як рӯз месӯзонад ва база бе ҳеҷ
сабаб бор мегирад. Ҳамин филтр бо тартиби ``-updated_at``-и курсор ҷуфт аст
(ниг. ``pagination_ext.py``).

*** ЧАРО FK-ҳо ``UUIDFilter``-анд, на ``ModelChoiceFilter``-и худкор ***

``django_filters`` барои FK худкор ``ModelChoiceFilter``-и БЕ доираи ширкат
месозад. Ду зарар дорад:

* як пурсиши иловагӣ дар ҳар дархост барои тасдиқи мавҷудияти объект;
* оракули байни-tenant: ID-и БЕГОНА ``400 invalid_choice`` медод, ID-и
  вуҷуднадошта низ — вале фарқи ин ду ба мизоҷи берунӣ маълумот медиҳад, ки
  фалон UUID дар система ҲАСТ.

``UUIDFilter`` ҳарду масъаларо мебандад: он танҳо шакли UUID-ро месанҷад, ва
queryset аллакай бо ``company`` баста аст — ID-и бегона холӣ бармегардад.

*** ЧАРО ``status``/``stage`` ``ChoiceFilter``-и ошкор аст ***

``?status=solld`` бо ``CharFilter`` рӯйхати ХОЛӢ медод ва мизоҷ гумон мекард,
ки чунин unit нест. Бо ``ChoiceFilter`` ин ``400`` бо номи майдон аст — ҳамон
фалсафаи «параметри номаълум хомӯшона рад намешавад» (ниг.
``ExtApiViewSet.initial``).
"""

from __future__ import annotations

from django_filters import rest_framework as filters

from apps.crm.filters_contacts import ContactFilter
from apps.crm.models import CRMContact, Lead, Opportunity
from apps.portal.models_customer import CustomerProfile, PortalStatus
from apps.projects.models import Project
from apps.properties.models import Building, Unit

__all__ = [
    "ExtBuildingFilter",
    "ExtContactFilter",
    "ExtCustomerFilter",
    "ExtDealFilter",
    "ExtLeadFilter",
    "ExtProjectFilter",
    "ExtUnitFilter",
]


class ExtBaseFilter(filters.FilterSet):
    """Асоси ҳар филтри берунӣ — танҳо ``updated_since``.

    Он қасдан дар синфи АСОСӢ аст, на дар ҳар зерсинф: рӯйхати нави сарҳади
    берунӣ набояд имкони «фаромӯш кардани» синхронизатсияи инкременталиро
    дошта бошад.
    """

    updated_since = filters.IsoDateTimeFilter(field_name="updated_at", lookup_expr="gte")


class ExtProjectFilter(ExtBaseFilter):
    """``GET /projects/`` — ``?status=``, ``?updated_since=``."""

    status = filters.ChoiceFilter(choices=Project.Status.choices)

    class Meta:
        model = Project
        fields: list[str] = []


class ExtBuildingFilter(ExtBaseFilter):
    """``GET /buildings/`` — ``?project=``, ``?status=``, ``?updated_since=``."""

    project = filters.UUIDFilter(field_name="project_id")
    status = filters.ChoiceFilter(choices=Building.Status.choices)

    class Meta:
        model = Building
        fields: list[str] = []


class ExtUnitFilter(ExtBaseFilter):
    """``GET /units/`` — ``?status=``, ``?building=``, ``?project=``.

    Маҳз ин се филтр кейси асосии мизоҷро мебанданд: «ҳамаи хонаҳои ОЗОДи
    бинои X-ро ба сайти ман деҳ».
    """

    project = filters.UUIDFilter(field_name="project_id")
    building = filters.UUIDFilter(field_name="building_id")
    status = filters.ChoiceFilter(choices=Unit.Status.choices)

    class Meta:
        model = Unit
        fields: list[str] = []


class ExtLeadFilter(ExtBaseFilter):
    """``GET /crm/leads/`` — ``?status=``, ``?source=``, ``?assigned_to=``."""

    status = filters.ChoiceFilter(choices=Lead.Status.choices)
    source = filters.UUIDFilter(field_name="source_id")
    assigned_to = filters.UUIDFilter(field_name="assigned_to_id")

    class Meta:
        model = Lead
        fields: list[str] = []


class ExtDealFilter(ExtBaseFilter):
    """``GET /crm/deals/`` — ``?stage=``.

    ``stage`` луғати ширкат аст (``DealStage``), на enum: ҳар ширкат воронкаи
    худро дорад. Аз ин рӯ филтр аз рӯи UUID меравад, на аз рӯи код.
    """

    stage = filters.UUIDFilter(field_name="stage_id")

    class Meta:
        model = Opportunity
        fields: list[str] = []


class ExtContactFilter(ExtBaseFilter):
    """``GET /crm/contacts/`` — ``?search=`` (ном, телефон, e-mail).

    Мантиқи ҷустуҷӯ аз ``crm.filters_contacts.ContactFilter`` ГИРИФТА мешавад,
    на нусхабардорӣ: он нормализатсияи телефонро дар бар мегирад (рақами
    «+992 44 600» дар база ҳамчун «99244600» мехобад ва ``icontains``-и оддӣ
    ҳеҷ гоҳ ба он намеафтад). Нусхаи дуюми ин мантиқ рӯзе аз аслаш дур мешуд.
    """

    search = filters.CharFilter(method="filter_search")

    class Meta:
        model = CRMContact
        fields: list[str] = []

    def filter_search(self, queryset, name, value):
        return ContactFilter.filter_search(self, queryset, name, value)


class ExtCustomerFilter(ExtBaseFilter):
    """``GET /customers/`` — ``?search=``, ``?portal_status=``.

    Ҷустуҷӯ ҳамон ``ContactFilter``-ро кор мефармояд, вале натиҷаи он ба
    ``CRMContact`` тааллуқ дорад, бинобар ин он ҳамчун ЗЕРПУРСИШ ба
    ``contact_id`` дода мешавад. Ин як пурсиш мемонад (``IN (SELECT …)``) ва
    мантиқи нормализатсияи телефон дар ЯК ҷо мемонад.
    """

    search = filters.CharFilter(method="filter_search")
    portal_status = filters.ChoiceFilter(choices=PortalStatus.choices)

    class Meta:
        model = CustomerProfile
        fields: list[str] = []

    def filter_search(self, queryset, name, value):
        term = (value or "").strip()
        if not term:
            return queryset
        company = getattr(self.request, "company", None)
        contacts = CRMContact.objects.for_company(company) if company else CRMContact.objects.none()
        matched = ContactFilter.filter_search(self, contacts, name, term)
        return queryset.filter(contact_id__in=matched.values("pk"))
