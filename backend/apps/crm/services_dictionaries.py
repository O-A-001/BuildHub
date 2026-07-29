"""Қабати хидматии луғатҳои CRM ва дастаҳои фурӯш.

Ин модул ЯГОНА манбаи ҳақиқат барои ``LeadSource``, ``LostReason``,
``ActivityType``, ``DealStage`` ва ``SalesTeam`` аст. Ҳеҷ view ё serializer
набояд ин сатрҳоро мустақиман нависад: ҳамаи қоидаҳои зерин маҳз дар ин ҷо
ҷамъ шудаанд, вагарна ҳар клиент (веб, import, интеграция) нусхаи худро месохт.

Чор қоидаи домен, ки тамоми модул атрофи онҳо сохта шудааст:

1. **Сатри ГЛОБАЛӢ (``company IS NULL``) танҳо хонда мешавад.** Онро платформа
   медиҳад ва он ба ҲАМАИ ширкатҳо тааллуқ дорад: як ширкат наметавонад номи
   «Сомона»-ро тағйир диҳад ва бо ин ҳисоботи ҳамаи ширкатҳои дигарро вайрон
   кунад. Ба ҷои таҳрир ширкат сатри ХУДРО бо ҳамон ``code`` месозад — ва он
   сатр дар ``resolve_stage`` бартарӣ мегирад (ҳамин механизми override аст).
2. **``is_system=True`` (``DealStage``) — устухонбандии қубур.** Ба ин
   марҳилаҳо мантиқи хидматӣ (конверсия, mark-won/lost, талаботи марҳила,
   ҳисобот) аз рӯи ``code`` мурочиат мекунад, бинобар ин ``code`` тағйир
   намеёбад ва марҳила ғайрифаъол карда намешавад. Танҳо намуди зоҳирӣ ва
   тартиб (``SYSTEM_EDITABLE_FIELDS``) иваз мешавад.
3. **``code`` дар доираи (company, code) ягона.** Такрор ``Conflict`` (409)
   медиҳад, на 500: ``IntegrityError``-и constraint ба ҳамон коди домен map
   мешавад, то ду роҳи ҳамон камбудӣ як ҷавоб диҳад.
4. **Ғайрифаъол (``is_active=False``) ҲАЗФ НЕСТ.** Сатр аз рӯйхати ПЕШФАРЗ
   мебарояд (то дар сабти НАВ интихоб нашавад), вале бо
   ``?include_inactive=true`` ва аз рӯи ID ҳамоно хонда мешавад — ба он lead ва
   deal-ҳои КӮҲНА истинод мекунанд ва бе он ҷадвали таърих «манбаи номаълум»
   нишон медод. Маҳз барои ҳамин ``DELETE`` умуман вуҷуд надорад.
"""

from __future__ import annotations

from typing import Any

from django.db import IntegrityError, transaction
from django.db.models import Q

from apps.audit import services as audit
from apps.common import exceptions as err

from .models import ActivityType, DealStage, LeadSource, LostReason, SalesTeam

# --- Иҷозатҳо ----------------------------------------------------------------
#: Хондани ҳамаи луғатҳо ва endpoint-ҳои ``meta`` — ба ҳамаи нақшҳои CRM.
#:
#: Агент бе ин иҷозат умуман наметавонад lead созад: форма рӯйхати манбаъ ва
#: марҳиларо аз ҳамин ҷо мегирад. Бинобар ин он ``low risk`` аст ва ба
#: ``sales_agent`` низ дода мешавад.
VIEW_PERMISSION = "crm_settings.view"

#: Идораи луғатҳо — ҳар кадом ҶУДО.
#:
#: Иҷозати ягонаи «идораи луғатҳо» дағал мебуд: тағйири ``DealStage`` шакли
#: тамоми қубури фурӯш ва ҳисоботро иваз мекунад, ҳол он ки илова кардани
#: манбаи нави lead амали ҳаррӯзаи маркетинг аст. Ҷудо кардан имкон медиҳад, ки
#: ҳар кадом ба нақши МУВОФИҚ дода шавад.
MANAGE_SOURCES_PERMISSION = "crm_settings.manage_sources"
MANAGE_STAGES_PERMISSION = "crm_settings.manage_stages"
MANAGE_LOST_REASONS_PERMISSION = "crm_settings.manage_lost_reasons"
MANAGE_TEAMS_PERMISSION = "crm_settings.manage_teams"
MANAGE_ACTIVITY_TYPES_PERMISSION = "crm_settings.manage_activity_types"

