"""Timeline-и ЯГОНАИ CRM — як лентаи рӯйдод аз сарчашмаҳои МАВҶУДА.

Ин модул ҲЕҶ модели нав намесозад. Ӯ сатрҳои аллакай мавҷудаи CRM (контакт,
таърихи lead/deal/таваҷҷуҳ, фаъолият, ёддошт, намоиш, таърихи банд) -ро мехонад
ва онҳоро ба ЯК шакли умумӣ (``TimelineEvent``) меорад, то саҳифаи муштарӣ
тамоми таърихи муошират ва фурӯшро дар як лента нишон диҳад.

Регистри сарчашмаҳо (``TIMELINE_SOURCES``)
------------------------------------------
Ҳар сарчашма функсияи ҶУДОГОНАИ худро дорад ва дар ``TIMELINE_SOURCES`` сабт
мешавад. Ду сарчашма (``CRMActivityHistory``, ``ShowingStatusHistory``) дар
модулҳое зиндагӣ мекунанд, ки ҲАМЗАМОН аз ҷониби қисмҳои дигари система сохта
мешаванд, бинобар ин онҳо тавассути ``_optional_model`` бор карда мешаванд ва
ҳангоми набудани модел ХОМӮШона гузаронида мешаванд. Натиҷа: timeline ҲОЛО кор
мекунад ва баъди пайдо шудани он ҷадвалҳо худкор бойтар мешавад — бе ягон
тағйири ин файл.

``apps.reservations`` низ ҳамин тавр бор мешавад, вале сабаби он дигар аст:
``apps.reservations`` аз ``apps.crm`` вобаста аст, пас import-и сатҳи модул
вобастагии ДАВРӢ месохт (ҳамон ҳиллаи ``matching._units_with_active_hold``).

Дублкунӣ чӣ тавр пешгирӣ мешавад
--------------------------------
Барои ``CRMActivity`` ва ``PropertyShowing`` ҳам худи сатр ва ҳам ҷадвали
таърихи он метавонанд ҳамон гузаришро тасвир кунанд. Қоида як хел аст:

* «сохта шуд» ҲАМЕША аз худи сатр меояд (``created_at`` + ``created_by``);
* гузаришҳо аз ҷадвали ТАЪРИХ меоянд, агар он мавҷуд бошад — он ҷо иҷрокунандаи
  ВОҚЕӢ ва сабаб ҳастанд;
* агар ҷадвали таърих ҳанӯз набошад, гузариш аз майдонҳои худи сатр
  (``completed_at``/``cancelled_at``, ``status`` + ``updated_at``) ТАҚРИБӢ сохта
  мешавад, вале бе иҷрокунанда — зеро сатр онро намедонад.

Барои ҳамин сатри аввали таърих (``from_status == ""``) ҳамеша партофта
мешавад: он такрори ҳамон «сохта шуд» мебуд.

*** ТАРТИБИ ДЕТЕРМИНИСТӢ ***
----------------------------
Тартиб ҳамеша ``occurred_at DESC`` -> ``event_type ASC`` -> ``subject.id ASC``
-> ``row_id ASC`` аст.

Чаро шикастани баробарӣ ҲАТМист: лента аз чанд ҷадвали ГУНОГУН ҷамъ мешавад ва
дар як лаҳза (масалан як transaction-и хидматӣ) чанд сатр бо ``created_at``-и
АЙНАН якхела навишта мешавад. Агар танҳо аз рӯи вақт мураттаб мекардем, тартиби
сатрҳои баробар аз тартиби тасодуфии база (ва аз навбати иҷрои сарчашмаҳо)
вобаста мемонд. Оқибати амалӣ на «зебоӣ», балки ХАТОи маълумот аст: саҳифаи 1
ва саҳифаи 2 бо ду дархости алоҳида гирифта мешаванд, ва агар байни онҳо тартиб
иваз шавад, як сатр ду бор пайдо мешавад ва сатри дигар умуман гум мешавад.

``row_id`` калиди ЧОРУМ аст ва барои ТОТАЛӢ кардани тартиб лозим аст: ду сатри
таърихи ҳамон объект метавонанд дар як микросония бо ҳамон ``event_type``
навишта шаванд — он гоҳ се калиди аввал баробаранд ва бе калиди чорум тартиб боз
номуайян мемонд.

Изолятсияи tenant
-----------------
ҲАР сарчашма ҳатман ``for_company(company)`` мекунад. Ҳеҷ сарчашма
``Model.objects.all()`` -ро истифода намебарад.

Рӯйдоди ХУСУСӢ
--------------
Сатри ``CRMActivity``/``CRMNote``-и ``is_private=True`` танҳо ба созанда
(``created_by``), ба иҷрокунанда (``assigned_to``, агар модел онро дошта бошад)
ва ба соҳиби ``crm_activity.view_private``/``crm_note.view_private`` дода
мешавад. Барои дигарон он ПИНҲОН нест, балки НЕСТ: филтр дар сатҳи SQL татбиқ
мешавад, бинобар ин сатр ҳатто ба рӯйхати хотира намеафтад ва ``count`` низ онро
намешуморад. Маҳз ҳамин муҳим аст — ``count``-и «зиёдтар аз натиҷа» худ як
канали ихроҷи маълумот аст (мавҷудияти ёддошти хусусӣ ошкор мешуд).
"""

from __future__ import annotations

from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import datetime
from importlib import import_module
from typing import Any

from django.contrib.auth import get_user_model
from django.db.models import Q

from .models import (
    CRMActivity,
    CRMContact,
    CRMNote,
    LeadStatusHistory,
    OpportunityStageHistory,
    PropertyShowing,
    UnitInterestHistory,
)

# --- иҷозатҳо -----------------------------------------------------------------
#: Барои дидани timeline ЯКЕ аз ин ду иҷозат кофист — ниг. docstring-и
#: ``views_timeline.CRMTimelineView.get_required_permission``.
VIEW_PERMISSIONS: tuple[str, ...] = ("crm_contact.view", "crm_lead.view")

