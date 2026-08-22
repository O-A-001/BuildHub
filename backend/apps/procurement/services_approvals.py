"""Қабати service-и тасдиқ (Phase 6.1): интихоби сиёсат ва қабули қарор.

*** ЧАРО ``decide`` GENERIC АСТ ***

Ҳуҷҷатҳои PR/PO/GRN/Supplier дар мавҷҳои гуногун ва файлҳои гуногун меоянд,
вале қоидаҳои қарор ЯКхелаанд: тасдиқкунанда фаъол ва ҳам-tenant, худ-тасдиқ
танҳо бо иҷозати танзимот, такрор idempotent, snapshot + audit ҳатмӣ. Агар ин
мантиқ дар ҳар ҳуҷҷат такрор мешуд, ақаллан яке аз нусхаҳо ногузир яке аз
санҷишҳоро гум мекард. Ҳуҷҷат танҳо се атрибут дошта бошад, кофист:
``company``(``company_id``), ``created_by_id`` ва ``pk``.

*** ДЕЛЕГАТСИЯ (Phase 13, W1-A) — ЧАРО МАҲЗ ИН ҶО ВА ЧАРО ХОМӮШОНА ***

``apps.documents.ApprovalDelegation`` мегӯяд: «дар ин тиреза супоришҳои
делегатор ба делегат мераванд». Барои он ки ин ҳақиқат ба ҳамаи ҳафт ҷараёни
домен (PR/PO/буҷет/смета/шартнома/ҳисобнома/фармони тағйирот) бирасад, ду
роҳ буд:

1. ба ҳар ҳафт функсияи ``approve_*``/``reject_*`` параметри нав илова кардан —
   яъне ҳафт файли соҳиби дигарро таҳрир кардан ва ҳафт ҷои имконияти
   фаромӯшӣ сохтан;
2. делегатсияро ХУДИ муҳаррик ҳал кунад.

Роҳи дуюм интихоб шуд. ``advance_chain`` вақте ки узвият ба ҳеҷ қадами кушода
рост НАМЕОЯД, як бор мепурсад: «оё касе супориши худро ба ту додааст ва оё
ҲАМОН КАС ба ин қадам рост меояд?» Дар роҳи муваффақ (узвият худаш соҳиби
қадам аст) ягон пурсиши иловагӣ намешавад.

*** СЕ ҚОИДАИ ҚАТЪИИ ДЕЛЕГАТСИЯ ***

1. **Занҷир ҲАЛ НАМЕШАВАД.** A→B ва B→C маънои A→C-ро НАДОРАД. Ниг. сабаби
   пурра дар ``apps/documents/services_delegation.py``.
2. **Делегат аз делегатор пурқувваттар намешавад.** Ҳангоми қарор иҷозати
   ВОҚЕИИ делегатор аз нав санҷида мешавад — на танҳо мавҷудияти сатри
   делегатсия. Делегатори иҷозаташ гирифташуда ҳеҷ чиз намедиҳад.
3. **Манъи худ-тасдиқ ду тарафа мешавад.** Агар МУАЛЛИФи ҳуҷҷат делегатор
   бошад, делегат низ онро тасдиқ карда наметавонад — вагарна ҳар муаллиф
   метавонист ҳуқуқи худро ба ҳамкораш «супорад» ва ҳуҷҷати худро аз номи
   худаш тасдиқ кунонад. Ин дарвоза дар ``ensure_decision_guards`` аст, яъне
   дар ҲАМОН ҷое, ки худ-тасдиқи оддӣ баста мешавад.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Any, Final

from django.db import IntegrityError, transaction
from django.db.models import Q

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.permissions.models import MembershipRole

from .models_foundation import (
    ApprovalDecision,
    ApprovalDocumentType,
    ApprovalPolicy,
    ApprovalStep,
    ProcurementSettings,
)

#: Slug-и audit барои қарорҳои тасдиқ.
ENTITY_TYPE = "procurement_approval_decision"


def get_settings(company) -> ProcurementSettings | None:
    """Танзимоти таъминоти ширкат; ``None`` = пешфарзҳои сахтгирона.

    Сатри танзимот lazily сохта мешавад (дар API), бинобар ин service набояд
    ба мавҷудияти он такя кунад: набудани сатр маънои «ҳамаи иҷозатҳо хомӯш»
    дорад — аз ҷумла ``self_approval_allowed=False``.
    """
    return ProcurementSettings.objects.for_company(company).first()


def resolve_policy(
    company, document_type: str, amount: Decimal | int | str
) -> ApprovalPolicy | None:
    """Сиёсати фаъоли мувофиқро меёбад; ``None`` = тасдиқ талаб намешавад.

    Диапазон ним-кушода аст: ``min_amount <= amount < max_amount`` (``max``
    холӣ — беохир). Ҳангоми чанд сиёсати мувофиқ МУШАХХАСТАРИНАШ мебарад —
    сиёсате, ки ``min_amount``-и баландтарин дорад: сиёсати «аз 100 000»
    барои маблағи калон аз сиёсати умумии «аз 0» аниқтар аст.
    """
    amount = Decimal(str(amount))
    return (
        ApprovalPolicy.objects.for_company(company)
        .filter(
            document_type=document_type,
            is_active=True,
            archived_at__isnull=True,
            min_amount__lte=amount,
        )
        .filter(Q(max_amount__isnull=True) | Q(max_amount__gt=amount))
        .order_by("-min_amount", "created_at")
        .first()
    )


def ensure_decision_guards(
    document: Any, approver_membership, *, on_behalf_of=None, settings_row=None
) -> None:
    """Санҷишҳои ҳатмии ҲАР қарор: узвият фаъол, ҳам-tenant, худ-тасдиқ.

    【``settings_row`` — КАМБУДИЕ, КИ ИН МЕБАНДАД】
    Ин функсия аз ЧОР домен даъват мешавад (молия, таъминот, сохтмон, портал),
    вале ҳамеша ``ProcurementSettings.self_approval_allowed``-ро мехонд.
    ``FinanceSettings.self_approval_allowed`` вуҷуд дорад, дар
    ``/finance/settings/`` намоён ва ТАҲРИРШАВАНДА аст — ва ҳеҷ ҷо хонда
    намешуд.

    Дар системаи зинда ин дуҷониба исбот шуд (соҳиб = муаллифи ҳисобнома):

        finance=false, procurement=true  → POST /finance/invoices/{id}/approve/ → 200 approved
        procurement=false                → ҳамон занҷир → 422 self_approval_forbidden

    Яъне ҳар ширкате, ки худтасдиқкуниро барои харидҳои хурд мекушояд,
    БЕХАБАР ҳамон дарвозаро дар МОЛИЯ низ мекушояд — ҳисобнома, шартнома,
    смета ва фармони тағйирот. Ин шакли хатарноки нокомист: ду танзимоти
    мустақил дар UI, як рафтор дар амал.

    Ҳоло даъваткунанда сатри танзимоти ХУДРО медиҳад. Набудани сатр ҳамон
    маънои сахтгиронаро дорад: худтасдиқкунӣ МАНЪ.

    【ЧАРО ҶУДО】ин guard-ҳо бояд ҳатто вақте иҷро шаванд, ки сиёсат мувофиқ
    наомадааст (маблағ аз ``min_amount`` паст, сиёсат ғайрифаъол ё умуман
    нест) — вагарна муаллиф ҳуҷҷати худро маҳз ЗЕРИ ҳадди сиёсат худ-тасдиқ
    мекард, ҳарчанд ``self_approval_allowed=False`` глобалӣ эълон шудааст.
    Қабатҳои approve-и PR/PO инро дар шохаи «бе сиёсат» даъват мекунанд;
    ``decide`` худаш ҳам аз ҳамин мегузарад.

    ``on_behalf_of`` (Phase 13) — узвияти ДЕЛЕГАТОР, агар қарор аз номи каси
    дигар гирифта шавад. Он ҳамон се санҷишро мегирад ва илова бар он
    дарвозаи КАЛИДИИ делегатсияро мебандад: муаллифи ҳуҷҷат наметавонад
    тавассути делегат имзои худро гирад (ниг. қоидаи 3-и docstring-и модул).
    """
    if not approver_membership.is_active:
        raise err.MembershipInactive()
    company_id = getattr(document, "company_id", None)
    if company_id is None:  # pragma: no cover — ҳуҷҷати ғайри-InventoryModel
        raise err.ValidationError("Ҳуҷҷат company надорад — тасдиқ номумкин аст.")
    if approver_membership.company_id != company_id:
        # Тасдиқкунандаи ширкати дигар: ин на «иҷозат нест», балки кӯшиши
        # убури сарҳади tenant аст — ҳамон коде, ки қабати tenancy медиҳад.
        raise err.TenantMismatch()
    if on_behalf_of is not None:
        if on_behalf_of.company_id != company_id:
            raise err.TenantMismatch()
        if not on_behalf_of.is_active:
            raise err.ApprovalDelegationInvalid(
                details={"reason": "inactive", "delegator_id": str(on_behalf_of.pk)}
            )
        if on_behalf_of.pk == approver_membership.pk:
            raise err.ApprovalDelegationInvalid(
                details={"reason": "self", "delegator_id": str(on_behalf_of.pk)}
            )
    approver = approver_membership.user
    if settings_row is None:
        settings_row = get_settings(approver_membership.company)
    self_approval_allowed = bool(settings_row and settings_row.self_approval_allowed)
    author_id = getattr(document, "created_by_id", None)
    if not self_approval_allowed and author_id is not None:
        if author_id == approver.id:
            raise err.BusinessRuleViolation(
                "Худ-тасдиқ бо танзимоти ҷорӣ манъ аст.",
                details={"reason": "self_approval_forbidden", "document_id": str(document.pk)},
            )
        if on_behalf_of is not None and author_id == on_behalf_of.user_id:
            # ТЕСТИ МУҲИМТАРИНИ делегатсия: бе ин шоха делегатсия ба роҳи
            # гардиши дарвозаи худ-тасдиқ табдил меёфт — муаллиф ҳуқуқи худро
            # ба ҳамкораш медод ва ҳуҷҷати худашро аз номи худаш имзо мекунонд.
            raise err.ApprovalSelfDecision(
                details={
                    "reason": "delegator_is_author",
                    "document_id": str(document.pk),
                    "on_behalf_of_id": str(on_behalf_of.pk),
                }
            )


def decide(
    document: Any,
    *,
    document_type: str,
    approver_membership,
    decision: str,
    reason: str = "",
    step: ApprovalStep | None = None,
    on_behalf_of=None,
    request: Any = None,
) -> ApprovalDecision:
    """Қарори тасдиқро сабт мекунад; такрори ҳамон approver idempotent аст.

    Ҳуҷҷат бояд ``company``/``company_id``, ``created_by_id`` ва ``pk`` дошта
    бошад (ҳамаи меросбарони ``InventoryModel`` доранд). ``step`` ихтиёрист —
    қарори бе қадам «қарори озоди ҳуҷҷат» аст (масалан рад аз ҷониби роҳбар
    берун аз занҷир).

    Idempotent танҳо барои ҲАМОН қарор: агар сатри мавҷуда қарори ДИГАР дошта
    бошад (масалан rejected ҳаст, approve мепурсанд) — 409, на дубораистифода:
    сатри rejected ҳеҷ гоҳ «имзои тасдиқ» ҳисоб намешавад.

    ``on_behalf_of`` — узвияти ДЕЛЕГАТОР. Сатри қарор ҳамеша ба номи касе сабт
    мешавад, ки ВОҚЕАН тугмаро пахш кард (``approver``); аз номи кӣ гирифта
    шудан дар ``snapshot["on_behalf_of"]`` ва дар audit меистад. Ҳарду ном
    ҲАТМианд: ҳисоботи мутобиқат (compliance) савол намедиҳад «кӣ имзо кард»,
    балки «оё имзои дуруст аст» — ва ҷавоб бе ҷуфти «кӣ пахш кард / аз номи кӣ»
    маъно надорад.
    """
    if document_type not in ApprovalDocumentType.values:
        raise err.ValidationError(
            "Навъи ҳуҷҷат барои тасдиқ номаълум аст.",
            details={"document_type": document_type},
        )
    if decision not in ApprovalDecision.Decision.values:
        raise err.ValidationError(
            "Қарори тасдиқ нодуруст аст.",
            details={"decision": decision, "allowed": list(ApprovalDecision.Decision.values)},
        )
    ensure_decision_guards(document, approver_membership, on_behalf_of=on_behalf_of)
    company_id = document.company_id
    if step is not None and step.company_id != company_id:
        raise err.TenantMismatch()

    approver = approver_membership.user
    existing = _existing_decision(company_id, document_type, document.pk, approver, step)
    if existing is not None:
        return _require_same_decision(existing, decision)

    snapshot = _document_snapshot(document)
    if on_behalf_of is not None:
        snapshot["on_behalf_of"] = _actor_ref(on_behalf_of)
        snapshot["decided_by"] = _actor_ref(approver_membership)
    try:
        with transaction.atomic():
            row = ApprovalDecision.objects.create(
                company_id=company_id,
                document_type=document_type,
                document_id=document.pk,
                step=step,
                approver=approver,
                decision=decision,
                reason=reason,
                snapshot=snapshot,
                created_by=approver,
                updated_by=approver,
            )
    except IntegrityError:
        # Ду дархости ҳамзамони ҳамон approver: constraint-и ягона ғолибро
        # интихоб кард — мо сатри ӯро бармегардонем (idempotency-и воқеӣ).
        existing = _existing_decision(company_id, document_type, document.pk, approver, step)
        if existing is None:  # pragma: no cover — race-и аз даст рафта
            raise err.Conflict("Қарори тасдиқ сабт нашуд — такрор кунед.") from None
        return _require_same_decision(existing, decision)

    audit.record(
        "procurement.approval.decided",
        company=approver_membership.company,
        actor=approver,
        membership=approver_membership,
        entity_type=ENTITY_TYPE,
        entity_id=row.pk,
        entity_label=f"{document_type}:{document.pk}",
        new_values={"decision": decision, "snapshot": snapshot},
        reason=reason,
        # 【ЧАРО ``metadata`` ВА НА ТАНҲО ``new_values``】аудити «кӣ пахш кард /
        # аз номи кӣ» бояд ФИЛТРШАВАНДА бошад: муфаттиш «ҳамаи қарорҳои аз номи
        # фалонӣ гирифташуда»-ро мепурсад, на матни snapshot-ро мехонад.
        metadata=(
            {
                "on_behalf_of": _actor_ref(on_behalf_of),
                "decided_by": _actor_ref(approver_membership),
            }
            if on_behalf_of is not None
            else {}
        ),
        severity="notice",
        request=request,
    )
    if on_behalf_of is not None:
        # Рӯйдод аз домени ``documents`` меояд — маҳз он соҳиби делегатсия аст.
        from apps.documents.services_delegation import announce_delegated_decision

        announce_delegated_decision(
            row,
            delegate_membership=approver_membership,
            delegator_membership=on_behalf_of,
            kind=inbox_kind_for(document_type),
        )
    return row


def _actor_ref(membership) -> dict[str, str]:
    """«Кӣ» -и хондашаванда барои snapshot ва audit — ID + номи намоишӣ."""
    return {
        "membership_id": str(getattr(membership, "pk", "") or ""),
        **_user_ref(getattr(membership, "user", None)),
    }


def _user_ref(user) -> dict[str, str]:
    """``{user_id, display_name}``. Корбари ``None`` (сатри seed) сатри холӣ медиҳад."""
    if user is None:
        return {"user_id": "", "display_name": ""}
    full_name = getattr(user, "get_full_name", None)
    display = (full_name() if callable(full_name) else "") or getattr(user, "email", "")
    return {"user_id": str(user.pk), "display_name": str(display)}


def advance_chain(
    document: Any,
    *,
    document_type: str,
    policy: ApprovalPolicy,
    approver_membership,
    decision: str,
    reason: str = "",
    request: Any = None,
) -> tuple[ApprovalDecision, bool]:
    """Як қарорро дар занҷири қадамҳои сиёсат пеш мебарад.

    Бармегардонад ``(сатри қарор, оё занҷир пурра шуд)``.

    - Сиёсати бе қадам: рафтори пешина — як қарори озод (``step=None``),
      занҷир фавран пурра.
    - Бо қадамҳо: ТАСДИҚ танҳо аз тасдиқкунандаи қадами навбатии кушода
      (мувофиқати ``approver_user`` ё ``approver_role`` бо нақшҳои фаъоли
      узвият) қабул мешавад; қадамҳои ``is_parallel`` бо ҳамсояи худ як
      гурӯҳанд ва бетартиб имзо мешаванд. Занҷир танҳо вақте пурра мешавад,
      ки ҲАМАИ қадамҳо қарори approved дошта бошанд.
    - РАД занҷирро фавран мебандад: агар радкунанда ба яке аз қадамҳои кушода
      мувофиқ ояд, қарор ба ҳамон қадам сабт мешавад, вагарна ҳамчун «қарори
      озоди ҳуҷҷат» (рад аз ҷониби роҳбар берун аз занҷир — қасдан иҷозат).
    """
    steps = list(policy.steps.all())
    if not steps:
        row = decide(
            document,
            document_type=document_type,
            approver_membership=approver_membership,
            decision=decision,
            reason=reason,
            request=request,
        )
        return row, True

    approved_step_ids = set(
        ApprovalDecision.objects.for_company_id(document.company_id)
        .filter(
            document_type=document_type,
            document_id=document.pk,
            decision=ApprovalDecision.Decision.APPROVED,
            step__in=steps,
        )
        .values_list("step_id", flat=True)
    )
    pending = [step for step in steps if step.pk not in approved_step_ids]

    if decision != ApprovalDecision.Decision.APPROVED:
        matched = next(
            (s for s in pending if _membership_matches_step(approver_membership, s)), None
        )
        delegator = None
        if matched is None:
            matched, delegator = _delegated_step(approver_membership, pending, document_type)
        row = decide(
            document,
            document_type=document_type,
            approver_membership=approver_membership,
            decision=decision,
            reason=reason,
            step=matched,
            on_behalf_of=delegator,
            request=request,
        )
        return row, True

    if not pending:  # pragma: no cover — занҷири аллакай пурра
        raise err.Conflict(
            "Занҷири тасдиқ аллакай пурра аст.",
            details={"document_id": str(document.pk)},
        )

    current_group = next(
        group for group in _step_groups(steps) if any(s.pk not in approved_step_ids for s in group)
    )
    eligible = [
        s
        for s in current_group
        if s.pk not in approved_step_ids and _membership_matches_step(approver_membership, s)
    ]
    # Мувофиқати мушаххаси approver_user аз мувофиқати нақшӣ афзалтар аст:
    # директоре, ки ҳам ба қадами нақшии «director» ва ҳам ба қадами шахсии
    # худ рост меояд, бояд имзояшро ба қадами ШАХСӢ гузорад.
    matched = next(
        (s for s in eligible if s.approver_user_id == approver_membership.user_id),
        eligible[0] if eligible else None,
    )
    delegator = None
    if matched is None:
        # Танҳо ҲОЗИР — вақте узвият ХУДАШ ба ҳеҷ қадам рост намеояд — як
        # пурсиши делегатсия меравад. Роҳи муваффақи оддӣ ҳеҷ пурсиши иловагӣ
        # намегирад (ниг. docstring-и модул).
        open_steps = [s for s in current_group if s.pk not in approved_step_ids]
        matched, delegator = _delegated_step(approver_membership, open_steps, document_type)
    if matched is None:
        raise err.BusinessRuleViolation(
            "Тасдиқи қадами навбатии занҷир дар ваколати шумо нест.",
            details={
                "reason": "approval_step_mismatch",
                "document_id": str(document.pk),
                "pending_steps": [
                    {
                        "sequence": s.sequence,
                        "approver_role": s.approver_role,
                        "approver_user": str(s.approver_user_id) if s.approver_user_id else None,
                    }
                    for s in current_group
                    if s.pk not in approved_step_ids
                ],
            },
        )
    row = decide(
        document,
        document_type=document_type,
        approver_membership=approver_membership,
        decision=decision,
        reason=reason,
        step=matched,
        on_behalf_of=delegator,
        request=request,
    )
    remaining = [s for s in pending if s.pk != matched.pk]
    return row, not remaining


def reset_chain(document: Any, *, document_type: str, actor=None) -> int:
    """Қарорҳои даври пешинаи ҳуҷҷатро soft-delete мекунад (даври нав).

    Пас аз рад/таҳрир ҳуҷҷат дубора submit мешавад — қарорҳои даври гузашта
    (аз ҷумла rejected) набояд ҳамчун имзои даври нав ҳисоб шаванд ва набояд
    constraint-и ягона сабти қарори навро банданд. Сатрҳо нест НАМЕШАВАНД:
    дар ``all_objects`` ва дар audit trail мемонанд.
    """
    rows = list(
        ApprovalDecision.objects.for_company_id(document.company_id).filter(
            document_type=document_type, document_id=document.pk
        )
    )
    for row in rows:
        row.soft_delete(by=actor)
    return len(rows)


def _require_same_decision(existing: ApprovalDecision, decision: str) -> ApprovalDecision:
    """Idempotency танҳо барои ҳамон қарор; қарори дигар — 409, на пинҳонкунӣ."""
    if existing.decision != decision:
        raise err.Conflict(
            "Барои ин ҳуҷҷат/қадам аллакай қарори дигар сабт шудааст.",
            details={
                "existing_decision": existing.decision,
                "requested": decision,
                "decision_id": str(existing.pk),
            },
        )
    return existing


def _membership_matches_step(membership, step: ApprovalStep) -> bool:
    """Оё узвият тасдиқкунандаи ҳамин қадам аст (корбар ё нақши фаъол)?"""
    if step.approver_user_id is not None and step.approver_user_id == membership.user_id:
        return True
    if step.approver_role:
        return MembershipRole.objects.filter(
            membership=membership,
            role__code=step.approver_role,
            role__is_active=True,
        ).exists()
    return False


def _delegated_step(membership, steps: list[ApprovalStep], document_type: str):
    """``(қадам, узвияти делегатор)`` — агар супориш ба ``membership`` дода шуда бошад.

    Бармегардонад ``(None, None)``, вақте делегатсияи ФАЪОЛ нест ё ҳеҷ
    делегатор ба қадамҳои кушода рост намеояд.

    【ЧАРО ИҶОЗАТИ ДЕЛЕГАТОР ИН ҶО САНҶИДА МЕШАВАД】Сатри делегатсия метавонад
    моҳҳо пеш сохта шуда бошад ва аз он вақт нақши делегатор гирифта шуда
    бошад (аз кор рафт, ба шӯъбаи дигар гузашт). Агар мо танҳо ба МАВҶУДИЯТи
    сатр такя мекардем, делегат ҳуқуқеро истифода мебурд, ки соҳиби аслии он
    дигар надорад — яъне делегатсия ба роҳи нигоҳ доштани имтиёзи бекоршуда
    табдил меёфт. Бинобар ин иҷозати ВОҚЕИИ делегатор ҳар дафъа аз нав хонда
    мешавад.

    Диққат: ``_membership_matches_step`` бо узвияти ДЕЛЕГАТОР даъват мешавад —
    маҳз ӯ соҳиби қадам аст, на делегат.
    """
    if not steps:
        return None, None
    from apps.documents.services_delegation import active_delegations_for

    delegations = active_delegations_for(membership, kind=inbox_kind_for(document_type))
    if not delegations:
        return None, None
    for delegation in delegations:
        delegator = delegation.delegator
        if not delegator.is_active:
            continue
        matched = next((s for s in steps if _membership_matches_step(delegator, s)), None)
        if matched is None:
            continue
        if not _delegator_still_allowed(delegator, document_type):
            continue
        return matched, delegator
    return None, None


def _delegator_still_allowed(delegator, document_type: str) -> bool:
    """Оё делегатор ҲОЗИР ҳам иҷозати тасдиқи ҳамин навъро дорад."""
    from apps.permissions.services import authz

    code = decide_permission_for(document_type)
    if not code:  # pragma: no cover — навъи берун аз ҷадвал делегатсия намешавад
        return False
    return bool(authz.has_permission(delegator, code))


def _step_groups(steps: list[ApprovalStep]) -> list[list[ApprovalStep]]:
    """Қадамҳоро ба гурӯҳҳои пайдарпай тақсим мекунад; ``is_parallel`` қадамро
    ба гурӯҳи ҳамсояи пешинааш мечаспонад (ҳамзамон имзо мешаванд)."""
    groups: list[list[ApprovalStep]] = []
    for step in steps:
        if groups and step.is_parallel:
            groups[-1].append(step)
        else:
            groups.append([step])
    return groups


def _existing_decision(
    company_id, document_type: str, document_id, approver, step: ApprovalStep | None
) -> ApprovalDecision | None:
    return (
        ApprovalDecision.objects.for_company_id(company_id)
        .filter(
            document_type=document_type,
            document_id=document_id,
            approver=approver,
            step=step,
        )
        .first()
    )


# =============================================================================
# «Тасдиқҳои интизории ман» (Phase 10.6, §66)
# =============================================================================
#
# 【ЧАРО ИН ҶО, НА ДАР ``apps/executive``】
#
# То ин лаҳза мантиқи «кадом қадам интизори кист» ТАНҲО дар дохили
# ``advance_chain`` вуҷуд дошт ва ба берун export нашуда буд, ва
# ``_membership_matches_step`` private аст. Такрори он дар Маркази назорат
# нусхаи ДУЮМи қоидаи тасдиқ месохт — ва ду нусха ногузир аз ҳам ҷудо
# мешаванд (қадами ``is_parallel``, бартарии ``approver_user`` бар нақш).
#
# Бинобар ин функсияи ОММАВӢ маҳз дар ҳамин файл зиндагӣ мекунад ва ҲАМОН
# ёридиҳандаҳоро истифода мебарад: ``_step_groups`` ва
# ``_membership_matches_step``. Маркази назорат онро танҳо ДАЪВАТ мекунад.
#
# 【N+1】 барои ҳар навъи ҳуҷҷат СЕ пурсиш: ҳуҷҷатҳо, сиёсатҳо (бо
# ``prefetch_related("steps")``) ва қарорҳои тасдиқшуда. Ҳеҷ пурсиш дар
# дохили давр аз рӯи ҳуҷҷат нест.


@dataclass(frozen=True)
class PendingDocumentSpec:
    """Як навъи ҳуҷҷате, ки метавонад интизори тасдиқ бошад.

    ``model_path`` сатр аст, на синф: ``apps.finance``-ро дар сатҳи модул
    import кардан даври import месохт (``finance`` худаш ``procurement``-ро
    import мекунад).
    """

    document_type: str
    model_path: str
    statuses: tuple[str, ...]
    amount_field: str
    number_field: str
    #: Матни намоишии банд. ХОЛӢ будан хато нест: PR/PO номи хондашаванда
    #: надоранд ва ягона муайянкунандаи онҳо РАҚАМ аст — сохтани «ном»-и сунъӣ
    #: рӯйхатро бадтар мекард (ҳамон қарори ``registry.supplier_contract``).
    title_field: str
    #: Навъи объект барои ``source_link`` (§132) — ҳамон луғате, ки frontend
    #: ба роҳи саҳифа табдил медиҳад.
    source_type: str
    #: Роҳи frontend. Backend роҳро НАМЕСОЗАД, вале қарордоди ягона лозим аст,
    #: вагарна ҳар экран роҳи худро тахмин мекард.
    url_template: str
    #: --- Phase 13: се майдоне, ки сабади ЯГОНАРО имконпазир мекунанд --------
    #: Иҷозати ДИДАНИ ҳуҷҷати ин навъ. Бе он банд дар сабад умуман пайдо
    #: намешавад — ``approval.inbox_view`` танҳо дари вурудро мекушояд ва набояд
    #: ба «дари паси» феҳристи молиявӣ табдил ёбад (ҳамон қоидаи
    #: ``documents/registry.py``).
    view_permission: str
    #: Иҷозати ВОҚЕИИ қарор — ҳамон коде, ки endpoint-и ДОМЕН талаб мекунад.
    decide_permission: str
    #: ``"модул:функсия"`` — сервиси ДОМЕН, ки қарорро иҷро мекунад. Диспетчери
    #: сабад мантиқи тасдиқро ТАКРОР НАМЕКУНАД, балки маҳз ҳаминро даъват
    #: мекунад; сатр аст, на функсия — ниг. сабаби ``model_path``.
    approve_service: str
    reject_service: str


def _pending_specs() -> tuple[PendingDocumentSpec, ...]:
    """Реестри ҳуҷҷатҳои интизорӣ — Phase 6 (PR/PO) ва Phase 7 (молия).

    ФУНКСИЯ аст, на константаи модул: ҳолатҳо аз худи моделҳо гирифта
    мешаванд ва import-и сатҳи модул ба даври import мебурд (ҳамон ҳиллаи
    ``apps/construction/tasks_maintenance.py``).
    """
    from apps.finance.models_budget import ProjectBudget
    from apps.finance.models_change_order import ChangeOrder
    from apps.finance.models_contract import ProjectContract
    from apps.finance.models_estimate import Estimate
    from apps.finance.models_invoice import VendorInvoice

    from .models_orders import PurchaseOrder
    from .models_requests import PurchaseRequest

    return (
        PendingDocumentSpec(
            document_type=ApprovalDocumentType.PURCHASE_REQUEST,
            model_path="apps.procurement.models_requests.PurchaseRequest",
            statuses=(PurchaseRequest.Status.SUBMITTED, PurchaseRequest.Status.IN_REVIEW),
            amount_field="total_estimated",
            number_field="number",
            title_field="",
            source_type="purchase_request",
            url_template="/procurement/requests/{id}",
            view_permission="procurement.view",
            decide_permission="procurement.approve",
            approve_service="apps.procurement.services_requests:approve_request",
            reject_service="apps.procurement.services_requests:reject_request",
        ),
        PendingDocumentSpec(
            document_type=ApprovalDocumentType.PURCHASE_ORDER,
            model_path="apps.procurement.models_orders.PurchaseOrder",
            statuses=(PurchaseOrder.Status.SUBMITTED,),
            amount_field="total_amount",
            number_field="number",
            title_field="",
            source_type="purchase_order",
            url_template="/procurement/orders/{id}",
            view_permission="procurement.view",
            decide_permission="procurement.approve",
            approve_service="apps.procurement.services_orders:approve_order",
            reject_service="apps.procurement.services_orders:reject_order",
        ),
        PendingDocumentSpec(
            document_type=ApprovalDocumentType.BUDGET,
            model_path="apps.finance.models_budget.ProjectBudget",
            statuses=(ProjectBudget.Status.SUBMITTED,),
            amount_field="total_budget",
            number_field="number",
            title_field="name",
            source_type="project_budget",
            url_template="/finance/budgets/{id}",
            view_permission="finance.view",
            decide_permission="finance.approve_budget",
            approve_service="apps.finance.services_budget:approve",
            reject_service="apps.finance.services_budget:reject",
        ),
        PendingDocumentSpec(
            document_type=ApprovalDocumentType.ESTIMATE,
            model_path="apps.finance.models_estimate.Estimate",
            statuses=(Estimate.Status.SUBMITTED,),
            amount_field="total",
            number_field="number",
            title_field="name",
            source_type="estimate",
            url_template="/finance/estimates/{id}",
            # Смета ҳамон дарвозаи буҷетро дорад — ниг. ``views_estimate.py``
            # (``"approve": APPROVE_BUDGET``). Реестр ҳақиқати ҷориро такрор
            # мекунад ва коди нав ихтироъ намекунад.
            view_permission="finance.view",
            decide_permission="finance.approve_budget",
            approve_service="apps.finance.services_estimate:approve",
            reject_service="apps.finance.services_estimate:reject",
        ),
        PendingDocumentSpec(
            document_type=ApprovalDocumentType.PROJECT_CONTRACT,
            model_path="apps.finance.models_contract.ProjectContract",
            statuses=(ProjectContract.Status.SUBMITTED,),
            amount_field="current_value",
            number_field="number",
            title_field="title",
            source_type="project_contract",
            url_template="/finance/contracts/{id}",
            view_permission="finance.view",
            decide_permission="finance.approve_contract",
            approve_service="apps.finance.services_contract:approve_contract",
            # Шартномаи лоиҳа функсияи ``reject``-и ҷудо НАДОРАД: рад дар домен
            # гузариши ҳолат аст (``transition``). Диспетчери сабад инро ҳамчун
            # «амали дастнорас» нишон медиҳад, на тугмаи дурӯғ.
            reject_service="",
        ),
        PendingDocumentSpec(
            document_type=ApprovalDocumentType.VENDOR_INVOICE,
            model_path="apps.finance.models_invoice.VendorInvoice",
            statuses=(VendorInvoice.Status.SUBMITTED, VendorInvoice.Status.UNDER_REVIEW),
            amount_field="total_amount",
            number_field="number",
            title_field="counterparty_name",
            source_type="vendor_invoice",
            url_template="/finance/invoices/{id}",
            view_permission="finance.view",
            decide_permission="finance.approve_invoice",
            approve_service="apps.finance.services_invoice:approve_invoice",
            reject_service="apps.finance.services_invoice:reject_invoice",
        ),
        PendingDocumentSpec(
            document_type=ApprovalDocumentType.CHANGE_ORDER,
            model_path="apps.finance.models_change_order.ChangeOrder",
            statuses=(ChangeOrder.Status.SUBMITTED, ChangeOrder.Status.UNDER_REVIEW),
            amount_field="cost_impact",
            number_field="number",
            title_field="title",
            source_type="change_order",
            url_template="/finance/change-orders/{id}",
            view_permission="finance.view",
            decide_permission="finance.approve_change_order",
            approve_service="apps.finance.services_change_order:approve",
            reject_service="apps.finance.services_change_order:reject",
        ),
    )


def spec_for_document_type(document_type: str) -> PendingDocumentSpec | None:
    """Сатри реестр аз рӯи ``ApprovalDocumentType``; ношинос → ``None``.

    ФУНКСИЯ аст, на луғати сатҳи модул: ``_pending_specs`` моделҳои
    ``finance``-ро import мекунад ва ``finance`` худаш ``procurement``-ро —
    луғати сатҳи модул даври import месохт (ҳамон сабаби худи ``_pending_specs``).
    """
    for spec in _pending_specs():
        if spec.document_type == document_type:
            return spec
    return None


def decide_permission_for(document_type: str) -> str:
    """Коди иҷозати ВОҚЕИИ қарор барои як навъи ҳуҷҷат; ношинос → сатри холӣ."""
    spec = spec_for_document_type(document_type)
    return spec.decide_permission if spec is not None else ""


def inbox_kind_for(document_type: str) -> str:
    """``ApprovalDocumentType`` → коди ЯГОНАИ сабад (``source_type``).

    Ду вокабуляр вуҷуд доранд ва ҳарду ҳаққонӣ: ``"PR"`` калиди базаи
    ``ApprovalDecision`` аст (кӯтоҳ, тағйирнопазир), ``"purchase_request"``
    бошад қарордоди ОММАВИИ frontend (``SOURCE_URL_TEMPLATES``-и Маркази
    назорат аллакай ҳаминро мебарад). Тарҷума МАҲЗ дар як ҷо мемонад — ҳамин
    функсия — то делегатсия, сабад ва Маркази назорат як забон гап зананд.
    """
    spec = spec_for_document_type(document_type)
    return spec.source_type if spec is not None else ""


def _load_model(path: str) -> Any:
    from importlib import import_module

    module_path, _, class_name = path.rpartition(".")
    return getattr(import_module(module_path), class_name)


def _match_policy(policies: list[ApprovalPolicy], amount: Decimal) -> ApprovalPolicy | None:
    """Ҳамон қоидаи ``resolve_policy``, вале рӯи рӯйхати АЛЛАКАЙ хондашуда.

    Рӯйхат бо ``-min_amount`` мураттаб меояд, бинобар ин аввалин мувофиқат
    МУШАХХАСТАРИН аст — айнан ҳамон интихобе, ки ``resolve_policy`` мекунад.
    Бе ин функсия ҳар ҳуҷҷат як пурсиши сиёсат мегирифт (N+1).
    """
    for policy in policies:
        if policy.min_amount <= amount and (
            policy.max_amount is None or policy.max_amount > amount
        ):
            return policy
    return None


#: Ҳадди рӯйхат — inbox рӯйхати кор аст, на ҳисоботи пурра.
MAX_PENDING_APPROVALS: Final = 100


def pending_approvals_for(membership, *, include_delegated: bool = True) -> list[dict[str, Any]]:
    """Ҳуҷҷатҳое, ки интизори имзои МАҲЗ ҲАМИН узвият мебошанд.

    Бармегардонад рӯйхати луғатҳо::

        {document_type, source_type, source_id, number, amount, currency,
         project_id, status, step_sequence, submitted_at, url, on_behalf_of}

    Қоида АЙНАН ҳамон қоидаи ``advance_chain`` аст:

    * сиёсат аз рӯи МАБЛАҒи ҳуҷҷат интихоб мешавад;
    * гурӯҳи ҶОРИИ қадамҳо (бо ``is_parallel``) гирифта мешавад;
    * узвият бояд ба яке аз қадамҳои ҲАНӮЗ ИМЗОНАШУДАи ҳамон гурӯҳ мувофиқ
      ояд (``_membership_matches_step``).

    Ҳуҷҷати бе сиёсат ё бе қадам дар рӯйхат НЕСТ: он «интизори ман» нест —
    онро ҳар соҳиби иҷозати тасдиқ бидуни навбат имзо карда метавонад ва
    гузоштани он ба inbox-и ҳама рӯйхатро бемаъно мекард.

    *** ДЕЛЕГАТСИЯ (Phase 13) ***

    Илова бар супоришҳои ХУДИ корбар, супоришҳои ҳамаи делегаторҳои ФАЪОЛи ӯ
    низ бармегарданд — ҳар кадоме бо ``on_behalf_of`` -и ОШКОР
    (``{membership_id, user_id, display_name}``). Банди бе делегатсия
    ``on_behalf_of=None`` мегирад: шакли банд ҳамеша ЯКХЕЛА аст, то UI маҷбур
    набошад ду навъи бандро фарқ кунад.

    Такрор нест: агар ҳамон ҳуҷҷат ҳам «супориши ман» бошад ва ҳам «супориши
    делегатор», банди ШАХСӢ мемонад — қарори шахсӣ ҳамеша қавитар аст.
    """
    if membership is None or not membership.is_active:
        return []
    items = _pending_for_membership(membership)
    if include_delegated:
        from apps.documents.services_delegation import active_delegations_for

        seen = {(item["document_type"], item["source_id"]) for item in items}
        for delegation in active_delegations_for(membership):
            delegator = delegation.delegator
            if not delegator.is_active:
                continue
            reference = _actor_ref(delegator)
            for row in _pending_for_membership(delegator):
                key = (row["document_type"], row["source_id"])
                if key in seen or not delegation.covers(row["source_type"]):
                    continue
                if not _delegator_still_allowed(delegator, row["document_type"]):
                    continue
                seen.add(key)
                items.append({**row, "on_behalf_of": reference})
    # Тартиби ДЕТЕРМИНИСТӢ: кӯҳнатарин аввал, баробарӣ бо навъ ва рақам.
    items.sort(key=lambda item: (item["submitted_at"], item["document_type"], item["number"]))
    return items[:MAX_PENDING_APPROVALS]


def _pending_for_membership(membership) -> list[dict[str, Any]]:
    """Ҳастаи ``pending_approvals_for`` барои ЯК узвият, бе делегатсия.

    Ҷудо карда шуд, то шохаи делегатсия ҳамон қоидаро ТАКРОР накунад: делегат
    маҳз ҳамон рӯйхатеро мебинад, ки делегатор мебинад.
    """
    if membership is None or not membership.is_active:
        return []
    company_id = membership.company_id
    items: list[dict[str, Any]] = []

    for spec in _pending_specs():
        policies = list(
            ApprovalPolicy.objects.for_company_id(company_id)
            .filter(
                document_type=spec.document_type,
                is_active=True,
                archived_at__isnull=True,
            )
            .prefetch_related("steps")
            .order_by("-min_amount", "created_at")
        )
        if not policies:
            continue
        model = _load_model(spec.model_path)
        documents = list(
            model.objects.for_company_id(company_id)
            .filter(status__in=list(spec.statuses))
            # ``created_by`` барои «кӣ пурсид»-и сабад лозим аст. ``JOIN``
            # аст, на пурсиши иловагӣ — буҷети дархост тағйир намеёбад.
            .select_related("created_by")
            .order_by("created_at", "pk")
        )
        if not documents:
            continue
        approved: dict[str, set[Any]] = {}
        for document_id, step_id in (
            ApprovalDecision.objects.for_company_id(company_id)
            .filter(
                document_type=spec.document_type,
                document_id__in=[doc.pk for doc in documents],
                decision=ApprovalDecision.Decision.APPROVED,
            )
            .values_list("document_id", "step_id")
        ):
            approved.setdefault(str(document_id), set()).add(step_id)

        for document in documents:
            amount = Decimal(str(getattr(document, spec.amount_field, 0) or 0))
            policy = _match_policy(policies, abs(amount))
            if policy is None:
                continue
            steps = list(policy.steps.all())
            if not steps:
                continue
            done = approved.get(str(document.pk), set())
            current = next(
                (
                    group
                    for group in _step_groups(steps)
                    if any(step.pk not in done for step in group)
                ),
                None,
            )
            if current is None:
                continue
            matched = next(
                (
                    step
                    for step in current
                    if step.pk not in done and _membership_matches_step(membership, step)
                ),
                None,
            )
            if matched is None:
                continue
            items.append(
                {
                    "document_type": spec.document_type,
                    "source_type": spec.source_type,
                    "source_id": str(document.pk),
                    "number": str(getattr(document, spec.number_field, "") or ""),
                    "title": (
                        str(getattr(document, spec.title_field, "") or "")
                        if spec.title_field
                        else ""
                    ),
                    "requested_by": _user_ref(getattr(document, "created_by", None)),
                    "amount": str(amount),
                    "currency": getattr(document, "currency", "") or "",
                    "project_id": (
                        str(document.project_id) if getattr(document, "project_id", None) else None
                    ),
                    "status": document.status,
                    "step_sequence": matched.sequence,
                    "submitted_at": document.created_at,
                    "url": spec.url_template.format(id=document.pk),
                    # Шакли банд ҳамеша якхела аст — ниг. docstring-и боло.
                    "on_behalf_of": None,
                }
            )
    return items


def _document_snapshot(document: Any) -> dict:
    """Ҳолати ҳуҷҷат дар лаҳзаи қарор — JSON-и бехатар ва мустақил аз навъ."""
    snapshot: dict[str, Any] = {
        "entity": document._meta.label_lower if hasattr(document, "_meta") else "",
        "id": str(document.pk),
        "label": str(document)[:255],
    }
    for attr in ("status", "row_version", "total_amount", "amount", "currency"):
        value = getattr(document, attr, None)
        if value is not None:
            snapshot[attr] = str(value) if isinstance(value, Decimal) else value
    return snapshot
