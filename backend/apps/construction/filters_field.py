"""Филтрҳои экрани САҲРОӢ (Phase 15 «BuildHub Field»).

*** ЧАРО ИН ФАЙЛ ПАЙДО ШУД ***

Экрани мобилии саҳроӣ ду савол мепурсад ва ҳар ду то ин мавҷ дар сервер ҷавоб
надоштанд: «имрӯз аз они МАН чӣ ҳаст?» ва «кадомаш аз мӯҳлат гузашт?».
Бе ин филтрҳо клиент маҷбур буд саҳифаро пурра кашад ва дар телефон филтр
кунад — яъне ҳар кушодани рӯйхат тамоми лоиҳаро аз интернети сайт мегузаронд,
ва бадтараш: пагинатсия ``count``-ро аз queryset-и ФИЛТРНАШУДА мегирад, пас
рақами «12 вазифа» дурӯғ мешуд. Ин ҳамон синфи хатои Phase 14
(``apps/notifications/filters.py``) ва Phase 13
(``apps/documents/views.py::_validate_registry_filters``) аст.

*** ЧАРО ҚИМАТИ НОДУРУСТ 400 МЕГИРАД, НА РӮЙХАТИ ХОЛӢ ***

Ҳамаи филтрҳо ё ``FilterSet``-и эълоншуда мебошанд, ё аз ``Meta.fields``-и
луғатӣ сохта мешаванд. ``DjangoFilterBackend`` барои ``FilterSet``-и
нодуруст ``ValidationError`` мепартояд (400) — яъне ``?status=in_progres``
хомӯшона ба «ҳеҷ чиз ёфт нашуд» табдил намеёбад. Ин қарордоди мавҷудаи лоиҳа
аст, на ихтирои нав.

*** ЧАРО ``?assigned_to_me=true``, НА ``?responsible_user=me`` ***

``responsible_user`` майдони ``UUID`` аст ва дар OpenAPI ҳамчун ``uuid`` эълон
шудааст. Қабули сатри ҷодуии ``me`` навъи параметрро мешикаст (генератори
клиенти TypeScript ``string | "me"`` месохт) ва ду роҳи гуфтани ЯК чизро
медод. Парчами ҷудогонаи булӣ ҳам барои схема тоза аст, ҳам «бригадаи ман»-ро
(``task_assignees``) дар бар мегирад, ки ``responsible_user`` умуман наметавонад.
"""

from __future__ import annotations

from typing import Any

from django import forms
from django.db.models import Q, QuerySet
from django.utils import timezone
from django_filters import rest_framework as filters
from django_filters.widgets import BooleanWidget

from .models_daily import DailyReportStatus, DailySiteReport
from .models_inspection import Inspection, InspectionStatus
from .models_progress import ProgressMeasurement, ProgressStatus, ProgressUpdate
from .models_task import ConstructionTask

__all__ = [
    "TASK_OPEN_STATUSES",
    "ChoiceInFilter",
    "ConstructionTaskFieldFilter",
    "DailySiteReportFieldFilter",
    "InspectionFieldFilter",
    "ProgressMeasurementFieldFilter",
    "ProgressUpdateFieldFilter",
    "StrictBooleanFilter",
]


class _StrictBooleanField(forms.Field):
    """Майдони булии САХТ: қимати ношинос хато медиҳад, на ``None``.

    ``forms.NullBooleanField``-и стандартӣ (ки ``BooleanFilter`` истифода
    мебарад) ҳар сатри ношиносро ба ``None`` табдил медиҳад ва ``None`` аз
    «параметр умуман фиристода нашуд» ФАРҚ надорад. Дар натиҷа
    ``?overdue=ture`` (хатои имло) рӯйхати ПУРРАРО бармегардонд ва прораб онро
    «ҳеҷ кор дер намондааст» мехонд — ҷавоби 200-и БОВАРИБАХШИ дурӯғ, ҳамон
    хатари ``apps/documents/views.py::_validate_registry_filters``.
    """

    #: Ҳамон луғате, ки ``BooleanWidget``-и ``django_filters`` мефаҳмад, то
    #: мизоҷони мавҷуда (``?overdue=1``) бе тағйир кор кунанд.
    _TRUE = frozenset({"true", "1", "yes", "on"})
    _FALSE = frozenset({"false", "0", "no", "off"})

    def clean(self, value: Any) -> bool | None:
        if value in self.empty_values:
            return None
        text = str(value).strip().lower()
        if text in self._TRUE:
            return True
        if text in self._FALSE:
            return False
        raise forms.ValidationError(
            "Қимати булӣ нодуруст аст (true/false).", code="invalid_boolean"
        )