#: Иҷозатҳои дидани сатрҳои хусусӣ.
ACTIVITY_PRIVATE_PERMISSION = "crm_activity.view_private"
NOTE_PRIVATE_PERMISSION = "crm_note.view_private"

#: Ҳадди боло барои порчаи матни ёддошт дар ``summary``.
_NOTE_EXCERPT = 120


# --- луғати матн --------------------------------------------------------------
#: Коди ҳолат -> калимаи тоҷикӣ. ТАНҲО барои матни ``summary`` истифода мешавад.
#:
#: Қарордоди мошинӣ ҳамеша ``event_type``-и англисии устувор аст: frontend аз рӯи
#: он тарҷумаи худро интихоб мекунад, ва ``summary`` фолбэки тайёри тоҷикист.
_LABELS: dict[str, str] = {
    # Lead.Status
    "new": "нав",
    "assigned": "таъиншуда",
    "contacted": "тамосгирифта",
    "qualified": "тасдиқшуда",
    "unqualified": "номувофиқ",
    "converted": "табдилёфта",
    "lost": "гумшуда",
    "archived": "бойгонишуда",
    # Opportunity.Status
    "open": "кушода",
    "won": "бурдашуда",
    "cancelled": "бекоршуда",
    # UnitInterest.InterestLevel
    "viewed": "дидашуда",
    "interested": "таваҷҷуҳдошта",
    "shortlisted": "дар рӯйхати кӯтоҳ",
    "preferred": "афзалиятнок",
    "rejected": "радшуда",
    # CRMActivity.Status
    "planned": "банақшагирифташуда",
    "in_progress": "дар ҷараён",
    "completed": "хотимаёфта",
    "missed": "аз даст рафта",
    # PropertyShowing.Status
    "scheduled": "таъиншуда",
    "confirmed": "тасдиқшуда",
    "no_show": "муштарӣ наомад",
    "rescheduled": "азнавтаъиншуда",
    # Reservation.Status
    "draft": "нохотима",
    "pending": "интизори тасдиқ",
    "active": "фаъол",
    "expired": "мӯҳлаташ гузашта",
    "released": "озодшуда",
    "converted_to_contract": "ба шартнома табдилёфта",
}


def _label(code: str) -> str:
    """Коди ҳолатро ба калимаи тоҷикӣ табдил медиҳад (ё худи кодро мемонад)."""
    return _LABELS.get(code, code or "—")


def _text(value: Any, fallback: str = "") -> str:
    """Матни намоишӣ: сатри холӣ ба фолбэки додашуда иваз мешавад."""
    cleaned = str(value or "").strip()
    return cleaned or fallback


def _uuid(value: Any) -> str | None:
    """UUID-ро ба сатр меорад — ``metadata`` бояд JSON-бехатар бошад."""
    return str(value) if value is not None else None


# --- шакли рӯйдод -------------------------------------------------------------
@dataclass(frozen=True)
class TimelineEvent:
    """Як сатри лента — шакли ЯГОНА барои ҳамаи сарчашмаҳо.

    ``actor_id`` қасдан ID-и хом аст, на объекти корбар: иҷрокунандагон ЯК бор
    барои тамоми саҳифа ҳал мешаванд (``resolve_actors``), вагарна ҳар сатр
    дархости худро ба ҷадвали корбарон медод (N+1).
    """

    event_type: str
    occurred_at: datetime
    actor_id: Any | None
    subject_type: str
    subject_id: str
    summary: str
    metadata: dict[str, Any] = field(default_factory=dict)
    #: Калиди ЧОРУМи тартиб — ID-и худи сатри манбаъ (ниг. docstring-и модул).
    row_id: str = ""


# --- дархост ------------------------------------------------------------------
@dataclass(frozen=True)
class TimelineQuery:
    """Тамоми контексти як дархости timeline — компания, бинанда ва филтрҳо.

    Объекти тағйирнопазир аст ва ба ҳар сарчашма БЕТАҒЙИР дода мешавад: ҳеҷ
    сарчашма наметавонад филтри дигареро хомӯш кунад.
    """

    company: Any
    #: Корбари ҷорӣ — барои қоидаи рӯйдоди хусусӣ.
    viewer_id: Any | None = None
    can_view_private_activity: bool = False
    can_view_private_note: bool = False

    # --- филтрҳои сохторӣ (дар SQL) ---
    contact_id: Any | None = None
    lead_id: Any | None = None
    opportunity_id: Any | None = None
    reservation_id: Any | None = None
    unit_id: Any | None = None

    # --- филтрҳои умумӣ (дар ``_emit``) ---
    actor_id: Any | None = None
    event_type: str = ""
    date_from: datetime | None = None
    date_to: datetime | None = None


def build_query(
    *,
    company: Any,
    viewer: Any = None,
    has_permission: Callable[[str], bool] | None = None,
    contact: Any = None,
    lead: Any = None,
    opportunity: Any = None,
    reservation: Any = None,
    unit: Any = None,
    actor: Any = None,
    event_type: str = "",
    date_from: datetime | None = None,
    date_to: datetime | None = None,
) -> TimelineQuery:
    """``TimelineQuery``-ро аз параметрҳои дархост месозад.

    Иҷозатҳои «дидани хусусӣ» маҳз ин ҷо ЯК бор ҳисоб мешаванд: ҳар даъвати
    ``has_permission`` дархости база аст, ва такрори он дар дохили ҳар сарчашма
    шумораи query-ро ба шумораи сарчашмаҳо зарб мекард.
    """
    viewer_id = getattr(viewer, "pk", None)
    check = has_permission or (lambda _code: False)
    return TimelineQuery(
        company=company,
        viewer_id=viewer_id,
        can_view_private_activity=check(ACTIVITY_PRIVATE_PERMISSION),
        can_view_private_note=check(NOTE_PRIVATE_PERMISSION),
        contact_id=contact,
        lead_id=lead,
        opportunity_id=opportunity,
        reservation_id=reservation,
        unit_id=unit,
        actor_id=actor,
        event_type=event_type or "",
        date_from=date_from,
        date_to=date_to,
    )


