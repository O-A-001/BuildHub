"""Phase 13 W1-B — васли индекси ҳуҷҷат ба сервисҳои ВОҚЕИИ домен.

*** ЧӢ ИН ҶО СУБУТ МЕШАВАД ***

W0-A реестр, ҷадвали индекс ва се амали ``services_index``-ро дод, вале ҳеҷ
сигнал васл нашуда буд: индекс танҳо аз task-и шабона пур мешуд ва то як
шабонарӯз кӯҳна мемонд. W1-B ҳамон холигиро мебандад. Ин файл маҳз пӯшидани
онро месанҷад ва на «як навъи намунавӣ», балки ҲАМАИ 25 навъи реестрро:

1. **пӯшиши ошкор** — тести параметрӣ рӯи ``sorted(DOCUMENT_KINDS)``: сохтани
   объекти ВОҚЕИИ домен сатри индекс месозад, навсозӣ онро нав мекунад,
   soft-delete онро мебарорад, ``restore`` бармегардонад ва ҳазфи ҷисмонӣ боз
   мебарорад. Навъе, ки васл нашуд, ФАВРАН сурх медиҳад — на пас аз шикояти
   корбар;
2. **``NOT_INDEXED_YET``** — рӯйхати ОШКОРи навъҳои ҳанӯз васлнашуда бо сабаб
   (намунаи ``NOT_YET_WIRED``-и Phase 12). Ҳоло ХОЛӢ аст ва тест талаб мекунад,
   ки он бо реестр мувофиқ бошад: касе наметавонад навъеро хомӯшона «муваққатан»
   аз пӯшиш барорад;
3. **дурустии маълумот** — ``is_confidential`` аз майдони ВОҚЕИИ модел
   (дар портал ``visibility == "internal"``), ``title`` аз майдони эълоншудаи
   реестр, ``owner_label`` БЕ PII-и зиёдатӣ;
4. **буҷети дархост** — қарори «синхронӣ дар ``on_commit``, на task-и Celery»
   танҳо он вақт дуруст аст, ки нархи он ду дархост бошад. Тест ҳаминро мебандад;
5. **бойгонӣ ва тозакунии дарозмуддат** — ``archived_at`` сатрро НАМЕБАРОРАД
   (бар хилофи ``deleted_at``), ва ``reindex_kind`` сатрҳои ятимро мебарорад.

*** ЧАРО ``django_capture_on_commit_callbacks`` ДАР ҲАР ҶО ***

Васл дар ``transaction.on_commit`` кор мекунад, вале ``pytest.mark.django_db``
транзаксияи тестро ҲЕҶ ГОҲ тасдиқ намекунад — яъне бе ин fixture ҳар callback
хомӯш мемонд ва тест «сабз»-и бардурӯғ медод. Ҳамон қарори
``tests/test_construction_realtime.py``.
"""

from __future__ import annotations

import datetime as dt
import uuid
from collections.abc import Callable
from decimal import Decimal
from typing import Any

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.documents import services_index, signals
from apps.documents.models_index import DocumentIndexEntry
from apps.documents.registry import DOCUMENT_KINDS

pytestmark = pytest.mark.django_db


# =============================================================================
# Қарзи ОШКОР — навъҳое, ки ҳанӯз васл нашудаанд
# =============================================================================
#: ``коди навъ -> САБАБ``. Ҳоло ХОЛӢ: ҳамаи 25 навъи реестр васл шудаанд.
#:
#: 【ЧАРО РӮЙХАТ ҲАСТ, АГАР ХОЛӢ БОШАД】Ҳамон дарси ``NOT_YET_WIRED``-и
#: Phase 12: агар рӯйхат набошад, навъи васлнашуда роҳи «оромона»-и берун
#: мондан меёбад (тестро ``skip`` мекунанд ва сабаб дар ҳеҷ ҷо намемонад).
#: Бо рӯйхати ошкор ҳар истисно САБАБ ва СОҲИБ дорад, ва
#: ``test_not_indexed_yet_is_honest`` намегузорад, ки он кӯҳна шавад.
NOT_INDEXED_YET: dict[str, str] = {}

#: ``коди навъ -> САБАБ``: навъ ПУРРА васл шудааст, вале марҳилаи «ҳазфи
#: ҶИСМОНӢ»-и тест барои он давонда намешавад.
#:
#: 【ҲОЛО ХОЛӢ — ва сабаби он таърихи муфид дорад】
#:
#: Ин ҷадвал як банд дошт: ``construction_document``. ``ConstructionDocument.delete()``
#: ҳатто БЕ ҳеҷ сигнали ``documents`` бо ``RecursionError`` меафтод — доми
#: аллакай МАВҶУДи домен, на оқибати васли индекс.
#:
#: Ташхиси аввалин НОПУРРА буд: он танҳо ``ConstructionDocumentRevision.from_db``-ро
#: айбдор мекард. Дар асл ҳалқа байни ДУ override-и ҳамсоя мегашт —
#: ``from_db``-и ревизия ``is_immutable``-ро мехонад, ``TenantOwnedModel.from_db``
#: бошад ``company_id``-ро; collector-и ҳазфи Django зерсатрҳоро бо ``.only(...)``
#: бор мекунад, пас ҳар кадоме майдони ДИГАРЕРО deferred мебинад ва
#: ``refresh_from_db``-и якдигарро беохир мезананд.
#:
#: Ислоҳ дар мавҷи W2-A шуд ва танҳо ба ЯК тарафи ҷуфт даст расонд (ревизия
#: майдонро танҳо вақте мехонад, ки он deferred набошад). ``TenantOwnedModel``
#: қасдан даст нахӯрд: бе ҷуфти худ он безарар аст ва тағйираш ҳамаи доменҳоро
#: ба хатар мемонд.
#:
#: Ҷадвал ҳамчун сохтор боқӣ мемонад — вагарна навъи ояндае, ки ҳазфи ҷисмонии
#: онро санҷидан мумкин нест, хомӯшона аз марҳилаи 5 берун мемонд.
HARD_DELETE_UNSUPPORTED: dict[str, str] = {}


