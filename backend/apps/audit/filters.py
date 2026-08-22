"""Филтри журнали аудит.

*** ЧАРО FILTERSET-И ОШКОР, НА ``filterset_fields`` ***

``filterset_fields`` танҳо муқоисаи ДАҚИҚи майдонҳоро ифода карда метавонад ва
маҳз аз ҳамин сабаб журнал диапазони САНА надошт. Ин на камбудии қулайӣ буд:

* саҳифаи аудит 46 000+ сатр дорад ва бе давра саволи «дар рӯзи ҳодиса КӢ чӣ
  кард?» тавассути UI умуман ҷавоб намегирифт — оператор бояд даҳҳо саҳифаро
  варақ мезад;
* ``apps/compliance/registry_export.py`` дар README-и архиви DSAR ба корбар
  ВАЪДА медод, ки журнали аудитро «бо филтри давра» гирифтан мумкин аст. Он
  ваъда иҷронашаванда буд: филтри сана вуҷуд надошт. Ҳоло матни README ва
  ҳақиқати API ҳамдигарро тасдиқ мекунанд.

``IsoDateTimeFilter`` (на ``DateTimeFilter``) қасдан: мизоҷ ``occurred_at``-ро
дар шакли ISO-8601 бо минтақаи вақт мефиристад ва ҳамон шакл бармегардад.
Ҳамон намунаи ``crm/filters_*.py`` ва ``construction/views_defect.py``.
"""

from __future__ import annotations

from django_filters import rest_framework as filters

from .models import AuditEvent


class AuditEventFilter(filters.FilterSet):
    """Панҷ филтри мавҷуда + диапазони ``occurred_at``.

    Ҳарду канор ``gte``/``lte`` (фарогир) мебошанд: корбар «аз 1 август то
    31 август»-ро менависад ва интизор аст, ки ҳарду рӯз ДОХИЛ шаванд.
    """

    occurred_after = filters.IsoDateTimeFilter(field_name="occurred_at", lookup_expr="gte")
    occurred_before = filters.IsoDateTimeFilter(field_name="occurred_at", lookup_expr="lte")

    class Meta:
        model = AuditEvent
        fields = ["action", "category", "entity_type", "severity", "actor"]