# --- ёридиҳандаҳои филтр ------------------------------------------------------
def _unlinked(query: TimelineQuery, *anchors: str) -> bool:
    """Оё дархост филтреро талаб мекунад, ки ин сарчашма ИФОДА карда наметавонад?

    Масалан ``LeadStatusHistory`` ба объект (``unit``) ҳеҷ пайванд надорад.
    Агар корбар ``unit=<id>`` пурсад, ин сарчашма бояд ПУРРА хомӯш шавад — на
    ки филтрро нодида гирад, вагарна ҷавоб сатрҳои ба дархост номувофиқ медод.
    """
    return any(getattr(query, f"{anchor}_id") is not None for anchor in anchors)


def _anchor_q(query: TimelineQuery, **paths: str) -> Q:
    """Филтрҳои сохториро ба ``Q`` табдил медиҳад.

    ``paths`` харитаи «номи филтр -> роҳи ORM» аст, масалан
    ``contact="lead__contact_id"``. Филтри надодашуда сарфи назар мешавад.
    """
    filters = Q()
    for anchor, path in paths.items():
        value = getattr(query, f"{anchor}_id")
        if value is not None:
            filters &= Q(**{path: value})
    return filters


def _time_window(query: TimelineQuery, field_name: str) -> Q:
    """Тирезаи вақт барои майдони додашуда (пеш-филтри SQL)."""
    filters = Q()
    if query.date_from is not None:
        filters &= Q(**{f"{field_name}__gte": query.date_from})
    if query.date_to is not None:
        filters &= Q(**{f"{field_name}__lte": query.date_to})
    return filters


def _actor_q(query: TimelineQuery, *field_names: str) -> Q:
    """Филтри иҷрокунанда — агар сатр чанд майдони иҷрокунанда дошта бошад, OR."""
    if query.actor_id is None:
        return Q()
    filters = Q()
    for field_name in field_names:
        filters |= Q(**{f"{field_name}_id": query.actor_id})
    return filters


def _private_q(
    query: TimelineQuery,
    *,
    can_view_private: bool,
    prefix: str = "",
    assignee_field: str | None = None,
) -> Q:
    """Қоидаи рӯйдоди ХУСУСӢ ҳамчун ``Q`` — ЯГОНА ҷои татбиқи он.

    Филтр маҳз дар SQL аст, на дар Python: сатри бегона набояд умуман хонда
    шавад ва — муҳимтар — набояд ба ``count`` дохил шавад. ``prefix`` барои
    сарчашмаҳое лозим аст, ки на худи сатр, балки сатри ТАЪРИХИ онро мехонанд
    (``activity__is_private``).
    """
    if can_view_private:
        return Q()
    visible = Q(**{f"{prefix}is_private": False})
    if query.viewer_id is not None:
        visible |= Q(**{f"{prefix}created_by_id": query.viewer_id})
        if assignee_field:
            visible |= Q(**{f"{prefix}{assignee_field}_id": query.viewer_id})
    return visible


def _emit(
    events: list[TimelineEvent],
    query: TimelineQuery,
    *,
    event_type: str,
    occurred_at: datetime | None,
    actor_id: Any | None,
    subject_type: str,
    subject_id: Any,
    summary: str,
    metadata: dict[str, Any] | None = None,
    row_id: Any = "",
) -> None:
    """Рӯйдодро ба лента мегузорад — ЯГОНА нуқтаи санҷиши филтрҳои умумӣ.

    Тиреза (``date_from``/``date_to``), иҷрокунанда ва ``event_type`` маҳз ин ҷо
    санҷида мешаванд, на дар ҳар сарчашма. Сабаб: як сатри база метавонад ЧАНД
    рӯйдод диҳад (масалан контакт «сохта шуд» ва «навсозӣ шуд» бо ду вақт ва ду
    иҷрокунанда), бинобар ин филтри SQL барои чунин сатрҳо танҳо пеш-филтри
    ДАҒАЛ аст. Агар санҷиши ниҳоӣ дар ҳар сарчашма такрор мешуд, ду нусхаи
    қоида пайдо мешуд ва онҳо ҳатман аз ҳам мемонданд.

    ``event_type`` низ ин ҷо филтр мешавад, зеро он аз ҲОЛАТИ сатр ҲОСИЛ
    мешавад, на дар сутун нигоҳ дошта мешавад — филтр кардани он дар SQL маънои
    такрори тамоми мантиқи ҳосилкунӣ дар шакли ``Q`` мебуд.
    """
    if occurred_at is None:
        return
    if query.date_from is not None and occurred_at < query.date_from:
        return
    if query.date_to is not None and occurred_at > query.date_to:
        return
    if query.actor_id is not None and str(actor_id) != str(query.actor_id):
        return
    if query.event_type and event_type != query.event_type:
        return
    events.append(
        TimelineEvent(
            event_type=event_type,
            occurred_at=occurred_at,
            actor_id=actor_id,
            subject_type=subject_type,
            subject_id=str(subject_id),
            summary=summary,
            metadata=metadata or {},
            row_id=str(row_id or subject_id),
        )
    )


def _history_metadata(row: Any, **extra: Any) -> dict[str, Any]:
    """Metadata-и муштараки сатри таърих — ҳамеша JSON-бехатар."""
    data: dict[str, Any] = {
        "history_id": _uuid(row.pk),
        "from_status": row.from_status,
        "to_status": row.to_status,
        "reason": row.reason,
        "source": row.source,
    }
    data.update(extra)
    return data