# =============================================================================
# Ёридиҳандаҳо — ҷаҳони фикстура
# =============================================================================
_SEQ = {"n": 0}


def _tag(prefix: str) -> str:
    """Қимати ЯГОНА барои майдонҳои unique (рақами ҳуҷҷат, код, slug)."""
    _SEQ["n"] += 1
    return f"{prefix}-{_SEQ['n']:05d}-{uuid.uuid4().hex[:6]}"


class World:
    """Графи вобастагиҳои домен, ки БО ТАЛАБОТ сохта мешавад.

    Ҳар навъи ҳуҷҷат занҷири FK-и худро дорад (лоиҳа → бино → объект →
    муштарӣ → …). Сохтани ҳамаи онҳо барои ҳар як тест 25 бор гаронтарин
    қисми ин файл мешуд, бинобар ин ҳар гиреҳ як маротиба ва танҳо ҳангоми
    ниёз сохта мешавад.
    """

    def __init__(self, company: Any, owner: Any) -> None:
        self.company = company
        self.owner = owner
        self._cache: dict[str, Any] = {}

    def _once(self, key: str, factory: Callable[[], Any]) -> Any:
        if key not in self._cache:
            self._cache[key] = factory()
        return self._cache[key]

    # --- файл: ҲАМЕША нав (``object_key`` дар тамоми база unique аст) --------
    def file(self, name: str = "doc.pdf") -> Any:
        from apps.files.models import FileObject

        return FileObject.objects.create(
            company=self.company,
            uploaded_by=self.owner,
            original_filename=name,
            object_key=f"companies/{self.company.pk}/documents/{uuid.uuid4()}",
            bucket="test",
            content_type="application/pdf",
            size=1024,
            checksum="a" * 32,
            status=FileObject.Status.READY,
        )

    # --- инвентар -----------------------------------------------------------
    @property
    def project(self) -> Any:
        from apps.projects.models import Project

        return self._once(
            "project",
            lambda: Project.objects.create(
                company=self.company, name="Лоиҳаи озмоишӣ", code=_tag("PRJ")
            ),
        )

    @property
    def building(self) -> Any:
        from apps.properties.models import Building

        return self._once(
            "building",
            lambda: Building.objects.create(
                company=self.company, project=self.project, name="Бинои A", code=_tag("BLD")
            ),
        )

    @property
    def floor(self) -> Any:
        from apps.properties.models import Floor

        return self._once(
            "floor",
            lambda: Floor.objects.create(company=self.company, building=self.building, number=3),
        )

    @property
    def unit(self) -> Any:
        from apps.properties.models import Unit

        return self._once(
            "unit",
            lambda: Unit.objects.create(
                company=self.company,
                project=self.project,
                building=self.building,
                floor=self.floor,
                number=_tag("U"),
            ),
        )

    @property
    def project_profile(self) -> Any:
        from apps.projects.models import ProjectPublicProfile

        return self._once(
            "project_profile",
            lambda: ProjectPublicProfile.objects.create(
                company=self.company, project=self.project, public_slug=_tag("p").lower()
            ),
        )

    @property
    def building_profile(self) -> Any:
        from apps.properties.models import BuildingPublicProfile

        return self._once(
            "building_profile",
            lambda: BuildingPublicProfile.objects.create(
                company=self.company, building=self.building, public_slug=_tag("b").lower()
            ),
        )

    # --- сохтмон ------------------------------------------------------------
    @property
    def location(self) -> Any:
        from apps.construction.models import ConstructionLocation

        return self._once(
            "location",
            lambda: ConstructionLocation.objects.create(
                company=self.company,
                project=self.project,
                kind=ConstructionLocation.Kind.PROJECT,
                label="Тамоми объект",
            ),
        )

    @property
    def wbs_node(self) -> Any:
        from apps.construction.models import WorkBreakdownNode

        return self._once(
            "wbs",
            lambda: WorkBreakdownNode.objects.create(
                company=self.company, project=self.project, code=_tag("W"), name="Гиреҳ"
            ),
        )

    # --- муштарӣ ------------------------------------------------------------
    @property
    def contact(self) -> Any:
        from apps.crm.models import CRMContact

        return self._once(
            "contact",
            lambda: CRMContact.objects.create(
                company=self.company, display_name="Муштарии озмоишӣ", first_name="Ном"
            ),
        )

    @property
    def customer(self) -> Any:
        from apps.portal.models_customer import CustomerProfile

        return self._once(
            "customer",
            lambda: CustomerProfile.objects.create(
                company=self.company, contact=self.contact, customer_number=_tag("CUS")
            ),
        )

    @property
    def customer_property(self) -> Any:
        from apps.portal.models_property import CustomerProperty

        return self._once(
            "customer_property",
            lambda: CustomerProperty.objects.create(
                company=self.company,
                customer=self.customer,
                unit=self.unit,
                project=self.project,
            ),
        )

    # --- таъминот, молия, таҷҳизот, кадрҳо ----------------------------------
    @property
    def supplier(self) -> Any:
        from apps.procurement.models_suppliers import Supplier

        return self._once(
            "supplier",
            lambda: Supplier.objects.create(
                company=self.company, legal_name="Таъминотчӣ ҶДММ", supplier_code=_tag("SUP")
            ),
        )

    @property
    def equipment(self) -> Any:
        from apps.equipment.models_equipment import Equipment

        return self._once(
            "equipment",
            lambda: Equipment.objects.create(
                company=self.company, code=_tag("EQ"), name="Экскаватор"
            ),
        )

    @property
    def equipment_downtime(self) -> Any:
        from apps.equipment.models_equipment import EquipmentDowntime

        return self._once(
            "equipment_downtime",
            lambda: EquipmentDowntime.objects.create(
                company=self.company,
                equipment=self.equipment,
                started_at=timezone.now(),
                reason="Насос аз кор монд",
            ),
        )

    @property
    def warehouse(self) -> Any:
        from apps.warehouse.models_stock import Warehouse

        return self._once(
            "warehouse",
            lambda: Warehouse.objects.create(
                company=self.company, code=_tag("WH"), name="Анбори марказӣ"
            ),
        )

    @property
    def goods_receipt(self) -> Any:
        from apps.warehouse.models_receiving import GoodsReceipt

        return self._once(
            "goods_receipt",
            lambda: GoodsReceipt.objects.create(
                company=self.company, number=_tag("GRN"), warehouse=self.warehouse
            ),
        )

    @property
    def worker(self) -> Any:
        from apps.workforce.models_worker import WorkerProfile

        return self._once(
            "worker",
            lambda: WorkerProfile.objects.create(
                company=self.company,
                worker_number=_tag("WRK"),
                first_name="Фаррух",
                last_name="Раҳимов",
                date_of_birth=dt.date(1990, 5, 17),  # PII — набояд ба индекс равад
            ),
        )


