"""Қабати service-и дарахти WBS — сохтан, кӯчонидан, ҳолат ва шаблон (Phase 5.1).

*** ЧАРО ТАМОМИ МАНТИҚ ИН ҶОСТ, НА ДАР SERIALIZER ***

Дарахти WBS ду инварианти сахт дорад: `path`/`depth` бояд ҳамеша ба `parent`
мувофиқ бошанд ва дарахт ҳеҷ гоҳ давра нагирад. Serializer инро кафолат дода
наметавонад — ӯ на транзаксия дорад, на қулфи сатр, ва як воридкунии дуруст
ҳангоми кӯчонидани ҳамзамон боз ҳам дарахти шикастаро месозад. Барои ҳамин ҳар
mutation ин ҷо: қулф -> санҷиши version -> қоидаҳои домен -> навишт -> таърих.

*** ЧАРО `path` ВА НА РЕКУРСИЯ ***

Санҷиши «оё гиреҳи нав насли ман аст» роҳи табиии рекурсивӣ дорад, вале он дар
ҳар кӯчонидан `depth` маротиба ба база меравад ва дар дарахти воқеӣ (ҳазорҳо
гиреҳ) кӯчонидан ба амали намоён суст мубаддал мешавад. `path` занҷири
UUID-ҳои волидайн аст, бинобар ин ҳам санҷиши давра, ҳам ҳисоби баландии
зердарахт ва ҳам навсозии ҳамаи наслҳо ЯК пурсиш мешаванд.

*** ЧАРО ГИРЕҲ НЕСТ КАРДА НАМЕШАВАД ***

Ба гиреҳи WBS вазифа, ҳисобот ва ченкунии пешрафт часпидаанд. `DELETE` онҳоро
ё мекушт (`CASCADE`) ё дархостро бо хатои база меғалтонд (`PROTECT`). Ба ҷои
он `archived` — сатр мемонад, таърих мемонад, вале аз рӯйхати кор мебарояд.
"""

from __future__ import annotations

from decimal import Decimal, InvalidOperation
from typing import Any
from uuid import UUID, uuid4

from django.db import IntegrityError, transaction
from django.db.models import F, Max, QuerySet, Value
from django.db.models.functions import Concat, Substr
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check
from apps.projects.models import ConstructionStage, Project

from .models import MAX_WBS_DEPTH, ConstructionStatusHistory, WorkBreakdownNode
from .models_template import WbsTemplate, WbsTemplateApplication, WbsTemplateNode

#: Slug-и ягона барои audit ва `ConstructionStatusHistory.entity_type`.
ENTITY_TYPE = "construction_wbs_node"

_STATUS = WorkBreakdownNode.Status

#: Матритсаи гузариши ҳолати гиреҳ. Ин ҷо аст, на дар serializer — ҳамон
#: матритса аз PATCH, аз `archive/` ва аз ҳар service-и Phase 5.2+ истифода
#: мешавад ва ду нусхаи он ногузир аз ҳам ҷудо мешуданд.
#:
#: `completed -> draft` қасдан НЕСТ: гиреҳи иҷрошуда бояд аввал ба `active`
#: баргардад, то дар таърих ду сатри ошкоро монад ва «ба таври ноаён нақшаи
#: кӯҳна барқарор шуд» рӯй надиҳад.
STATUS_TRANSITIONS: dict[str, set[str]] = {
    _STATUS.DRAFT: {_STATUS.ACTIVE, _STATUS.ARCHIVED},
    _STATUS.ACTIVE: {_STATUS.DRAFT, _STATUS.COMPLETED, _STATUS.ARCHIVED},
    _STATUS.COMPLETED: {_STATUS.ACTIVE, _STATUS.ARCHIVED},
    _STATUS.ARCHIVED: {_STATUS.DRAFT},
}

#: Ҳадди суффикси кодҳои такрорӣ ҳангоми татбиқи шаблон. Ҳалқаи бе ҳад дар
#: маълумоти вайроншуда ба freeze-и дархост мубаддал мешавад.
_MAX_CODE_SUFFIX = 200


# --- ёридиҳандаҳои дарахт ----------------------------------------------------
def child_path(parent: WorkBreakdownNode | None) -> str:
    """`path`-и фарзанди гиреҳи додашуда (барои реша сатри холӣ)."""
    if parent is None:
        return ""
    return f"{parent.path}/{parent.id}"


def subtree_prefix(node: WorkBreakdownNode) -> str:
    """Префикси `path`-и ҳамаи наслҳои гиреҳ.

    Ҳар сегмент маҳз 36 аломати UUID аст, бинобар ин `startswith` бо ин
    префикс ҳеҷ гоҳ гиреҳи бегонаро намегирад — «нимсегмент» вуҷуд надорад.
    """
    return f"{node.path}/{node.id}"


def _subtree_rows(
    node: WorkBreakdownNode, *, include_deleted: bool = False
) -> QuerySet[WorkBreakdownNode]:
    manager = WorkBreakdownNode.all_objects if include_deleted else WorkBreakdownNode.objects
    return manager.for_company_id(node.company_id).filter(
        project_id=node.project_id, path__startswith=subtree_prefix(node)
    )


def descendants(node: WorkBreakdownNode) -> QuerySet[WorkBreakdownNode]:
    """Ҳамаи наслҳои ЗИНДАи гиреҳ бо ЯК пурсиши префиксӣ."""
    return _subtree_rows(node)


