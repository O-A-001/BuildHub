"""Қабати service-и дарахти кодҳои хароҷот (Phase 7.1).

*** ЧАРО ТАМОМИ МАНТИҚ ИН ҶОСТ, НА ДАР SERIALIZER ***

Дарахт ду инварианти сахт дорад: ``path``/``depth`` ҳамеша ба ``parent``
мувофиқанд ва давра ҳеҷ гоҳ ба вуҷуд намеояд. Serializer инро кафолат дода
наметавонад — ӯ на транзаксия дорад, на қулфи сатр, ва ду кӯчонидани
ҳамзамони дуруст боз ҳам дарахти шикастаро месозад. Барои ҳамин ҳар
mutation ин ҷост: қулф -> version -> қоидаи домен -> навишт -> audit.

*** ЧАРО ``path``, НА РЕКУРСИЯ ***

Ҳамон дарси ``construction/services_wbs.py``: санҷиши «оё волидайни нав насли
ман аст», ҳисоби баландии зердарахт ва навсозии ҳамаи наслон ҳар кадом ЯК
пурсиш мешаванд. Ҳар сегменти ``path`` маҳз 36 аломати UUID аст, бинобар ин
``startswith`` ҳеҷ гоҳ «нимсегмент»-и коди бегонаро намегирад.

*** ЧАРО КОДИ ИСТИФОДАШУДА ҲАЗФ НАМЕШАВАД ***

Ба коди хароҷот сатрҳои буҷет, ӯҳдадорӣ, ҳисобнома ва хароҷоти воқеӣ
мечаспанд. ``DELETE`` ё онҳоро ба хатои база мебурд, ё таърихи молиявиро бе
таснифот мемонд. Роҳи ягона — ``archive``: сатр мемонад, ҳисоботи кӯҳна кор
мекунад, вале код аз рӯйхати интихоб мебарояд.
"""

from __future__ import annotations

from collections.abc import Iterable
from decimal import Decimal
from typing import Any
from uuid import UUID

from django.db import IntegrityError, transaction
from django.db.models import F, Max, QuerySet, Value
from django.db.models.functions import Concat, Substr
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.utils.money import to_money
from apps.common.versioning import lock_and_check

from .models_foundation import MAX_COST_CODE_DEPTH, CostCategory, CostCode

#: Slug-и ягона барои audit.
ENTITY_TYPE = "finance_cost_code"

_ZERO = Decimal("0.00")

#: Майдонҳое, ки навсозии оддӣ иваз карда метавонад. ``parent``/``path``/
#: ``depth`` қасдан НЕСТанд — онҳо инварианти дарахтанд ва амали худро
#: (``move_cost_code``) доранд.
UPDATABLE_FIELDS: tuple[str, ...] = (
    "code",
    "name",
    "description",
    "category",
    "is_active",
    "display_order",
)


# --- интихоби коди ҲУКМРОН ---------------------------------------------------
def _reverse_key(value: str) -> tuple[int, ...]:
    """Калиди тартиби ТЕСКАРӢ барои ``max`` — то коди алифбоӣ хурдтар ғолиб шавад."""
    return tuple(-ord(char) for char in value)


