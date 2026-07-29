"""Филтр ва ҷустуҷӯи контактҳои CRM.

Ҷустуҷӯ ба ҷои ``SearchFilter``-и стандартии DRF дар ҳамин ҷо иҷро мешавад.
Сабаб дар телефон аст: рақамҳо дар база НОРМАЛИЗАТСИЯшуда (танҳо рақам) нигоҳ
дошта мешаванд, вале корбар онҳоро бо фосила, қавс ва «+» ворид мекунад.
``icontains``-и оддӣ дар «+992 44 600» ҳеҷ гоҳ ба «992446006161» намеафтад.
Барои ҳамин ибораи ҷустуҷӯ аввал то рақамҳои холис бурида мешавад
(``phone_search_digits``) ва баъд ҳамчун порчаи зерсатр ҷустуҷӯ мешавад.

Диққат: ``phone_search_digits`` коди кишварро илова НАМЕКУНАД (бар хилофи
``normalize_phone``) — вагарна ҷустуҷӯи «600 61» ба «992600 61» табдил меёфт ва
ҳеҷ натиҷа намедод.
"""

from __future__ import annotations

import re

from django.db.models import Q
from django_filters import rest_framework as filters

from .models import CRMContact
from .normalizers import normalize_email, phone_search_digits

#: Аломатҳое, ки дар навишти телефон меоянд: рақам, фосила, «+», қавс, дефис,
#: нуқта. Агар ибора ПАС АЗ дур кардани онҳо холӣ шавад — корбар воқеан рақами
#: телефон менависад; вагарна ин ном/матн аст ва рақамҳои тасодуфии дохили он
#: (масалан «Ali5») набояд ба ҷустуҷӯи телефон табдил ёбанд. Бе ин шарт ибораи
#: номӣ бо як рақами тасодуфӣ ҲАМАИ контактҳоеро меовард, ки он рақам дар
#: телефонашон ҳаст, ва натиҷаи аслӣ аз саҳифа берун мемонд.
_PHONE_LIKE = re.compile(r"^[\d\s()+.\-]+$")


class ContactFilter(filters.FilterSet):
    """Филтри рӯйхати контактҳо."""

    #: Диапазони санаи сохтан — ҳарду ҳудуд ихтиёрӣ ва timezone-aware.
    created_after = filters.IsoDateTimeFilter(field_name="created_at", lookup_expr="gte")
    created_before = filters.IsoDateTimeFilter(field_name="created_at", lookup_expr="lte")
    #: Ҷустуҷӯи ягона аз рӯи ном, телефон ва email.
    search = filters.CharFilter(method="filter_search")

    class Meta:
        model = CRMContact
        fields = [
            "contact_type",
            "assigned_to",
            "city",
            "preferred_language",
            "is_vip",
            "is_blacklisted",
            "is_active",
        ]

    def filter_search(self, queryset, name, value):
        """Ном, телефон ё email-ро ҷустуҷӯ мекунад (ҳар се дар як ибора)."""
        term = (value or "").strip()
        if not term:
            return queryset

        condition = (
            Q(display_name__icontains=term)
            | Q(first_name__icontains=term)
            | Q(last_name__icontains=term)
            | Q(middle_name__icontains=term)
            | Q(organization_name__icontains=term)
            # Ҷустуҷӯ аз рӯи ҳуҷҷат қасдан аст: агент муштариро бо рақами
            # шиноснома/ҳуҷҷат меёбад, ва маркерҳои устувори demo (DEMO-DOC-…)
            # маҳз дар ҳамин майдон нигоҳ дошта мешаванд. Пештар ин танҳо аз
            # ҳисоби шохаи телефонӣ (рақамҳои тасодуфии дохили ибора) «кор
            # мекард» — яъне тасодуфан, на аз рӯи қарордод.
            | Q(document_reference__icontains=term)
        )

        digits = phone_search_digits(term) if _PHONE_LIKE.match(term) else ""
        if digits:
            condition |= (
                Q(primary_phone__contains=digits)
                | Q(secondary_phone__contains=digits)
                | Q(phones__phone_normalized__contains=digits, phones__deleted_at__isnull=True)
            )

        email = normalize_email(term)
        if "@" in email:
            condition |= Q(email__icontains=email) | Q(
                emails__email_normalized__icontains=email, emails__deleted_at__isnull=True
            )

        # ``distinct`` ҳатмист: пайвастшавӣ ба ``phones``/``emails`` метавонад
        # як контактро чанд бор баргардонад.
        return queryset.filter(condition).distinct()
