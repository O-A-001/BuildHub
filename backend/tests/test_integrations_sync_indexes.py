"""Муҳофиз: ҳар ресурси ``/api/ext/v1/`` индекси ``(company, updated_at)`` дорад.

*** ЧАРО ИН ТЕСТ ЛОЗИМ АСТ ***

Сарҳади берунӣ ду чизи ҷудонашавандаро дорад: пагинатсияи КУРСОРӢ бо тартиби
собити ``("-updated_at", "-id")`` (``ExtCursorPagination``) ва филтри
``?updated_since=`` (``ExtBaseFilter``). Ҳарду ба ҲАМОН як сутун такя мекунанд —
``updated_at``. Вале ``TimeStampedModel.updated_at`` ``db_index`` НАДОРАД: он
``auto_now=True`` аст ва ҳеҷ гоҳ дар пурсиши мизи корӣ филтр намешуд.

Дар ҷадвали холии тест ин ҳеҷ гоҳ дида намешавад — ``Seq Scan``-и 10 сатр
фаврист. Дар ҷадвали мизоҷи воқеӣ ҳамон дархост ба ``Seq Scan`` + ``Sort``-и
пурраи ҷадвал табдил меёбад ва ҳар саҳифаи синхронизатсия онро ТАКРОР мекунад.
Регрессияи чунин хомӯш аст: ҷавоб то охир ``200 OK`` мемонад.

*** ЧАРО РӮЙХАТИ МОДЕЛҲО АЗ ХУДИ VIEWSET-ҲО ГИРИФТА МЕШАВАД ***

Хатари аслӣ на модели ИМРӮЗА, балки модели ФАРДОст: касе ресурси нави беруниро
илова мекунад ва индексро фаромӯш мекунад. Аз ин рӯ рӯйхат аз
``views_ext``/``views_ext_ops`` ХОНДА мешавад ва бо рӯйхати ошкори интизорӣ
муқоиса мешавад — ресурси нав то дар ин файл ба қайд гирифта ва индексаш сохта
нашавад, тестро мешиканад.
"""

from __future__ import annotations

import importlib
import inspect
import io

import pytest
from django.core.management import call_command
from django.db import models

from apps.integrations.views_ext import ExtApiViewSet

#: Модулҳое, ки ресурсҳои берунӣ дар онҳо эълон мешаванд.
EXT_VIEW_MODULES = (
    "apps.integrations.views_ext",
    "apps.integrations.views_ext_ops",
)

#: ``app_label.ModelName`` -> номи интизории индекс.
#:
#: Рӯйхат ОШКОР аст, то дар хатои тест худи МОДЕЛ ном бурда шавад, на танҳо
#: «яке аз ҳабдаҳто». Номҳо ≤30 аломат — маҳдудияти худи Django.
EXPECTED_SYNC_INDEXES: dict[str, str] = {
    # §W0-A/§W1-A — views_ext.py
    "projects.Project": "idx_proj_company_updated",
    "properties.Building": "idx_building_company_updated",
    "properties.Unit": "idx_unit_company_updated",
    "crm.CRMContact": "idx_contact_company_updated",
    "crm.Lead": "idx_lead_company_updated",
    "crm.Opportunity": "idx_opp_company_updated",
    "portal.CustomerProfile": "idx_customer_company_updated",
    # §W1-C — views_ext_ops.py
    "construction.ConstructionTask": "idx_task_company_updated",
    "construction.ProgressUpdate": "idx_progress_company_updated",
    "procurement.PurchaseOrder": "idx_po_company_updated",
    "procurement.Supplier": "idx_supplier_company_updated",
    "warehouse.StockItem": "idx_stockitem_company_updated",
    "warehouse.StockMovement": "idx_stockmove_company_updated",
    "finance.VendorInvoice": "idx_vinvoice_company_updated",
    "finance.PaymentRecord": "idx_payment_company_updated",
    "workforce.WorkerProfile": "idx_worker_company_updated",
    "workforce.AttendanceRecord": "idx_attend_company_updated",
}

#: Ҳадди номи индекс дар Django (``Index.max_name_length``).
MAX_INDEX_NAME_LENGTH = 30


def _label(model: type[models.Model]) -> str:
    return f"{model._meta.app_label}.{model.__name__}"


def _ext_models() -> dict[str, type[models.Model]]:
    """Ҳар модели дар сарҳади берунӣ рӯйхатшаванда — аз худи viewset-ҳо."""
    found: dict[str, type[models.Model]] = {}
    for dotted in EXT_VIEW_MODULES:
        module = importlib.import_module(dotted)
        for _name, obj in inspect.getmembers(module, inspect.isclass):
            if not issubclass(obj, ExtApiViewSet) or obj is ExtApiViewSet:
                continue
            if obj.__module__ != dotted:
                continue  # импорти дубора аз модули дигар
            queryset = getattr(obj, "queryset", None)
            if queryset is None:
                continue
            found[_label(queryset.model)] = queryset.model
    return found