def dominant_cost_code(rows: Iterable[tuple[CostCode | None, Any]]) -> CostCode | None:
    """Аз ҷуфтҳои ``(код, вазн)`` коди ҲУКМРОНро бармегардонад.

    *** ЧАРО ИН ҚОИДА ЯГОНА АСТ ***

    Ҳам сатри ``actual``-и ledger (``services_invoice.actual_cost_code``), ҳам
    snapshot-и ӯҳдадории PO (``services_commitment.purchase_order_cost_code``)
    бояд аз ҳуҷҷати БИСЁРСАТРА ЯК коди сарлавҳа бигиранд. Ду нусхаи ҷудои
    ҳамон қоида кафолат медод, ки рӯзе яке аз онҳо тағйир меёбад ва ҳамон як
    ҳуҷҷат дар ду ҷои система ду коди гуногун мегирад — план-факт бе ҳеҷ
    нишона аз ҳам мебарояд.

    *** ҚОИДА ***

    Коде ғолиб мешавад, ки ҶАМЪИ вазни сатрҳояш аз ҳама зиёд аст — «ин
    хароҷот асосан чӣ буд». Ҳангоми баробарӣ коди аз рӯи ``code``-и алифбоӣ
    ХУРДТАР ғолиб мешавад: натиҷа бояд ДЕТЕРМИНИСТӢ бошад, вагарна ду даъвати
    ҳамон ҳуҷҷат ду коди гуногун медод ва ҳисоботи «хароҷот аз рӯи код» аз
    тартиби тасодуфии сатрҳо вобаста мешуд.

    Сатри бе код нодида гирифта мешавад (``None`` вазн надорад); агар ҳеҷ
    сатри кододор набошад — ``None``.
    """
    totals: dict[Any, Decimal] = {}
    codes: dict[Any, CostCode] = {}
    for code, weight in rows:
        if code is None:
            continue
        totals[code.pk] = totals.get(code.pk, _ZERO) + to_money(weight or _ZERO)
        codes[code.pk] = code
    if not totals:
        return None
    winner = max(totals.items(), key=lambda row: (row[1], _reverse_key(codes[row[0]].code)))
    return codes[winner[0]]


# --- ёридиҳандаҳои дарахт ----------------------------------------------------
def child_path(parent: CostCode | None) -> str:
    """``path``-и фарзанди коди додашуда (барои реша сатри холӣ)."""
    if parent is None:
        return ""
    return f"{parent.path}/{parent.id}"


def subtree_prefix(node: CostCode) -> str:
    """Префикси ``path``-и ҳамаи наслони код."""
    return f"{node.path}/{node.id}"


def _subtree_rows(node: CostCode, *, include_deleted: bool = False) -> QuerySet[CostCode]:
    manager = CostCode.all_objects if include_deleted else CostCode.objects
    return manager.for_company_id(node.company_id).filter(path__startswith=subtree_prefix(node))


def descendants(node: CostCode) -> QuerySet[CostCode]:
    """Ҳамаи наслони ЗИНДАи код бо ЯК пурсиши префиксӣ."""
    return _subtree_rows(node)


def subtree_height(node: CostCode) -> int:
    """Баландии зердарахт: 0 барои барг, 1 барои коди як сатҳ фарзанддошта.

    Сатрҳои soft-delete-шуда ҲАМ ба ҳисоб мераванд:
    ``ck_finance_cost_code_depth_bounded`` дар сатҳи БАЗА ба ҳар сатр амал
    мекунад, новобаста аз ``deleted_at``. Бе ин кӯчонидан метавонист аз
    санҷиши мо гузарад ва баъд ҳамон транзаксияро бо ``IntegrityError``-и
    норавшан афтонад.
    """
    deepest = _subtree_rows(node, include_deleted=True).aggregate(value=Max("depth"))["value"]
    if deepest is None:
        return 0
    return int(deepest) - int(node.depth)


def _depth_exceeded(**extra: Any) -> err.BusinessRuleViolation:
    return err.BusinessRuleViolation(
        "Умқи дарахти кодҳои хароҷот аз ҳад гузашт.",
        details={"reason": "max_depth", "max_depth": MAX_COST_CODE_DEPTH, **extra},
    )


def _duplicate_code(code: str) -> err.Conflict:
    return err.Conflict(
        "Коди хароҷот дар ин ширкат аллакай истифода шудааст.",
        details={"field": "code", "code": code},
    )


def _assert_code_free(company, code: str, *, exclude_pk: Any = None) -> None:
    query = CostCode.objects.for_company(company).filter(code=code)
    if exclude_pk is not None:
        query = query.exclude(pk=exclude_pk)
    if query.exists():
        raise _duplicate_code(code)