# --- моделҳои ихтиёрӣ ---------------------------------------------------------
def _optional_model(module_path: str, class_name: str) -> Any | None:
    """Моделро бор мекунад ё ``None`` бармегардонад — БЕ хато.

    Ду ҳолати воқеӣ: (1) модул ҳанӯз сохта нашудааст (``ImportError``);
    (2) модул ҳаст, вале синф ҳанӯз дар он нест (``getattr`` -> ``None``).
    Ҳарду хомӯшона гузаронида мешаванд — timeline набояд аз он вобаста бошад,
    ки кадом қисми система аллакай тайёр аст.
    """
    try:
        module = import_module(module_path)
    except ImportError:  # pragma: no cover - модул ҳанӯз вуҷуд надорад
        return None
    return getattr(module, class_name, None)


def _fk_name(model: Any, target: Any) -> str | None:
    """Номи FK-и ``model`` -> ``target`` -ро ДИНАМИКӢ меёбад.

    Номи майдон дар модели ихтиёрӣ ба мо тааллуқ надорад (онро қисми дигари
    система эълон мекунад), бинобар ин ба ҷои тахмини ``"showing"`` худи
    метамаълумоти Django пурсида мешавад. Агар FK набошад, сарчашма хомӯш
    мемонад — ин аз ``FieldError``-и вақти иҷро беҳтар аст.
    """
    for candidate in model._meta.get_fields():
        if getattr(candidate, "many_to_one", False) and candidate.related_model is target:
            return candidate.name
    return None  # pragma: no cover - сохти ғайричашмдошти модели ихтиёрӣ


def _activity_history_model() -> Any | None:
    """``CRMActivityHistory`` — агар аллакай эълон шуда бошад."""
    return _optional_model("apps.crm.models", "CRMActivityHistory")


def _showing_history_model() -> Any | None:
    """``ShowingStatusHistory`` — агар аллакай эълон шуда бошад."""
    return _optional_model("apps.crm.models", "ShowingStatusHistory")


def _reservation_history_model() -> Any | None:
    """``ReservationStatusHistory`` — import-и КАСАЛ барои пешгирии давр.

    ``apps.reservations`` аз ``apps.crm`` вобаста аст (ба ``CRMContact``/``Lead``
    FK дорад), бинобар ин import-и сатҳи модул дар ин ҷо вобастагии даврӣ
    месохт.
    """
    return _optional_model("apps.reservations.models", "ReservationStatusHistory")


# --- сарчашмаҳо ---------------------------------------------------------------
def collect_contacts(query: TimelineQuery) -> list[TimelineEvent]:
    """Контакт: «сохта шуд» ва «навсозӣ шуд».

    ``contact.updated`` танҳо ҳангоми ``row_version > 1`` дода мешавад. Танҳо
    муқоисаи ``updated_at > created_at`` кофӣ НЕСТ: ``auto_now`` ва
    ``auto_now_add`` ду даъвати ҷудогонаи ``timezone.now()`` мебошанд, пас ҳатто
    сатри ҳеҷ гоҳ таҳрирнашуда ``updated_at``-и чанд микросония калонтар дорад ва
    ҳар контакт рӯйдоди дурӯғи «навсозӣ» мегирифт. Сигнали ВОҚЕИИ таҳрир
    ``row_version`` аст, зеро онро танҳо қабати хидматӣ зиёд мекунад.
    """
    if _unlinked(query, "lead", "opportunity", "reservation", "unit"):
        return []

    # ``select_related`` лозим нест: ``display_name`` дар худи сатр аст ва
    # иҷрокунандагон ЯК бор дар ``resolve_actors`` ҳал мешаванд.
    rows = (
        CRMContact.objects.for_company(query.company)
        .filter(_anchor_q(query, contact="pk"))
        .filter(_time_window(query, "created_at") | _time_window(query, "updated_at"))
        .filter(_actor_q(query, "created_by", "updated_by"))
    )

    events: list[TimelineEvent] = []
    for row in rows:
        name = _text(row.display_name or row.organization_name, str(row.pk))
        _emit(
            events,
            query,
            event_type="contact.created",
            occurred_at=row.created_at,
            actor_id=row.created_by_id,
            subject_type="contact",
            subject_id=row.pk,
            summary=f"Контакти «{name}» сохта шуд.",
            metadata={"contact_id": _uuid(row.pk), "contact_type": row.contact_type},
            row_id=row.pk,
        )
        if row.row_version > 1 and row.updated_at > row.created_at:
            _emit(
                events,
                query,
                event_type="contact.updated",
                occurred_at=row.updated_at,
                actor_id=row.updated_by_id,
                subject_type="contact",
                subject_id=row.pk,
                summary=f"Контакти «{name}» навсозӣ шуд.",
                metadata={"contact_id": _uuid(row.pk), "row_version": row.row_version},
                row_id=row.pk,
            )
    return events


def collect_lead_status(query: TimelineQuery) -> list[TimelineEvent]:
    """``LeadStatusHistory``: сохтани lead ва ҳар гузариши ҳолати он.

    ``Lead.Status`` луғати СОБИТ аст (``TextChoices``), бинобар ин ҳолат
    мустақиман ба ``event_type`` мебарояд: ``lead.qualified``, ``lead.lost``.
    """
    if _unlinked(query, "opportunity", "reservation", "unit"):
        return []

    rows = (
        LeadStatusHistory.objects.for_company(query.company)
        .select_related("lead")
        .filter(_anchor_q(query, contact="lead__contact_id", lead="lead_id"))
        .filter(_time_window(query, "created_at"))
        .filter(_actor_q(query, "changed_by"))
    )

    events: list[TimelineEvent] = []
    for row in rows:
        title = _text(getattr(row.lead, "title", ""), f"lead:{row.lead_id}")
        if not row.from_status:
            event_type = "lead.created"
            summary = f"Lead «{title}» сохта шуд."
        else:
            event_type = f"lead.{row.to_status}" if row.to_status else "lead.status_changed"
            summary = (
                f"Ҳолати lead «{title}»: " f"{_label(row.from_status)} → {_label(row.to_status)}."
            )
        _emit(
            events,
            query,
            event_type=event_type,
            occurred_at=row.created_at,
            actor_id=row.changed_by_id,
            subject_type="lead",
            subject_id=row.lead_id,
            summary=summary,
            metadata=_history_metadata(row, lead_id=_uuid(row.lead_id)),
            row_id=row.pk,
        )
    return events


