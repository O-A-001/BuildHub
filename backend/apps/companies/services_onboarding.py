"""Сервиси онбординг: ҳолат, тасдиқи қадам, партофтан ва ҷамъбаст (Phase 11.3).

*** ЯК ҚОИДА, КИ ҲАМА ЧИЗРО МУАЙЯН МЕКУНАД ***

Ҳеҷ қадам бе шарти ВОҚЕӢ ``completed`` намешавад. ``completed_steps``-и
модел танҳо тасдиқи корбар аст; далел ҳамеша аз
``OnboardingStep.completion_check(company)`` меояд ва дар ҳар хониш аз нав
ҳисоб мешавад. Аз ин рӯ:

* ``state()`` барои ҳар қадам ҲАМ ``status``-и сабтшуда ва ҲАМ ``satisfied``-и
  зиндаро бармегардонад — UI метавонад қадами «тасдиқшуда, вале акнун вайрон»-ро
  нишон диҳад;
* ``complete_step()`` пеш аз навиштан шартро месанҷад ва ҳангоми нокомӣ
  ``onboarding_step_invalid`` бо сабаби МОШИНӢ мепартояд;
* ``finish()`` ҳамаи қадамҳои ҳатмиро аз нав месанҷад — на рӯйхати сабтшударо.
"""

from __future__ import annotations

from typing import Any

from django.db import transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err

from .models import Company
from .models_onboarding import CompanyOnboarding
from .onboarding_steps import (
    FINISH_STEP,
    ONBOARDING_STEPS,
    REQUIRED_STEP_CODES,
    OnboardingStep,
    get_step,
)

#: Ҳолати як қадам дар ҷавоби API.
STATUS_PENDING = "pending"
STATUS_COMPLETED = "completed"
STATUS_SKIPPED = "skipped"


def get_or_create_onboarding(company: Company) -> CompanyOnboarding:
    """Сатри онбординги ширкат; lazy сохта мешавад.

    Lazy аст, зеро ширкатҳои то Phase 11 сохташуда сатр надоранд ва
    ``GET /onboarding/`` барои онҳо набояд 404 диҳад — роҳбалад барои ҳама
    дастрас аст.
    """
    onboarding = CompanyOnboarding.objects.for_company(company).first()
    if onboarding is not None:
        return onboarding
    return CompanyOnboarding.objects.create(
        company=company,
        status=CompanyOnboarding.Status.NOT_STARTED,
        current_step=ONBOARDING_STEPS[0].code,
    )


def _step_status(step: OnboardingStep, onboarding: CompanyOnboarding) -> str:
    if step.code in (onboarding.skipped_steps or []):
        return STATUS_SKIPPED
    if step.code in (onboarding.completed_steps or []):
        return STATUS_COMPLETED
    return STATUS_PENDING


def _first_pending(onboarding: CompanyOnboarding) -> str:
    """Қадами ҷории намоиш — аввалин қадами на-тасдиқшуда ва на-партофташуда.

    Пас аз хотима ҳамеша ``finish`` бармегардад: онбординги бастаро ба қадами
    ғайриҳатмии партофтанашуда (масалан ``website``) баргардонидан UI-ро ба
    ҳолати «тайёр, вале боз кушода» мебурд.
    """
    if onboarding.is_completed:
        return FINISH_STEP
    for step in ONBOARDING_STEPS:
        if _step_status(step, onboarding) == STATUS_PENDING:
            return step.code
    return FINISH_STEP


def state(company: Company, *, onboarding: CompanyOnboarding | None = None) -> dict[str, Any]:
    """Снапшоти пурраи ҳолат барои ``GET /api/v1/onboarding/``."""
    onboarding = onboarding or get_or_create_onboarding(company)
    steps: list[dict[str, Any]] = []
    completed_count = 0
    for step in ONBOARDING_STEPS:
        status = _step_status(step, onboarding)
        if status in (STATUS_COMPLETED, STATUS_SKIPPED):
            completed_count += 1
        steps.append(
            {
                "code": step.code,
                "title_key": step.title_key,
                "description_key": step.description_key,
                "order": step.order,
                "required": step.required,
                "status": status,
                # Шарти ЗИНДА — ҳамеша аз домен хонда мешавад, на аз рӯйхат.
                # Маҳз ин майдон ба UI имкон медиҳад тугмаи «тайёр»-ро танҳо
                # вақте фаъол кунад, ки амали воқеӣ иҷро шуда бошад.
                "satisfied": bool(step.completion_check(company)),
            }
        )
    total = len(ONBOARDING_STEPS)
    current = _first_pending(onboarding)
    if onboarding.current_step != current:
        onboarding.current_step = current
        onboarding.save(update_fields=["current_step", "updated_at"])
    return {
        "status": onboarding.status,
        "current_step": current,
        "completed_count": completed_count,
        "total": total,
        "progress_percent": round(completed_count * 100 / total) if total else 0,
        "started_at": onboarding.started_at,
        "completed_at": onboarding.completed_at,
        "steps": steps,
    }