class _StrictBooleanWidget(BooleanWidget):
    """Қимати НОШИНОСРО хом мегузаронад, то майдон онро рад кунад.

    ``BooleanWidget``-и ``django_filters`` ҳар чизи ғайри
    ``true/false/1/0/on/off``-ро ҳанӯз ПЕШ аз валидатсия ба ``None`` табдил
    медиҳад. Дар натиҷа майдони сахт ҳам ҳеҷ гоҳ хаторо намедид: ``?overdue=ture``
    ба «параметр фиристода нашуд» баробар мешуд. Ин ҷо танҳо ҳамон як лаҳза
    ислоҳ мешавад — навъи параметр дар OpenAPI ``boolean`` мемонад.
    """

    def value_from_datadict(self, data: Any, files: Any, name: str) -> Any:
        value = super().value_from_datadict(data, files, name)
        if value is None:
            raw = data.get(name)
            if raw not in (None, ""):
                return raw
        return value


class StrictBooleanFilter(filters.BooleanFilter):
    """``BooleanFilter`` бо валидатсияи сахт — ниг. ``_StrictBooleanField``."""

    field_class = _StrictBooleanField

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        kwargs.setdefault("widget", _StrictBooleanWidget)
        super().__init__(*args, **kwargs)


class ChoiceInFilter(filters.BaseInFilter, filters.ChoiceFilter):
    """CSV бо валидатсияи ҲАР қимат: ``?status_in=ready,in_progres`` → 400.

    ``BaseInFilter``-и оддӣ (ҳамон ки ``DefectFilter`` дорад) қиматро ТАФТИШ
    намекунад: хатои имло ба ``WHERE status IN ('ready','in_progres')`` табдил
    меёбад ва рӯйхати НОПУРРА медиҳад. Ин аз рӯйхати холии ошкор бадтар аст —
    корбар мебинад, ки чанд сатр омад, ва бовар мекунад, ки ҳамааш ҳамин аст.
    """


#: Ҳолатҳои ЗИНДАи вазифа — кор ҳанӯз тамом нашудааст.
#:
#: Рӯйхат ОШКОР навишта шудааст, на аз ``services_task.TRANSITIONS`` ҳосил:
#: «мӯҳлат гузашт» саволи ҲИСОБОТӢ аст, на матритсавӣ. Такя ба
#: ``DEPENDENCY_SATISFIED_STATUSES`` (ки имрӯз ҳамин се ҳолати хотимавиро
#: дорад) маънои онро дошт, ки тағйири маънои «вобастагӣ иҷро шуд» хомӯшона
#: рӯйхати «дер мондаҳо»-и прораберо иваз мекунад.
TASK_OPEN_STATUSES: frozenset[str] = frozenset(
    {
        ConstructionTask.Status.DRAFT,
        ConstructionTask.Status.PLANNED,
        ConstructionTask.Status.READY,
        ConstructionTask.Status.IN_PROGRESS,
        ConstructionTask.Status.BLOCKED,
        ConstructionTask.Status.ON_HOLD,
    }
)