def collect_opportunity_stages(query: TimelineQuery) -> list[TimelineEvent]:
    """``OpportunityStageHistory``: сохтани deal, ҳаракати марҳила ва хотима.

    Марҳилаи deal луғати аз они ШИРКАТ аст (``DealStage.code`` -и дилхоҳ),
    бинобар ин коди марҳила ба ``event_type`` НАМЕБАРОЯД — вагарна ҳар ширкат
    маҷмӯи худи ``event_type``-ҳоро месохт ва frontend онҳоро тарҷума карда
    наметавонист. Барои ҳаракати марҳила коди умумии ``opportunity.stage_changed``
    дода мешавад ва худи кодҳо дар ``metadata`` мемонанд. Вале ``Opportunity.
    Status`` луғати СОБИТ аст, пас хотима коди худро мегирад:
    ``opportunity.won``/``opportunity.lost``.
    """
    if _unlinked(query, "reservation", "unit"):
        return []

    rows = (
        OpportunityStageHistory.objects.for_company(query.company)
        .select_related("opportunity", "from_stage", "to_stage")
        .filter(
            _anchor_q(
                query,
                contact="opportunity__contact_id",
                lead="opportunity__lead_id",
                opportunity="opportunity_id",
            )
        )
        .filter(_time_window(query, "created_at"))
        .filter(_actor_q(query, "changed_by"))
    )

    events: list[TimelineEvent] = []
    for row in rows:
        title = _text(getattr(row.opportunity, "title", ""), f"deal:{row.opportunity_id}")
        from_stage = getattr(row.from_stage, "name", "") or getattr(row.from_stage, "code", "")
        to_stage = getattr(row.to_stage, "name", "") or getattr(row.to_stage, "code", "")
        if row.from_stage_id is None and not row.from_status:
            event_type = "opportunity.created"
            summary = f"Deal «{title}» сохта шуд."
        elif row.to_status and row.to_status != row.from_status:
            event_type = f"opportunity.{row.to_status}"
            summary = (
                f"Ҳолати deal «{title}»: " f"{_label(row.from_status)} → {_label(row.to_status)}."
            )
        else:
            event_type = "opportunity.stage_changed"
            summary = f"Марҳилаи deal «{title}»: {_text(from_stage, '—')} → {_text(to_stage, '—')}."
        _emit(
            events,
            query,
            event_type=event_type,
            occurred_at=row.created_at,
            actor_id=row.changed_by_id,
            subject_type="opportunity",
            subject_id=row.opportunity_id,
            summary=summary,
            metadata=_history_metadata(
                row,
                opportunity_id=_uuid(row.opportunity_id),
                from_stage_id=_uuid(row.from_stage_id),
                to_stage_id=_uuid(row.to_stage_id),
            ),
            row_id=row.pk,
        )
    return events


def collect_unit_interests(query: TimelineQuery) -> list[TimelineEvent]:
    """``UnitInterestHistory``: сабт, тағйири дараҷа ва объекти асосии deal.

    Сатри таърих се навъи гузаришро тасвир мекунад, бинобар ин тартиби санҷиш
    муҳим аст: аввал «сохта шуд» (``from_level == ""``), баъд иваз шудани
    парчами ``is_primary`` ва танҳо баъд тағйири дараҷа — вагарна амали
    ``make-primary``, ки дараҷаро тағйир НАМЕдиҳад, ҳамчун «тағйири дараҷа»-и
    бемаъно намоиш меёфт.
    """
    if _unlinked(query, "reservation"):
        return []

    rows = (
        UnitInterestHistory.objects.for_company(query.company)
        .select_related("unit_interest", "unit_interest__unit")
        .filter(
            _anchor_q(
                query,
                contact="unit_interest__contact_id",
                lead="unit_interest__lead_id",
                opportunity="unit_interest__opportunity_id",
                unit="unit_interest__unit_id",
            )
        )
        .filter(_time_window(query, "created_at"))
        .filter(_actor_q(query, "changed_by"))
    )

    events: list[TimelineEvent] = []
    for row in rows:
        interest = row.unit_interest
        number = _text(getattr(getattr(interest, "unit", None), "number", ""), "—")
        if not row.from_level:
            event_type = "unit_interest.created"
            summary = f"Таваҷҷуҳ ба объекти {number} сабт шуд ({_label(row.to_level)})."
        elif row.to_is_primary and not row.from_is_primary:
            event_type = "unit_interest.made_primary"
            summary = f"Объекти {number} объекти АСОСИИ deal шуд."
        elif row.from_is_primary and not row.to_is_primary:
            event_type = "unit_interest.unset_primary"
            summary = f"Объекти {number} дигар объекти асосии deal нест."
        elif row.to_level:
            event_type = f"unit_interest.{row.to_level}"
            summary = (
                f"Дараҷаи таваҷҷуҳ ба объекти {number}: "
                f"{_label(row.from_level)} → {_label(row.to_level)}."
            )
        else:  # pragma: no cover - сатри таърихи бе дараҷа
            event_type = "unit_interest.changed"
            summary = f"Таваҷҷуҳ ба объекти {number} тағйир ёфт."
        _emit(
            events,
            query,
            event_type=event_type,
            occurred_at=row.created_at,
            actor_id=row.changed_by_id,
            subject_type="unit_interest",
            subject_id=row.unit_interest_id,
            summary=summary,
            metadata=_history_metadata(
                row,
                unit_interest_id=_uuid(row.unit_interest_id),
                unit_id=_uuid(getattr(interest, "unit_id", None)),
                from_level=row.from_level,
                to_level=row.to_level,
            ),
            row_id=row.pk,
        )
    return events