# --- Slug-и entity барои audit ------------------------------------------------
LEAD_SOURCE_ENTITY = "crm_lead_source"
LOST_REASON_ENTITY = "crm_lost_reason"
ACTIVITY_TYPE_ENTITY = "crm_activity_type"
DEAL_STAGE_ENTITY = "crm_deal_stage"
SALES_TEAM_ENTITY = "crm_sales_team"

#: Entity -> модел; барои тестҳо ва хониши берунӣ дар ЯК ҷо нигоҳ дошта мешавад.
DICTIONARY_MODELS: dict[str, Any] = {
    LEAD_SOURCE_ENTITY: LeadSource,
    LOST_REASON_ENTITY: LostReason,
    ACTIVITY_TYPE_ENTITY: ActivityType,
    DEAL_STAGE_ENTITY: DealStage,
}

#: Майдонҳое, ки дар сатри ``is_system=True`` тағйир ёфта метавонанд.
#:
#: Рӯйхати САФЕД, на сиёҳ: майдони НАВИ модел ба таври пешфарз БАСТА мемонад, то
#: касе тасодуфан ба ``DealStage`` майдони рафторие илова накунад, ки марҳилаи
#: системавиро аз дохил вайрон мекунад.
SYSTEM_EDITABLE_FIELDS: tuple[str, ...] = (
    "name",
    "description",
    "color",
    "icon",
    "sort_order",
)


# --- Хониш --------------------------------------------------------------------
def dictionary_queryset(model: Any, company, *, include_inactive: bool = False):
    """Сатрҳои дастраси луғат: ГЛОБАЛӢ (``company IS NULL``) + аз они ширкат.

    ``for_company`` вуҷуд надорад, зеро ин моделҳо ``TenantOwnedModel`` НЕСТАНД
    (``company`` метавонад NULL бошад). Доира ошкоро сохта мешавад — вагарна
    луғати ширкати ДИГАР ба рӯйхат меафтод.

    Тартиб ``sort_order`` -> ``code`` аст, на ``sort_order`` -> ``name``-и
    пешфарзи модел: ``name`` матни озоди ширкат аст ва тарҷумаи он тартиби
    рӯйхатро иваз мекард, ҳол он ки ``code`` устувор аст ва ҳамон як натиҷаро
    дар ҳар забон медиҳад.

    ``include_inactive=False`` (пешфарз) сатрҳои ғайрифаъолро пинҳон мекунад:
    онҳо барои интихоби НАВ дигар пешниҳод намешаванд. Вале сатр ҳазф нашудааст
    ва аз рӯи ID ҳамоно хонда мешавад — ниг. docstring-и модул.
    """
    queryset = model.objects.filter(Q(company__isnull=True) | Q(company=company))
    if not include_inactive:
        queryset = queryset.filter(is_active=True)
    return queryset.order_by("sort_order", "code")


def sales_team_queryset(company, *, include_inactive: bool = False):
    """Дастаҳои фурӯши ширкат. Сатри глобалӣ вуҷуд надорад.

    ``SalesTeam`` бар хилофи луғатҳо ``TenantOwnedModel`` аст: даста ҳамеша аз
    они як ширкат аст, зеро он ба корбарони ВОҚЕИИ ҳамон ширкат ишора мекунад.
    """
    queryset = SalesTeam.objects.for_company(company)
    if not include_inactive:
        queryset = queryset.filter(is_active=True)
    return queryset.order_by("name", "code")


# --- Муҳофизҳо ----------------------------------------------------------------
def guard_writable(entry: Any, *, entity: str) -> None:
    """Сатри глобалиро аз ҳар навиштан ҳимоя мекунад.

    ``validation_error`` (400) аст, на ``permission_denied``: масъала дар иҷозати
    корбар нест — ҳатто ``owner`` ин сатрро таҳрир карда наметавонад, зеро он ба
    ҳамаи ширкатҳо тааллуқ дорад. ``details`` роҳи ҲАЛРО нишон медиҳад: сатри
    худро бо ҳамон ``code`` созед, он глобалиро override мекунад.
    """
    if entry.company_id is None:
        raise err.ValidationError(
            "Сатри глобалии луғат танҳо хонда мешавад; барои ширкат сатри худро созед.",
            details={
                "reason": "global_dictionary_row_is_read_only",
                "entity": entity,
                "entity_id": str(entry.pk),
                "code": getattr(entry, "code", ""),
                "resolution": "create_company_row_with_same_code",
            },
        )