# =============================================================================
# Созандаи объекти ВОҚЕИИ домен барои ҲАР навъи реестр
# =============================================================================
# Ҳар созанда объекти домен бармегардонад. Сервиси домен ҚАСДАН даъват
# намешавад: тест маҳз ВАСЛи қабати поёнро месанҷад, на роҳи API. Агар тест
# аз сервис мегузашт, шикастани васл метавонист бо кори сервис пӯшонида шавад.
def _construction_document(w: World) -> Any:
    from apps.construction.models_document import (
        ConstructionDocument,
        ConstructionDocumentRevision,
    )

    document = ConstructionDocument.objects.create(
        company=w.company,
        project=w.project,
        document_number=_tag("DOC"),
        title="Нақшаи фундамент",
    )
    revision = ConstructionDocumentRevision.objects.create(
        company=w.company,
        document=document,
        revision_code=_tag("R"),
        file=w.file("plan.pdf"),
        checksum="b" * 32,
        file_size=2048,
        content_type="application/pdf",
    )
    document.current_revision = revision
    document.save(update_fields=["current_revision"])
    return document


def _daily_report_attachment(w: World) -> Any:
    from apps.construction.models_daily import DailyReportAttachment, DailySiteReport

    report = DailySiteReport.objects.create(
        company=w.company, project=w.project, report_date=timezone.localdate()
    )
    return DailyReportAttachment.objects.create(
        company=w.company, report=report, file=w.file("photo.jpg"), caption="Акси субҳ"
    )


def _construction_task_attachment(w: World) -> Any:
    from apps.construction.models_task import ConstructionTask, ConstructionTaskAttachment

    task = ConstructionTask.objects.create(company=w.company, project=w.project, title="Бетонрезӣ")
    return ConstructionTaskAttachment.objects.create(
        company=w.company, task=task, file=w.file("task.pdf"), caption="Замимаи вазифа"
    )


def _defect_evidence(w: World) -> Any:
    from apps.construction.models_defect import ConstructionDefect, DefectEvidence

    defect = ConstructionDefect.objects.create(
        company=w.company,
        project=w.project,
        location=w.location,
        short_code=_tag("D"),
        title="Тарқиши девор",
    )
    return DefectEvidence.objects.create(
        company=w.company,
        defect=defect,
        kind=DefectEvidence.Kind.BEFORE,
        file=w.file("defect.jpg"),
        caption="То таъмир",
    )


def _inspection_evidence(w: World) -> Any:
    from apps.construction.models_inspection import Inspection, InspectionEvidence, InspectionType

    inspection = Inspection.objects.create(
        company=w.company,
        project=w.project,
        title="Санҷиши бетон",
        inspection_type=InspectionType.CONCRETE,
    )
    return InspectionEvidence.objects.create(
        company=w.company,
        inspection=inspection,
        file=w.file("inspection.jpg"),
        caption="Далели санҷиш",
    )


def _quality_certificate(w: World) -> Any:
    from apps.construction.models_inspection import QualityCertificate

    return QualityCertificate.objects.create(
        company=w.company,
        project=w.project,
        number=_tag("CERT"),
        issuer="Лабораторияи марказӣ",
        issue_date=timezone.localdate() - dt.timedelta(days=30),
        file=w.file("cert.pdf"),
    )


def _progress_evidence(w: World) -> Any:
    from apps.construction.models_progress import ProgressEvidence, ProgressUpdate

    update = ProgressUpdate.objects.create(
        company=w.company,
        project=w.project,
        wbs_node=w.wbs_node,
        reported_at=timezone.now(),
        percent=Decimal("50.00"),
    )
    return ProgressEvidence.objects.create(
        company=w.company,
        project=w.project,
        progress_update=update,
        file=w.file("progress.jpg"),
        caption="Акси пешрафт",
    )


def _project_document(w: World) -> Any:
    from apps.properties.attachment_models import ProjectDocument

    return ProjectDocument.objects.create(
        company=w.company, project=w.project, file=w.file("tender.pdf"), title="Ҳуҷҷати тендер"
    )


def _building_document(w: World) -> Any:
    from apps.properties.attachment_models import BuildingDocument

    return BuildingDocument.objects.create(
        company=w.company,
        building=w.building,
        file=w.file("passport.pdf"),
        title="Паспорти техникӣ",
    )


def _unit_document(w: World) -> Any:
    from apps.properties.models import UnitDocument

    return UnitDocument.objects.create(
        company=w.company, unit=w.unit, file=w.file("contract.pdf"), title="Шартномаи объект"
    )


def _project_public_document(w: World) -> Any:
    from apps.projects.models import ProjectPublicDocument

    return ProjectPublicDocument.objects.create(
        company=w.company,
        profile=w.project_profile,
        file=w.file("brochure.pdf"),
        title_tg="Брошюраи лоиҳа",
    )


def _building_public_document(w: World) -> Any:
    from apps.properties.models import BuildingPublicDocument

    return BuildingPublicDocument.objects.create(
        company=w.company,
        profile=w.building_profile,
        file=w.file("brochure.pdf"),
        title_tg="Брошюраи бино",
    )


def _customer_contract_document(w: World) -> Any:
    from apps.portal.models_contract import CustomerContractDocument, DocumentVisibility

    return CustomerContractDocument.objects.create(
        company=w.company,
        customer=w.customer,
        file=w.file("agreement.pdf"),
        title="Шартномаи хариду фурӯш",
        visibility=DocumentVisibility.CUSTOMER_VISIBLE,
    )