def collect_activities(query: TimelineQuery) -> list[TimelineEvent]:
    """``CRMActivity``: сохтан ва (ҳангоми набудани таърих) хотима/бекоркунӣ.

    Гузаришҳо аз ``CRMActivityHistory`` бартарӣ доранд: он ҷо иҷрокунандаи
    ВОҚЕӢ ва сабаб ҳастанд. Майдонҳои ``completed_at``/``cancelled_at``-и худи
    сатр танҳо фолбэканд — онҳо иҷрокунандаро НАМЕдонанд, бинобар ин рӯйдоди
    ҳосилшуда ``actor``-и ``null`` мегирад. Ҳамин тартиб дублкуниро пешгирӣ
    мекунад: як гузариш ду сатри лента намедиҳад.
    """
    if _unlinked(query, "unit"):
        return []

    rows = (
        CRMActivity.objects.for_company(query.company)
        .select_related("activity_type")
        .filter(
            _anchor_q(
                query,
                contact="contact_id",
                lead="lead_id",
                opportunity="opportunity_id",
                reservation="reservation_id",
            )
        )
        .filter(
            _private_q(
                query,
                can_view_private=query.can_view_private_activity,
                assignee_field="assigned_to",
            )
        )
    )

    has_history = _activity_history_model() is not None
    events: list[TimelineEvent] = []
    for row in rows:
        subject = _text(row.subject, f"activity:{row.pk}")
        kind = _text(getattr(row.activity_type, "name", ""), "—")
        metadata = {
            "activity_id": _uuid(row.pk),
            "activity_type": getattr(row.activity_type, "code", ""),
            "status": row.status,
            "is_private": row.is_private,
        }
        _emit(
            events,
            query,
            event_type="activity.created",
            occurred_at=row.created_at,
            actor_id=row.created_by_id,
            subject_type="activity",
            subject_id=row.pk,
            summary=f"Фаъолияти «{subject}» ({kind}) сохта шуд.",
            metadata=metadata,
            row_id=row.pk,
        )
        if has_history:
            continue
        # Фолбэк: ҷадвали таърих ҳанӯз нест — гузаришро аз худи сатр месозем.
        _emit(
            events,
            query,
            event_type="activity.completed",
            occurred_at=row.completed_at,
            actor_id=None,
            subject_type="activity",
            subject_id=row.pk,
            summary=f"Фаъолияти «{subject}» хотима ёфт.",
            metadata=metadata,
            row_id=row.pk,
        )
        _emit(
            events,
            query,
            event_type="activity.cancelled",
            occurred_at=row.cancelled_at,
            actor_id=None,
            subject_type="activity",
            subject_id=row.pk,
            summary=f"Фаъолияти «{subject}» бекор карда шуд.",
            metadata=metadata,
            row_id=row.pk,
        )
    return events


def collect_activity_history(query: TimelineQuery) -> list[TimelineEvent]:
    """``CRMActivityHistory`` — сарчашмаи ИХТИЁРӢ (ҳангоми набудан хомӯш).

    Сатри аввали таърих (``from_status == ""``) партофта мешавад: «сохта шуд»
    аллакай аз худи ``CRMActivity`` меояд ва такрори он лентаро дучанд мекард.

    Қоидаи рӯйдоди хусусӣ ба сатри ФАЪОЛИЯТ татбиқ мешавад, на ба сатри таърих:
    махфият ба худи фаъолият тааллуқ дорад, ва таърихи он набояд роҳи убури он
    шавад.
    """
    model = _activity_history_model()
    if model is None or _unlinked(query, "unit"):
        return []
    link = _fk_name(model, CRMActivity)
    if link is None:
        return []  # pragma: no cover - сохти ғайричашмдошт

    rows = (
        model.objects.for_company(query.company)
        .select_related(link)
        .filter(
            _anchor_q(
                query,
                contact=f"{link}__contact_id",
                lead=f"{link}__lead_id",
                opportunity=f"{link}__opportunity_id",
                reservation=f"{link}__reservation_id",
            )
        )
        .filter(
            _private_q(
                query,
                can_view_private=query.can_view_private_activity,
                prefix=f"{link}__",
                assignee_field="assigned_to",
            )
        )
        .filter(_time_window(query, "created_at"))
        .filter(_actor_q(query, "changed_by"))
    )

    events: list[TimelineEvent] = []
    for row in rows:
        if not row.from_status:
            continue
        activity = getattr(row, link)
        subject = _text(getattr(activity, "subject", ""), f"activity:{activity.pk}")
        event_type = f"activity.{row.to_status}" if row.to_status else "activity.status_changed"
        _emit(
            events,
            query,
            event_type=event_type,
            occurred_at=row.created_at,
            actor_id=row.changed_by_id,
            subject_type="activity",
            subject_id=activity.pk,
            summary=(
                f"Ҳолати фаъолияти «{subject}»: "
                f"{_label(row.from_status)} → {_label(row.to_status)}."
            ),
            metadata=_history_metadata(row, activity_id=_uuid(activity.pk)),
            row_id=row.pk,
        )
    return events


