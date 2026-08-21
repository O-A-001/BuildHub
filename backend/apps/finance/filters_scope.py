"""Филтри FK-и молия — доираи ЛОИҲА дар худи РӮЙХАТИ ИНТИХОБ.

*** ХАТОИ ВОҚЕӢ, КИ ИН ФАЙЛ МЕБАНДАД (оракули мавҷудият) ***

``ProjectScopedViewSetMixin`` сатрҳои ҷавобро мебурад, вале ``?invoice=<id>``
пеш аз он ба ``ModelChoiceFilter`` меафтад ва он рӯйхати интихоби худро аз
``Model._default_manager`` месозад — БЕ ширкат ва БЕ лоиҳа. Натиҷа ду ҷавоби
ГУНОГУН барои ду ҳолати барои корбар бояд ЯКХЕЛА::

    GET /finance/invoice-lines/?invoice=<ҳисобномаи ВОҚЕИИ лоиҳаи бегона>
        -> 200 {"count": 0}
    GET /finance/invoice-lines/?invoice=<UUID-и тамоман набуда>
        -> 400 validation_error {"field": "invoice", "code": "invalid_choice"}

Фарқи ин ду ҷавоб оракул аст: корбар бе ягон дастрасӣ ба лоиҳа (ва тавре ки
дар такрори зинда чен шуд — ҳатто ба ШИРКАТИ дигар) метавонад санҷад, ки
UUID сатри воқеист ё не, ва ҳамин тавр ҳаҷми портфели рақибро ҳисоб кунад.

Ҳамон фарқ дар ``budget-lines?budget=``, ``invoices?project=``,
``payments?invoice=``, ``estimate-items?estimate=`` ва ғайра буд.

*** ҚАРОРИ ТАРҲ: ҲАРДУ ҲОЛАТ `400`, НА ҲАРДУ `count 0` ***

Ду роҳи баробаркунӣ буд:

1. ҳарду ``count 0`` — филтри қиммати ношинос хомӯшона рӯйхати холӣ диҳад;
2. ҳарду ``400 invalid_choice`` — рӯйхати интихоб ба ҳамон чизе бурида
   шавад, ки корбар ДИДА МЕТАВОНАД.

Роҳи 2 интихоб шуд. Сабаб: дар роҳи 1 хатои чопии UUID низ хомӯш «сифр
сатр» медиҳад ва фарқи «ёфт нашуд» аз «нодуруст навиштӣ» тамоман нест
мешавад — ин соатҳои дебаг ва ҳисоботи бардурӯғи «маълумот гум шуд» месозад.
Дар роҳи 2 маънои ``invalid_choice`` дақиқ мешавад: «ин қиммат дар рӯйхати
интихоби ШУМО нест» — ва он барои сатри воқеии берун аз доира ва барои UUID-и
тамоман набуда ЯКХЕЛА аст, пас ҳеҷ чиз фош намешавад. Ин ҳамон қарорест, ки
``apps/common/serializers.py::ProjectScopedPrimaryKeyRelatedField`` барои
НАВИШТАН қабул кардааст — хондан ва навиштан набояд ду мантиқ дошта бошанд.

*** ЧАРО ҶАДВАЛИ ОШКОР, НА ТАХМИНИ ХУДКОР ***

«Агар модел майдони ``project`` дошта бошад — филтр кун» ҷолиб менамояд, вале
роҳи лоиҳа дар ҳар ҷадвал дигар аст (``project_id``, ``order__project_id``,
``estimate__project_id``, ``id`` барои худи ``Project``) ва тахмини нодуруст
ё ``FieldError``-и вақти иҷро медиҳад, ё бадтар — филтри хомӯшонаи нодуруст.
Аз ин рӯ ``PROJECT_PATHS`` ҷадвали ОШКОР аст, ҳамон тавре ки
``project_scope_field`` дар ҳар viewset ошкор эълон мешавад.

Модели дар ҷадвал НАБУДА тамоман даст нарасида мемонад: ``Supplier``,
``CostCode``, ``CostCategory`` сатҳи ШИРКАТанд ва лоиҳа надоранд — маҳдуд
кардани онҳо танҳо филтрҳои дурустро мешикаст.

*** ДОИРАИ ИН ФАЙЛ ***

Ин ҷо танҳо ``apps/finance`` васл мешавад. Ҳамон камбудӣ дар
``units?building=``, ``stock-items?warehouse=``, ``buildings?project=``
низ ҳаст; ҷои дурусти ҳалли умумӣ ``apps/common`` +
``DEFAULT_FILTER_BACKENDS`` аст, вале он файлҳо дар ин иқдом аз они
агентҳои дигаранд. Ин синф қасдан ҳеҷ чизи хоси молия надорад, то кӯчонидан
як ҳаракати файл бошад.
"""

from __future__ import annotations

from typing import Any, Final

from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import OrderingFilter, SearchFilter