def guard_system(entry: Any, data: dict[str, Any], *, entity: str) -> None:
    """Сатри системавиро ҳимоя мекунад — танҳо ``SYSTEM_EDITABLE_FIELDS``.

    Танҳо тағйири ВОҚЕӢ рад мешавад: агар payload ҳамон қимати ҷориро дошта
    бошад (масалан клиент тамоми объектро бармегардонад), амал бемалол мегузарад.
    Вагарна ҳар ``PATCH``-и «ҳама майдонҳо»-и UI бе сабаб хато медод.

    Сабаби хато (``reason``) ҷудо карда мешавад, зеро вокуниши UI ба «код
    тағйир намеёбад» ва «марҳиларо хомӯш кардан мумкин нест» гуногун аст.
    """
    if not getattr(entry, "is_system", False):
        return
    changed = [name for name, value in data.items() if getattr(entry, name, None) != value]
    forbidden = sorted(set(changed) - set(SYSTEM_EDITABLE_FIELDS))
    if not forbidden:
        return
    if "code" in forbidden:
        reason = "system_dictionary_code_is_immutable"
        message = "Коди марҳилаи системавӣ тағйир намеёбад."
    elif "is_active" in forbidden:
        reason = "system_dictionary_cannot_be_deactivated"
        message = "Марҳилаи системавӣ ғайрифаъол карда намешавад."
    else:
        reason = "system_dictionary_field_is_immutable"
        message = "Ин майдони сатри системавӣ тағйир намеёбад."
    raise err.ValidationError(
        message,
        details={
            "reason": reason,
            "entity": entity,
            "entity_id": str(entry.pk),
            "fields": forbidden,
            "editable_fields": list(SYSTEM_EDITABLE_FIELDS),
        },
    )


def _duplicate_code(*, entity: str, code: str, existing_id: Any = None) -> err.Conflict:
    """Хатои устувори такрори ``code`` — ҳам аз санҷиш, ҳам аз ``IntegrityError``."""
    details: dict[str, Any] = {"reason": "duplicate_code", "entity": entity, "code": code}
    if existing_id is not None:
        details["existing_id"] = str(existing_id)
    return err.Conflict(
        "Дар ин ширкат сатри луғат бо ҳамин код аллакай вуҷуд дорад.", details=details
    )


def guard_unique_code(
    model: Any, company, code: str, *, entity: str, exclude_pk: Any = None
) -> None:
    """Такрори ``code``-ро дар доираи ЯК ширкат рад мекунад.

    Санҷиш танҳо сатрҳои ШИРКАТро мебинад ва ин қасдан аст: constraint-и база
    низ қисмист (``company IS NOT NULL``), бинобар ин ширкат ҳақ дорад сатри
    худро бо ҳамон ``code``-и сатри ГЛОБАЛӢ созад — маҳз ҳамин override аст.

    Ин санҷиш ҳимояи ЯГОНА нест: ду дархости ҳамзамон метавонанд ҳарду «такрор
    нест»-ро бинанд, ва он гоҳ ``uq_*_company_code`` дуюмашро рад мекунад. Барои
    ҳамин ``create_dictionary_entry``/``update_dictionary_entry`` (ва ҳамтоёни
    ``SalesTeam``) ``IntegrityError``-ро ба ҲАМИН хато map мекунанд — клиент дар
    ҳарду роҳ ҳамон як 409-ро мебинад, на 500.
    """
    queryset = model.objects.filter(company=company, code=code)
    if exclude_pk is not None:
        queryset = queryset.exclude(pk=exclude_pk)
    existing = queryset.first()
    if existing is not None:
        raise _duplicate_code(entity=entity, code=code, existing_id=existing.pk)