def _load_parent(company, parent: Any) -> CostCode | None:
    """Волидайнро дар доираи ҲАМОН ширкат бор мекунад.

    Коди ширкати бегона ҳамон 404-ро мегирад, ки коди набуда: ҷавоб набояд
    фарқи «нест» ва «ҳаст, вале аз они шумо нест»-ро ошкор кунад.
    """
    if parent is None:
        return None
    if isinstance(parent, CostCode):
        if parent.company_id != company.id:
            raise err.CostCodeNotFound()
        return parent
    try:
        pk = parent if isinstance(parent, UUID) else UUID(str(parent))
    except (TypeError, ValueError) as exc:
        raise err.CostCodeNotFound() from exc
    node = CostCode.objects.for_company(company).filter(pk=pk).first()
    if node is None:
        raise err.CostCodeNotFound()
    return node


def _load_category(company, category: Any) -> CostCategory | None:
    if category is None:
        return None
    if isinstance(category, CostCategory):
        if category.company_id != company.id:
            raise err.FinanceWrongTenant()
        return category
    found = CostCategory.objects.for_company(company).filter(pk=category).first()
    if found is None:
        raise err.FinanceWrongTenant()
    return found


def _audit(
    action: str,
    node: CostCode,
    *,
    actor=None,
    membership=None,
    old: dict[str, Any] | None = None,
    new: dict[str, Any] | None = None,
    reason: str = "",
    severity: str = "info",
    request=None,
) -> None:
    audit.record(
        f"{ENTITY_TYPE}.{action}",
        company=node.company,
        actor=actor,
        membership=membership,
        entity_type=ENTITY_TYPE,
        entity_id=node.pk,
        entity_label=str(node)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity=severity,
        request=request,
    )


# --- сохтан ------------------------------------------------------------------
def create_cost_code(
    company,
    *,
    code: str,
    name: str,
    parent: Any = None,
    category: Any = None,
    description: str = "",
    is_active: bool = True,
    display_order: int | None = None,
    actor=None,
    membership=None,
    request=None,
) -> CostCode:
    """Коди нав месозад — ``path``/``depth`` аз волидайн ҳисоб мешаванд."""
    code = (code or "").strip()
    name = (name or "").strip()
    if not code:
        raise err.ValidationError("Коди хароҷот ҳатмист.", details={"field": "code"})
    if not name:
        raise err.ValidationError("Номи коди хароҷот ҳатмист.", details={"field": "name"})

    with transaction.atomic():
        parent_node = _load_parent(company, parent)
        category_obj = _load_category(company, category)
        depth = 0 if parent_node is None else int(parent_node.depth) + 1
        if depth > MAX_COST_CODE_DEPTH:
            raise _depth_exceeded(depth=depth)
        _assert_code_free(company, code)

        if display_order is None:
            siblings = CostCode.objects.for_company(company).filter(parent=parent_node)
            highest = siblings.aggregate(value=Max("display_order"))["value"]
            display_order = 0 if highest is None else int(highest) + 1

        # `_assert_code_free` берун аз ҳар қулф кор мекунад (сатр ҳанӯз нест
        # ва қулф кардани он имконнопазир аст), бинобар ин ду дархости
        # ҳамзамон бо ҳамон код ҳарду аз он мегузаранд ва
        # `uq_finance_cost_code_company_code` бозандаро мепартояд. Бе ин
        # табдил корбар 500 мегирифт, на паёми фаҳмо. Savepoint-и дохилӣ
        # ҳатмист: пас аз `IntegrityError` пайвастагӣ то rollback-и ошкоро
        # истифоданашаванда мемонад.
        try:
            with transaction.atomic():
                node = CostCode.objects.create(
                    company=company,
                    parent=parent_node,
                    code=code,
                    name=name,
                    description=description or "",
                    category=category_obj,
                    is_active=bool(is_active),
                    display_order=int(display_order),
                    depth=depth,
                    path=child_path(parent_node),
                    created_by=actor,
                    updated_by=actor,
                )
        except IntegrityError as exc:
            raise _duplicate_code(code) from exc

    _audit(
        "created",
        node,
        actor=actor,
        membership=membership,
        new={"code": node.code, "name": node.name, "parent": str(node.parent_id or "")},
        severity="notice",
        request=request,
    )
    return node


# --- навсозӣ -----------------------------------------------------------------
_FK_FIELDS = frozenset({"category"})