def subtree_height(node: WorkBreakdownNode) -> int:
    """Баландии зердарахт: 0 барои барг, 1 барои гиреҳи як сатҳ фарзанддошта.

    Сатрҳои soft-delete-шуда ҲАМ ба ҳисоб мераванд — қасдан. `ck_wbs_depth_bounded`
    дар сатҳи БАЗА ба ҳар сатр амал мекунад, новобаста аз `deleted_at`. Агар
    ин ҷо танҳо сатрҳои зинда шумурда мешуданд, кӯчонидан метавонист аз
    санҷиши мо гузарад ва баъд ҳамон транзаксияро бо `IntegrityError`-и
    норавшан афтонад.
    """
    deepest = _subtree_rows(node, include_deleted=True).aggregate(value=Max("depth"))["value"]
    if deepest is None:
        return 0
    return int(deepest) - int(node.depth)


def allowed_status_targets(current: str) -> set[str]:
    """Ҳолатҳои дастрас аз ҳолати ҷорӣ."""
    return set(STATUS_TRANSITIONS.get(current, set()))


def project_nodes(project: Project) -> QuerySet[WorkBreakdownNode]:
    """Дарахти лоиҳа бо тартиби детерминистӣ (реша -> барг)."""
    return (
        WorkBreakdownNode.objects.for_company_id(project.company_id)
        .filter(project_id=project.id)
        .select_related("parent", "stage", "responsible_user")
        .order_by("depth", "sort_order", "code")
    )


def _invalid_move(reason: str, **extra: Any) -> err.WbsMoveInvalid:
    return err.WbsMoveInvalid(details={"reason": reason, **extra})


def _decimal(value: Any, field: str) -> Decimal:
    """Ҳар миқдорро ба `Decimal` табдил медиҳад — `float` ҳеҷ гоҳ.

    Вазн ба ҳисоби пешрафт меравад; `float` ҳамон ҷамъро дар ду мошин ду хел
    мекунад ва фарқи 0.01% дар ҳисобот ба «пешрафт паст рафт» мубаддал мешавад.
    """
    if isinstance(value, Decimal):
        result = value
    else:
        try:
            result = Decimal(str(value))
        except (InvalidOperation, TypeError, ValueError) as exc:
            raise err.ValidationError(
                "Қимати рақамӣ нодуруст аст.", details={"field": field}
            ) from exc
    if result <= 0:
        raise err.ValidationError(
            "Вазн бояд аз сифр калон бошад.", details={"field": field, "value": str(result)}
        )
    return result


def _record_history(
    node: WorkBreakdownNode,
    *,
    from_status: str,
    to_status: str,
    actor: Any = None,
    reason: str = "",
    metadata: dict[str, Any] | None = None,
) -> ConstructionStatusHistory:
    return ConstructionStatusHistory.objects.create(
        company_id=node.company_id,
        entity_type=ENTITY_TYPE,
        entity_id=node.pk,
        project_id=node.project_id,
        from_status=from_status,
        to_status=to_status,
        reason=reason or "",
        changed_by=actor,
        metadata=metadata or {},
    )


def _audit(
    action: str,
    node: WorkBreakdownNode,
    *,
    actor: Any = None,
    old: dict[str, Any] | None = None,
    new: dict[str, Any] | None = None,
    reason: str = "",
    severity: str = "info",
    request: Any = None,
) -> None:
    audit.record(
        f"{ENTITY_TYPE}.{action}",
        company=node.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=node.pk,
        entity_label=str(node)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity=severity,
        request=request,
    )


def _load_parent(project: Project, parent: Any) -> WorkBreakdownNode | None:
    """Волидайнро дар доираи ҳамон ширкат ва ҳамон лоиҳа бор мекунад.

    Гиреҳи ширкати бегона 404 медиҳад (на 422): ҷавоб набояд фарқи «нест» ва
    «ҳаст, вале аз они шумо нест»-ро ошкор кунад.
    """
    if parent is None:
        return None
    node: WorkBreakdownNode | None
    if isinstance(parent, WorkBreakdownNode):
        node = parent
        if node.company_id != project.company_id:
            raise err.WbsNodeNotFound()
    else:
        try:
            pk = parent if isinstance(parent, UUID) else UUID(str(parent))
        except (TypeError, ValueError) as exc:
            raise err.WbsNodeNotFound() from exc
        node = WorkBreakdownNode.objects.for_company_id(project.company_id).filter(pk=pk).first()
    if node is None:
        raise err.WbsNodeNotFound()
    if node.project_id != project.id:
        raise _invalid_move("parent_other_project", parent=str(node.pk))
    if node.archived_at is not None or node.status == _STATUS.ARCHIVED:
        raise _invalid_move("parent_archived", parent=str(node.pk))
    return node


def _load_stage(project: Project, stage: Any) -> ConstructionStage | None:
    """Марҳилаи ихтиёриро месанҷад — вай бояд аз ҲАМОН лоиҳа бошад."""
    if stage is None:
        return None
    found: ConstructionStage | None
    if isinstance(stage, ConstructionStage):
        found = stage
    else:
        found = (
            ConstructionStage.objects.for_company_id(project.company_id)
            .filter(pk=stage, project_id=project.id)
            .first()
        )
    if found is None or found.project_id != project.id or found.company_id != project.company_id:
        raise err.ValidationError(
            "Марҳила ба ин лоиҳа тааллуқ надорад.", details={"field": "stage"}
        )
    return found