def _guard_active_member(company, user, *, field: str) -> None:
    """Корбар бояд узви ФАЪОЛИ ҳамон ширкат бошад.

    Санҷиш маҳз дар қабати service аст, на дар serializer: ID-и корбар (бар
    хилофи объекти tenant-owned) дар queryset-и филтршуда «худ аз худ» ноаён
    намешавад. Бе ин санҷиш ба даста корбари ширкати ДИГАРро дохил кардан мумкин
    мебуд — ва ӯ lead ва deal-ҳои дастаро дар рӯйхати худ медид.
    """
    if user is None:
        return
    from apps.memberships.models import Membership

    is_member = Membership.objects.filter(
        company=company, user=user, status=Membership.Status.ACTIVE
    ).exists()
    if not is_member:
        raise err.CrossTenantReference(
            "Аъзои даста бояд узви фаъоли ҳамин ширкат бошад.",
            details={"field": field, "entity": "user", "user_id": str(user.pk)},
        )


def _guard_same_company(company, obj, *, field: str) -> None:
    """Объекти истинодшуда бояд ба ҲАМОН tenant тааллуқ дошта бошад."""
    if obj is None:
        return
    if getattr(obj, "company_id", None) != company.id:
        raise err.CrossTenantReference(
            details={
                "field": field,
                "entity": obj.__class__.__name__.lower(),
                "entity_id": str(getattr(obj, "pk", "")),
            }
        )


# --- Аудит --------------------------------------------------------------------
def _audit(
    action: str,
    entry: Any,
    *,
    entity: str,
    company,
    actor,
    old: dict | None = None,
    new: dict | None = None,
) -> None:
    audit.record(
        f"{entity}.{action}",
        company=company,
        actor=actor,
        entity_type=entity,
        entity_id=entry.pk,
        entity_label=str(entry)[:255],
        old_values=old,
        new_values=new,
        severity="notice",
        source="service",
    )


def _snapshot(entry: Any, fields: list[str]) -> dict[str, Any]:
    """Қиматҳои майдонҳоро ба шакли JSON-бехатар меорад (барои журнал)."""
    out: dict[str, Any] = {}
    for name in fields:
        value = getattr(entry, name, None)
        if value is None or isinstance(value, (str, int, float, bool)):
            out[name] = value
        else:
            out[name] = str(getattr(value, "pk", value))
    return out


# --- Сохтан ва навсозии луғат -------------------------------------------------
def create_dictionary_entry(
    *,
    model: Any,
    company,
    data: dict[str, Any],
    entity: str,
    actor=None,
) -> Any:
    """Сатри НАВИ луғатро барои ШИРКАТ месозад.

    ``company`` ҳамеша аз контексти дархост меояд ва аз payload гирифта
    НАМЕШАВАД: вагарна клиент метавонист ``company=null`` фиристад ва сатри
    ГЛОБАЛӢ созад, ки онро ҳамаи ширкатҳои дигар мебинанд.

    ``is_system`` низ аз payload қабул намешавад — сатри системавиро танҳо
    ``ensure_system_deal_stages`` месозад, вагарна ширкат метавонист сатри
    «ҳазфнашаванда»-и худро сохта, худашро дар доми он монад.
    """
    payload = {key: value for key, value in data.items() if key not in ("company", "is_system")}
    code = str(payload.get("code", ""))
    guard_unique_code(model, company, code, entity=entity)
    try:
        with transaction.atomic():
            entry = model.objects.create(company=company, **payload)
    except IntegrityError as exc:
        # Ҳимояи ОХИРИН: ду дархости ҳамзамон ҳарду «такрор нест»-ро диданд.
        raise _duplicate_code(entity=entity, code=code) from exc
    _audit(
        "created",
        entry,
        entity=entity,
        company=company,
        actor=actor,
        new=_snapshot(entry, sorted(payload)),
    )
    return entry


def update_dictionary_entry(
    *,
    entry: Any,
    data: dict[str, Any],
    entity: str,
    actor=None,
) -> Any:
    """Сатри луғати ШИРКАТро таҳрир мекунад.

    Тартиб: ҳимояи сатри глобалӣ -> ҳимояи сатри системавӣ -> санҷиши такрори
    ``code`` -> навишт -> audit. Ҳар се муҳофиз ПЕШ аз навишт кор мекунанд, то
    сатр ҳатто қисман тағйир наёбад.
    """
    guard_writable(entry, entity=entity)
    guard_system(entry, data, entity=entity)
    payload = {key: value for key, value in data.items() if key not in ("company", "is_system")}
    if not payload:
        return entry
    if "code" in payload and payload["code"] != entry.code:
        guard_unique_code(
            type(entry), entry.company, str(payload["code"]), entity=entity, exclude_pk=entry.pk
        )
    fields = sorted(payload)
    old = _snapshot(entry, fields)
    for name, value in payload.items():
        setattr(entry, name, value)
    try:
        with transaction.atomic():
            entry.save(update_fields=[*fields, "updated_at"])
    except IntegrityError as exc:
        raise _duplicate_code(entity=entity, code=str(payload.get("code", entry.code))) from exc
    _audit(
        "updated",
        entry,
        entity=entity,
        company=entry.company,
        actor=actor,
        old=old,
        new=_snapshot(entry, fields),
    )
    return entry