def collect_notes(query: TimelineQuery) -> list[TimelineEvent]:
    """``CRMNote``: ёддошти нав ва ревизияи он.

    Ёддошт append-only аст — таҳрир сатри НАВ бо ``supersedes`` месозад,
    бинобар ин ду рӯйдоди гуногун дода мешавад. ``supersedes_id`` тавассути
    ``getattr`` хонда мешавад: занҷири ревизия ба модули ёддошт тааллуқ дорад ва
    timeline набояд ҳангоми набудани он биафтад — он гоҳ ҳар сатр
    ``note.created`` мемонад.
    """
    if _unlinked(query, "unit"):
        return []

    # ``select_related`` лозим нест: ``summary`` танҳо аз ``body``-и худи сатр
    # сохта мешавад ва иҷрокунандагон ЯК бор дар ``resolve_actors`` ҳал мешаванд.
    rows = (
        CRMNote.objects.for_company(query.company)
        .filter(
            _anchor_q(
                query,
                contact="contact_id",
                lead="lead_id",
                opportunity="opportunity_id",
                reservation="reservation_id",
            )
        )
        .filter(_private_q(query, can_view_private=query.can_view_private_note))
        .filter(_time_window(query, "created_at"))
        .filter(_actor_q(query, "created_by"))
    )

    events: list[TimelineEvent] = []
    for row in rows:
        excerpt = _text(row.body, "—")
        if len(excerpt) > _NOTE_EXCERPT:
            excerpt = excerpt[:_NOTE_EXCERPT].rstrip() + "…"
        revision_of = getattr(row, "supersedes_id", None)
        if revision_of is None:
            event_type = "note.created"
            summary = f"Ёддошт илова шуд: {excerpt}"
        else:
            event_type = "note.revised"
            summary = f"Ёддошт таҳрир шуд: {excerpt}"
        _emit(
            events,
            query,
            event_type=event_type,
            occurred_at=row.created_at,
            actor_id=row.created_by_id,
            subject_type="note",
            subject_id=row.pk,
            summary=summary,
            metadata={
                "note_id": _uuid(row.pk),
                "is_private": row.is_private,
                "supersedes": _uuid(revision_of),
            },
            row_id=row.pk,
        )
    return events


def collect_showings(query: TimelineQuery) -> list[TimelineEvent]:
    """``PropertyShowing``: таъини намоиш ва (бе таърих) ҳолати ҷории он.

    Ҳамон қоидаи ``collect_activities``: агар ``ShowingStatusHistory`` мавҷуд
    бошад, гузаришҳо аз он ҷо меоянд ва ин сарчашма танҳо «таъин шуд»-ро
    медиҳад. Вагарна ҳолати ҷории намоиш (агар ``scheduled`` набошад) ҳамчун
    гузариши ТАҚРИБӢ дар ``updated_at`` дода мешавад — бе иҷрокунанда, зеро сатр
    онро нигоҳ намедорад.
    """
    if _unlinked(query, "reservation"):
        return []

    rows = (
        PropertyShowing.objects.for_company(query.company)
        .select_related("unit")
        .filter(
            _anchor_q(
                query,
                contact="contact_id",
                lead="lead_id",
                opportunity="opportunity_id",
                unit="unit_id",
            )
        )
    )

    has_history = _showing_history_model() is not None
    events: list[TimelineEvent] = []
    for row in rows:
        number = _text(getattr(row.unit, "number", ""), "—")
        metadata = {
            "showing_id": _uuid(row.pk),
            "unit_id": _uuid(row.unit_id),
            "status": row.status,
        }
        _emit(
            events,
            query,
            event_type="showing.created",
            occurred_at=row.created_at,
            actor_id=row.created_by_id,
            subject_type="showing",
            subject_id=row.pk,
            summary=(
                f"Намоиши объекти {number} ба " f"{row.scheduled_start:%Y-%m-%d %H:%M} таъин шуд."
            ),
            metadata=metadata,
            row_id=row.pk,
        )
        if has_history or row.status == PropertyShowing.Status.SCHEDULED:
            continue
        _emit(
            events,
            query,
            event_type=f"showing.{row.status}",
            occurred_at=row.updated_at,
            actor_id=None,
            subject_type="showing",
            subject_id=row.pk,
            summary=f"Намоиши объекти {number}: {_label(row.status)}.",
            metadata=metadata,
            row_id=row.pk,
        )
    return events


def collect_showing_history(query: TimelineQuery) -> list[TimelineEvent]:
    """``ShowingStatusHistory`` — сарчашмаи ИХТИЁРӢ (ҳангоми набудан хомӯш).

    Сатри аввал (``from_status == ""``) партофта мешавад — «таъин шуд» аллакай
    аз худи ``PropertyShowing`` меояд.
    """
    model = _showing_history_model()
    if model is None or _unlinked(query, "reservation"):
        return []
    link = _fk_name(model, PropertyShowing)
    if link is None:
        return []  # pragma: no cover - сохти ғайричашмдошт

    rows = (
        model.objects.for_company(query.company)
        .select_related(link, f"{link}__unit")
        .filter(
            _anchor_q(
                query,
                contact=f"{link}__contact_id",
                lead=f"{link}__lead_id",
                opportunity=f"{link}__opportunity_id",
                unit=f"{link}__unit_id",
            )
        )
        .filter(_time_window(query, "created_at"))
        .filter(_actor_q(query, "changed_by"))
    )

    events: list[TimelineEvent] = []
    for row in rows:
        if not row.from_status:
            continue
        showing = getattr(row, link)
        number = _text(getattr(getattr(showing, "unit", None), "number", ""), "—")
        event_type = f"showing.{row.to_status}" if row.to_status else "showing.status_changed"
        _emit(
            events,
            query,
            event_type=event_type,
            occurred_at=row.created_at,
            actor_id=row.changed_by_id,
            subject_type="showing",
            subject_id=showing.pk,
            summary=(
                f"Намоиши объекти {number}: "
                f"{_label(row.from_status)} → {_label(row.to_status)}."
            ),
            metadata=_history_metadata(row, showing_id=_uuid(showing.pk)),
            row_id=row.pk,
        )
    return events