#: ``<app_label>.<ModelName>`` -> роҳи ORM то ID-и лоиҳа дар ҲАМОН модел.
#: Танҳо моделҳое, ки ВОҚЕАН ҳамчун ҳадафи ``filterset_fields``-и молия
#: истифода мешаванд. Ҳар роҳ бо тести ``test_finance_fk_filter_scope.py``
#: дар база санҷида мешавад — роҳи хатонавишт хомӯш намемонад.
PROJECT_PATHS: Final[dict[str, str]] = {
    # худи лоиҳа: ``?project=`` дар invoices/payments/budgets/…
    "projects.Project": "id",
    # молия
    "finance.VendorInvoice": "project_id",
    "finance.PaymentRecord": "project_id",
    "finance.ProjectBudget": "project_id",
    "finance.ProjectContract": "project_id",
    "finance.ChangeOrder": "project_id",
    "finance.Estimate": "project_id",
    "finance.EstimateSection": "estimate__project_id",
    "finance.ProjectCostTransaction": "project_id",
    # ҳадафҳои беруна, ки филтри молия ба онҳо ишора мекунад
    "procurement.PurchaseOrder": "project_id",
    "procurement.PurchaseOrderLine": "order__project_id",
    "construction.WorkBreakdownNode": "project_id",
    "construction.ConstructionTask": "project_id",
    "properties.Building": "project_id",
}


def scoped_choice_queryset(queryset: Any, request: Any) -> Any:
    """Рӯйхати интихоби ЯК филтрро ба ширкат ва доираи лоиҳа мебурад.

    ``None`` бармегардонад, агар модел дар ``PROJECT_PATHS`` набошад — яъне
    «ин филтрро даст нарасон».

    Ду буриш ҶУДОГОНА зада мешаванд:

    * **ширкат** — ҳамеша, ҳатто барои соҳиб. Такрори зинда нишон дод, ки
      рӯйхати интихоб ҷаҳонӣ буд ва ҳисобномаи ШИРКАТИ ДИГАР ҳам ``200
      count 0`` медод, дар ҳоле ки UUID-и набуда ``400`` — яъне оракул на
      танҳо байни лоиҳаҳо, балки байни tenant-ҳо буд;
    * **лоиҳа** — танҳо агар доира маҳдуд бошад (``None`` = бе маҳдудият).
    """
    from apps.permissions.services import authz

    model = queryset.model
    path = PROJECT_PATHS.get(model._meta.label)
    if path is None:
        return None

    company = getattr(request, "company", None) if request is not None else None
    manager = model._default_manager
    if company is not None and hasattr(manager, "for_company"):
        queryset = manager.for_company(company)
    elif company is None:
        # Бе ширкат интихоб кардан мумкин нест. Ин ҳолат дар API рӯй намедиҳад
        # (``CompanyRequired`` пештар мезанад), вале ҳангоми сохтани схема
        # ``request`` ``None`` аст — он ҷо рӯйхати ХОЛӢ бехатартар аз ҷаҳонӣ.
        return queryset.none()

    membership = getattr(request, "membership", None) if request is not None else None
    scope = authz.project_scope_ids(membership)
    if scope is None:
        # Бе маҳдудияти лоиҳа — вале буриши ШИРКАТ дар боло аллакай шуд.
        return queryset
    return queryset.filter(authz.project_scope_q(scope, path))


def narrow_related_filters(filterset: Any, request: Any) -> None:
    """Ҳамаи ``ModelChoiceFilter``-ҳои ``filterset``-ро дар ҷои худ мебурад.

    Дар ``django-filter`` ``ModelChoiceFilter.field`` ``queryset``-ро ТАНБАЛ
    мехонад (``QuerySetRequestMixin.field``), ва ``FilterSet.form`` низ то
    аввалин муроҷиат сохта намешавад. Бинобар ин ивази ``filter.queryset``
    ПЕШ аз ``filterset.qs`` кофист ва ҳеҷ синфи нав сохтан лозим нест — на
    барои ``filterset_fields``-и худкор, на барои ``filterset_class``-и дастӣ.
    """
    for filter_ in filterset.filters.values():
        queryset = getattr(filter_, "queryset", None)
        if queryset is None or callable(queryset):
            # ``callable`` = даъваткунанда аллакай мантиқи худро гузоштааст;
            # аз болои он навиштан қарори ошкори ӯро мекушт.
            continue
        narrowed = scoped_choice_queryset(queryset, request)
        if narrowed is not None:
            filter_.queryset = narrowed


class ProjectScopedFilterBackend(DjangoFilterBackend):
    """``DjangoFilterBackend`` + буриши рӯйхати интихоби ҳар FK.

    Танҳо ЯК нуқтаи васл дорад — ``get_filterset``: он ҷо filterset аллакай
    сохта шудааст, вале ``form``/``qs`` ҳанӯз хонда нашудаанд.
    """

    def get_filterset(self, request, queryset, view):  # type: ignore[override]
        filterset = super().get_filterset(request, queryset, view)
        if filterset is not None:
            narrow_related_filters(filterset, request)
        return filterset


#: Ҳамон се backend-и ``DEFAULT_FILTER_BACKENDS``, вале якумӣ иваз шуда.
#: Viewset-ҳои молия маҳз ҳаминро мегузоранд — рӯйхатро дастӣ такрор кардан
#: хатари гум кардани ``OrderingFilter``/``SearchFilter``-ро дошт.
SCOPED_FILTER_BACKENDS: Final = (ProjectScopedFilterBackend, OrderingFilter, SearchFilter)
