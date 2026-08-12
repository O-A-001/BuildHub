"""Ҳолати онбординги ширкат (Phase 11.3).

*** ЧАРО ЯК САТР БА ШИРКАТ, НА САТР БА ҚАДАМ ***

Ҷадвали «як сатр ба қадам» ҳар хондани ҳолатро ба ҳашт сатр ва як JOIN
табдил медод, дар ҳоле ки таърифи қадамҳо ҳамоно дар КОД аст
(``onboarding_steps``). Пешрафт бошад як чизи хурд ва пурра дар як ҷо
хондашаванда мебошад: рӯйхати кодҳои иҷрошуда ва рӯйхати кодҳои
партофташуда. Аз ин рӯ як сатр бо ду рӯйхати JSON нигоҳ дошта мешавад.

*** ЧАРО ``completed_steps`` ҲАҚИҚАТИ НИҲОӢ НЕСТ ***

Ин рӯйхат ТАСДИҚи корбар аст («ман ин қадамро дидам ва бастам»), на далели
он ки шарт иҷро шудааст. Далел ҳамеша аз ``completion_check(company)`` меояд
ва ҳангоми ҳар хониш аз нав ҳисоб мешавад. Маҳз барои ҳамин
``services_onboarding`` ҳеҷ гоҳ танҳо ба ин рӯйхат такя намекунад: агар
корбар лоиҳаи ягонаи худро баъдан нест кунад, қадам дар ҷавоб боз ``pending``
мешавад.
"""

from __future__ import annotations

from django.db import models

from apps.common.models import TenantOwnedModel


class CompanyOnboarding(TenantOwnedModel):
    """Пешрафти онбординги ЯГОНАИ ширкат."""

    class Status(models.TextChoices):
        NOT_STARTED = "not_started", "Not started"
        IN_PROGRESS = "in_progress", "In progress"
        COMPLETED = "completed", "Completed"
        # ``skipped`` дар сатҳи ТАМОМИ онбординг: ширкате, ки аз мигратсия
        # омад ё роҳбаладро намехоҳад. Аз ``skipped_steps`` (қадамҳои ҷудогона)
        # фарқ мекунад ва қасдан ҳамноманд — ҳарду «қарори ошкори корбар».
        SKIPPED = "skipped", "Skipped"

    status = models.CharField(max_length=20, choices=Status.choices, default=Status.NOT_STARTED)
    #: Кодҳои қадамҳои тасдиқшуда (тартиб = тартиби тасдиқ).
    completed_steps = models.JSONField(default=list, blank=True)
    #: Кодҳои қадамҳои ошкоро партофташуда (танҳо қадами ғайриҳатмӣ).
    skipped_steps = models.JSONField(default=list, blank=True)
    #: Қадами ҷорӣ — кэши хониш; манбаи ҳақиқат ҳамоно ҳисоби зинда аст.
    current_step = models.CharField(max_length=50, blank=True, default="")
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    #: Маълумоти муваққатии қадамҳо (кишвар/шаҳр аз signup, файли логотипи
    #: пеш аз tenant ва ғ.). Танҳо барои қиматҳои камхатар — ҳеҷ гоҳ барои
    #: назорати дастрасӣ (ҳамон қоидаи ``Company.settings``).
    context = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "companies_company_onboarding"
        constraints = [
            # Як сатр ба ширкат. Шарти ``deleted_at`` ҳамон қарордоди
            # ``Subscription``-ро такрор мекунад: сатри soft-delete-шуда
            # сохтани сатри навро намебандад.
            models.UniqueConstraint(
                fields=["company"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_onboarding_one_per_company",
            )
        ]

    @property
    def is_completed(self) -> bool:
        return self.status == self.Status.COMPLETED

    def __str__(self) -> str:
        return f"{self.company_id}:{self.status}"