# --- Дастаи фурӯш -------------------------------------------------------------
def _guard_team_links(company, *, manager=None, members=None, projects=None) -> None:
    """Ҳамаи истинодҳои даста бояд дар доираи ҲАМОН ширкат бошанд.

    ``manager`` низ санҷида мешавад, ҳарчанд он як корбари ягона аст: роҳбари
    даста ба ҳамаи lead ва deal-ҳои он дастрасии воқеӣ мегирад, бинобар ин
    сустии ин ҷо дақиқан ҳамон сӯрохие мешуд, ки санҷиши ``members`` мебандад.
    """
    _guard_active_member(company, manager, field="manager")
    for member in members or []:
        _guard_active_member(company, member, field="members")
    for project in projects or []:
        _guard_same_company(company, project, field="projects")


def create_sales_team(*, company, data: dict[str, Any], actor=None) -> SalesTeam:
    """Дастаи нави фурӯш — бо санҷиши пурраи tenant барои ҳар истинод."""
    payload = dict(data)
    members = list(payload.pop("members", []) or [])
    projects = list(payload.pop("projects", []) or [])
    manager = payload.get("manager")
    _guard_team_links(company, manager=manager, members=members, projects=projects)
    code = str(payload.get("code", ""))
    guard_unique_code(SalesTeam, company, code, entity=SALES_TEAM_ENTITY)
    try:
        with transaction.atomic():
            team = SalesTeam.objects.create(company=company, **payload)
            team.members.set(members)
            team.projects.set(projects)
    except IntegrityError as exc:
        raise _duplicate_code(entity=SALES_TEAM_ENTITY, code=code) from exc
    _audit(
        "created",
        team,
        entity=SALES_TEAM_ENTITY,
        company=company,
        actor=actor,
        new={
            **_snapshot(team, sorted(payload)),
            "members": [str(user.pk) for user in members],
            "projects": [str(project.pk) for project in projects],
        },
    )
    return team


def update_sales_team(*, team: SalesTeam, data: dict[str, Any], actor=None) -> SalesTeam:
    """Дастаро таҳрир мекунад; ``members``/``projects`` пурра иваз мешаванд.

    M2M-и нафиристодашуда ДАСТ НАРАСида мемонад: ``PATCH``-и бо танҳо ``name``
    набояд ҳамаи аъзоёни дастаро тоза кунад. Агар рӯйхат фиристода шавад, он
    пурра иваз мешавад (semantics-и ``PUT`` барои маҳз ҳамон майдон) — «илова/
    хориҷ кардани як нафар» амали ҷудогонаи оянда аст.
    """
    payload = dict(data)
    has_members = "members" in payload
    has_projects = "projects" in payload
    members = list(payload.pop("members", []) or [])
    projects = list(payload.pop("projects", []) or [])
    manager = payload.get("manager")
    _guard_team_links(
        team.company,
        manager=manager,
        members=members if has_members else [],
        projects=projects if has_projects else [],
    )
    if "code" in payload and payload["code"] != team.code:
        guard_unique_code(
            SalesTeam,
            team.company,
            str(payload["code"]),
            entity=SALES_TEAM_ENTITY,
            exclude_pk=team.pk,
        )
    fields = sorted(payload)
    old = _snapshot(team, fields)
    for name, value in payload.items():
        setattr(team, name, value)
    try:
        with transaction.atomic():
            if fields:
                team.save(update_fields=[*fields, "updated_at"])
            if has_members:
                team.members.set(members)
            if has_projects:
                team.projects.set(projects)
    except IntegrityError as exc:
        raise _duplicate_code(
            entity=SALES_TEAM_ENTITY, code=str(payload.get("code", team.code))
        ) from exc
    _audit(
        "updated",
        team,
        entity=SALES_TEAM_ENTITY,
        company=team.company,
        actor=actor,
        old=old,
        new=_snapshot(team, fields),
    )
    return team