def _handover_document(w: World) -> Any:
    from apps.portal.models_contract import DocumentVisibility
    from apps.portal.models_handover import HandoverDocument, PropertyHandover

    handover = PropertyHandover.objects.create(
        company=w.company,
        customer=w.customer,
        property=w.customer_property,
        handover_number=_tag("HND"),
    )
    return HandoverDocument.objects.create(
        company=w.company,
        handover=handover,
        file=w.file("act.pdf"),
        title="Санади супоридан",
        visibility=DocumentVisibility.CUSTOMER_VISIBLE,
    )


def _payment_proof(w: World) -> Any:
    from apps.portal.models_payment import PaymentProof

    return PaymentProof.objects.create(
        company=w.company,
        customer=w.customer,
        file=w.file("receipt.jpg"),
        amount_claimed=Decimal("1500.00"),
        paid_at_claimed=timezone.localdate(),
        review_note="Санҷида шуд",
    )


def _customer_request_attachment(w: World) -> Any:
    from apps.portal.models_request import (
        CustomerRequest,
        CustomerRequestAttachment,
        CustomerRequestMessage,
        RequestAuthorKind,
    )

    request = CustomerRequest.objects.create(
        company=w.company,
        customer=w.customer,
        request_number=_tag("REQ"),
        subject="Саволи муштарӣ",
    )
    message = CustomerRequestMessage.objects.create(
        company=w.company,
        request=request,
        author_kind=RequestAuthorKind.STAFF,
        author=w.owner,
        body="Матни муроҷиат",
    )
    return CustomerRequestAttachment.objects.create(
        company=w.company, message=message, file=w.file("scan.pdf"), caption="Замима"
    )


def _warranty_request_evidence(w: World) -> Any:
    from apps.portal.models_warranty import WarrantyRequest, WarrantyRequestEvidence

    request = WarrantyRequest.objects.create(
        company=w.company,
        customer=w.customer,
        property=w.customer_property,
        request_number=_tag("WRQ"),
    )
    return WarrantyRequestEvidence.objects.create(
        company=w.company, request=request, file=w.file("defect.jpg"), caption="Акси нуқс"
    )


def _supplier_document(w: World) -> Any:
    from apps.procurement.models_suppliers import SupplierDocument

    return SupplierDocument.objects.create(
        company=w.company,
        supplier=w.supplier,
        file=w.file("registration.pdf"),
        title="Шаҳодатномаи бақайдгирӣ",
    )


def _supplier_contract(w: World) -> Any:
    from apps.procurement.models_suppliers import SupplierContract

    return SupplierContract.objects.create(
        company=w.company,
        supplier=w.supplier,
        contract_number=_tag("SCT"),
        start_date=dt.date(2026, 1, 1),
        file=w.file("supply.pdf"),
    )


def _invoice_attachment(w: World) -> Any:
    from apps.finance.models_invoice import InvoiceAttachment, VendorInvoice

    invoice = VendorInvoice.objects.create(
        company=w.company,
        project=w.project,
        counterparty_name="Металл Сервис ҶДММ",
        number=_tag("INV"),
        invoice_number=_tag("S"),
        invoice_date=dt.date(2026, 3, 1),
    )
    return InvoiceAttachment.objects.create(
        company=w.company, invoice=invoice, file=w.file("invoice.pdf"), title="Скани ҳисобнома"
    )


def _project_contract(w: World) -> Any:
    from apps.finance.models_contract import ProjectContract

    return ProjectContract.objects.create(
        company=w.company,
        project=w.project,
        counterparty_name="Пудратчии ҶДММ",
        contract_number=_tag("C"),
        number=_tag("CTR"),
        title="Корҳои бетонӣ",
        start_date=dt.date(2026, 3, 1),
        original_value=Decimal("100000.00"),
        file=w.file("works.pdf"),
    )


def _equipment_document(w: World) -> Any:
    from apps.equipment.models_equipment import EquipmentDocument

    return EquipmentDocument.objects.create(
        company=w.company,
        equipment=w.equipment,
        kind=EquipmentDocument.Kind.REGISTRATION,
        file=w.file("equipment.pdf"),
        title="Шаҳодатномаи техника",
    )


def _equipment_downtime_attachment(w: World) -> Any:
    from apps.equipment.models_equipment import EquipmentDowntimeAttachment

    return EquipmentDowntimeAttachment.objects.create(
        company=w.company,
        downtime=w.equipment_downtime,
        file=w.file("breakdown.jpg"),
        caption="Акси шикасти насос",
    )


def _goods_receipt_attachment(w: World) -> Any:
    from apps.warehouse.models_receiving import GoodsReceiptAttachment

    return GoodsReceiptAttachment.objects.create(
        company=w.company,
        receipt=w.goods_receipt,
        file=w.file("grn.jpg"),
        caption="Акси қабули мол",
    )


def _worker_document(w: World) -> Any:
    from apps.workforce.models_safety import WorkerDocument, WorkerDocumentType

    doc_type = WorkerDocumentType.objects.create(
        company=w.company, code=_tag("PASS"), name="Шиноснома"
    )
    return WorkerDocument.objects.create(
        company=w.company,
        worker=w.worker,
        document_type=doc_type,
        issued_date=timezone.localdate() - dt.timedelta(days=365),
        document_number="TJ-PASS-12345678",  # PII — танҳо бо `view_sensitive`
        file=w.file("passport.pdf"),
    )


def _worker_certification(w: World) -> Any:
    from apps.workforce.models_qualification import CertificationType, WorkerCertification

    cert_type = CertificationType.objects.create(
        company=w.company, code=_tag("HEIGHT"), name="Кор дар баландӣ"
    )
    return WorkerCertification.objects.create(
        company=w.company,
        worker=w.worker,
        certification_type=cert_type,
        certificate_number="TJ-CERT-98765432",
        issued_date=timezone.localdate() - dt.timedelta(days=365),
        document=w.file("certificate.pdf"),
    )