class ConstructionTaskFieldFilter(filters.FilterSet):
    """Филтрҳои рӯйхати вазифа — ҳамон услуби ``views_defect.DefectFilter``.

    Майдонҳои ``Meta.fields`` ҳамонҳое мебошанд, ки то Phase 15 дар
    ``filterset_fields`` буданд: рафтори мизоҷони мавҷуда тағйир намеёбад,
    танҳо шакли эълон ва филтрҳои НАВ илова шудаанд.
    """

    #: Чанд ҳолат якҷоя: ``?status_in=ready,in_progress`` — рӯйхати кории рӯзи
    #: бригадир маҳз ҳамин шакл дорад ва бе он клиент ду дархост мефиристод.
    status_in = ChoiceInFilter(field_name="status", choices=ConstructionTask.Status.choices)
    #: Бригада: «вазифаҳои корманди мушаххас», ҳатто агар вай масъул набошад.
    assignee = filters.UUIDFilter(method="filter_assignee")
    assigned_to_me = StrictBooleanFilter(method="filter_assigned_to_me")
    overdue = StrictBooleanFilter(method="filter_overdue")

    class Meta:
        model = ConstructionTask
        fields = {
            "project": ["exact"],
            "wbs_node": ["exact"],
            "location": ["exact"],
            "status": ["exact"],
            "priority": ["exact"],
            "responsible_user": ["exact"],
            "planned_start_date": ["exact", "gte", "lte"],
            "planned_end_date": ["exact", "gte", "lte"],
        }

    def _actor(self) -> Any:
        """Корбари дархости ҷорӣ ё ``None``."""
        user = getattr(self.request, "user", None)
        if user is None or not getattr(user, "is_authenticated", False):
            return None
        return user

    def _mine(self, user: Any) -> Q:
        """«Аз они ман» = ё масъул ман ҳастам, ё дар бригада ҳастам.

        Сатри бригада soft-delete мешавад, бинобар ин ``deleted_at`` ошкоро
        санҷида мешавад: JOIN аз manager-и модел намегузарад ва бе ин шарт
        корманди аз бригада БАРОВАРДАШУДА вазифаро боз медид.
        """
        return Q(responsible_user=user) | Q(
            task_assignees__user=user, task_assignees__deleted_at__isnull=True
        )

    def filter_assignee(self, queryset: QuerySet, name: str, value: Any) -> QuerySet:
        if value in (None, ""):
            return queryset
        return queryset.filter(
            task_assignees__user_id=value, task_assignees__deleted_at__isnull=True
        ).distinct()

    def filter_assigned_to_me(self, queryset: QuerySet, name: str, value: Any) -> QuerySet:
        if value is None:
            return queryset
        user = self._actor()
        if user is None:  # pragma: no cover - endpoint ҳамеша auth талаб мекунад
            return queryset.none()
        if value:
            return queryset.filter(self._mine(user)).distinct()
        return queryset.exclude(self._mine(user))

    def filter_overdue(self, queryset: QuerySet, name: str, value: Any) -> QuerySet:
        """«Мӯҳлат гузашт» ҲИСОБ мешавад, на аз майдон гирифта мешавад.

        Шарт: санаи нақшавии анҷом ҳаст, аз имрӯз кӯҳна аст ВА кор ҳанӯз тамом
        нашудааст. Вазифаи ``completed``/``verified``/``cancelled`` ҳеҷ гоҳ
        «дер монда» нест — вагарна рӯйхати кории прораб бо кори аллакай
        қабулшуда пур мешуд (ҳамон қоидаи ``DefectFilter.filter_overdue``).
        """
        if value is None:
            return queryset
        condition = {
            "planned_end_date__isnull": False,
            "planned_end_date__lt": timezone.localdate(),
            "status__in": sorted(TASK_OPEN_STATUSES),
        }
        return queryset.filter(**condition) if value else queryset.exclude(**condition)


class InspectionFieldFilter(filters.FilterSet):
    """Филтрҳои рӯйхати санҷиш — «санҷишҳои имрӯзаи ман».

    ``scheduled_at__gte``/``__lte`` ``DateTimeFilter``-и стандартӣ мебошанд:
    онҳо ҳам мӯҳри пурраи ISO бо минтақаи вақт (``2026-08-14T00:00:00+05:00``)
    ва ҳам санаи соддаи ``2026-08-14``-ро қабул мекунанд. Барои сарҳади дақиқи
    рӯз клиент бояд шакли пурраро фиристад — санаи соддаи бе минтақа дар
    минтақаи ФАЪОЛи сервер шарҳ дода мешавад.
    """

    status_in = ChoiceInFilter(field_name="status", choices=InspectionStatus.choices)

    class Meta:
        model = Inspection
        fields = {
            "project": ["exact"],
            "status": ["exact"],
            "inspection_type": ["exact"],
            "inspector": ["exact"],
            "location": ["exact"],
            "scheduled_at": ["gte", "lte"],
        }


class DailySiteReportFieldFilter(filters.FilterSet):
    """Филтрҳои ҳисоботи рӯзона — тирезаи сана барои «ҳафтаи ман»."""

    status_in = ChoiceInFilter(field_name="status", choices=DailyReportStatus.choices)

    class Meta:
        model = DailySiteReport
        fields = {
            "project": ["exact"],
            "status": ["exact"],
            "shift": ["exact"],
            "author": ["exact"],
            "report_date": ["exact", "gte", "lte"],
        }


class ProgressUpdateFieldFilter(filters.FilterSet):
    """Филтрҳои эълони пешрафт — сана ва муаллиф."""

    status_in = ChoiceInFilter(field_name="status", choices=ProgressStatus.choices)

    class Meta:
        model = ProgressUpdate
        fields = {
            "project": ["exact"],
            "status": ["exact"],
            "wbs_node": ["exact"],
            "method": ["exact"],
            "reported_by": ["exact"],
            "reported_at": ["gte", "lte"],
        }


class ProgressMeasurementFieldFilter(filters.FilterSet):
    """Филтрҳои леджери ченкунӣ — ҳамон қарордоди эълони пешрафт."""

    status_in = ChoiceInFilter(field_name="status", choices=ProgressStatus.choices)

    class Meta:
        model = ProgressMeasurement
        fields = {
            "project": ["exact"],
            "status": ["exact"],
            "wbs_node": ["exact"],
            "unit": ["exact"],
            "measured_by": ["exact"],
            "measured_at": ["gte", "lte"],
        }