def _load_responsible_user(project: Project, user: Any) -> Any:
    """Масъул бояд узви ФАЪОЛИ ҳамон ширкат бошад.

    Санҷиш ин ҷост, на дар serializer: `User` модели tenant-owned НЕСТ,
    бинобар ин ID-и корбари ширкати бегона дар ҳеҷ queryset-и филтршуда
    «худ аз худ» ноаён намешавад — бе ин санҷиш таъини байни ширкатҳо
    имконпазир мебуд.
    """
    if user is None:
        return None
    from apps.memberships.models import Membership

    is_member = Membership.objects.filter(
        company_id=project.company_id, user=user, status=Membership.Status.ACTIVE
    ).exists()
    if not is_member:
        raise err.CrossTenantReference(
            "Масъул бояд узви фаъоли ҳамин ширкат бошад.",
            details={"field": "responsible_user", "entity": "user", "user_id": str(user.pk)},
        )
    return user


def _duplicate_code(code: str) -> err.ValidationError:
    return err.ValidationError(
        "Коди гиреҳ дар ин лоиҳа аллакай истифода шудааст.",
        details={"field": "code", "code": code},
    )


def _assert_code_free(project: Project, code: str, *, exclude_pk: Any = None) -> None:
    query = WorkBreakdownNode.objects.for_company_id(project.company_id).filter(
        project_id=project.id, code=code
    )
    if exclude_pk is not None:
        query = query.exclude(pk=exclude_pk)
    if query.exists():
        raise _duplicate_code(code)


# --- сохтани гиреҳ -----------------------------------------------------------
def create_node(
    project: Project,
    *,
    code: str,
    name: str,
    parent: Any = None,
    stage: Any = None,
    node_type: str = WorkBreakdownNode.NodeType.WORK_PACKAGE,
    description: str = "",
    sort_order: int | None = None,
    weight: Any = Decimal("1"),
    responsible_user: Any = None,
    actor: Any = None,
    request: Any = None,
) -> WorkBreakdownNode:
    """Гиреҳи нав месозад — `path`/`depth` аз волидайн ҳисоб мешаванд.

    `sort_order`-и додашуда эҳтиром мешавад; агар набошад, гиреҳ ба ОХИРИ
    ҳамсоягон меравад. Пешфарзи «0» намемонад, вагарна ҳар гиреҳи нав дар
    рӯйхат ба боло мепарид ва тартиби дастии корбар бемаъно мешуд.
    """
    code = (code or "").strip()
    name = (name or "").strip()
    if not code:
        raise err.ValidationError("Коди гиреҳ ҳатмист.", details={"field": "code"})
    if not name:
        raise err.ValidationError("Номи гиреҳ ҳатмист.", details={"field": "name"})
    if node_type not in WorkBreakdownNode.NodeType.values:
        raise err.ValidationError("Навъи гиреҳ нодуруст аст.", details={"field": "node_type"})
    weight_value = _decimal(weight, "weight")

    with transaction.atomic():
        parent_node = _load_parent(project, parent)
        stage_obj = _load_stage(project, stage)
        owner = _load_responsible_user(project, responsible_user)
        depth = 0 if parent_node is None else int(parent_node.depth) + 1
        if depth > MAX_WBS_DEPTH:
            raise _invalid_move("max_depth", depth=depth, max_depth=MAX_WBS_DEPTH)
        _assert_code_free(project, code)

        if sort_order is None:
            siblings = WorkBreakdownNode.objects.for_company_id(project.company_id).filter(
                project_id=project.id, parent=parent_node
            )
            highest = siblings.aggregate(value=Max("sort_order"))["value"]
            sort_order = 0 if highest is None else int(highest) + 1

        # `_assert_code_free` берун аз қулфи сатр кор мекунад (сатр ҳанӯз
        # вуҷуд надорад ва қулф кардани он имконнопазир аст), бинобар ин ду
        # дархости ҳамзамон бо ҳамон код ҳарду аз он мегузаранд ва
        # `uq_wbs_project_code` бозандаро мепартояд. Бе ин табдил корбар 500
        # мегирифт — на паёми фаҳмо. Savepoint-и дохилӣ лозим аст: пас аз
        # `IntegrityError` пайвастагӣ то rollback-и ошкоро истифоданашаванда
        # мемонад.
        try:
            with transaction.atomic():
                node = WorkBreakdownNode.objects.create(
                    company_id=project.company_id,
                    project=project,
                    stage=stage_obj,
                    parent=parent_node,
                    path=child_path(parent_node),
                    depth=depth,
                    node_type=node_type,
                    code=code,
                    name=name,
                    description=description or "",
                    sort_order=int(sort_order),
                    status=_STATUS.DRAFT,
                    weight=weight_value,
                    responsible_user=owner,
                    created_by=actor,
                    updated_by=actor,
                )
        except IntegrityError as exc:
            raise _duplicate_code(code) from exc
    _audit(
        "created",
        node,
        actor=actor,
        new={"code": node.code, "name": node.name, "parent": str(node.parent_id or "")},
        severity="notice",
        request=request,
    )
    return node


#: FK-ҳо дар суратгирии audit бо `_id` хонда мешаванд, то сабти таърих
#: пурсиши иловагӣ ба база наорад.
_FK_FIELDS = frozenset({"stage", "responsible_user"})


def _snapshot(node: WorkBreakdownNode, names: list[str]) -> dict[str, Any]:
    """Суратгирии майдонҳо барои audit — бидуни бор кардани объектҳои алоқаманд."""
    snapshot: dict[str, Any] = {}
    for name in names:
        value = getattr(node, f"{name}_id" if name in _FK_FIELDS else name)
        snapshot[name] = None if value is None else str(value)
    return snapshot