def _touch_started(onboarding: CompanyOnboarding, fields: list[str]) -> None:
    if onboarding.started_at is None:
        onboarding.started_at = timezone.now()
        fields.append("started_at")
    if onboarding.status == CompanyOnboarding.Status.NOT_STARTED:
        onboarding.status = CompanyOnboarding.Status.IN_PROGRESS
        fields.append("status")


def _require_open(onboarding: CompanyOnboarding) -> None:
    if onboarding.is_completed:
        raise err.OnboardingAlreadyCompleted()


@transaction.atomic
def complete_step(company: Company, code: str, *, actor=None, request=None) -> dict[str, Any]:
    """Қадамро тасдиқ мекунад — ТАНҲО агар шарти воқеӣ иҷро шуда бошад."""
    step = get_step(code)
    if step is None:
        raise err.NotFound("Чунин қадами онбординг вуҷуд надорад.")
    onboarding = get_or_create_onboarding(company)
    _require_open(onboarding)

    if not step.completion_check(company):
        raise err.OnboardingStepInvalid(
            details={"step": step.code, "reason": "completion_check_failed"}
        )

    fields: list[str] = ["updated_at"]
    completed = list(onboarding.completed_steps or [])
    if step.code not in completed:
        completed.append(step.code)
        onboarding.completed_steps = completed
        fields.append("completed_steps")
    skipped = [c for c in (onboarding.skipped_steps or []) if c != step.code]
    if skipped != (onboarding.skipped_steps or []):
        onboarding.skipped_steps = skipped
        fields.append("skipped_steps")
    _touch_started(onboarding, fields)
    onboarding.save(update_fields=fields)

    audit.record(
        "onboarding.step_completed",
        company=company,
        actor=actor,
        entity_type="onboarding",
        entity_id=onboarding.pk,
        entity_label=step.code,
        new_values={"step": step.code},
        request=request,
    )
    return state(company, onboarding=onboarding)


@transaction.atomic
def skip_step(company: Company, code: str, *, actor=None, request=None) -> dict[str, Any]:
    """Қадами ҒАЙРИҲАТМИРО мепартояд. Қадами ҳатмӣ ҳеҷ гоҳ партофта намешавад."""
    step = get_step(code)
    if step is None:
        raise err.NotFound("Чунин қадами онбординг вуҷуд надорад.")
    onboarding = get_or_create_onboarding(company)
    _require_open(onboarding)

    if not step.can_skip:
        raise err.OnboardingStepInvalid(
            "Қадами ҳатмӣ партофта намешавад.",
            details={"step": step.code, "reason": "step_is_required"},
        )

    fields: list[str] = ["updated_at"]
    skipped = list(onboarding.skipped_steps or [])
    if step.code not in skipped:
        skipped.append(step.code)
        onboarding.skipped_steps = skipped
        fields.append("skipped_steps")
    _touch_started(onboarding, fields)
    onboarding.save(update_fields=fields)

    audit.record(
        "onboarding.step_skipped",
        company=company,
        actor=actor,
        entity_type="onboarding",
        entity_id=onboarding.pk,
        entity_label=step.code,
        new_values={"step": step.code},
        severity="notice",
        request=request,
    )
    return state(company, onboarding=onboarding)


@transaction.atomic
def finish(company: Company, *, actor=None, request=None) -> dict[str, Any]:
    """Онбордингро мебандад — ТАНҲО агар ҳамаи қадамҳои ҳатмӣ воқеан иҷро шуда бошанд.

    Рӯйхати ``completed_steps`` ин ҷо санҷида НАМЕШАВАД: он тасдиқи корбар аст.
    Шарт аз нав аз домен хонда мешавад, то «тасдиқ кардам, баъд лоиҳаро нест
    кардам» ба хотимаи қалбакӣ наанҷомад.
    """
    onboarding = get_or_create_onboarding(company)
    if onboarding.is_completed:
        raise err.OnboardingAlreadyCompleted()

    from .onboarding_steps import ONBOARDING_STEP_MAP

    unmet = [
        code
        for code in REQUIRED_STEP_CODES
        if not ONBOARDING_STEP_MAP[code].completion_check(company)
    ]
    if unmet:
        raise err.OnboardingStepInvalid(
            "Қадамҳои ҳатмӣ ҳанӯз иҷро нашудаанд.",
            details={"step": FINISH_STEP, "reason": "required_steps_incomplete", "pending": unmet},
        )

    completed = list(onboarding.completed_steps or [])
    for code in (*REQUIRED_STEP_CODES, FINISH_STEP):
        if code not in completed:
            completed.append(code)
    onboarding.completed_steps = completed
    onboarding.status = CompanyOnboarding.Status.COMPLETED
    onboarding.completed_at = timezone.now()
    onboarding.current_step = FINISH_STEP
    if onboarding.started_at is None:
        onboarding.started_at = onboarding.completed_at
    onboarding.save(
        update_fields=[
            "completed_steps",
            "status",
            "completed_at",
            "current_step",
            "started_at",
            "updated_at",
        ]
    )

    audit.record(
        "onboarding.completed",
        company=company,
        actor=actor,
        entity_type="onboarding",
        entity_id=onboarding.pk,
        new_values={"completed_steps": completed},
        severity="notice",
        request=request,
    )
    return state(company, onboarding=onboarding)