def collect_reservation_history(query: TimelineQuery) -> list[TimelineEvent]:
    """``reservations.ReservationStatusHistory``: сохтан ва гузаришҳои банд.

    ``Reservation.Status`` луғати СОБИТ аст, бинобар ин ҳолат ба ``event_type``
    мебарояд: ``reservation.confirmed``, ``reservation.expired``.
    """
    model = _reservation_history_model()
    if model is None:  # pragma: no cover - app-и банд насб нашудааст
        return []

    rows = (
        model.objects.for_company(query.company)
        .select_related("reservation")
        .filter(
            _anchor_q(
                query,
                contact="reservation__contact_id",
                lead="reservation__lead_id",
                opportunity="reservation__opportunity_id",
                reservation="reservation_id",
                unit="reservation__unit_id",
            )
        )
        .filter(_time_window(query, "created_at"))
        .filter(_actor_q(query, "changed_by"))
    )

    events: list[TimelineEvent] = []
    for row in rows:
        reservation = row.reservation
        number = _text(getattr(reservation, "reservation_number", ""), f"res:{row.reservation_id}")
        if not row.from_status:
            event_type = "reservation.created"
            summary = f"Банди {number} сохта шуд."
        else:
            event_type = (
                f"reservation.{row.to_status}" if row.to_status else "reservation.status_changed"
            )
            summary = (
                f"Ҳолати банди {number}: " f"{_label(row.from_status)} → {_label(row.to_status)}."
            )
        _emit(
            events,
            query,
            event_type=event_type,
            occurred_at=row.created_at,
            actor_id=row.changed_by_id,
            subject_type="reservation",
            subject_id=row.reservation_id,
            summary=summary,
            metadata=_history_metadata(
                row,
                reservation_id=_uuid(row.reservation_id),
                unit_id=_uuid(getattr(reservation, "unit_id", None)),
            ),
            row_id=row.pk,
        )
    return events


# --- регистри сарчашмаҳо ------------------------------------------------------
@dataclass(frozen=True)
class TimelineSource:
    """Як сарчашмаи лента: ном + функсияи ҷамъоварӣ.

    Ном дар ``metadata``-и ҷавоб намеояд — он барои танзим, лог ва тестҳост
    («кадом сарчашма хомӯш аст»).
    """

    name: str
    collect: Callable[[TimelineQuery], list[TimelineEvent]]


#: Рӯйхати ТАНЗИМШАВАНДАИ сарчашмаҳо.
#:
#: Иловаи сарчашмаи нав = як функсия + як сатри ин рӯйхат. Тартиби рӯйхат ба
#: натиҷа ТАЪСИР НАМЕРАСОНАД — тартиби ниҳоӣ пурра дар ``sort_events`` муайян
#: мешавад (ниг. docstring-и модул).
TIMELINE_SOURCES: tuple[TimelineSource, ...] = (
    TimelineSource("contact", collect_contacts),
    TimelineSource("lead_status", collect_lead_status),
    TimelineSource("opportunity_stage", collect_opportunity_stages),
    TimelineSource("unit_interest", collect_unit_interests),
    TimelineSource("activity", collect_activities),
    TimelineSource("activity_status", collect_activity_history),
    TimelineSource("note", collect_notes),
    TimelineSource("showing", collect_showings),
    TimelineSource("showing_status", collect_showing_history),
    TimelineSource("reservation_status", collect_reservation_history),
)


# --- тартиб ва ҷамъоварӣ ------------------------------------------------------
def sort_events(events: list[TimelineEvent]) -> list[TimelineEvent]:
    """Тартиби ДЕТЕРМИНИСТӢ: вақт DESC, баъд ``event_type``, ``subject``, ``row``.

    Дар ду қадам иҷро мешавад, зеро самти калидҳо гуногун аст ва ``datetime``
    манфӣ намешавад. ``list.sort`` дар Python УСТУВОР (stable) аст, бинобар ин
    саралаи дуюм тартиби сеқисмаи саралаи якумро дар дохили ҳар гурӯҳи
    ``occurred_at``-и баробар нигоҳ медорад.
    """
    ordered = sorted(events, key=lambda event: (event.event_type, event.subject_id, event.row_id))
    ordered.sort(key=lambda event: event.occurred_at, reverse=True)
    return ordered


def build_timeline(query: TimelineQuery) -> list[TimelineEvent]:
    """Ҳамаи сарчашмаҳоро ҷамъ мекунад ва лентаи МУРАТТАБро бармегардонад.

    Ҳар сарчашма ҳадди аксар ЯК дархости база иҷро мекунад, бинобар ин шумораи
    query аз шумораи РӮЙДОДҲО вобаста НЕСТ — маҳз ин кафолатро тести
    ``counts[10] == counts[50]`` муҳофизат мекунад.
    """
    events: list[TimelineEvent] = []
    for source in TIMELINE_SOURCES:
        events.extend(source.collect(query))
    return sort_events(events)


def resolve_actors(actor_ids: Iterable[Any]) -> dict[str, dict[str, str]]:
    """Иҷрокунандагонро бо ЯК дархост ҳал мекунад.

    Ба ҷои ``select_related("changed_by")`` дар ҳар сарчашма (ҳашт JOIN-и
    иловагӣ ба ҷадвали корбарон) ID-ҳо ҷамъ шуда, ЯК ``IN``-дархост иҷро
    мешавад. Барои саҳифаи 25-сатра ин ҳамеша як дархост аст, новобаста аз он ки
    сатрҳо аз чанд сарчашма омадаанд.
    """
    unique = {str(actor_id) for actor_id in actor_ids if actor_id is not None}
    if not unique:
        return {}
    rows = (
        get_user_model()
        .objects.filter(pk__in=unique)
        .values_list("id", "first_name", "last_name", "email")
    )
    return {
        str(pk): {
            "id": str(pk),
            "display_name": f"{first_name} {last_name}".strip() or email,
        }
        for pk, first_name, last_name, email in rows
    }