def _crm_attachment(w: World) -> Any:
    from apps.crm.attachment_models import CRMAttachment

    # DB CHECK ``ck_crm_attachment_exactly_one_link`` МАҲЗ як пайвандро талаб
    # мекунад — маҳз барои ҳамин реестр ``owner_field`` надорад.
    return CRMAttachment.objects.create(
        company=w.company, file=w.file("id.pdf"), contact=w.contact, title="Нусхаи ҳуҷҷат"
    )


#: ``коди навъ -> созандаи объекти ВОҚЕИИ домен``.
KIND_BUILDERS: dict[str, Callable[[World], Any]] = {
    "construction_document": _construction_document,
    "daily_report_attachment": _daily_report_attachment,
    "construction_task_attachment": _construction_task_attachment,
    "defect_evidence": _defect_evidence,
    "inspection_evidence": _inspection_evidence,
    "quality_certificate": _quality_certificate,
    "progress_evidence": _progress_evidence,
    "project_document": _project_document,
    "building_document": _building_document,
    "unit_document": _unit_document,
    "project_public_document": _project_public_document,
    "building_public_document": _building_public_document,
    "customer_contract_document": _customer_contract_document,
    "handover_document": _handover_document,
    "payment_proof": _payment_proof,
    "customer_request_attachment": _customer_request_attachment,
    "warranty_request_evidence": _warranty_request_evidence,
    "supplier_document": _supplier_document,
    "supplier_contract": _supplier_contract,
    "invoice_attachment": _invoice_attachment,
    "project_contract": _project_contract,
    "equipment_document": _equipment_document,
    "equipment_downtime_attachment": _equipment_downtime_attachment,
    "goods_receipt_attachment": _goods_receipt_attachment,
    "worker_document": _worker_document,
    "worker_certification": _worker_certification,
    "crm_attachment": _crm_attachment,
}


@pytest.fixture
def world(make_company):
    company, owner, _membership = make_company("Acme", slug=f"acme-wire-{uuid.uuid4().hex[:8]}")
    return World(company, owner)


def _entries(world: World, kind_code: str, object_id: Any):
    return DocumentIndexEntry.all_objects.filter(
        company=world.company, kind=kind_code, object_id=object_id
    )


# =============================================================================
# 1. Пӯшиш — ҲАР 25 навъ
# =============================================================================
def test_builders_cover_every_registered_kind():
    """Реестр ва ин файл ҳеҷ гоҳ аз ҳам ҷудо намешаванд.

    Бе ин тест навъи НАВи реестр созанда намегирифт ва тести параметрӣ ӯро
    хомӯшона намедид — яъне пӯшиш «сабз» мемонд, дар ҳоле ки навъ васл нест.
    """
    missing = sorted(set(DOCUMENT_KINDS) - set(KIND_BUILDERS) - set(NOT_INDEXED_YET))
    assert missing == [], (
        "Ин навъҳо созандаи фикстура надоранд ва дар NOT_INDEXED_YET низ нестанд: "
        + ", ".join(missing)
    )
    stale = sorted(set(KIND_BUILDERS) - set(DOCUMENT_KINDS))
    assert stale == [], f"созандаи навъи дигар вуҷуднадошта: {stale}"


def test_not_indexed_yet_is_honest():
    """Рӯйхати қарз бояд ба реестр рост ояд ва ҳар банд САБАБ дошта бошад."""
    unknown = sorted(set(NOT_INDEXED_YET) - set(DOCUMENT_KINDS))
    assert unknown == [], f"NOT_INDEXED_YET навъи ношиносро номбар мекунад: {unknown}"
    for code, reason in NOT_INDEXED_YET.items():
        assert len(reason.strip()) >= 20, f"сабаби «{code}» хеле кӯтоҳ аст"
    overlap = sorted(set(NOT_INDEXED_YET) & set(KIND_BUILDERS))
    assert overlap == [], f"навъ ҳам созанда дорад, ҳам «васл нашуда» эълон шудааст: {overlap}"


def test_hard_delete_exceptions_are_honest():
    """Истиснои ҳазфи ҷисмонӣ бояд ба навъи ВОҚЕӢ ишора кунад ва сабаб дошта бошад."""
    unknown = sorted(set(HARD_DELETE_UNSUPPORTED) - set(DOCUMENT_KINDS))
    assert unknown == [], f"HARD_DELETE_UNSUPPORTED навъи ношинос дорад: {unknown}"
    for code, reason in HARD_DELETE_UNSUPPORTED.items():
        assert len(reason.strip()) >= 40, f"сабаби «{code}» хеле кӯтоҳ аст"


def test_every_registered_model_has_signal_receivers():
    """Ҳалқаи васл аз реестр меравад — ҳеҷ модел бе қабулкунанда намемонад."""
    from django.db.models.signals import post_delete, post_save

    for code, kind in DOCUMENT_KINDS.items():
        model = services_index.load_model(kind)
        assert signals.kinds_for_model(model) != (), f"«{code}» дар ҷадвали васл нест"
        assert post_save.has_listeners(model), f"«{code}» қабулкунандаи post_save надорад"
        assert post_delete.has_listeners(model), f"«{code}» қабулкунандаи post_delete надорад"


