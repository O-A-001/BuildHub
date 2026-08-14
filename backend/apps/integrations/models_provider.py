"""Модели пайвасти provider дар ширкат (Phase 12, §W2-E).

*** ЧАРО ИН ҶАДВАЛ УМУМАН ЛОЗИМ АСТ ***

``ApiKey`` ва ``WebhookEndpoint`` ба саволи «кадом эътимоднома ҳаст?» ҷавоб
медиҳанд. Онҳо ба саволи «мизоҷ КАДОМ интегратсияро эълон кардааст?» ҷавоб
дода наметавонанд: як ширкат метавонад панҷ endpoint дошта бошад ва ҳамаро
барои як шарик истифода барад, ё як калид дошта бошад ва бо он се система
пайваст шавад. ``CompanyIntegration`` маҳз ҳамин қабати НИЯТ аст — ном,
танзимот, санаи пайвастшавӣ, ҳолати ниҳоӣ.

*** ЧАРО ``status`` ДАР БАЗА ҲАСТ, ВАЛЕ ҶАВОБИ API АЗ ОН НАМЕОЯД ***

Сатри ``status`` НИЯТи одамро нигоҳ медорад: «ман инро пайваст кардам». Он
ҳақиқати ҷорӣ НЕСТ ва ҳеҷ гоҳ буда наметавонад: endpoint метавонад пас аз як
соат паузашавад, калид бекор шавад — ва ҳеҷ кас ин ҷадвалро навсозӣ намекунад.

Аз ин рӯ ``services_overview.resolve_connection_state`` ҳолати ВОҚЕИРО дар
лаҳзаи хониш ҳисоб мекунад ва ``CompanyIntegrationSerializer.status`` маҳз
ҳамон ҳисоб аст; сатри база дар ҷавоб бо номи ``requested_status`` ошкоро
дида мешавад. Бе ин ҷудокунӣ саҳифа «Пайваст» менавишт, дар ҳоле ки ҳеҷ
маълумот намерафт — доми классикии ҳар маркази интегратсия.

*** ЧАРО ``settings`` СИРР НАМЕГИРАД ***

Сирр ду хосияти техникӣ мехоҳад: ё hash (``ApiKey.secret_hash``), ё
рамзгузории баргарданда (``WebhookEndpoint.secret_encrypted``). ``JSONField``-и
оддӣ ҳеҷ яке надорад — вай ба ``dumpdata``, ба нусхаи захиравӣ, ба audit ва ба
ҷавоби ``GET`` бе ҳеҷ монеа меафтад. Аз ин рӯ ``services_overview``
``validate_settings`` дорад ва калиди ба сирр монандро РАД мекунад (422), на
«ниқоб мекунад»: ниқоб маънои онро дошт, ки сирр ҳамоно дар база нишастааст.

*** ЧАРО ``is_demo`` МАЙДОНИ ВОҚЕӢ АСТ, НА ЭЗОҲ ***

Маълумоти намоишӣ дар базаи ҳақиқӣ хатарноктарин навъи дурӯғ аст: касе
ҳисоботро мебинад ва намедонад, ки сатр аз ``seed_integrations`` омадааст.
Майдон ҳатмист, дар API дида мешавад ва ``seed_integrations`` онро ҳамеша
``True`` мегузорад.
"""

from __future__ import annotations

from django.db import models

from apps.common.domain import InventoryModel

__all__ = ["CompanyIntegration", "CompanyIntegrationStatus"]


class CompanyIntegrationStatus(models.TextChoices):
    """Се ҳолат; яке аз онҳо дастӣ гузошта НАМЕШАВАД.

    ``connected``/``disconnected`` — қарори ОДАМ.
    ``error`` — хулосаи СИСТЕМА: ният «пайваст» аст, вале объекти пуштибон
    (``ApiKey``/``WebhookEndpoint``) нест ё фаъол нест. Одам онро гузошта
    наметавонад (``services_overview.validate_requested_status``), вагарна
    ҳолати хато ба тамғаи бемаънои дастӣ табдил меёфт.
    """

    CONNECTED = "connected", "Connected"
    DISCONNECTED = "disconnected", "Disconnected"
    ERROR = "error", "Error"


class CompanyIntegration(InventoryModel):
    #: Коди ``providers.PROVIDER_REGISTRY``. ``ChoiceField`` дар модел ҚАСДАН
    #: нест: реестр дар код зиндагӣ мекунад ва ҳамроҳ кардани он ба
    #: ``choices``-и модел ҳар илова шудани provider-ро ба мигратсия табдил
    #: медод. Тасдиқ дар қабати сервис аст ва коди ношинос ``422`` мегирад.
    provider_code = models.CharField(max_length=64)

    #: НИЯТи одам — ниг. docstring-и модул. Ҳолати ВОҚЕӢ ҳисоб мешавад.
    status = models.CharField(
        max_length=16,
        choices=CompanyIntegrationStatus.choices,
        default=CompanyIntegrationStatus.DISCONNECTED,
        db_index=True,
    )
    connected_at = models.DateTimeField(null=True, blank=True)
    last_sync_at = models.DateTimeField(null=True, blank=True)

    #: Танзимоти БЕХАТАР (харитаи майдон, тамға, коди шарик). ҲЕҶ сирр —
    #: ниг. docstring-и модул ва ``services_overview.validate_settings``.
    settings = models.JSONField(default=dict, blank=True)

    #: Оё сатр аз ``seed_integrations`` омадааст. Ҳатмӣ ва ошкор.
    is_demo = models.BooleanField(default=False, db_index=True)

    class Meta:
        db_table = "integrations_company_integration"
        ordering = ["provider_code"]
        constraints = [
            # Як provider — як пайваст дар ширкат. Ду сатри ``generic_webhook``
            # маънои онро медоданд, ки UI намедонад кадомашро нишон диҳад ва
            # ҳисоби ҳолат ду ҷавоби гуногун медод.
            #
            # ``condition``-и ``deleted_at__isnull=True`` ҲАТМИСТ (ҳамон
            # намунаи ``uq_subscription_one_per_company``): бе он пайванди як
            # бор ҳазфшуда роҳи бозсабтро АБАДӢ мебаст — ``DELETE`` дар ин
            # модел soft аст ва сатри мурда дар ҷадвал мемонад.
            models.UniqueConstraint(
                fields=["company", "provider_code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_company_integration_provider",
            ),
        ]
        indexes = [
            # Рӯйхати пайвастҳои ширкат бо филтри ҳолат — саҳифаи «Маркази
            # интегратсия».
            models.Index(fields=["company", "status"], name="ix_company_integration_status"),
        ]

    def __str__(self) -> str:
        return f"{self.provider_code} ({self.status})"