def _sync_index(model: type[models.Model]) -> models.Index | None:
    """Индекси ``(company, updated_at)``-и модел (агар бошад)."""
    for index in model._meta.indexes:
        fields = [f.lstrip("-") for f in index.fields]
        if fields[:2] == ["company", "updated_at"]:
            return index
    return None


# =============================================================================
# 1. Ҳар модели рӯйхатшуда индекси синхронизатсия дорад
# =============================================================================
@pytest.mark.parametrize("label", sorted(EXPECTED_SYNC_INDEXES))
def test_ext_model_has_company_updated_at_index(label: str) -> None:
    """``(company, updated_at)`` дар ``Meta.indexes``-и ҳар модели берунӣ.

    Тартиби сутунҳо ҲАТМӢ аст: аввал сутуни БАРОБАРӢ (``company`` — изолятсияи
    tenant дар ҳар дархост), баъд сутуни ДИАПАЗОН/ТАРТИБ (``updated_at``).
    Тартиби баръакс индексро барои ``?updated_since=`` қариб бефоида мекард.
    """
    model = _ext_models().get(label)
    assert model is not None, (
        f"{label} дигар дар ``/api/ext/v1/`` рӯйхат намешавад — "
        "агар ресурс нест шуда бошад, онро аз EXPECTED_SYNC_INDEXES бардоред."
    )

    index = _sync_index(model)
    assert index is not None, (
        f"{label}: индекси ``(company, updated_at)`` нест. Бе он "
        "``?updated_since=`` + курсори ``-updated_at`` дар ҷадвали калон "
        "``Seq Scan`` + ``Sort`` медиҳад."
    )
    assert index.fields[0] == "company"
    assert index.fields[1].lstrip("-") == "updated_at"
    assert (
        index.name == EXPECTED_SYNC_INDEXES[label]
    ), f"{label}: номи индекс тағйир ёфт — мигратсияи мувофиқ ҳам лозим аст."
    assert len(index.name) <= MAX_INDEX_NAME_LENGTH


# =============================================================================
# 2. Ресурси НАВи берунӣ бе индекс намемонад
# =============================================================================
def test_every_ext_resource_is_registered_here() -> None:
    """Ҳар ``ExtApiViewSet`` бояд дар ``EXPECTED_SYNC_INDEXES`` бошад.

    Ин ягона санҷишест, ки моделҳои ФАРДОро мегирад: ресурси нави берунӣ бе
    сатри нав дар ин файл (ва бе индекси мувофиқ) роҳ намеёбад.
    """
    discovered = set(_ext_models())
    missing = sorted(discovered - set(EXPECTED_SYNC_INDEXES))
    assert not missing, (
        f"Ресурси нави ``/api/ext/v1/`` бе индекси синхронизатсия: {missing}. "
        "Ба модел ``models.Index(fields=['company', 'updated_at'], name=…)`` "
        "илова кунед, мигратсия созед ва ин ҷо ба қайд гиред."
    )


def test_no_ext_model_is_missing_the_index() -> None:
    """Такрори санҷиши №1, вале барои ҳар модели КАШФШУДА — бе рӯйхати ошкор."""
    without = sorted(label for label, m in _ext_models().items() if _sync_index(m) is None)
    assert not without, f"Бе индекси ``(company, updated_at)``: {without}"


def test_sync_index_names_are_unique() -> None:
    """Номи индекс дар PostgreSQL дар доираи схема ЯГОНА аст."""
    names = list(EXPECTED_SYNC_INDEXES.values())
    assert len(names) == len(set(names))


# =============================================================================
# 3. Модел ва мигратсия ҳамоҳанганд
# =============================================================================
@pytest.mark.django_db
def test_no_missing_migrations() -> None:
    """``makemigrations --check --dry-run`` → «No changes detected».

    Индекси дар ``Meta`` илова шуда, вале бе мигратсия, дар тест «мавҷуд»
    менамояд ва дар база НЕСТ аст — маҳз ҳамон регрессияи хомӯше, ки ин файл
    пеши онро мегирад.
    """
    out = io.StringIO()
    try:
        call_command("makemigrations", "--check", "--dry-run", stdout=out, stderr=out)
    except SystemExit:  # pragma: no cover - танҳо ҳангоми регрессия
        pytest.fail(f"Мигратсияи нанавишта ҳаст:\n{out.getvalue()}")
