"""Қабати service-и маркази хароҷот (Phase 7.1).

*** ЧАРО ФАЙЛИ АЛОҲИДА ***

Ҳалли ҳадаф («kind → кадом сутун ва он ба кадом лоиҳа тааллуқ дорад») ҳашт
шоха ва ду инварианти домен дорад. Дар serializer ҷои он нест: ҳамон қоидаро
импорти маълумот ва мавҷҳои баъдии Phase 7 (тақсими хароҷот) даъват мекунанд
ва нусхаи дуюм ногузир аз аслаш ҷудо мешуд — ҳамон дарси
``construction/services_location.py``.

*** ДУ ИНВАРИАНТ ***

1. **Маҳз ЯК ҳадаф.** База инро бо ``ck_cost_center_kind_target`` мебандад,
   вале хатои база ба корбар ҳамчун 500 мерасид — ин ҷо он ба 422-и фаҳмо
   табдил меёбад.
2. **Ҳадаф ва лоиҳа як хеланд.** Ин чизест, ки база ДИДА НАМЕТАВОНАД: FK
   танҳо мавҷудияти сатрро месанҷад, на ба кадом лоиҳа тааллуқ доштани онро.
   Бе ин санҷиш маркази хароҷоти «лоиҳаи A» метавонист хароҷотро ба бинои
   «лоиҳаи B» бинависад ва ҳисоботи ҳарду лоиҳа хомӯшона нодуруст мешуд.
"""

from __future__ import annotations

from typing import Any

from django.db import transaction

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check
from apps.construction.models import WorkBreakdownNode
from apps.construction.models_task import ConstructionTask
from apps.projects.models import Project
from apps.properties.models import Block, Building, Floor
from apps.warehouse.models_stock import Warehouse

from .models_foundation import CostCenter

#: Slug-и ягона барои audit.
ENTITY_TYPE = "finance_cost_center"

_KIND = CostCenter.Kind

#: kind -> (номи сутуни ҳадаф, модели ҳадаф). ``department`` ин ҷо нест:
#: ҳадафи он сатри озод аст, на FK.
TARGET_FIELDS: dict[str, tuple[str, Any]] = {
    _KIND.PROJECT: ("project", Project),
    _KIND.BUILDING: ("building", Building),
    _KIND.BLOCK: ("block", Block),
    _KIND.FLOOR: ("floor", Floor),
    _KIND.WBS: ("wbs_node", WorkBreakdownNode),
    _KIND.TASK: ("task", ConstructionTask),
    _KIND.WAREHOUSE: ("warehouse", Warehouse),
}

#: Ҳамаи сутунҳои ҳадаф — барои санҷиши «ҳеҷ ҳадафи иловагӣ».
ALL_TARGET_FIELDS: tuple[str, ...] = (
    "project",
    "building",
    "block",
    "floor",
    "wbs_node",
    "task",
    "warehouse",
)


def _invalid(reason: str, **extra: Any) -> err.BusinessRuleViolation:
    return err.BusinessRuleViolation(
        "Маркази хароҷот нодуруст сохта шудааст.",
        details={"reason": reason, **extra},
    )


def _load_target(company, model, value: Any):
    """Ҳадафро дар доираи ҳамон ширкат бор мекунад; вагарна 404-и молия."""
    if isinstance(value, model):
        if value.company_id != company.id:
            raise err.FinanceWrongTenant()
        return value
    found = model.objects.for_company(company).filter(pk=value).first()
    if found is None:
        raise err.FinanceWrongTenant()
    return found


def target_project_id(kind: str, target: Any):
    """Лоиҳаи ҳадаф — сарчашмаи ягонаи ҳақиқат барои санҷиши cross-project.

    ``Block``/``Floor`` лоиҳаро бевосита надоранд, вале ҳарду ба ``Building``
    мечаспанд ва он лоиҳаро дорад. ``Warehouse`` метавонад умуман бе лоиҳа
    бошад (анбори марказӣ) — он гоҳ ``None``.
    """
    if kind == _KIND.PROJECT:
        return target.id
    if kind == _KIND.BUILDING:
        return target.project_id
    if kind in {_KIND.BLOCK, _KIND.FLOOR}:
        return target.building.project_id
    if kind in {_KIND.WBS, _KIND.TASK}:
        return target.project_id
    if kind == _KIND.WAREHOUSE:
        return target.project_id
    return None


def build_label(kind: str, target: Any, *, department: str = "") -> str:
    """Нишонаи хондашаванда барои UI/ҳисобот."""
    if kind == _KIND.DEPARTMENT:
        return department[:255]
    return f"{_KIND(kind).label}: {target}"[:255]


