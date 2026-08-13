"""Реестри қадамҳои онбординг — дар КОД, на дар база (Phase 11.3, §5).

*** ЧАРО РЕЕСТР ДАР КОД ***

Қадам як сатри маълумот нест: он як ШАРТи иҷрошавандаро дар бар мегирад
(``completion_check``). Агар қадамҳо дар ҷадвал мебуданд, ҳар tenant нусхаи
худро мегирифт ва саволи «оё ин ширкат қадами `first_project`-ро воқеан иҷро
кардааст?» ба муқоисаи сатрҳо табдил меёфт, на ба хониши ҳолати ВОҚЕИИ
домен. Дар база танҳо ПЕШРАФТ нигоҳ дошта мешавад (``CompanyOnboarding``),
на таърифи қадам.

*** ҚОИДАИ АСОСӢ: БЕ COMPLETION-И ҚАЛБАКӢ (§5) ***

``POST /onboarding/steps/{code}/complete/`` қадамро БЕ шарт «иҷрошуда»
намекунад. Ҳар қадам ``completion_check(company) -> bool`` дорад ва он ҳолати
ҲАҚИҚИИ доменро мехонад: оё лоиҳа ҳаст, оё даъватнома фиристода шуд, оё
логотип гузошта шуд. Бе ин қоида онбординг ба як рӯйхати checkbox-и ороишӣ
табдил меёфт: корбар «ҳама тайёр» мегирифт ва ба мизи кории ХОЛӢ меафтод.

*** ЧАРО `finish` ХУДРО НАМЕСАНҶАД ***

``finish`` қадами ҷамъбастист ва шарти он «ҳамаи қадамҳои ҲАТМИИ ДИГАР иҷро
шудаанд» мебошад. Агар он худро ба ҳисоб мегирифт, шарт даврӣ (циклӣ)
мешуд — аз ин рӯ ``_finish_ready`` худи ``finish``-ро аз рӯйхат мебарорад.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import TYPE_CHECKING

if TYPE_CHECKING:  # pragma: no cover — танҳо барои type checker
    from .models import Company


@dataclass(frozen=True)
class OnboardingStep:
    """Таърифи ЯК қадам. ``frozen`` — реестр дар runtime тағйир намеёбад."""

    code: str
    title_key: str
    description_key: str
    order: int
    required: bool
    #: Шарти ВОҚЕӢ. Танҳо ҳамин функсия қарор медиҳад, ки қадам иҷро шуд ё не.
    completion_check: Callable[[Company], bool]

    @property
    def can_skip(self) -> bool:
        """Танҳо қадами ғайриҳатмӣ ``skipped`` шуда метавонад."""
        return not self.required


# --- шартҳои воқеӣ -----------------------------------------------------------
def _profile_filled(company: Company) -> bool:
    """Профил: ақаллан як маълумоти ҳақиқӣ ғайр аз номи ҳатмӣ пур шудааст.

    Ном ҳангоми signup ҳатмист, бинобар ин он далели «профил пур шуд» нест.
    Реквизитҳо ва тамос маҳз он чизеанд, ки ширкат баъд илова мекунад.
    """
    return any(
        bool((getattr(company, field, "") or "").strip())
        for field in ("legal_name", "registration_number", "tax_number", "phone", "email")
    )


def _branding_applied(company: Company) -> bool:
    """Брендинг: логотип гузошта шуд ё рангҳои сайт аз пешфарз фарқ мекунанд.

    Ду манбаъ қасдан ҳарду қабул мешаванд: ширкате, ки сайти оммавӣ
    намехоҳад, ҳамоно логотипи худро дар мизи корӣ мегузорад ва набояд дар
    онбординг банд монад.
    """
    if company.logo_id is not None:
        return True
    site = getattr(company, "public_site", None)
    if site is None:
        return False
    if site.logo_id is not None or getattr(site, "logo_dark_id", None) is not None:
        return True
    from apps.public_site.models import PublicSiteSettings

    # Намунаи НАСАБТШУДА пешфарзи ҳар майдонро худи Django мегузорад — ин
    # роҳ аз кофтуков дар ``_meta`` кӯтоҳтар аст ва ҳангоми тағйири пешфарзи
    # ранг худ ба худ дуруст мемонад.
    reference = PublicSiteSettings()
    return any(
        getattr(site, field) != getattr(reference, field)
        for field in ("primary_color", "secondary_color", "accent_color")
    )


def _regional_set(company: Company) -> bool:
    """Минтақа: минтақаи вақт, асъор ва забон ҳар се қимати воқеӣ доранд.

    Ин ҷо ҳеҷ «байрақи тасдиқ» хонда намешавад: шарт маҳз ҳолати ҷории
    ширкатро мебинад. Ҳангоми signup ҳар се аз худи корбар меоянд.
    """
    return all(
        bool((getattr(company, field, "") or "").strip())
        for field in ("timezone", "base_currency", "default_language")
    )


def _team_invited(company: Company) -> bool:
    """Даста: даъватнома фиристода шуд ё дар ширкат зиёда аз як узв ҳаст."""
    from apps.memberships.models import Invitation, Membership

    if Invitation.objects.for_company(company).exists():
        return True
    return Membership.objects.for_company(company).count() > 1


def _first_project(company: Company) -> bool:
    from apps.projects.models import Project

    return Project.objects.for_company(company).exists()


def _modules_selected(company: Company) -> bool:
    """Модулҳо: обуна бо ақаллан як имконияти фаъол вуҷуд дорад.

    Пас аз signup ин шарт табиатан иҷро шудааст (план интихоб шуд). Барои
    ширкати мероси бе обуна — не, ва маҳз ҳамин дуруст аст: интихоби модул бе
    план маъно надорад.
    """
    from apps.subscriptions.models import Subscription

    subscription = (
        Subscription.objects.for_company(company).select_related("plan").order_by("-created_at")
    ).first()
    if subscription is None:
        return False
    return any(bool(value) for value in subscription.merged_entitlements().values())


def _website_ready(company: Company) -> bool:
    """Сайт: танзимот вуҷуд дорад ва аз ҳолати ``draft`` баромадааст."""
    site = getattr(company, "public_site", None)
    if site is None:
        return False
    from apps.public_site.models import PublicSiteSettings

    return site.status != PublicSiteSettings.Status.DRAFT


def _finish_ready(company: Company) -> bool:
    """Ҷамъбаст: ҳамаи қадамҳои ҲАТМИИ ДИГАР шарти худро қонеъ мекунанд."""
    return all(
        step.completion_check(company)
        for step in ONBOARDING_STEPS
        if step.required and step.code != FINISH_STEP
    )


FINISH_STEP = "finish"

#: Тартиб = тартиби намоиш дар UI. ``order`` ошкоро навишта мешавад, то
#: ҷойивазкунии сатр дар ин файл қарордоди мизоҷро хомӯшона нашиканад.
ONBOARDING_STEPS: tuple[OnboardingStep, ...] = (
    OnboardingStep(
        code="company_profile",
        title_key="onboarding.steps.company_profile.title",
        description_key="onboarding.steps.company_profile.description",
        order=1,
        required=True,
        completion_check=_profile_filled,
    ),
    OnboardingStep(
        code="branding",
        title_key="onboarding.steps.branding.title",
        description_key="onboarding.steps.branding.description",
        order=2,
        required=True,
        completion_check=_branding_applied,
    ),
    OnboardingStep(
        code="regional",
        title_key="onboarding.steps.regional.title",
        description_key="onboarding.steps.regional.description",
        order=3,
        required=True,
        completion_check=_regional_set,
    ),
    OnboardingStep(
        code="invite_team",
        title_key="onboarding.steps.invite_team.title",
        description_key="onboarding.steps.invite_team.description",
        order=4,
        required=True,
        completion_check=_team_invited,
    ),
    OnboardingStep(
        code="first_project",
        title_key="onboarding.steps.first_project.title",
        description_key="onboarding.steps.first_project.description",
        order=5,
        required=True,
        completion_check=_first_project,
    ),
    OnboardingStep(
        code="modules",
        title_key="onboarding.steps.modules.title",
        description_key="onboarding.steps.modules.description",
        order=6,
        required=True,
        completion_check=_modules_selected,
    ),
    # Ягона қадами ғайриҳатмӣ: сайти оммавӣ қарори ТИҶОРАТист, на техникӣ —
    # ширкате, ки танҳо мизи кориро мехоҳад, набояд дар онбординг банд монад.
    OnboardingStep(
        code="website",
        title_key="onboarding.steps.website.title",
        description_key="onboarding.steps.website.description",
        order=7,
        required=False,
        completion_check=_website_ready,
    ),
    OnboardingStep(
        code=FINISH_STEP,
        title_key="onboarding.steps.finish.title",
        description_key="onboarding.steps.finish.description",
        order=8,
        required=True,
        completion_check=_finish_ready,
    ),
)

#: Харитаи зуд барои роҳҳои ``/steps/{code}/…``.
ONBOARDING_STEP_MAP: dict[str, OnboardingStep] = {step.code: step for step in ONBOARDING_STEPS}

#: Кодҳо бо тартиби намоиш — ``current_step`` маҳз аз ҳамин рӯйхат меояд.
ONBOARDING_STEP_CODES: tuple[str, ...] = tuple(step.code for step in ONBOARDING_STEPS)

#: Танҳо қадамҳои ҲАТМӢ — ``finish`` онҳоро талаб мекунад.
REQUIRED_STEP_CODES: tuple[str, ...] = tuple(
    step.code for step in ONBOARDING_STEPS if step.required and step.code != FINISH_STEP
)


def get_step(code: str) -> OnboardingStep | None:
    return ONBOARDING_STEP_MAP.get(code)
