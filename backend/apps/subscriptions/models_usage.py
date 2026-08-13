"""Ҳисоби истифодаи ҳудудҳо — counter-и ҷорӣ ва таърихи рӯзона (Phase 11 W0).

*** ЧАРО ДУ ҶАДВАЛ, НА ЯК ***

Ду савол ду шакли маълумот талаб мекунад:

* «Оё ҳозир ҷой ҳаст?» — ба ҶАВОБИ ЛАҲЗАВӢ ниёз дорад, дар роҳи ҳар навиштани
  корбар. Барои он ``CompanyUsage`` як сатр ба як метрика дорад (UPSERT).
* «Истифода дар моҳи гузашта чӣ гуна буд?» — ба ТАЪРИХ ниёз дорад ва бо
  сатрҳои рӯзона ҷавоб дода мешавад: ``UsageSnapshot``.

Агар танҳо ҷадвали таърих мебуд, ҳар санҷиши ҳад ба ``ORDER BY … LIMIT 1``-и
ҷадвали калон табдил меёфт; агар танҳо counter мебуд, ҳеҷ график намебуд.

*** МАНБАИ ҲАҚИҚАТ — ҲАМЕША ҲИСОБИ АЗ НАВ ***

``CompanyUsage`` KEШ аст, на манбаи ҳақиқат. Ҳақиқат дар ҷадвалҳои домен аст
(``Membership``, ``Project``, ``Unit``, ``FileObject``) ва ``limit_registry``
барои ҳар метрика ``resolver`` дорад. Барои ҳамин ``require_capacity`` ҳеҷ
гоҳ ба counter такя намекунад — он ҳамеша resolver-ро зери қулф иҷро мекунад
(ниг. ``services_entitlements.consume_slot``). Counter танҳо барои НАМОИШ
(dashboard) ва барои метрикаҳои бе resolver (``api_requests_month``) аст.
"""

from __future__ import annotations

from django.db import models

from apps.common.models import TenantOwnedModel


class CompanyUsage(TenantOwnedModel):
    """Counter-и ҶОРИИ як метрика барои як ширкат.

    ``value`` ``BigIntegerField`` аст, зеро ``storage_bytes`` дар ширкати
    калон аз ҳудуди ``int`` мебарояд.
    """

    #: Калиди метрика аз ``limit_registry.LIMIT_REGISTRY`` меояд. Ин ҷо
    #: ``choices`` ҚАСДАН нест: реестр дар КОД аст ва илова кардани метрика
    #: набояд ба migration табдил ёбад — ҳамон қарори ``kpi_registry``-и
    #: Phase 10. Дурустии калид дар қабати сервис санҷида мешавад
    #: (``UsageMetricUnknown``).
    metric = models.CharField(max_length=50, db_index=True)
    value = models.BigIntegerField(default=0)
    computed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "subscriptions_company_usage"
        ordering = ["metric"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "metric"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_company_usage_metric",
            )
        ]

    def __str__(self) -> str:
        return f"{self.company_id}:{self.metric}={self.value}"


class UsageSnapshot(TenantOwnedModel):
    """Суратгирии РӮЗОНАИ ҳамаи метрикаҳои як ширкат.

    ``metrics`` як JSON-и ``{metric: int}`` аст, на сатр ба ҳар метрика:
    графики истифода ҳамеша ҳамаи метрикаҳоро якҷоя мехонад, бинобар ин як
    сатр ба як рӯз ҳам хониш ва ҳам ҳаҷми ҷадвалро кам мекунад.

    Маҳдудияти ягонагӣ ПАРТСИАЛӢ аст (``deleted_at IS NULL``) — ҳамон дарси
    ``ProgressSnapshot``/``ExecutiveSnapshot``: сатри soft-delete шуда набояд
    сохтани сатри нави ҳамон рӯзро блок кунад.
    """

    snapshot_date = models.DateField(db_index=True)
    metrics = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "subscriptions_usage_snapshot"
        ordering = ["-snapshot_date"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "snapshot_date"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_usage_snapshot_company_date",
            )
        ]
        indexes = [
            models.Index(fields=["company", "-snapshot_date"], name="ix_usage_snapshot_scope"),
        ]

    def __str__(self) -> str:
        return f"usage-snapshot:{self.company_id}:{self.snapshot_date}"