@pytest.mark.parametrize("kind_code", sorted(DOCUMENT_KINDS))
def test_kind_is_wired_end_to_end(kind_code, world, django_capture_on_commit_callbacks):
    """Сохтан → навсозӣ → soft-delete → барқарорсозӣ → ҳазфи ҷисмонӣ.

    Ин ЯГОНА тестест, ки бо шикастани васли ҳар навъ сурх мешавад. Ҳамаи панҷ
    марҳила дар як тест мемонанд, зеро онҳо як ҲОЛАТи объектро пай мекунанд ва
    ҷудо кардани онҳо сохтани фикстураи гаронро панҷ баробар мекард.
    """
    if kind_code in NOT_INDEXED_YET:
        pytest.skip(f"қарзи ошкор: {NOT_INDEXED_YET[kind_code]}")

    kind = DOCUMENT_KINDS[kind_code]

    # --- 1. Сохтан ----------------------------------------------------------
    with django_capture_on_commit_callbacks(execute=True):
        obj = KIND_BUILDERS[kind_code](world)

    entry = _entries(world, kind_code, obj.pk).get()
    assert entry.module == kind.module
    assert entry.company_id == world.company.pk
    assert entry.is_confidential == kind.is_confidential(obj)
    # ``title`` маҳз аз майдони ЭЪЛОНШУДАи реестр меояд (модел метавонад
    # ``title`` умуман надошта бошад — ``issuer``/``contract_number``/…).
    expected_title = str(getattr(obj, kind.title_field, "") or "")[:500]
    assert entry.title == expected_title.strip()

    # --- 2. Навсозӣ ---------------------------------------------------------
    fresh_title = f"Навсозӣ {uuid.uuid4().hex[:8]}"
    setattr(obj, kind.title_field, fresh_title)
    with django_capture_on_commit_callbacks(execute=True):
        obj.save(update_fields=[kind.title_field, "updated_at"])

    assert _entries(world, kind_code, obj.pk).get().title == fresh_title

    # --- 3. Soft-delete: сатр БАРОВАРДА мешавад -----------------------------
    with django_capture_on_commit_callbacks(execute=True):
        obj.soft_delete(by=world.owner)

    assert not _entries(world, kind_code, obj.pk).exists()

    # --- 4. Барқарорсозӣ: сатр БАРМЕГАРДАД ----------------------------------
    with django_capture_on_commit_callbacks(execute=True):
        obj.restore()

    assert _entries(world, kind_code, obj.pk).count() == 1

    # --- 5. Ҳазфи ҷисмонӣ ---------------------------------------------------
    if kind_code in HARD_DELETE_UNSUPPORTED:
        return
    object_id = obj.pk
    with django_capture_on_commit_callbacks(execute=True):
        obj.delete()

    assert not _entries(world, kind_code, object_id).exists()


# =============================================================================
# 2. Дурустии маълумоти индекс
# =============================================================================
def test_portal_visibility_internal_is_the_real_confidential_flag(
    world, django_capture_on_commit_callbacks
):
    """Дар портал махфият = ``visibility == "internal"``, на майдони ихтироъшуда.

    Ниг. шарҳи реестр: барои КОРМАНД маҳз ҳуҷҷати ДОХИЛӢ ҳассос аст, на он ки
    ба муштарӣ дода шудааст.
    """
    from apps.portal.models_contract import CustomerContractDocument, DocumentVisibility

    with django_capture_on_commit_callbacks(execute=True):
        shared = CustomerContractDocument.objects.create(
            company=world.company,
            customer=world.customer,
            file=world.file("shared.pdf"),
            title="Ба муштарӣ дода шуд",
            visibility=DocumentVisibility.CUSTOMER_VISIBLE,
        )
        internal = CustomerContractDocument.objects.create(
            company=world.company,
            customer=world.customer,
            file=world.file("internal.pdf"),
            title="Танҳо дохилӣ",
            visibility=DocumentVisibility.INTERNAL,
        )

    assert _entries(world, "customer_contract_document", shared.pk).get().is_confidential is False
    assert _entries(world, "customer_contract_document", internal.pk).get().is_confidential is True

    # Тағйири ҳамон майдон бояд ба индекс расад — вагарна ҳуҷҷати дохилӣ пас аз
    # «кушодан» ҳамоно махфӣ мемонд ва баръакс.
    internal.visibility = DocumentVisibility.CUSTOMER_VISIBLE
    with django_capture_on_commit_callbacks(execute=True):
        internal.save(update_fields=["visibility", "updated_at"])

    assert _entries(world, "customer_contract_document", internal.pk).get().is_confidential is False


def test_confidential_flag_is_read_from_the_real_model_field(
    world, django_capture_on_commit_callbacks
):
    """``is_confidential``-и модел, на қимати статикӣ."""
    from apps.properties.attachment_models import ProjectDocument

    with django_capture_on_commit_callbacks(execute=True):
        secret = ProjectDocument.objects.create(
            company=world.company,
            project=world.project,
            file=world.file("secret.pdf"),
            title="Махфӣ",
            is_confidential=True,
        )
        plain = ProjectDocument.objects.create(
            company=world.company,
            project=world.project,
            file=world.file("plain.pdf"),
            title="Оддӣ",
            is_confidential=False,
        )

    assert _entries(world, "project_document", secret.pk).get().is_confidential is True
    assert _entries(world, "project_document", plain.pk).get().is_confidential is False


#: Майдонҳое, ки қимати онҳо ҲЕҶ ГОҲ набояд ба ``owner_label`` афтад.
#: Ниг. ҳамон қоидаи ``apps/workforce/events.py``: PII ба матни ҳосилавӣ
#: намеравад, ҳатто агар сатр аллакай бо иҷозат муҳофизат шуда бошад — зеро
#: ``owner_label`` ба ҶУСТУҶӮ меафтад ва ҷустуҷӯ роҳи фош кардани мавҷудият аст.
FORBIDDEN_IN_OWNER_LABEL = ("document_number", "certificate_number", "date_of_birth")


def test_worker_owner_label_carries_the_name_but_never_the_pii(
    world, django_capture_on_commit_callbacks
):
    """Барои ҳуҷҷати корманд ном РАВО аст, рақами ҳуҷҷат ва санаи таваллуд НЕ."""
    with django_capture_on_commit_callbacks(execute=True):
        document = _worker_document(world)
        certification = _worker_certification(world)

    worker = world.worker
    for kind_code, obj in (
        ("worker_document", document),
        ("worker_certification", certification),
    ):
        entry = _entries(world, kind_code, obj.pk).get()
        # Ном — иҷозат аст: кормандони ДОХИЛӢ, ва бе ном сатр беназорат мешавад.
        assert worker.display_name in entry.owner_label
        for field in FORBIDDEN_IN_OWNER_LABEL:
            value = getattr(obj, field, None) or getattr(worker, field, None)
            if value in (None, ""):
                continue
            assert (
                str(value) not in entry.owner_label
            ), f"«{field}» ба owner_label-и «{kind_code}» афтод — ин PII аст"
        # Ҳарду навъ ПУРРА махфӣ мебошанд (``confidential_field`` надоранд).
        assert entry.is_confidential is True