#: Майдонҳое, ки PATCH метавонад иваз кунад. `parent`, `path`, `depth` ва
#: `status` қасдан НЕСТанд — онҳо инварианти дарахтанд ва амали худро доранд.
UPDATABLE_FIELDS: tuple[str, ...] = (
    "stage",
    "node_type",
    "code",
    "name",
    "description",
    "sort_order",
    "weight",
    "responsible_user",
)


def update_node(
    node: WorkBreakdownNode,
    *,
    expected_version: int,
    actor: Any = None,
    request: Any = None,
    **fields: Any,
) -> WorkBreakdownNode:
    """Атрибутҳои гиреҳро бо қулфи сатр ва санҷиши version навсозӣ мекунад."""
    unknown = set(fields) - set(UPDATABLE_FIELDS)
    if unknown:
        raise err.ValidationError("Майдони номаълум.", details={"fields": sorted(unknown)})

    with transaction.atomic():
        locked = lock_and_check(
            WorkBreakdownNode,
            pk=node.pk,
            company=node.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        project = locked.project
        touched = [name for name in UPDATABLE_FIELDS if name in fields]
        before = _snapshot(locked, touched)
        changed: list[str] = []

        if "code" in fields:
            code = (fields["code"] or "").strip()
            if not code:
                raise err.ValidationError("Коди гиреҳ ҳатмист.", details={"field": "code"})
            _assert_code_free(project, code, exclude_pk=locked.pk)
            locked.code = code
            changed.append("code")
        if "name" in fields:
            name = (fields["name"] or "").strip()
            if not name:
                raise err.ValidationError("Номи гиреҳ ҳатмист.", details={"field": "name"})
            locked.name = name
            changed.append("name")
        if "node_type" in fields:
            node_type = fields["node_type"]
            if node_type not in WorkBreakdownNode.NodeType.values:
                raise err.ValidationError(
                    "Навъи гиреҳ нодуруст аст.", details={"field": "node_type"}
                )
            locked.node_type = node_type
            changed.append("node_type")
        if "description" in fields:
            locked.description = fields["description"] or ""
            changed.append("description")
        if "sort_order" in fields:
            locked.sort_order = int(fields["sort_order"])
            changed.append("sort_order")
        if "weight" in fields:
            locked.weight = _decimal(fields["weight"], "weight")
            changed.append("weight")
        if "stage" in fields:
            locked.stage = _load_stage(project, fields["stage"])
            changed.append("stage")
        if "responsible_user" in fields:
            locked.responsible_user = _load_responsible_user(project, fields["responsible_user"])
            changed.append("responsible_user")

        locked.updated_by = actor
        locked.row_version += 1
        # Ҳамон race, ки дар `create_node`: `_assert_code_free` сатри РАҚИБРО
        # қулф карда наметавонад — санҷиши охирин `uq_wbs_project_code` аст.
        try:
            with transaction.atomic():
                locked.save(update_fields=[*changed, "updated_by", "row_version", "updated_at"])
        except IntegrityError as exc:
            raise _duplicate_code(str(locked.code)) from exc

    _audit(
        "updated",
        locked,
        actor=actor,
        old=before,
        new=_snapshot(locked, touched),
        request=request,
    )
    return locked


# --- кӯчонидани гиреҳ --------------------------------------------------------
def move_node(
    node: WorkBreakdownNode,
    new_parent: Any,
    *,
    expected_version: int,
    actor: Any = None,
    reason: str = "",
    request: Any = None,
) -> WorkBreakdownNode:
    """Гиреҳро бо тамоми зердарахташ ба волидайни нав мекӯчонад.

    Ҳамааш ЯК транзаксия аст ва зердарахт бо ЯК `UPDATE` навсозӣ мешавад:
    `path`-и кӯҳна бо нав иваз ва `depth` ба фарқият ҷобаҷо мегардад. Ҳалқаи
    Python бар рӯи наслҳо дар дарахти калон ҳазорҳо `UPDATE` мезад ва қулфро
    он қадар дароз нигоҳ медошт, ки кӯчонидани ҳамзамон deadlock мегирифт.

    `row_version`-и ҳамаи наслҳо низ як воҳид меафзояд: `path`-и онҳо воқеан
    иваз шуд, ва муҳаррири дигар, ки нусхаи кӯҳна дорад, бояд 409 гирад, на
    хомӯшона болои сохтори нав нависад.
    """
    company_id = node.company_id
    with transaction.atomic():
        locked = lock_and_check(
            WorkBreakdownNode,
            pk=node.pk,
            company=node.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        project = locked.project
        parent_node = _load_parent(project, new_parent)

        if parent_node is not None:
            if parent_node.pk == locked.pk:
                # Худ ба худ — ҳамон давраи вайронкунанда, танҳо дарозиаш нол.
                raise err.WbsCycleDetected(details={"reason": "self", "node": str(locked.pk)})
            if parent_node.path.startswith(subtree_prefix(locked)):
                raise err.WbsCycleDetected(
                    details={
                        "reason": "descendant",
                        "node": str(locked.pk),
                        "new_parent": str(parent_node.pk),
                    }
                )

        if locked.parent_id == (parent_node.pk if parent_node else None):
            # Идемпотент: такрори ҳамон дархост версияро беҳуда намебардорад.
            return locked

        new_depth = 0 if parent_node is None else int(parent_node.depth) + 1
        height = subtree_height(locked)
        if new_depth + height > MAX_WBS_DEPTH:
            raise _invalid_move(
                "max_depth",
                depth=new_depth,
                subtree_height=height,
                max_depth=MAX_WBS_DEPTH,
            )

        old_prefix = subtree_prefix(locked)
        old_parent_id = locked.parent_id
        old_depth = int(locked.depth)
        new_path = child_path(parent_node)
        delta = new_depth - old_depth

        locked.parent = parent_node
        locked.path = new_path
        locked.depth = new_depth
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=["parent", "path", "depth", "updated_by", "row_version", "updated_at"]
        )

        new_prefix = subtree_prefix(locked)
        if delta or new_prefix != old_prefix:
            # `all_objects` — сатри soft-delete-шуда низ бояд `path`-и дурустро
            # гирад: вагарна барқарорсозии он гиреҳро дар шохаи КӮҲНА мегузошт.
            WorkBreakdownNode.all_objects.for_company_id(company_id).filter(
                project_id=locked.project_id, path__startswith=old_prefix
            ).update(
                path=Concat(Value(new_prefix), Substr("path", len(old_prefix) + 1)),
                depth=F("depth") + delta,
                row_version=F("row_version") + 1,
                updated_at=timezone.now(),
            )

    _audit(
        "moved",
        locked,
        actor=actor,
        old={"parent": str(old_parent_id or ""), "depth": old_depth},
        new={"parent": str(locked.parent_id or ""), "depth": locked.depth},
        reason=reason,
        severity="notice",
        request=request,
    )
    return locked


# --- ҳолат ва бойгонӣ --------------------------------------------------------
def active_children(node: WorkBreakdownNode) -> QuerySet[WorkBreakdownNode]:
    """Фарзандони бевоситаи ҳанӯз ФАЪОЛ (на бойгонӣ, на нестшуда)."""
    return (
        WorkBreakdownNode.objects.for_company_id(node.company_id)
        .filter(project_id=node.project_id, parent_id=node.pk, archived_at__isnull=True)
        .exclude(status=_STATUS.ARCHIVED)
    )


def change_status(
    node: WorkBreakdownNode,
    *,
    to_status: str,
    expected_version: int,
    actor: Any = None,
    reason: str = "",
    request: Any = None,
) -> tuple[WorkBreakdownNode, ConstructionStatusHistory]:
    """Ҳолати гиреҳро бо матритса, қулфи сатр ва таърих иваз мекунад.

    Тартиб: қулф -> version -> матритса -> қоидаи домен -> навишт -> таърих.
    Санҷиши version маҳз дар дохили ҳамон транзаксия аст, ки менависад,
    бинобар ин байни санҷиш ва навишт race вуҷуд надорад.
    """
    if to_status not in WorkBreakdownNode.Status.values:
        raise err.ValidationError("Ҳолат нодуруст аст.", details={"field": "to_status"})

    with transaction.atomic():
        locked = lock_and_check(
            WorkBreakdownNode,
            pk=node.pk,
            company=node.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        current = locked.status
        if to_status == current:
            raise err.InvalidStatusTransition(
                details={"from": current, "to": to_status, "reason": "same_status"}
            )
        if to_status not in allowed_status_targets(current):
            raise err.InvalidStatusTransition(
                details={
                    "from": current,
                    "to": to_status,
                    "allowed": sorted(allowed_status_targets(current)),
                }
            )

        if to_status == _STATUS.ARCHIVED:
            blocking = list(active_children(locked).values_list("id", flat=True)[:20])
            if blocking:
                # Бойгонии волидайн бо фарзанди зинда дарахти «ятим» месохт:
                # кор дар рӯйхат мемонд, вале сарлавҳаи он гум мешуд.
                raise _invalid_move("active_children", active_children=[str(pk) for pk in blocking])
        elif current == _STATUS.ARCHIVED and locked.parent_id is not None:
            parent = (
                WorkBreakdownNode.objects.for_company_id(locked.company_id)
                .filter(pk=locked.parent_id)
                .first()
            )
            if parent is not None and (
                parent.archived_at is not None or parent.status == _STATUS.ARCHIVED
            ):
                raise _invalid_move("parent_archived", parent=str(parent.pk))

        locked.status = to_status
        locked.archived_at = timezone.now() if to_status == _STATUS.ARCHIVED else None
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=[
                "status",
                "archived_at",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        history = _record_history(
            locked,
            from_status=current,
            to_status=to_status,
            actor=actor,
            reason=reason,
            metadata={"source": "api"},
        )

    _audit(
        "status_changed",
        locked,
        actor=actor,
        old={"status": current},
        new={"status": to_status},
        reason=reason,
        severity="warning" if to_status == _STATUS.ARCHIVED else "notice",
        request=request,
    )
    return locked, history


def archive_node(
    node: WorkBreakdownNode,
    *,
    expected_version: int,
    actor: Any = None,
    reason: str = "",
    request: Any = None,
) -> tuple[WorkBreakdownNode, ConstructionStatusHistory]:
    """Гиреҳро бойгонӣ мекунад — фарзанди ФАЪОЛ инро манъ мекунад.

    Ҳеҷ гоҳ `delete`: ба гиреҳ вазифа ва ченкунӣ часпидаанд ва нест кардани он
    таърихи иҷроро бе ҳеҷ роҳи барқарорсозӣ мекушт.
    """
    return change_status(
        node,
        to_status=_STATUS.ARCHIVED,
        expected_version=expected_version,
        actor=actor,
        reason=reason,
        request=request,
    )


# --- тартиби ҳамсоягон -------------------------------------------------------
def reorder(
    parent: WorkBreakdownNode | None,
    ordered_ids: list[Any],
    *,
    project: Project | None = None,
    actor: Any = None,
    request: Any = None,
) -> list[WorkBreakdownNode]:
    """Тартиби фарзандони бевоситаро аз нав месозад — детерминистӣ ва пурра.

    Рӯйхат бояд МАҲЗ ҳамаи фарзандони ФАЪОЛ бошад, на зермаҷмӯъ. Ин худаш
    ҳимояи рақобат аст: агар ҳамкор дар ҳамон лаҳза фарзанди нав илова ё
    бойгонӣ карда бошад, маҷмӯаҳо мувофиқ намеоянд ва дархост 422 мегирад — ба
    ҷои он ки гиреҳи нав бо `sort_order`-и такрорӣ дар ҷои тасодуфӣ монад.

    Гиреҳҳои БОЙГОНӢ ба ҳисоб намераванд: клиент онҳоро дар рӯйхат намебинад
    ва талаб кардани ID-и ноаён тартибро аз UI ғайриимкон мекард.
    """
    target_project: Project
    if parent is not None:
        target_project = parent.project
        if project is not None and parent.project_id != project.id:
            raise _invalid_move("parent_other_project", parent=str(parent.pk))
    elif project is not None:
        target_project = project
    else:
        raise err.ValidationError(
            "Барои тартиби решагӣ лоиҳа ҳатмист.", details={"field": "project"}
        )

    try:
        wanted = [uid if isinstance(uid, UUID) else UUID(str(uid)) for uid in ordered_ids]
    except (TypeError, ValueError) as exc:
        raise err.ValidationError(
            "Рӯйхати гиреҳҳо нодуруст аст.", details={"field": "ordered_ids"}
        ) from exc
    if len(wanted) != len(set(wanted)):
        raise err.ValidationError("Рӯйхати гиреҳҳо такрор дорад.", details={"field": "ordered_ids"})

    with transaction.atomic():
        siblings = list(
            WorkBreakdownNode.objects.for_company_id(target_project.company_id)
            .filter(project_id=target_project.id, parent=parent, archived_at__isnull=True)
            .exclude(status=_STATUS.ARCHIVED)
            .select_for_update()
            .order_by("sort_order", "code")
        )
        current_ids = {row.pk for row in siblings}
        if current_ids != set(wanted):
            raise _invalid_move(
                "sibling_set_mismatch",
                expected=[str(pk) for pk in sorted(current_ids, key=str)],
                received=[str(pk) for pk in wanted],
            )
        by_id = {row.pk: row for row in siblings}
        ordered: list[WorkBreakdownNode] = []
        for index, pk in enumerate(wanted):
            row = by_id[pk]
            if row.sort_order != index:
                row.sort_order = index
                row.updated_by = actor
                row.row_version += 1
                row.save(update_fields=["sort_order", "updated_by", "row_version", "updated_at"])
            ordered.append(row)

    audit.record(
        f"{ENTITY_TYPE}.reordered",
        company=target_project.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=parent.pk if parent is not None else target_project.id,
        entity_label=(str(parent) if parent is not None else str(target_project))[:255],
        new_values={"order": [str(row.pk) for row in ordered]},
        severity="notice",
        request=request,
    )
    return ordered


# --- шаблонҳо ----------------------------------------------------------------
def _allocate_code(desired: str, taken: set[str]) -> str:
    """Коди озод меёбад; ҳангоми бархӯрд суффикси `-2`, `-3` … илова мешавад.

    Код дар доираи лоиҳа ягона аст ва шаблон ин чизро дониста наметавонад,
    бинобар ин бархӯрд ҳолати ОДӢ аст, на хато: татбиқи дуюми ҳамон шаблон ба
    ҳамон лоиҳа набояд бо 409 биафтад.
    """
    if desired not in taken:
        taken.add(desired)
        return desired
    for index in range(2, _MAX_CODE_SUFFIX + 1):
        suffix = f"-{index}"
        candidate = f"{desired[: 64 - len(suffix)]}{suffix}"
        if candidate not in taken:
            taken.add(candidate)
            return candidate
    raise err.ValidationError(
        "Коди озод барои шаблон ёфт нашуд.", details={"field": "code", "code": desired}
    )


def _template_plan(
    template: WbsTemplate,
    project: Project,
    parent_node: WorkBreakdownNode | None,
) -> tuple[list[WbsTemplateNode], dict[str, str], int]:
    """Нақшаи татбиқ: гиреҳҳои шаблон, кодҳои ниҳоӣ ва умқи натиҷавӣ."""
    template_nodes = list(
        WbsTemplateNode.objects.for_company_id(template.company_id)
        .filter(template_id=template.id)
        .order_by("depth", "sort_order", "code")
    )
    if not template_nodes:
        raise err.ValidationError(
            "Шаблон гиреҳ надорад.", details={"field": "template", "template": str(template.id)}
        )
    base_depth = 0 if parent_node is None else int(parent_node.depth) + 1
    template_height = max(int(row.depth) for row in template_nodes)
    if base_depth + template_height > MAX_WBS_DEPTH:
        raise _invalid_move(
            "max_depth",
            depth=base_depth,
            template_height=template_height,
            max_depth=MAX_WBS_DEPTH,
        )

    taken = set(
        WorkBreakdownNode.objects.for_company_id(project.company_id)
        .filter(project_id=project.id)
        .values_list("code", flat=True)
    )
    code_map: dict[str, str] = {}
    for row in template_nodes:
        code_map[str(row.id)] = _allocate_code(row.code, taken)
    return template_nodes, code_map, base_depth


def default_idempotency_key(template: WbsTemplate, parent_node: WorkBreakdownNode | None) -> str:
    """Калиди пешфарз: ҳамон шаблон + ҳамон версия + ҳамон ҷои часпиш.

    Бе калид `retry`-и шабакавӣ дарахтро ду маротиба месохт ва такрор ҳамчун
    маълумоти дуруст (бо кодҳои `-2`) менамуд. Пешфарзи маънодор аз «калид
    ҳатмист» беҳтар аст: он ҳолати хатарнокро дар ҳама ҳолат мебандад.
    """
    anchor = str(parent_node.pk) if parent_node is not None else "root"
    return f"{template.id}:{template.version}:{anchor}"


def apply_template(
    template: WbsTemplate,
    project: Project,
    *,
    dry_run: bool = True,
    parent: Any = None,
    stage: Any = None,
    idempotency_key: str = "",
    actor: Any = None,
    request: Any = None,
) -> dict[str, Any]:
    """Шаблонро ба лоиҳа татбиқ мекунад (ё пешнамоиш медиҳад).

    `dry_run=True` ҳеҷ чиз наменависад ва маҳз ҳамон кодҳоеро бармегардонад,
    ки татбиқи воқеӣ месозад — пешнамоиш бояд ҳақиқатро гӯяд, вагарна арзиш
    надорад.

    Такрори татбиқ бо ҳамон калид ҳамон натиҷаро медиҳад ва ҳеҷ гиреҳи навро
    намесозад.
    """
    if template.company_id != project.company_id:
        # Ҳамчун 404: мавҷудияти шаблони ширкати дигар ошкор намешавад.
        raise err.ConstructionWrongTenant()
    if not template.is_active:
        raise err.ValidationError(
            "Шаблон фаъол нест.", details={"field": "template", "template": str(template.id)}
        )

    parent_node = _load_parent(project, parent)
    stage_obj = _load_stage(project, stage)
    key = (idempotency_key or "").strip() or default_idempotency_key(template, parent_node)

    if dry_run:
        template_nodes, code_map, base_depth = _template_plan(template, project, parent_node)
        return {
            "dry_run": True,
            "already_applied": False,
            "template_id": template.id,
            "template_version": template.version,
            "project_id": project.id,
            "parent_id": parent_node.pk if parent_node is not None else None,
            "idempotency_key": key,
            "created_count": len(template_nodes),
            "renamed_codes": {
                row.code: code_map[str(row.id)]
                for row in template_nodes
                if code_map[str(row.id)] != row.code
            },
            "items": _plan_items(template_nodes, code_map, base_depth, node_ids={}),
        }

    try:
        application, created = _create_application(
            template, project, parent_node, stage_obj, key=key, actor=actor
        )
    except IntegrityError:
        # Ду дархости ҳамзамон бо ҲАМОН калид: `select_for_update` сатри ҳанӯз
        # НАБУДАРО қулф карда наметавонад, бинобар ин ҳимояи охирин index-и
        # ягона аст. Бозанда бояд ҳамон ҷавоби идемпотентиро гирад, на 500 —
        # вагарна retry-и шабакавӣ ба хатои тасодуфӣ мубаддал мешуд.
        winner = (
            WbsTemplateApplication.objects.for_company_id(project.company_id)
            .filter(project_id=project.id, idempotency_key=key)
            .first()
        )
        if winner is None:
            raise
        return _applied_payload(winner, already_applied=True)
    if not created:
        return _applied_payload(application, already_applied=True)

    audit.record(
        "construction_wbs_template.applied",
        company=project.company,
        actor=actor,
        entity_type="construction_wbs_template",
        entity_id=template.pk,
        entity_label=str(template)[:255],
        new_values={
            "project": str(project.id),
            "created_count": application.created_count,
            "idempotency_key": key,
        },
        severity="notice",
        request=request,
    )
    return _applied_payload(application, already_applied=False)


def _create_application(
    template: WbsTemplate,
    project: Project,
    parent_node: WorkBreakdownNode | None,
    stage_obj: ConstructionStage | None,
    *,
    key: str,
    actor: Any,
) -> tuple[WbsTemplateApplication, bool]:
    """Дарахтро месозад ва сатри татбиқро менависад.

    Бармегардонад `(application, created)`; `created=False` маънои онро дорад,
    ки калид аллакай истифода шудааст ва ҳеҷ гиреҳ сохта нашуд.
    """
    with transaction.atomic():
        existing = (
            WbsTemplateApplication.objects.for_company_id(project.company_id)
            .select_for_update()
            .filter(project_id=project.id, idempotency_key=key)
            .first()
        )
        if existing is not None:
            return existing, False

        template_nodes, code_map, base_depth = _template_plan(template, project, parent_node)
        base_path = child_path(parent_node)
        # Решаҳои шаблон ба ОХИРИ ҳамсоягони мавҷуда мераванд — ҳам дар решаи
        # лоиҳа, ҳам дар зери волидайни ВОҚЕӢ. Ҳисоб набояд танҳо барои реша
        # бошад: агар `base_sort` барои волидайни фарзанддор `0` мемонд,
        # гиреҳҳои шаблон `sort_order`-и фарзандони мавҷударо такрор мекарданд
        # ва бо `Meta.ordering = [project, path, sort_order, code]` дар БАЙНИ
        # онҳо печида менамуданд. `parent=None` худаш ба `parent IS NULL`
        # табдил мешавад, бинобар ин ду шоха лозим нест.
        highest = (
            WorkBreakdownNode.objects.for_company_id(project.company_id)
            .filter(project_id=project.id, parent=parent_node)
            .aggregate(value=Max("sort_order"))["value"]
        )
        base_sort = 0 if highest is None else int(highest) + 1

        created: dict[str, WorkBreakdownNode] = {}
        rows: list[WorkBreakdownNode] = []
        for row in template_nodes:
            template_parent_id = str(row.parent_id) if row.parent_id else ""
            if template_parent_id:
                node_parent = created.get(template_parent_id)
                if node_parent is None:
                    # Дарахти шаблон вайрон аст (волидайн пас аз фарзанд).
                    raise _invalid_move("template_tree_broken", node=str(row.id))
                node_path = f"{node_parent.path}/{node_parent.id}"
                node_depth = int(node_parent.depth) + 1
                node_sort = int(row.sort_order)
            else:
                node_parent = parent_node
                node_path = base_path
                node_depth = base_depth
                node_sort = base_sort + int(row.sort_order)
            node = WorkBreakdownNode(
                id=uuid4(),
                company_id=project.company_id,
                project_id=project.id,
                stage=stage_obj,
                parent=node_parent,
                path=node_path,
                depth=node_depth,
                node_type=row.node_type,
                code=code_map[str(row.id)],
                name=row.name,
                description=row.description,
                sort_order=node_sort,
                status=_STATUS.DRAFT,
                weight=row.weight,
                created_by=actor,
                updated_by=actor,
            )
            created[str(row.id)] = node
            rows.append(node)

        # Нақшаи кодҳо (`taken`) берун аз ҳар қулф гирифта шуд, бинобар ин
        # дархости ҳамзамон метавонад ҳамон кодро пеш аз мо созад. Ин ҳолати
        # ДОМЕН аст (клиент бояд такрор кунад), на хатои сервер — бе табдил
        # `bulk_create` ба 500 мерафт.
        try:
            with transaction.atomic():
                WorkBreakdownNode.objects.bulk_create(rows)
        except IntegrityError as exc:
            raise err.ValidationError(
                "Кодҳои шаблон бо гиреҳҳои мавҷуда бархӯрд карданд; такрор кунед.",
                details={"field": "code", "template": str(template.id)},
            ) from exc
        application = WbsTemplateApplication.objects.create(
            company_id=project.company_id,
            template=template,
            project_id=project.id,
            parent=parent_node,
            idempotency_key=key,
            template_version=template.version,
            created_count=len(rows),
            renamed_codes={
                row.code: code_map[str(row.id)]
                for row in template_nodes
                if code_map[str(row.id)] != row.code
            },
            root_node_ids=[
                str(created[str(row.id)].id) for row in template_nodes if not row.parent_id
            ],
            node_map={str(row.id): str(created[str(row.id)].id) for row in template_nodes},
            applied_by=actor,
        )
    return application, True


def _plan_items(
    template_nodes: list[WbsTemplateNode],
    code_map: dict[str, str],
    base_depth: int,
    *,
    node_ids: dict[str, str],
) -> list[dict[str, Any]]:
    return [
        {
            "template_node_id": row.id,
            "node_id": node_ids.get(str(row.id)) or None,
            "source_code": row.code,
            "code": code_map[str(row.id)],
            "renamed": code_map[str(row.id)] != row.code,
            "name": row.name,
            "node_type": row.node_type,
            "depth": base_depth + int(row.depth),
            "sort_order": int(row.sort_order),
            "weight": row.weight,
        }
        for row in template_nodes
    ]


def _applied_payload(
    application: WbsTemplateApplication, *, already_applied: bool
) -> dict[str, Any]:
    """Ҷавоби татбиқи воқеӣ — ҳам барои бори аввал, ҳам барои такрор.

    Барои такрор гиреҳҳо аз БАЗА хонда мешаванд, на аз кэши JSON: сатрҳо пас
    аз татбиқ метавонанд кӯчонида ё бойгонӣ шуда бошанд ва ҷавоби идемпотентӣ
    бояд ҳолати ВОҚЕИИ ҳозираро нишон диҳад, на суратгирии кӯҳнаро.
    """
    node_map: dict[str, str] = application.node_map or {}
    nodes = {
        str(row.id): row
        for row in WorkBreakdownNode.objects.for_company_id(application.company_id).filter(
            project_id=application.project_id, id__in=list(node_map.values())
        )
    }
    items: list[dict[str, Any]] = []
    for template_node_id, node_id in node_map.items():
        node = nodes.get(str(node_id))
        if node is None:
            continue
        items.append(
            {
                "template_node_id": template_node_id,
                "node_id": node.id,
                "source_code": next(
                    (
                        src
                        for src, dst in (application.renamed_codes or {}).items()
                        if dst == node.code
                    ),
                    node.code,
                ),
                "code": node.code,
                "renamed": node.code in set((application.renamed_codes or {}).values()),
                "name": node.name,
                "node_type": node.node_type,
                "depth": int(node.depth),
                "sort_order": int(node.sort_order),
                "weight": node.weight,
            }
        )
    items.sort(key=lambda item: (item["depth"], item["sort_order"], item["code"]))
    return {
        "dry_run": False,
        "already_applied": already_applied,
        "template_id": application.template_id,
        "template_version": application.template_version,
        "project_id": application.project_id,
        "parent_id": application.parent_id,
        "idempotency_key": application.idempotency_key,
        "created_count": application.created_count,
        "renamed_codes": application.renamed_codes or {},
        "items": items,
    }