def resolve(company, *, kind: str, department: str = "", **targets: Any) -> dict[str, Any]:
    """``kind`` + ҳадафҳои додашударо ба маҷмӯи майдонҳои ВАЛИДӢ табдил медиҳад.

    Бармегардонад dict-и тайёр барои ``CostCenter(**fields)``: маҳз як сутуни
    ҳадаф пур, боқӣ ``None``, ``project`` аз худи ҳадаф гирифта шуда ва
    ``label`` сохта шудааст.
    """
    if kind not in CostCenter.Kind.values:
        raise err.ValidationError("Навъи маркази хароҷот нодуруст аст.", details={"field": "kind"})

    department = (department or "").strip()
    given = {name: targets.get(name) for name in ALL_TARGET_FIELDS}
    provided = {name for name, value in given.items() if value is not None}

    fields: dict[str, Any] = dict.fromkeys(ALL_TARGET_FIELDS)
    fields["department"] = ""

    if kind == _KIND.DEPARTMENT:
        if not department:
            raise _invalid("department_required")
        # Барои шӯъба ягон FK-и ҳадаф иҷозат нест — вагарна сатр ду ҳадаф
        # медошт ва ҷамъбаст онро ду бор мешумурд.
        extra = provided - {"project"}
        if extra:
            raise _invalid("extra_target", fields=sorted(extra))
        project = None
        if given["project"] is not None:
            project = _load_target(company, Project, given["project"])
            fields["project"] = project
        fields["department"] = department[:128]
        fields["label"] = build_label(kind, project, department=fields["department"])
        return fields

    if department:
        raise _invalid("department_not_allowed", kind=kind)

    field_name, model = TARGET_FIELDS[kind]
    raw = given[field_name]
    if raw is None:
        raise _invalid("target_required", kind=kind, expected=field_name)

    # `project` барои ҳамаи навъҳо (ба ҷуз худи `project`) СУТУНИ ДОИРА аст,
    # на ҳадаф: онро мо аз ҳадаф мегирем. Агар клиент онро низ фиристад, он
    # бояд бо лоиҳаи ҳадаф мувофиқ ояд — ниг. поён.
    extra = provided - {field_name, "project"}
    if extra:
        raise _invalid("extra_target", fields=sorted(extra))

    target = _load_target(company, model, raw)
    derived_project_id = target_project_id(kind, target)

    if given["project"] is not None and kind != _KIND.PROJECT:
        claimed = _load_target(company, Project, given["project"])
        if derived_project_id is not None and claimed.id != derived_project_id:
            raise _invalid(
                "cross_project",
                kind=kind,
                target_project=str(derived_project_id),
                claimed_project=str(claimed.id),
            )
        derived_project_id = claimed.id

    fields[field_name] = target
    if kind == _KIND.PROJECT:
        fields["project"] = target
    elif derived_project_id is not None:
        fields["project"] = (
            Project.objects.for_company(company).filter(pk=derived_project_id).first()
        )
        if fields["project"] is None:
            # Лоиҳаи ҳадаф ба ширкати дигар тааллуқ дорад — ҳамчун 404.
            raise err.FinanceWrongTenant()
    fields["label"] = build_label(kind, target)
    return fields


def _audit(
    action: str,
    center: CostCenter,
    *,
    actor=None,
    membership=None,
    old: dict[str, Any] | None = None,
    new: dict[str, Any] | None = None,
    severity: str = "info",
    request=None,
) -> None:
    audit.record(
        f"{ENTITY_TYPE}.{action}",
        company=center.company,
        actor=actor,
        membership=membership,
        entity_type=ENTITY_TYPE,
        entity_id=center.pk,
        entity_label=str(center)[:255],
        old_values=old,
        new_values=new,
        severity=severity,
        request=request,
    )


def create_cost_center(
    company,
    *,
    kind: str,
    department: str = "",
    label: str = "",
    is_active: bool = True,
    actor=None,
    membership=None,
    request=None,
    **targets: Any,
) -> CostCenter:
    """Маркази хароҷоти нав месозад — ҳадаф ва лоиҳа валид карда мешаванд."""
    fields = resolve(company, kind=kind, department=department, **targets)
    if label:
        fields["label"] = label[:255]
    with transaction.atomic():
        center = CostCenter.objects.create(
            company=company,
            kind=kind,
            is_active=bool(is_active),
            created_by=actor,
            updated_by=actor,
            **fields,
        )
    _audit(
        "created",
        center,
        actor=actor,
        membership=membership,
        new={"kind": center.kind, "label": center.label},
        severity="notice",
        request=request,
    )
    return center


def update_cost_center(
    center: CostCenter,
    *,
    expected_version: int,
    label: str | None = None,
    is_active: bool | None = None,
    actor=None,
    membership=None,
    request=None,
) -> CostCenter:
    """Танҳо ``label``/``is_active`` таҳрир мешаванд.

    【ЧАРО ҲАДАФ ТАҒЙИР НАМЕЁБАД】 маркази хароҷот дар ҳуҷҷатҳои аллакай
    сабтшуда ишора мешавад; иваз кардани ҳадафи он таърихи хароҷотро якбора
    ба ҷои дигар мекӯчонд, бе ҳеҷ сатри таърих. Маркази нав созед.
    """
    with transaction.atomic():
        locked = lock_and_check(
            CostCenter,
            pk=center.pk,
            company=center.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        before = {"label": locked.label, "is_active": locked.is_active}
        changed: list[str] = []
        if label is not None:
            locked.label = label[:255]
            changed.append("label")
        if is_active is not None:
            locked.is_active = bool(is_active)
            changed.append("is_active")
        if not changed:
            return locked
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=[*changed, "updated_by", "row_version", "updated_at"])

    _audit(
        "updated",
        locked,
        actor=actor,
        membership=membership,
        old=before,
        new={"label": locked.label, "is_active": locked.is_active},
        request=request,
    )
    return locked