def test_owner_label_is_exactly_the_owner_str(world, django_capture_on_commit_callbacks):
    """Индекс ҳеҷ матни ХУДРО намесозад — танҳо ``str(owner)``.

    Ин муҳофизати сохторӣ аст: то он даме ки ``owner_label`` маҳз ``__str__``-и
    модели соҳиб бошад, қоидаи «``__str__`` PII надорад» (ниг.
    ``apps/workforce/models_worker.py``) индексро низ мепӯшонад.
    """
    with django_capture_on_commit_callbacks(execute=True):
        document = _project_document(world)

    entry = _entries(world, "project_document", document.pk).get()
    assert entry.owner_label == str(world.project)[:255]
    assert entry.owner_id == world.project.pk


# =============================================================================
# 3. Бойгонӣ ва soft-delete — ду рафтори ГУНОГУН
# =============================================================================
def test_archived_document_stays_in_the_index(world, django_capture_on_commit_callbacks):
    """``archived_at`` бойгонии КОРӢ аст — ҳуҷҷат бояд ёфт шавад.

    Қарор аз ``services_index.source_queryset`` меояд: он ``model.objects``
    мехонад, ки бойгониро НАМЕПӮШОНАД. Агар сигнал сатрро мебаровард, reindex-и
    шабона онро ҳар шаб бармегардонд ва индекс «меларзид».
    """
    with django_capture_on_commit_callbacks(execute=True):
        document = _supplier_document(world)

    document.archived_at = timezone.now()
    with django_capture_on_commit_callbacks(execute=True):
        document.save(update_fields=["archived_at", "updated_at"])

    assert _entries(world, "supplier_document", document.pk).count() == 1
    # Ва reindex-и шабона ҳамон қарорро такрор мекунад — ҳеҷ фарқ.
    assert services_index.reindex_kind(world.company, "supplier_document") == 1
    assert _entries(world, "supplier_document", document.pk).count() == 1


def test_soft_deleted_document_leaves_the_index_and_stays_out_after_reindex(
    world, django_capture_on_commit_callbacks
):
    """Сигнал ва reindex-и шабона бояд ЯК қарор дошта бошанд."""
    with django_capture_on_commit_callbacks(execute=True):
        document = _supplier_document(world)

    with django_capture_on_commit_callbacks(execute=True):
        document.soft_delete(by=world.owner)

    assert not _entries(world, "supplier_document", document.pk).exists()
    assert services_index.reindex_kind(world.company, "supplier_document") == 0
    assert not _entries(world, "supplier_document", document.pk).exists()


def test_reindex_kind_prunes_orphan_rows(world):
    """Сатри ятим (объекти манбаъ нест) бояд бартараф шавад.

    Сатр МУСТАҚИМ сохта мешавад — маҳз он ҳолати воқеӣ, ки сигнал
    надидааст: ҳазфи оммавӣ, барқарорсозии база, мигратсияи маълумот.
    """
    orphan = DocumentIndexEntry.objects.create(
        company=world.company,
        kind="supplier_document",
        object_id=uuid.uuid4(),
        module="procurement",
        title="Сатри мурда",
    )

    assert services_index.reindex_kind(world.company, "supplier_document") == 0
    assert not DocumentIndexEntry.all_objects.filter(pk=orphan.pk).exists()


def test_reindex_kind_keeps_live_rows_and_stays_idempotent(
    world, django_capture_on_commit_callbacks
):
    """Тозакунӣ набояд сатри ЗИНДАро бо худ барад."""
    with django_capture_on_commit_callbacks(execute=True):
        document = _supplier_document(world)
    orphan = DocumentIndexEntry.objects.create(
        company=world.company,
        kind="supplier_document",
        object_id=uuid.uuid4(),
        module="procurement",
    )

    assert services_index.reindex_kind(world.company, "supplier_document") == 1
    assert services_index.reindex_kind(world.company, "supplier_document") == 1
    assert not DocumentIndexEntry.all_objects.filter(pk=orphan.pk).exists()
    assert _entries(world, "supplier_document", document.pk).count() == 1


# =============================================================================
# 4. Амали ОММАВӢ — ҷое, ки сигнал НАБИНАД
# =============================================================================
def test_bulk_created_public_documents_reach_the_index(world, django_capture_on_commit_callbacks):
    """``bulk_create`` ``post_save`` намезанад — даъвати ошкор кор мекунад."""
    from apps.projects.models import ProjectPublicDocument

    rows = [
        ProjectPublicDocument(
            company=world.company,
            profile=world.project_profile,
            file=world.file(f"bulk-{index}.pdf"),
            title_tg=f"Брошюра {index}",
        )
        for index in range(3)
    ]
    with django_capture_on_commit_callbacks(execute=True):
        ProjectPublicDocument.objects.bulk_create(rows)
        signals.schedule_reindex_many("project_public_document", rows)

    indexed = DocumentIndexEntry.all_objects.filter(
        company=world.company, kind="project_public_document"
    )
    assert indexed.count() == 3
    assert set(indexed.values_list("title", flat=True)) == {
        "Брошюра 0",
        "Брошюра 1",
        "Брошюра 2",
    }


def test_queryset_delete_removes_index_rows(world, django_capture_on_commit_callbacks):
    """``queryset.delete()`` ``post_delete``-ро мезанад (fast-delete хомӯш аст).

    Маҳз барои ҳамин ``public_services`` пас аз ``public_documents.all().delete()``
    ба даъвати ошкори ҳазф ниёз НАДОРАД.
    """
    from apps.projects.models import ProjectPublicDocument

    with django_capture_on_commit_callbacks(execute=True):
        _project_public_document(world)
        _project_public_document(world)

    assert (
        DocumentIndexEntry.all_objects.filter(
            company=world.company, kind="project_public_document"
        ).count()
        == 2
    )

    with django_capture_on_commit_callbacks(execute=True):
        ProjectPublicDocument.objects.filter(profile=world.project_profile).delete()

    assert not DocumentIndexEntry.all_objects.filter(
        company=world.company, kind="project_public_document"
    ).exists()