def _snapshot(node: CostCode, names: list[str]) -> dict[str, Any]:
    snapshot: dict[str, Any] = {}
    for field in names:
        value = getattr(node, f"{field}_id" if field in _FK_FIELDS else field)
        snapshot[field] = None if value is None else str(value)
    return snapshot


def update_cost_code(
    node: CostCode,
    *,
    expected_version: int,
    actor=None,
    membership=None,
    request=None,
    **fields: Any,
) -> CostCode:
    """Атрибутҳои кодро бо қулфи сатр ва санҷиши version навсозӣ мекунад."""
    unknown = set(fields) - set(UPDATABLE_FIELDS)
    if unknown:
        raise err.ValidationError("Майдони номаълум.", details={"fields": sorted(unknown)})

    with transaction.atomic():
        locked = lock_and_check(
            CostCode,
            pk=node.pk,
            company=node.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        touched = [name for name in UPDATABLE_FIELDS if name in fields]
        before = _snapshot(locked, touched)
        changed: list[str] = []

        if "code" in fields:
            code = (fields["code"] or "").strip()
            if not code:
                raise err.ValidationError("Коди хароҷот ҳатмист.", details={"field": "code"})
            _assert_code_free(locked.company, code, exclude_pk=locked.pk)
            locked.code = code
            changed.append("code")
        if "name" in fields:
            name = (fields["name"] or "").strip()
            if not name:
                raise err.ValidationError("Номи коди хароҷот ҳатмист.", details={"field": "name"})
            locked.name = name
            changed.append("name")
        if "description" in fields:
            locked.description = fields["description"] or ""
            changed.append("description")
        if "category" in fields:
            locked.category = _load_category(locked.company, fields["category"])
            changed.append("category")
        if "is_active" in fields:
            locked.is_active = bool(fields["is_active"])
            changed.append("is_active")
        if "display_order" in fields:
            locked.display_order = int(fields["display_order"])
            changed.append("display_order")

        locked.updated_by = actor
        locked.row_version += 1
        # Ҳамон race, ки дар `create_cost_code`: санҷиши охирин index-и ягона.
        try:
            with transaction.atomic():
                locked.save(update_fields=[*changed, "updated_by", "row_version", "updated_at"])
        except IntegrityError as exc:
            raise _duplicate_code(str(locked.code)) from exc

    _audit(
        "updated",
        locked,
        actor=actor,
        membership=membership,
        old=before,
        new=_snapshot(locked, touched),
        request=request,
    )
    return locked


# --- кӯчонидан ---------------------------------------------------------------
def move_cost_code(
    node: CostCode,
    new_parent: Any,
    *,
    expected_version: int,
    actor=None,
    membership=None,
    reason: str = "",
    request=None,
) -> CostCode:
    """Кодро бо тамоми зердарахташ ба волидайни нав мекӯчонад.

    Ҳамааш ЯК транзаксия аст ва зердарахт бо ЯК ``UPDATE`` навсозӣ мешавад:
    ``path``-и кӯҳна бо нав иваз ва ``depth`` ба фарқият ҷобаҷо мегардад.
    ``row_version``-и наслон низ як воҳид меафзояд — ``path``-и онҳо воқеан
    иваз шуд ва муҳаррири дигар бояд 409 гирад, на болои сохтори нав нависад.
    """
    with transaction.atomic():
        locked = lock_and_check(
            CostCode,
            pk=node.pk,
            company=node.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        parent_node = _load_parent(locked.company, new_parent)

        if parent_node is not None:
            if parent_node.pk == locked.pk:
                # Худ ба худ — ҳамон давра, танҳо дарозиаш нол.
                raise err.CostCodeCycle(details={"reason": "self", "cost_code": str(locked.pk)})
            if parent_node.path.startswith(subtree_prefix(locked)):
                raise err.CostCodeCycle(
                    details={
                        "reason": "descendant",
                        "cost_code": str(locked.pk),
                        "new_parent": str(parent_node.pk),
                    }
                )

        if locked.parent_id == (parent_node.pk if parent_node else None):
            # Идемпотент: такрори ҳамон дархост версияро беҳуда намебардорад.
            return locked

        new_depth = 0 if parent_node is None else int(parent_node.depth) + 1
        height = subtree_height(locked)
        if new_depth + height > MAX_COST_CODE_DEPTH:
            raise _depth_exceeded(depth=new_depth, subtree_height=height)

        old_prefix = subtree_prefix(locked)
        old_parent_id = locked.parent_id
        old_depth = int(locked.depth)
        delta = new_depth - old_depth

        locked.parent = parent_node
        locked.path = child_path(parent_node)
        locked.depth = new_depth
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=["parent", "path", "depth", "updated_by", "row_version", "updated_at"]
        )

        new_prefix = subtree_prefix(locked)
        if delta or new_prefix != old_prefix:
            # `all_objects` — сатри soft-delete-шуда низ бояд `path`-и дуруст
            # гирад: вагарна барқарорсозии он кодро дар шохаи КӮҲНА мемонд.
            CostCode.all_objects.for_company_id(locked.company_id).filter(
                path__startswith=old_prefix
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
        membership=membership,
        old={"parent": str(old_parent_id or ""), "depth": old_depth},
        new={"parent": str(locked.parent_id or ""), "depth": locked.depth},
        reason=reason,
        severity="notice",
        request=request,
    )
    return locked


# --- бойгонӣ ва ҳазф ---------------------------------------------------------
def usage(node: CostCode) -> dict[str, int]:
    """Ҳисоби сатрҳои ЗИНДАе, ки ба ин код ишора мекунанд.

    【ЧАРО СКАНИ ДИНАМИКӢ】 мавҷҳои баъдии Phase 7 (буҷет, ӯҳдадорӣ,
    ҳисобнома, хароҷоти воқеӣ) ба ``CostCode`` FK-и нав меоранд. Рӯйхати
    сахткодшуда ҳар дафъа фаромӯш мешуд ва «коди истифодашуда ҳазф нашавад»
    хомӯшона сӯрох мегашт. Сканкунии ``_meta.related_objects`` ҳар FK-и навро
    ХУДКОР дар бар мегирад.
    """
    counters: dict[str, int] = {}
    # `related_objects` дар `Options` танҳо дар runtime пайдо мешавад
    # (`cached_property`), бинобар ин mypy онро намебинад.
    for relation in CostCode._meta.related_objects:  # type: ignore[attr-defined]
        # Объекти БАРЪАКСи FK `ManyToOneRel` аст: аз тарафи мо ин `one_to_many`
        # мебошад, на `many_to_one`. Санҷиши баръакс ҳамаи FK-ҳоро хомӯшона
        # мепаронд ва «коди истифодашуда ҳазф нашавад» ҳеҷ гоҳ кор намекард.
        if not (relation.one_to_many or relation.one_to_one):
            continue
        # `related_model` дар қарордоди typing метавонад сатри `"self"` бошад
        # (истинод ба ХУДИ модел, ки ҳанӯз ҳал нашудааст). Дар runtime Django
        # онро пеш аз расидан ба ин ҷо ҳал мекунад, вале stub-ҳои `django-stubs`
        # 5.2 ин ҳолатро ошкоро эълон мекунанд — ва танҳо гузаштани он маънои
        # хатои воқеиро дошт: `"self"._meta` мавҷуд нест.
        model = relation.related_model
        if isinstance(model, str):  # pragma: no cover — Django онро ҳал мекунад
            continue
        manager = getattr(model, "objects", None)
        if manager is None:  # pragma: no cover — ҳар модели Django manager дорад
            continue
        count = manager.filter(**{relation.field.name: node}).count()
        if count:
            counters[model._meta.label_lower] = count
    return counters


def soft_delete_cost_code(
    node: CostCode,
    *,
    expected_version: int,
    actor=None,
    membership=None,
    request=None,
) -> CostCode:
    """Кодро ҳазф мекунад — танҳо агар ба он ҳеҷ сатр ишора накунад."""
    with transaction.atomic():
        locked = lock_and_check(
            CostCode,
            pk=node.pk,
            company=node.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        counters = usage(locked)
        if counters:
            raise err.Conflict(
                "Коди хароҷоти истифодашуда ҳазф намешавад — онро бойгонӣ кунед.",
                details={"cost_code": str(locked.pk), "usage": counters},
            )
        locked.soft_delete(by=actor)

    _audit(
        "deleted", locked, actor=actor, membership=membership, severity="notice", request=request
    )
    return locked


def archive_cost_code(
    node: CostCode,
    *,
    expected_version: int,
    actor=None,
    membership=None,
    reason: str = "",
    request=None,
) -> CostCode:
    """Кодро бойгонӣ мекунад: ``archived_at`` + ``is_active=False``.

    Амали такрорӣ (коди аллакай бойгонишуда бо version-и дуруст) ҳолати
    ҷориро бармегардонад — 409 намедиҳад, зеро натиҷаи хостаи клиент ҳосил
    аст.
    """
    with transaction.atomic():
        locked = lock_and_check(
            CostCode,
            pk=node.pk,
            company=node.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        if locked.archived_at is not None:
            return locked
        locked.archived_at = timezone.now()
        locked.is_active = False
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=["archived_at", "is_active", "updated_by", "row_version", "updated_at"]
        )

    _audit(
        "archived",
        locked,
        actor=actor,
        membership=membership,
        new={"archived_at": locked.archived_at.isoformat()},
        reason=reason,
        severity="notice",
        request=request,
    )
    return locked


def restore_cost_code(
    node: CostCode,
    *,
    expected_version: int,
    actor=None,
    membership=None,
    request=None,
) -> CostCode:
    """Кодро аз бойгонӣ бармегардонад — волидайни бойгонишуда инро манъ мекунад."""
    with transaction.atomic():
        locked = lock_and_check(
            CostCode,
            pk=node.pk,
            company=node.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        if locked.archived_at is None:
            return locked
        if locked.parent_id is not None:
            parent = (
                CostCode.objects.for_company_id(locked.company_id)
                .filter(pk=locked.parent_id)
                .first()
            )
            if parent is not None and parent.archived_at is not None:
                raise err.BusinessRuleViolation(
                    "Волидайни ин код бойгонӣ шудааст.",
                    details={"reason": "parent_archived", "parent": str(parent.pk)},
                )
        locked.archived_at = None
        locked.is_active = True
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=["archived_at", "is_active", "updated_by", "row_version", "updated_at"]
        )

    _audit(
        "restored", locked, actor=actor, membership=membership, severity="notice", request=request
    )
    return locked


# --- дарахт ------------------------------------------------------------------
def tree(company, *, include_archived: bool = False) -> list[dict[str, Any]]:
    """Дарахти кодҳоро ҳамчун сохтори лона месозад — бо ЯК пурсиш.

    Сатрҳо аз рӯи ``depth`` тартиб дода мешаванд, бинобар ин волидайн ҳамеша
    пеш аз фарзандаш меояд ва як гузариш кофист. Гиреҳи ятим (волидайнаш
    филтр шудааст) ба сатҳи боло мебарояд — вагарна он аз ҷавоб тамоман гум
    мешуд ва корбар кодро «нопадид» медид.
    """
    queryset = CostCode.objects.for_company(company)
    if not include_archived:
        queryset = queryset.filter(archived_at__isnull=True)
    rows = list(queryset.order_by("depth", "display_order", "code"))

    nodes: dict[str, dict[str, Any]] = {}
    roots: list[dict[str, Any]] = []
    for row in rows:
        nodes[str(row.pk)] = {
            "id": row.pk,
            "code": row.code,
            "name": row.name,
            "parent": row.parent_id,
            "category": row.category_id,
            "depth": int(row.depth),
            "display_order": int(row.display_order),
            "is_active": row.is_active,
            "archived_at": row.archived_at,
            "row_version": row.row_version,
            "children": [],
        }
    for row in rows:
        item = nodes[str(row.pk)]
        parent = nodes.get(str(row.parent_id)) if row.parent_id else None
        if parent is None:
            roots.append(item)
        else:
            parent["children"].append(item)
    return roots