# =============================================================================
# 5. Буҷети дархост — асоси қарори «синхронӣ, на task»
# =============================================================================
#: Дар SQLite: ``SELECT`` мавҷудияти сатр + ``INSERT``. Дар PostgreSQL боз як
#: ``UPDATE``-и ``search_vector`` (``tsvector`` дар SQLite вуҷуд надорад).
_QUERY_BUDGET = 3 if services_index.supports_full_text_search() else 2


def _real_queries(captured: CaptureQueriesContext) -> int:
    """Дархостҳои ВОҚЕӢ — бе идоракунии транзаксия.

    ``SAVEPOINT``/``RELEASE`` ба ``connection.queries`` меафтанд, вале онҳо
    нархи МАНТИҚИИ индексатсия нестанд: онҳоро ҳам ``update_or_create``-и
    Django, ҳам худи транзаксияи тест месозанд. Бе ин филтр буҷет ба тафсилоти
    дохилии Django баста мешуд ва ҳар навсозии он тестро бемаврид мешикаст.
    """
    noise = ("SAVEPOINT", "RELEASE", "ROLLBACK", "BEGIN", "COMMIT")
    return sum(
        1 for query in captured.captured_queries if not query["sql"].upper().startswith(noise)
    )


def test_indexing_costs_at_most_two_extra_queries(
    world, settings, django_capture_on_commit_callbacks
):
    """Сохтани як ҳуҷҷат набояд зиёда аз ду дархости иловагӣ диҳад.

    Ин тест АСОСИ қарори меъморист (ниг. ``apps/documents/signals.py``): агар
    навиштани сатри индекс арзон бошад, иҷрои СИНХРОНӢ дар ``on_commit`` дуруст
    аст ва task-и Celery барои ҳар save танҳо тӯфони паём медод. Агар касе
    ``build_entry_fields``-ро гарон кунад (``JOIN``-и нав, дархости иловагӣ),
    ин тест сурх мешавад ва қарор аз нав баррасӣ мегардад.

    Пояи муқоиса бо ``DOCUMENTS_INDEX_SIGNALS_ENABLED=False`` гирифта мешавад —
    яъне тест НАРХИ ХОЛИСи васлро чен мекунад, на нархи сохтани ҳуҷҷатро.
    """
    from apps.properties.attachment_models import ProjectDocument

    project = world.project
    without_file = world.file("baseline.pdf")
    with_file = world.file("wired.pdf")

    settings.DOCUMENTS_INDEX_SIGNALS_ENABLED = False
    with (
        CaptureQueriesContext(connection) as baseline,
        django_capture_on_commit_callbacks(execute=True),
    ):
        ProjectDocument.objects.create(
            company=world.company, project=project, file=without_file, title="Поя"
        )

    settings.DOCUMENTS_INDEX_SIGNALS_ENABLED = True
    with (
        CaptureQueriesContext(connection) as wired,
        django_capture_on_commit_callbacks(execute=True),
    ):
        ProjectDocument.objects.create(
            company=world.company, project=project, file=with_file, title="Бо васл"
        )

    extra = _real_queries(wired) - _real_queries(baseline)
    assert 0 < extra <= _QUERY_BUDGET, (
        f"васли индекс {extra} дархости иловагӣ дод, буҷет {_QUERY_BUDGET}. "
        "Агар ин қасдан бошад — қарори «синхронӣ, на task»-ро аз нав баррасӣ кунед."
    )


def test_the_kill_switch_really_stops_the_wiring(world, settings):
    """Бе калид воридоти оммавии маълумот роҳи хомӯшкунӣ надошт."""
    settings.DOCUMENTS_INDEX_SIGNALS_ENABLED = False
    assert signals.signals_enabled() is False

    document = _project_document(world)

    assert not _entries(world, "project_document", document.pk).exists()


# =============================================================================
# 6. Нокомии индексатсия набояд амали доменро шиканад
# =============================================================================
def test_index_failure_never_breaks_the_domain_write(
    world, monkeypatch, django_capture_on_commit_callbacks
):
    """Хатои сатри индекс фурӯ бурда мешавад — ҳуҷҷат ҳамоно сабт мешавад.

    Индекс ҷадвали ҲОСИЛАВӢ аст: task-и шабона онро барқарор мекунад. Агар
    хато боло мебаромад, як майдони номивазшуда тамоми боркунии файлро дар
    тамоми лоиҳа мекушт.
    """
    from apps.properties.attachment_models import ProjectDocument

    def _boom(*_args: Any, **_kwargs: Any) -> None:
        raise RuntimeError("индекс шикаст")

    monkeypatch.setattr(signals, "reindex_document", _boom)

    with django_capture_on_commit_callbacks(execute=True):
        document = ProjectDocument.objects.create(
            company=world.company,
            project=world.project,
            file=world.file("safe.pdf"),
            title="Ҳуҷҷат сабт мешавад",
        )

    assert ProjectDocument.objects.filter(pk=document.pk).exists()
    assert not _entries(world, "project_document", document.pk).exists()


def test_rollback_leaves_no_index_row(world):
    """Транзаксияи бекоршуда набояд ҳуҷҷати арвоҳ дар ҷустуҷӯ гузорад.

    Маҳз барои ҳамин васл дар ``on_commit`` аст, на дар худи ``post_save``.
    """
    from django.db import transaction

    from apps.properties.attachment_models import ProjectDocument

    project = world.project
    file_obj = world.file("ghost.pdf")

    class _Rollback(Exception):
        pass

    document_id = None
    with pytest.raises(_Rollback), transaction.atomic():
        document = ProjectDocument.objects.create(
            company=world.company, project=project, file=file_obj, title="Арвоҳ"
        )
        document_id = document.pk
        raise _Rollback

    assert not ProjectDocument.all_objects.filter(pk=document_id).exists()
    assert not _entries(world, "project_document", document_id).exists()
