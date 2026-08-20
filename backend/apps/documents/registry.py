"""Реестри ТАВСИФИИ ҳамаи навъҳои ҳуҷҷати лоиҳа (Phase 13 — ҳастаи модул).

*** ЧАРО PHASE 13 МОДЕЛИ НАВИ «ҲУҶҶАТ» НАМЕСОЗАД ***

Дар лоиҳа аллакай 20+ модели ҳуҷҷат/замима ҳаст ва ҳар яке ба домени худ
баста аст: ``ConstructionDocument`` занҷири ревизия ва transmittal дорад,
``CustomerContractDocument`` ба муштарӣ ва шартнома баста аст, ``WorkerDocument``
PII нигоҳ медорад ва мӯҳлат месанҷад. Сохтани модели «умумии ҳуҷҷат» маънои
кӯчонидани ҳамаи онҳо ва шикастани ҳар як сервиси кориро дошт — ва аз ҳама
хатарноктар, ду манбаи ҳақиқат месохт.

Бинобар ин Phase 13 қабати ФЕДЕРАТСИЯ аст:

* ``registry.py`` (ҳамин файл) — ТАВСИФ мекунад, кадом модел ҳуҷҷат аст, бо
  кадом иҷозат хонда мешавад ва майдонҳои он чӣ ном доранд;
* ``models_index.py`` — индекси денормализатсияшуда барои ҷустуҷӯи cross-domain;
* сарҳади ``/api/v1/documents/`` — рӯйхати ЯГОНА рӯи ҳамаи доменҳо.

Ҳеҷ сатри маълумот ин ҷо соҳиб намешавад: манбаи ҳақиқат ҳамеша модели домен
аст, индекс ҳамеша ҳосилавӣ (derived) аст ва ҳар вақт аз нав сохта мешавад.

*** ҚОИДАИ ЯГОНАИ АМНИЯТӢ ВА ЧАРО ОН ИН ҶО НАВИШТА ШУДААСТ ***

``document.register_view`` ТАНҲО дари ВУРУДи маркази ҳуҷҷатро мекушояд. Он ҳеҷ
сатрро намебинонад. Ҳар сатр аз рӯи ``DocumentKind.view_permission``-и ХУДИ
навъи худ филтр мешавад, ва сатри махфӣ илова бар он
``DocumentKind.confidential_permission``-ро талаб мекунад.

Яъне корбари дорои ``document.register_view``, вале бе ``unit_document.view``
ЯГОН сатри ``unit_document``-ро НАМЕБИНАД — на дар рӯйхат, на дар ҷустуҷӯ, на
дар шумориш. Агар ин қоида шиканад, маркази ҳуҷҷат ба «дари паси» тамоми RBAC-и
лоиҳа табдил меёбад: як иҷозати сатҳи ``low`` ба мазмуни шартномаҳо, ҳисобномаҳо
ва ҳуҷҷатҳои кадрӣ роҳ мекушояд. Тести
``tests/test_documents_registry.py::test_kind_permission_filters_rows`` маҳз
ҳаминро месанҷад.

*** ДОИРАИ ЛОИҲА: ``project_field`` ВА ``project_nullable`` ***

Маркази ҳуҷҷат рӯи ЯК ҷадвали индекс кор мекунад, бинобар ин доираи лоиҳа
наметавонад «дар viewset як сатр» бошад: ҳар навъ роҳи ХУДРО то лоиҳа дорад
(``project``, ``unit.building.project``, ``downtime.equipment.current_project``),
ва се навъ умуман роҳ надорад.

Аз ин рӯ ҳар навъ ДУ майдони нав эълон мекунад ва ``services_index`` шарти
филтрро аз ҳамин ҷо мегирад:

* ``project_field=None`` — навъ ба лоиҳа баста НЕСТ. Ҳуҷҷати таъминкунанда,
  ҳуҷҷати корманд ва замимаи CRM ба ҳеҷ лоиҳа тааллуқ надоранд ва бастани
  онҳо ба доира маънои пинҳон кардани ҳуҷҷате мебуд, ки ҲЕҶ ГОҲ ба ҳеҷ
  лоиҳа намерасад — яъне онҳо барои ҳама нопадид мешуданд.
* ``project_field="…"`` ва ``project_nullable=False`` — навъ ҳамеша лоиҳа
  дорад. Сатри индекси бе лоиҳа (масалан пас аз тағйири модел, ё сатри
  КӮҲНАИ то ин мавҷ индексшуда) ПИНҲОН мемонад. Ин ҚАСДАН «fail closed» аст:
  ҷавоби нодурусти «намебинад» аз ҷавоби нодурусти «ҳамаро мебинад» бехатартар
  аст, ва ``rebuild_document_index`` ҳамеша онро ислоҳ мекунад.
* ``project_field="…"`` ва ``project_nullable=True`` — пайванд ИХТИЁРист ва
  сатри бе лоиҳа воқеан умумиширкатист: ҳуҷҷати техникаи дар анбор истода,
  акти қабули анбори МАРКАЗӢ, шартномаи муштарии ҳанӯз ба объект набаста.
  Барои чунин навъ ``project_id IS NULL`` ба ҳама намоён мемонад — ҳамон
  қарори ``ProjectScopedViewSetMixin.project_scope_nullable``.

⚠️ Доира дар маркази ҳуҷҷат ба иҷозати навъ ИЛОВА мешавад, на ба ҷои он:
корбар бояд ҳам ``view_permission``-и навъро дошта бошад ва ҳам лоиҳа дар
доираи ӯ бошад.

*** ИНВАРИАНТҲОИ ВАҚТИ IMPORT (fail fast) ***

Ҳамон намунаи ``apps/integrations/event_catalog.py::_build``: реестр ҳангоми
import сохта ва санҷида мешавад, бинобар ин ҳар вайронӣ аппро ФАВРАН меафтонад,
на дар дархости корбари зинда. Чор санҷиш:

1. ``model_path`` бояд воқеан import шавад ва модели Django бошад;
2. ``view_permission``/``confidential_permission`` бояд дар
   ``apps/permissions/constants.py::ALL_CODES`` бошанд;
3. ``file_field``/``title_field``/``number_field``/``owner_field``/
   ``date_field``/``status_field``/``confidential_field`` бояд майдонҳои
   ВОҚЕИИ модел бошанд (роҳи нуқтадор бо ҳар қадам санҷида мешавад);
4. коди такрорӣ мумкин нест.

Бе ин чор санҷиш реестр хомӯшона кӯҳна мешуд: касе майдонеро дар домен номиваз
мекард ва маркази ҳуҷҷат сатрҳои холӣ нишон медод, бе ҳеҷ хато.

*** ЧАРО ``file_field`` РОҲИ НУҚТАДОРРО ҚАБУЛ МЕКУНАД ***

``ConstructionDocument`` — ягона навъе, ки худаш FK ба ``files.FileObject``
НАДОРАД: файл дар ``ConstructionDocumentRevision`` аст ва ҳуҷҷат ба
``current_revision`` ишора мекунад. Ин сохти ДУРУСТи домен аст (ревизия
тағйирнопазир аст, ҳуҷҷат не) ва Phase 13 онро иваз намекунад. Бинобар ин
``file_field`` роҳи ``"current_revision.file"``-ро қабул мекунад ва ҳар қадами
онро ҷудогона месанҷад.
"""

from __future__ import annotations

from dataclasses import dataclass
from importlib import import_module
from typing import Any, Final

__all__ = [
    "DOCUMENT_KINDS",
    "FILE_FK_EXCLUSIONS",
    "DocumentKind",
    "kinds_for_permissions",
    "require_kind",
    "resolve_path",
]


# =============================================================================
# Таърифи як навъ
# =============================================================================
@dataclass(frozen=True)
class DocumentKind:
    """Тавсифи ЯК навъи ҳуҷҷат. ``frozen`` — реестр дар runtime тағйир намеёбад.

    Ҳеҷ матни тайёр ин ҷо нест: ``label_key`` калиди тарҷума аст, ҳамон қарори
    ``FeatureDefinition`` ва ``EventDefinition``.
    """

    #: Коди устувори навъ — қарордоди оммавӣ бо frontend ва бо ``kind``-и индекс.
    code: str
    #: Роҳи пурраи модел, масалан ``"apps.properties.models.UnitDocument"``.
    model_path: str
    #: Калиди i18n барои номи навъ.
    label_key: str
    #: Модули домен — филтри ``?module=`` ва гурӯҳбандии UI.
    module: str
    #: Иҷозати ВОҚЕИИ хондани ҳамин навъ. МАНБАИ ҳақиқати дастрасӣ.
    view_permission: str
    #: Иҷозати иловагӣ барои сатрҳои МАХФӢ; ``None`` — навъ махфият надорад.
    confidential_permission: str | None
    #: Майдон (ё роҳи нуқтадор), ки ба ``files.FileObject`` мебарад.
    file_field: str
    #: Майдони матни намоишӣ.
    title_field: str
    #: Рақам/коди ҳуҷҷат, агар бошад.
    number_field: str | None
    #: FK ба объекти СОҲИБ (Unit, Supplier, Project…), агар яктаравӣ бошад.
    owner_field: str | None
    #: Санаи КОРИИ ҳуҷҷат; ``None`` — ``created_at`` истифода мешавад.
    date_field: str | None
    #: Майдони ҳолат, агар бошад.
    status_field: str | None
    #: Майдоне, ки махфиятро муайян мекунад. Мантиқ:
    #:   * ``confidential_permission is None`` → навъ ҳеҷ гоҳ махфӣ нест;
    #:   * майдон ҳаст → сатр аз рӯи қимати ҳамон майдон махфӣ мешавад;
    #:   * майдон ``None``, вале иҷозат ҳаст → ТАМОМИ навъ махфӣ аст.
    confidential_field: str | None
    #: Қиматҳои «махфӣ» барои майдони матнӣ. Холӣ → мантиқи булӣ (truthiness).
    confidential_values: tuple[str, ...]
    #: Роҳи frontend. Ҳамон қарордоди ``executive.services_inbox``:
    #: ЯК ҷадвал, на сатрҳои пароканда дар се сервис.
    #:
    #: *** ШАБЛОН БОЯД БА ROUTE-И ВОҚЕИИ NEXT.JS РАСАД ***
    #: Ин ҷадвал ба frontend ТАВСИЯ нест — маҳз ҳамин сатр ба
    #: ``<Link href={row.url}>`` меафтад (``serializers.entry_url`` →
    #: ``registry-view.tsx``/``search-view.tsx``/``approvals-view.tsx``).
    #: Frontend роҳро ХУДАШ намесозад ва ҳеҷ `rewrite`/`middleware` вуҷуд
    #: надорад, бинобар ин шаблони «мантиқан зебо», вале бе ``page.tsx``-и
    #: мувофиқ, ба 404-и оддии корбар табдил мешавад. Тести
    #: ``test_every_kind_url_template_points_at_a_real_next_route`` ҳар
    #: шаблонро бо сохтори ФАЙЛИИ ``app/(protected)/`` муқоиса мекунад.
    url_template: str
    #: Оё навъ занҷири тасдиқ дорад (мавҷи 1 — васл ба муҳаррики тасдиқ).
    has_approval: bool
    #: Роҳи нуқтадор аз объекти домен то ``projects.Project``.
    #: ``None`` = навъ ба лоиҳа УМУМАН баста нест (ҳуҷҷати таъминкунанда,
    #: ҳуҷҷати корманд, замимаи CRM) — чунин сатр УМУМИШИРКАТист ва доираи
    #: лоиҳа ба он зада НАМЕШАВАД.
    project_field: str | None
    #: ``True`` агар роҳ ҳадди аққал як ҳалқаи ``null=True`` дошта бошад ВА
    #: сатри бе лоиҳа воқеан умумиширкатӣ бошад (анбори марказӣ, техникаи
    #: озод). Ниг. ``services_index.index_queryset`` — маҳз ин парчам қарор
    #: медиҳад, ки ``project_id IS NULL`` «ба ҳама намоён» аст ё «пинҳон».
    project_nullable: bool

    def is_confidential(self, obj: Any) -> bool:
        """Оё ин сатри КОНКРЕТ махфӣ аст (ниг. мантиқи ``confidential_field``)."""
        if self.confidential_permission is None:
            return False
        if self.confidential_field is None:
            return True
        value = resolve_path(obj, self.confidential_field)
        if self.confidential_values:
            return str(value) in self.confidential_values
        return bool(value)


def resolve_path(obj: Any, path: str | None) -> Any:
    """Роҳи нуқтадорро мехонад; ҳар ҳалқаи ``None`` натиҷаро ``None`` мекунад.

    Бе муҳофизати ``None`` як ``current_revision``-и холӣ (ҳуҷҷати бе ревизия —
    ҳолати комилан қонунӣ) тамоми индексатсияро бо ``AttributeError`` мекушт.
    """
    if not path or obj is None:
        return None
    current = obj
    for part in path.split("."):
        current = getattr(current, part, None)
        if current is None:
            return None
    return current


# =============================================================================
# Реестр
# =============================================================================
_LABEL_PREFIX: Final = "documents.kinds."


def _kind(
    code: str,
    *,
    model_path: str,
    module: str,
    view_permission: str,
    file_field: str,
    title_field: str,
    url_template: str,
    confidential_permission: str | None = None,
    confidential_field: str | None = None,
    confidential_values: tuple[str, ...] = (),
    number_field: str | None = None,
    owner_field: str | None = None,
    date_field: str | None = None,
    status_field: str | None = None,
    has_approval: bool = False,
    project_field: str | None = None,
    project_nullable: bool = False,
) -> DocumentKind:
    """Калиди i18n аз рӯи ҚОИДА сохта мешавад, на дастӣ.

    Ҳамон дарси ``feature_registry._define``: такрори дастии
    ``"documents.kinds.unit_document.label"`` дар 24 ҷо маънои 24 имконияти
    хатои имло дошт ва frontend хатои калидро танҳо дар браузер нишон медод.
    """
    return DocumentKind(
        code=code,
        model_path=model_path,
        label_key=f"{_LABEL_PREFIX}{code}.label",
        module=module,
        view_permission=view_permission,
        confidential_permission=confidential_permission,
        file_field=file_field,
        title_field=title_field,
        number_field=number_field,
        owner_field=owner_field,
        date_field=date_field,
        status_field=status_field,
        confidential_field=confidential_field,
        confidential_values=confidential_values,
        url_template=url_template,
        has_approval=has_approval,
        project_field=project_field,
        project_nullable=project_nullable,
    )


#: Ҳамаи навъҳои ҳуҷҷати лоиҳа. Тартиб маънои НАМОИШ дорад (аз сохтмон ба
#: инвентар, портал, харид, молия, таҷҳизот, кадрҳо, CRM) — ҳамон қарори
#: ``FEATURE_REGISTRY``.
#:
#: 【ЧАРО ИҶОЗАТҲО ТАКРОР МЕШАВАНД】Дар лоиҳа коди иҷозати «ба ҳар навъи ҳуҷҷат
#: як код» вуҷуд НАДОРАД ва Phase 13 онро намесозад (қарордоди Phase 5:
#: «коди иҷозати нав сохта намешавад»). Бинобар ин чанд навъ ҳамон як кодро
#: мегиранд — маҳз ҳамон коде, ки endpoint-и ДОМЕНИ он талаб мекунад. Ҳар
#: интихоб дар эзоҳи худ сабаб дорад, то оянда касе онро «содда» накунад.
_KINDS: Final[tuple[DocumentKind, ...]] = (
    # --- Сохтмон (Phase 5) ----------------------------------------------------
    # ``ConstructionDocument`` файлро тавассути ``current_revision`` дорад —
    # ниг. docstring-и модул. Махфият: реестр СХАТТАРИН сатҳро мегирад
    # (``construction.approve``), дар ҳоле ки худи домен ҷадвали дараҷабандӣ
    # дорад (``services_document.CONFIDENTIALITY_PERMISSION``). Ин ҚАСДАН аст:
    # қабати федератсия ҳамеша ба тарафи ПИНҲОН кардан хато мекунад, ва
    # endpoint-и домен ҳамоно манбаи ҳақиқати дастрасии дақиқ мемонад.
    _kind(
        "construction_document",
        project_field="project",
        model_path="apps.construction.models_document.ConstructionDocument",
        module="construction",
        view_permission="construction.view",
        confidential_permission="construction.approve",
        confidential_field="confidentiality",
        confidential_values=("restricted", "confidential"),
        file_field="current_revision.file",
        title_field="title",
        number_field="document_number",
        owner_field="project",
        date_field="effective_date",
        status_field="status",
        url_template="/construction/documents/{id}",
        has_approval=True,
    ),
    _kind(
        "daily_report_attachment",
        project_field="report.project",
        model_path="apps.construction.models_daily.DailyReportAttachment",
        module="construction",
        view_permission="construction.view",
        file_field="file",
        title_field="caption",
        owner_field="report",
        url_template="/construction/daily-reports/{owner_id}?doc={id}",
    ),
    _kind(
        "construction_task_attachment",
        project_field="task.project",
        model_path="apps.construction.models_task.ConstructionTaskAttachment",
        module="construction",
        view_permission="construction.view",
        file_field="file",
        title_field="caption",
        owner_field="task",
        url_template="/construction/tasks/{owner_id}?doc={id}",
    ),
    _kind(
        "defect_evidence",
        project_field="defect.project",
        model_path="apps.construction.models_defect.DefectEvidence",
        module="construction",
        view_permission="construction.view",
        file_field="file",
        title_field="caption",
        owner_field="defect",
        date_field="taken_at",
        url_template="/construction/defects/{owner_id}?doc={id}",
    ),
    _kind(
        "inspection_evidence",
        project_field="inspection.project",
        model_path="apps.construction.models_inspection.InspectionEvidence",
        module="construction",
        view_permission="construction.view",
        file_field="file",
        title_field="caption",
        owner_field="inspection",
        date_field="captured_at",
        url_template="/construction/inspections/{owner_id}?doc={id}",
    ),
    # ``QualityCertificate`` майдони ``title`` НАДОРАД. Матни намоишии он
    # ``issuer`` аст (кӣ додааст) — маҳз ҳамон чизе, ки корбар дар рӯйхат
    # меҷӯяд; рақам дар ``number`` алоҳида меравад.
    #
    # 【ЧАРО РОҲ БА РӮЙХАТИ САНҶИШҲО МЕБАРАД, НА БА САҲИФАИ СЕРТИФИКАТ】
    # `/construction/certificates/{id}` ҲЕҶ ГОҲ вуҷуд надошт — 14 сатри демо
    # ҳамагӣ ба 404 мебурданд. Дар frontend ягона коде, ки сертификатро render
    # мекунад, `useInspectionCertificates` дар модули сифат аст ва саҳифаи
    # ҷудогонаи сертификат нест. Сохтани он feature-и НАВ мебуд, бинобар ин роҳ
    # ба рӯйхати ЗИНДАи ҳамон модул меравад. `{owner_id}` (лоиҳа) кор намекунад:
    # `/construction/projects/{id}` сертификат намедиҳад.
    _kind(
        "quality_certificate",
        project_field="project",
        model_path="apps.construction.models_inspection.QualityCertificate",
        module="construction",
        view_permission="construction.view",
        file_field="file",
        title_field="issuer",
        number_field="number",
        owner_field="project",
        date_field="issue_date",
        status_field="status",
        url_template="/construction/inspections?certificate={id}",
    ),
    _kind(
        "progress_evidence",
        project_field="project",
        model_path="apps.construction.models_progress.ProgressEvidence",
        module="construction",
        view_permission="construction.view",
        file_field="file",
        title_field="caption",
        owner_field="project",
        date_field="captured_at",
        # Пешрафт ҳамеша БА ЛОИҲА баста аст ва route-и он низ:
        # `app/(protected)/construction/projects/[projectId]/progress`.
        # `/construction/progress`-и кӯҳна ҳеҷ гоҳ вуҷуд надошт.
        url_template="/construction/projects/{owner_id}/progress?doc={id}",
    ),
    # --- Инвентари объект (Phase 2/4) -----------------------------------------
    # ``BuildingDocument`` ҚАСДАН ҳамон ``project_document.*``-ро мегирад:
    # ``apps/properties/attachment_views.py`` низ маҳз ҳамон ҷадвали
    # ``DOCUMENT_PERMISSIONS``-ро барои ҳар ду модел истифода мебарад. Коди
    # ``building_document.view`` дар лоиҳа умуман вуҷуд НАДОРАД ва реестр
    # набояд онро ихтироъ кунад.
    #
    # 【ЧАРО ПРЕФИКСИ `/inventory/` РАФТ】Дар router-и dashboard ҳеҷ
    # `/inventory/projects`, `/inventory/buildings`, `/inventory/units` нест:
    # `/inventory` танҳо саҳифаи ягонаи назорат аст, ва ҳуҷҷатҳо дар
    # `app/(protected)/{projects,buildings,units}/[id]/documents` зиндагӣ
    # мекунанд. Реестр 5 сол «мантиқи URL»-и худро дошт, на роҳи ВОҚЕИРО.
    _kind(
        "project_document",
        project_field="project",
        model_path="apps.properties.attachment_models.ProjectDocument",
        module="properties",
        view_permission="project_document.view",
        confidential_permission="project_document.view_confidential",
        confidential_field="is_confidential",
        file_field="file",
        title_field="title",
        owner_field="project",
        url_template="/projects/{owner_id}/documents?doc={id}",
    ),
    _kind(
        "building_document",
        project_field="building.project",
        model_path="apps.properties.attachment_models.BuildingDocument",
        module="properties",
        view_permission="project_document.view",
        confidential_permission="project_document.view_confidential",
        confidential_field="is_confidential",
        file_field="file",
        title_field="title",
        owner_field="building",
        url_template="/buildings/{owner_id}/documents?doc={id}",
    ),
    _kind(
        "unit_document",
        project_field="unit.building.project",
        model_path="apps.properties.models.UnitDocument",
        module="properties",
        view_permission="unit_document.view",
        confidential_permission="unit_document.view_confidential",
        confidential_field="is_confidential",
        file_field="file",
        title_field="title",
        owner_field="unit",
        url_template="/units/{owner_id}/documents?doc={id}",
    ),
    # Ҳуҷҷатҳои ОММАВӢ — ``is_public`` пешфарз ``False`` аст, вале он «махфият»
    # НЕСТ, балки ҳолати НАШР аст. Бинобар ин ``confidential_permission`` нест:
    # ҳуҷҷати нанашршуда ҳамоно ба ҳар кас бо ``*.public_view_config`` намоён
    # аст — ҳамон рафтори саҳифаи идораи вебсайт.
    #
    # 【ЧАРО ``owner_field`` АЗ ``profile`` БА ``profile.project`` ГУЗАШТ】
    # ``ProjectPublicProfile.project`` ``OneToOneField``-и ОДДӢ аст (на
    # ``primary_key``), яъне ``profile.pk`` ба ``project.pk`` БАРОБАР НЕСТ.
    # Route-и ягонаи мавҷуд — `app/(protected)/projects/[projectId]/public` —
    # маҳз ID-и ЛОИҲАРО мехоҳад. Бо ID-и профил он ҳатто 404 намедиҳад: Next.js
    # саҳифаро мекушояд ва он лоиҳаи мавҷуднабударо талаб мекунад — хатои
    # ХОМӮШ, ки аз 404 бадтар аст, зеро касе онро гузориш намедиҳад.
    # Ҳамзамон ``owner_label`` акнун номи ЛОИҲА мешавад, на сатри техникии
    # профил — ҷустуҷӯи маркази ҳуҷҷат низ фоида мебинад.
    # ДИҚҚАТ: сатрҳои КӮҲНАи индекс ``owner_id``-и профилро нигоҳ доранд;
    # пас аз деплой ``manage.py rebuild_document_index`` ҳатмист.
    _kind(
        "project_public_document",
        project_field="profile.project",
        model_path="apps.projects.models.ProjectPublicDocument",
        module="properties",
        view_permission="projects.public_view_config",
        file_field="file",
        title_field="title_tg",
        owner_field="profile.project",
        date_field="published_at",
        url_template="/projects/{owner_id}/public?doc={id}",
    ),
    _kind(
        "building_public_document",
        project_field="profile.building.project",
        model_path="apps.properties.models.BuildingPublicDocument",
        module="properties",
        view_permission="buildings.public_view_config",
        file_field="file",
        title_field="title_tg",
        # Ҳамон сабаби ``project_public_document``-и боло.
        owner_field="profile.building",
        date_field="published_at",
        url_template="/buildings/{owner_id}/public?doc={id}",
    ),
    # --- Портали муштарӣ (Phase 9) --------------------------------------------
    # 【ЧАРО ``visibility`` МАХФИЯТ АСТ ВА ``internal`` МАҲЗ ҚИМАТИ МАХФӢ НЕСТ】
    # Дар портал ``internal`` маънои «муштарӣ инро НАМЕБИНАД»-ро дорад, яъне он
    # ҳуҷҷати ДОХИЛИСТ. Дар маркази ҳуҷҷат мо КОРМАНДро мебинем, на муштариро:
    # барои корманд маҳз ҳуҷҷати ба муштарӣ додашуда «оддӣ» аст ва ҳуҷҷати
    # дохилӣ ҳассос. Бинобар ин ``internal`` ҳамчун махфӣ ишора мешавад ва
    # ``customers.view_sensitive`` талаб мекунад.
    #
    # 【ЧАРО ҲАМАИ ЧОР НАВЪИ ПОРТАЛ БА ЯК ROUTE БО ``?tab=`` МЕРАВАНД】
    # Дар router-и dashboard ягона мизи кории муштарӣ
    # `app/(protected)/customers/[customerId]` аст ва ҳамаи бахшҳо — шартнома,
    # ҳуҷҷат, пардохт, дархост, супоридан — ТАБИ ҲАМОН САҲИФА мебошанд
    # (``customer-detail-view.tsx``: `useQueryState({tab})`, ``TAB_IDS``).
    # `/customers/{id}/documents`, `/customers/handovers/{id}`,
    # `/customers/warranty/{id}` ҳеҷ гоҳ вуҷуд надоштанд. Аз ин рӯ роҳ ҳамеша
    # ба ҳамон route меравад ва таби ДУРУСТро дар query мегузорад.
    _kind(
        "customer_contract_document",
        project_field="property.project",
        project_nullable=True,
        model_path="apps.portal.models_contract.CustomerContractDocument",
        module="portal",
        view_permission="customers.manage_documents",
        confidential_permission="customers.view_sensitive",
        confidential_field="visibility",
        confidential_values=("internal",),
        file_field="file",
        title_field="title",
        owner_field="customer",
        date_field="issued_at",
        url_template="/customers/{owner_id}?tab=documents&doc={id}",
        has_approval=True,
    ),
    # 【ЧАРО ``owner_field`` АЗ ``handover`` БА ``handover.customer`` ГУЗАШТ】
    # Барои `PropertyHandover` ҲЕҶ саҳифаи ҷудогона нест ва сохтани он feature-и
    # НАВ мебуд. Таби `handover`-и мизи кории муштарӣ бошад ҳаст ва он маҳз бо
    # `customer` филтр мешавад (`staff.handovers.list({customer})`). Бинобар ин
    # соҳиби МАЪНОДОР дар ин ҷо муштарӣ аст, на сатри супоридан — ҳам барои URL,
    # ҳам барои ``owner_label``, ки акнун ба ҷои рақами дохилии санад номи
    # муштариро нишон медиҳад.
    _kind(
        "handover_document",
        project_field="handover.property.project",
        model_path="apps.portal.models_handover.HandoverDocument",
        module="portal",
        view_permission="customers.manage_handover",
        confidential_permission="customers.view_sensitive",
        confidential_field="visibility",
        confidential_values=("internal",),
        file_field="file",
        title_field="title",
        owner_field="handover.customer",
        url_template="/customers/{owner_id}?tab=handover&doc={id}",
    ),
    # ``PaymentProof`` матни ном надорад — намоиши он ``review_note`` аст
    # (эзоҳи баррасии корманд). Маблағ ва санаи даъвошуда ба индекс НАМЕРАВАНД:
    # индекс барои ҶУСТУҶӮ аст, на барои ҳисоботи молиявӣ.
    _kind(
        "payment_proof",
        project_field="property.project",
        project_nullable=True,
        model_path="apps.portal.models_payment.PaymentProof",
        module="portal",
        view_permission="customers.manage_payments",
        confidential_permission="customers.view_sensitive",
        file_field="file",
        title_field="review_note",
        owner_field="customer",
        date_field="paid_at_claimed",
        status_field="status",
        url_template="/customers/{owner_id}?tab=payments&proof={id}",
    ),
    # 【ЧАРО ИН НАВЪ ХАТАРНОКТАРИН БУД】
    # `/customers/requests` 404 НАМЕДОД — Next.js онро ба route-и
    # `customers/[customerId]` мувофиқ мекард ва «requests»-ро ҳамчун ID-и
    # муштарӣ мехонд. Яъне ҳар санҷиши коди ҳолат 200 мегирифт, дар ҳоле ки
    # корбар мизи кории муштарии ДУРӮҒИНро мекушод. Маҳз барои ҳамин тести
    # муҳофизатӣ сегменти СТАТИКИРО ба сегменти ДИНАМИКӢ мувофиқ намекунад.
    #
    # ``owner_field`` аз ``message`` ба ``message.request.customer`` гузашт:
    # ``CustomerRequestMessage`` саҳифа надорад, вале таби `requests`-и мизи
    # кории муштарӣ ҳаст ва он бо `customer` филтр мешавад.
    _kind(
        "customer_request_attachment",
        project_field="message.request.property.project",
        project_nullable=True,
        model_path="apps.portal.models_request.CustomerRequestAttachment",
        module="portal",
        view_permission="customers.manage_requests",
        file_field="file",
        title_field="caption",
        owner_field="message.request.customer",
        url_template="/customers/{owner_id}?tab=requests&attachment={id}",
    ),
    # 【ЧАРО КАФОЛАТ БА ТАБИ `requests` МЕРАВАД】
    # Экрани ҷудогонаи кафолат дар лоиҳа умуман нест ва сохтани он feature-и НАВ
    # мебуд. Худи ``customer-detail-view.tsx`` ин қарзро ошкоро сабт мекунад:
    # «дархостҳои кафолатӣ дар `customerPortal.requests` низ дида мешаванд».
    # Ҳамон ҷо мебарем. ``owner_field`` низ ба муштарӣ мегузарад, зеро
    # `WarrantyRequest` саҳифаи худро надорад.
    _kind(
        "warranty_request_evidence",
        project_field="request.property.project",
        model_path="apps.portal.models_warranty.WarrantyRequestEvidence",
        module="portal",
        view_permission="customers.manage_warranty",
        file_field="file",
        title_field="caption",
        owner_field="request.customer",
        url_template="/customers/{owner_id}?tab=requests&doc={id}",
    ),
    # --- Таъминот (Phase 6) ---------------------------------------------------
    _kind(
        "supplier_document",
        # Ба лоиҳа баста НЕСТ — сатр умумиширкатист (ниг. `project_field`).
        project_field=None,
        model_path="apps.procurement.models_suppliers.SupplierDocument",
        module="procurement",
        view_permission="procurement.view",
        file_field="file",
        title_field="title",
        owner_field="supplier",
        date_field="expires_at",
        url_template="/procurement/suppliers/{owner_id}?doc={id}",
    ),
    # ``SupplierContract`` майдони ``title`` надорад — рақами шартнома ҳам номи
    # намоишии он аст ва ҳам рақами он. Такрор ҚАСДАН аст: ихтироъ кардани
    # «ном»-и сунъӣ дар индекс ҷустуҷӯро бадтар мекард.
    #
    # Роҳ ``{owner_id}``-ро (таъминкунанда) НАМЕГИРАД: шартнома route-и ХУДРО
    # дорад — `app/(protected)/procurement/supplier-contracts/[contractId]` —
    # ва ``{id}`` маҳз ҳамон ID-и шартнома аст, зеро модели ҳамин навъ худи
    # ``SupplierContract`` мебошад. Роҳи кӯҳнаи дуқабата
    # `/procurement/suppliers/{owner_id}/contracts/{id}` ҳеҷ гоҳ вуҷуд надошт.
    _kind(
        "supplier_contract",
        # Ба лоиҳа баста НЕСТ — сатр умумиширкатист (ниг. `project_field`).
        project_field=None,
        model_path="apps.procurement.models_suppliers.SupplierContract",
        module="procurement",
        view_permission="procurement.view",
        file_field="file",
        title_field="contract_number",
        number_field="contract_number",
        owner_field="supplier",
        date_field="start_date",
        status_field="status",
        url_template="/procurement/supplier-contracts/{id}",
    ),
    # --- Молия (Phase 7) ------------------------------------------------------
    _kind(
        "invoice_attachment",
        project_field="invoice.project",
        model_path="apps.finance.models_invoice.InvoiceAttachment",
        module="finance",
        view_permission="finance.view",
        confidential_permission="finance.view_sensitive",
        file_field="file",
        title_field="title",
        owner_field="invoice",
        url_template="/finance/invoices/{owner_id}?doc={id}",
    ),
    _kind(
        "project_contract",
        project_field="project",
        model_path="apps.finance.models_contract.ProjectContract",
        module="finance",
        view_permission="finance.view",
        confidential_permission="finance.view_sensitive",
        file_field="file",
        title_field="title",
        number_field="contract_number",
        owner_field="project",
        date_field="start_date",
        status_field="status",
        url_template="/finance/contracts/{id}",
        has_approval=True,
    ),
    # --- Таҷҳизот (Phase 6) ---------------------------------------------------
    # Апп-и ``equipment`` коди иҷозати ХУДРО надорад: ``apps/equipment/views.py``
    # ошкоро ``warehouse.view``/``warehouse.manage``-ро истифода мебарад. Реестр
    # ҳамон ҳақиқатро такрор мекунад ва коди нав ихтироъ намекунад.
    _kind(
        "equipment_document",
        project_field="equipment.current_project",
        project_nullable=True,
        model_path="apps.equipment.models_equipment.EquipmentDocument",
        module="equipment",
        view_permission="warehouse.view",
        file_field="file",
        title_field="title",
        owner_field="equipment",
        date_field="expires_at",
        url_template="/equipment/{owner_id}?doc={id}",
    ),
    # --- Замимаҳои саҳроии Phase 15 -------------------------------------------
    # 【ЧАРО ИНҲО ҲУҶҶАТАНД, НА «РАСМ»】
    # Дар назари аввал ҳарду акси телефон мебошанд ва ба галерея монанданд —
    # вале мазмуни ҳуқуқии онҳо тамоман дигар аст. Docstring-и худи
    # ``GoodsReceiptAttachment`` инро сабт мекунад: акси «мол вайрон омад» асоси
    # РАД ва баргардонӣ ба таъминкунанда мешавад. Ҳангоми баҳси шартномавӣ маҳз
    # ҳамин файл далел аст — ва агар он дар ҷустуҷӯи ҳуҷҷат набошад, касе бояд
    # даҳҳо аксро дастӣ аз назар гузаронад.
    #
    # Ҳамин мантиқ ба акси шикасти таҷҳизот дахл дорад: он ҳодисаро ҳуҷҷат
    # мекунад ва ба даъвои кафолат ё суғурта асос мешавад.
    #
    # Ҳарду дар Phase 15 сохта шуданд ва ба реестр НАРАСИДАНД —
    # ``test_every_file_fk_is_registered_or_excluded`` маҳз барои гирифтани
    # ҳамин ҳолат навишта шудааст ва онро дар Phase 18 гирифт.
    _kind(
        "equipment_downtime_attachment",
        project_field="downtime.equipment.current_project",
        project_nullable=True,
        model_path="apps.equipment.models_equipment.EquipmentDowntimeAttachment",
        module="equipment",
        # Ҳамон қарори ``equipment_document``-и боло: апп коди иҷозати ХУДРО
        # надорад ва view-ҳояш ошкоро ``warehouse.view``-ро истифода мебаранд.
        view_permission="warehouse.view",
        file_field="file",
        title_field="caption",
        owner_field="downtime",
        # Барои як сатри шикаст саҳифаи ҷудогона нест — рӯйхати ЗИНДАи
        # `app/(protected)/equipment/downtime` ҳаст. Ҷамъ («downtimes») ва
        # `{owner_id}` ҳарду хато буданд.
        url_template="/equipment/downtime?doc={id}",
    ),
    _kind(
        "goods_receipt_attachment",
        project_field="receipt.warehouse.project",
        project_nullable=True,
        model_path="apps.warehouse.models_receiving.GoodsReceiptAttachment",
        module="warehouse",
        view_permission="warehouse.view",
        file_field="file",
        title_field="caption",
        owner_field="receipt",
        url_template="/warehouse/receipts/{owner_id}?doc={id}",
    ),
    # --- Кадрҳо (Phase 8) -----------------------------------------------------
    # 【ЧАРО ИН ДУ НАВЪ ПУРРА МАХФӢ ҲИСОБ МЕШАВАНД】
    # ``WorkerDocument`` ва ``WorkerCertification`` майдони «ном» надоранд ва
    # ягона матни муайянкунандаи онҳо РАҚАМИ ҲУҶҶАТ аст — яъне PII (шиноснома,
    # сертификат). Бо ``confidential_field=None`` ва иҷозати
    # ``workforce.view_sensitive`` ТАМОМИ навъ махфӣ мешавад: корбари бе он
    # иҷозат ин сатрҳоро умуман намебинад ва рақами ҳуҷҷат ба ҳеҷ ҷавоб
    # намеафтад. Ин қоидаи ``apps/workforce/events.py``-ро такрор мекунад, ки
    # ``certificate_number``-ро ба payload роҳ намедиҳад.
    #
    # 【РОҲ: ПАРВАНДАИ КОРМАНД, НА РӮЙХАТИ УМУМӢ】
    # `/workforce/workers/{id}/documents` ва `.../certifications` route НЕСТАНД.
    # Route-и ВОҚЕӢ `app/(protected)/workforce/workers/[workerId]` аст ва ҳарду
    # бахш таби ҳамон саҳифа мебошанд (``worker-detail-view.tsx``: ``TAB_IDS``
    # → `certifications`, `documents`). Рӯйхатҳои ҳамвори
    # `/workforce/documents` ва `/workforce/certifications` низ мавҷуданд, вале
    # онҳо КОРМАНДи мушаххасро намекушоянд — истиноди ҳуҷҷат бояд маҳз ба
    # парвандаи соҳиби он барад.
    _kind(
        "worker_document",
        # Ба лоиҳа баста НЕСТ — сатр умумиширкатист (ниг. `project_field`).
        project_field=None,
        model_path="apps.workforce.models_safety.WorkerDocument",
        module="workforce",
        view_permission="workforce.view",
        confidential_permission="workforce.view_sensitive",
        file_field="file",
        title_field="document_number",
        number_field="document_number",
        owner_field="worker",
        date_field="issued_date",
        status_field="status",
        url_template="/workforce/workers/{owner_id}?tab=documents&doc={id}",
    ),
    _kind(
        "worker_certification",
        # Ба лоиҳа баста НЕСТ — сатр умумиширкатист (ниг. `project_field`).
        project_field=None,
        model_path="apps.workforce.models_qualification.WorkerCertification",
        module="workforce",
        view_permission="workforce.view",
        confidential_permission="workforce.view_sensitive",
        file_field="document",
        title_field="certificate_number",
        number_field="certificate_number",
        owner_field="worker",
        date_field="issued_date",
        url_template="/workforce/workers/{owner_id}?tab=certifications&doc={id}",
    ),
    # --- CRM (Phase 3) --------------------------------------------------------
    # ``owner_field`` НЕСТ ва ин хато нест: ``CRMAttachment`` шаш пайванди
    # имконпазир дорад (contact/lead/opportunity/activity/showing/reservation)
    # ва DB CHECK маҳз ЯКеро талаб мекунад. Интихоби «яке аз шаш» дар қабати
    # индекс мантиқи домен мешуд.
    #
    # 【ЧАРО РОҲ БА РӮЙХАТИ КОНТАКТҲО МЕРАВАД】
    # `/crm/attachments/{id}` саҳифа НЕСТ ва ҳеҷ гоҳ набуд — ин 60 сатри
    # маълумоти демо, яъне БУЗУРГТАРИН манбаи 404-и маркази ҳуҷҷат буд. Ягона
    # ҷое, ки замимаи CRM ВОҚЕАН render мешавад,
    # `app/(protected)/crm/contacts/[contactId]/files` аст (``CrmAttachmentPanel``),
    # вале бе ``owner_field`` реестр ҳеҷ ID-и волидайн надорад, ки ба он гузорад
    # — ва ихтироъ кардани он маънои такрори мантиқи DB CHECK-и «яке аз шаш»-ро
    # дар қабати индекс медошт. Бинобар ин роҳ ба нуқтаи вуруди ЗИНДАи ҳамон
    # модул меравад: рӯйхати контактҳо. Ин на «идеалӣ», балки ҳадди ақали
    # ростқавлона аст — саҳифаи корӣ ба ҷои 404.
    _kind(
        "crm_attachment",
        # Ба лоиҳа баста НЕСТ — сатр умумиширкатист (ниг. `project_field`).
        project_field=None,
        model_path="apps.crm.attachment_models.CRMAttachment",
        module="crm",
        view_permission="crm_attachment.view",
        confidential_permission="crm_attachment.view_confidential",
        confidential_field="is_confidential",
        file_field="file",
        title_field="title",
        url_template="/crm/contacts?attachment={id}",
    ),
)


# =============================================================================
# Истиснопҳо — моделҳои дорои FK ба ``files.FileObject``, ки ҳуҷҷат НЕСТАНД
# =============================================================================
#: Ҳар банд: ``"app.Model.field"`` → САБАБ.
#:
#: 【ЧАРО РӮЙХАТ ДАР КОД АСТ, НА ДАР ТЕСТ】Бар хилофи ``NOT_YET_WIRED``-и
#: Phase 12 (ки қарзи МУВАҚҚАТӢ аст), ин рӯйхат қарори ДОИМИИ меъморист: расми
#: муқова ҳеҷ гоҳ ҳуҷҷат намешавад. Тести
#: ``test_every_file_fk_is_registered_or_excluded`` ҳамаи FK-ҳои воқеиро аз
#: реестри Django мегирад ва бо ``DOCUMENT_KINDS`` + ҳамин ҷадвал муқоиса
#: мекунад — яъне модели НАВи дорои файл наметавонад хомӯшона аз маркази
#: ҳуҷҷат берун монад.
FILE_FK_EXCLUSIONS: Final[dict[str, str]] = {
    # --- Риояи қонун: архиви содирот (Phase 17.5) ----------------------------
    "compliance.DataExportJob.result_file": (
        "Архиви содироти маълумот — ин ҲУҶҶАТ нест, балки нусхаи ТАМОМИ PII-и "
        "ширкат дар як файл. Сабт кардани он дар маркази ҳуҷҷат маҳз баръакси "
        "мақсад мебуд: файле, ки қасдан мӯҳлати кӯтоҳ дорад ва пас аз он нест "
        "мешавад, ба ҷустуҷӯи умумӣ меафтод ва ҳар дорандаи `document.register_view` "
        "онро мебинад. Дастрасӣ танҳо аз `/compliance/exports/{id}/download-url/` "
        "меравад, ки соҳибиро ва мӯҳлатро ошкоро месанҷад."
    ),
    # --- Расм ва брендинг: мазмуни визуалӣ, на ҳуҷҷат -------------------------
    "companies.Company.logo": "Логотипи ширкат — унсури брендинг, на ҳуҷҷати корӣ.",
    "projects.Project.cover_image": "Расми муқоваи лоиҳа — мазмуни визуалӣ, на ҳуҷҷат.",
    "properties.Building.cover_image": "Расми муқоваи бино — мазмуни визуалӣ, на ҳуҷҷат.",
    "properties.Unit.cover_image": "Расми муқоваи объект — мазмуни визуалӣ, на ҳуҷҷат.",
    "workforce.WorkerProfile.photo": "Аксии корманд — PII-и визуалӣ, на ҳуҷҷат.",
    # --- Профилҳои оммавӣ: расмҳои маркетингӣ --------------------------------
    "projects.ProjectPublicProfile.cover_image": "Расми маркетингии профили оммавӣ.",
    "projects.ProjectPublicProfile.hero_image": "Расми маркетингии профили оммавӣ.",
    "projects.ProjectPublicProfile.og_image": "Расми OpenGraph барои шабакаҳо.",
    "properties.BuildingPublicProfile.cover_image": "Расми маркетингии профили оммавӣ.",
    "properties.BuildingPublicProfile.hero_image": "Расми маркетингии профили оммавӣ.",
    "properties.BuildingPublicProfile.og_image": "Расми OpenGraph барои шабакаҳо.",
    "properties.FloorPublicProfile.plan_image": "Нақшаи графикии ошёна — расм.",
    "properties.UnitPublicProfile.cover_image": "Расми маркетингии профили оммавӣ.",
    "properties.UnitPublicProfile.floor_plan_image": "Нақшаи графикии объект — расм.",
    # --- Галерея ва медиа: ҷараёни ҷудо, иҷозатҳои ``*_media.*`` --------------
    "properties.UnitMedia.file": "Медиаи объект — иҷозатҳои `unit_media.*`, на ҳуҷҷат.",
    "properties.ProjectMedia.file": "Медиаи лоиҳа — иҷозатҳои `project_media.*`.",
    "properties.BuildingMedia.file": "Медиаи бино — иҷозатҳои `project_media.*`.",
    "properties.BuildingPublicGalleryItem.file": "Галереяи оммавии бино — расм, на ҳуҷҷат.",
    "projects.ProjectPublicGalleryItem.file": "Галереяи оммавии лоиҳа — расм, на ҳуҷҷат.",
    "portal.CustomerProgressMedia.file": "Аксии пешрафт барои муштарӣ — медиа.",
    # --- Вебсайти оммавӣ: тамоман брендинг ва мазмуни маркетингӣ -------------
    "public_site.PublicSiteSettings.logo": "Логотипи вебсайти оммавӣ — брендинг.",
    "public_site.PublicSiteSettings.logo_dark": "Логотипи вебсайт барои мавзӯи торик — брендинг.",
    "public_site.PublicSiteSettings.favicon": "Favicon-и вебсайти оммавӣ — брендинг.",
    "public_site.PublicSiteSettings.og_image": "Расми OpenGraph-и вебсайт — брендинг.",
    "public_site.LandingPage.og_image": "Расми OpenGraph-и саҳифаи фуруд — маркетинг.",
    "public_site.LandingPageSection.image": "Расми бахши саҳифаи фуруд — мазмуни маркетингӣ.",
    "public_site.Testimonial.avatar": "Аватари муаллифи тавсиф — расми маркетингӣ.",
    "public_site.Partner.logo": "Логотипи шарик дар вебсайти оммавӣ — брендинг.",
    "public_site.PublicContentPage.cover_image": "Расми муқоваи мақолаи оммавӣ — маркетинг.",
    "public_site.PublicContentPage.og_image": "Расми OpenGraph-и мақолаи оммавӣ — маркетинг.",
    # --- Артефакти СИСТЕМА: файлро худи система месозад, корбар не -----------
    "crm.CRMExportJob.result_file": "Натиҷаи содирот — артефакти муваққатии система.",
    "crm.CRMImportJob.file": "Файли воридот — вуруди ҷараёни ETL, на ҳуҷҷати корӣ.",
    "crm.CRMImportJob.errors_file": "Ҳисоботи хатои воридот — артефакти система.",
    # --- Далели дохилии сатри раванд: ҳуҷҷати мустақил нест ------------------
    "construction.ConstructionTaskChecklistItem.evidence": (
        "Далели як банди рӯйхати санҷиш — қисми вазифа, на ҳуҷҷати мустақил."
    ),
    "construction.ConstructionMilestone.evidence": (
        "Далели расидан ба марҳила — қисми ҷадвал, на ҳуҷҷати мустақил."
    ),
    "workforce.SafetyInduction.evidence": (
        "Далели омӯзиши бехатарӣ — сабти раванд аст; санаи эътибор ва ҳолати он "
        "ҳосилавӣ мебошанд ва майдони ном надорад."
    ),
    "portal.HandoverAcceptance.signed_document": (
        "Скани акти имзошуда — қисми сатри қабул; худи ҳуҷҷатҳои супоридан дар "
        "`handover_document` ҳастанд."
    ),
    # --- Ревизия: сатри ФАЙЛИ ``construction_document`` ----------------------
    "construction.ConstructionDocumentRevision.file": (
        "Файли ревизия тавассути `construction_document.current_revision.file` "
        "индексатсия мешавад — сатри ҷудо реестрро дучанд мекард."
    ),
}


# =============================================================================
# Сохтан ва санҷидани инвариантҳо (fail fast — ниг. docstring-и модул)
# =============================================================================
def _import_model(kind: DocumentKind) -> Any:
    module_path, _, class_name = kind.model_path.rpartition(".")
    if not module_path:
        raise RuntimeError(
            f"documents.registry: навъи «{kind.code}» роҳи нопурраи модел дорад: "
            f"«{kind.model_path}»"
        )
    try:
        module = import_module(module_path)
    except ImportError as exc:  # pragma: no cover — танҳо ҳангоми хатои код
        raise RuntimeError(
            f"documents.registry: модули «{module_path}» (навъи «{kind.code}») "
            f"import намешавад: {exc}"
        ) from exc
    model = getattr(module, class_name, None)
    if model is None or not hasattr(model, "_meta"):
        raise RuntimeError(
            f"documents.registry: «{kind.model_path}» модели Django нест " f"(навъи «{kind.code}»)"
        )
    return model


def _check_field_path(model: Any, path: str, kind: DocumentKind, label: str) -> None:
    """Ҳар қадами роҳи нуқтадорро ҷудогона месанҷад.

    Санҷиши танҳо қадами ЯКУМ кофӣ набуд: ``current_revision.file`` ҳатто бо
    ``current_revision``-и дуруст метавонист ба майдони мавҷуднабуда ишора
    кунад ва хато то дархости зинда пинҳон мемонд.
    """
    current = model
    parts = path.split(".")
    for index, part in enumerate(parts):
        try:
            field = current._meta.get_field(part)
        except Exception as exc:
            raise RuntimeError(
                f"documents.registry: навъи «{kind.code}» дар {label} ба майдони "
                f"«{part}» ишора мекунад, вале модели «{current.__name__}» чунин "
                f"майдон надорад ({path}): {exc}"
            ) from exc
        if index < len(parts) - 1:
            related = getattr(field, "related_model", None)
            if related is None:
                raise RuntimeError(
                    f"documents.registry: навъи «{kind.code}» роҳи «{path}»-ро дар "
                    f"{label} дорад, вале «{part}» пайванд нест ва идома дода "
                    f"намешавад"
                )
            current = related


def _check_file_path(model: Any, kind: DocumentKind) -> None:
    """``file_field`` бояд ВОҚЕАН ба ``files.FileObject`` бирасад."""
    _check_field_path(model, kind.file_field, kind, "file_field")
    current = model
    field = None
    for part in kind.file_field.split("."):
        field = current._meta.get_field(part)
        related = getattr(field, "related_model", None)
        if related is not None:
            current = related
    label = getattr(current, "_meta", None)
    if label is None or label.label != "files.FileObject":
        raise RuntimeError(
            f"documents.registry: навъи «{kind.code}» майдони «{kind.file_field}»-ро "
            f"ҳамчун файл эълон мекунад, вале он ба «files.FileObject» намерасад"
        )


def _check_project_path(model: Any, kind: DocumentKind) -> None:
    """``project_field`` бояд ВОҚЕАН ба ``projects.Project`` бирасад.

    *** ЧАРО ИН САНҶИШ ВАҚТИ IMPORT АСТ, НА ВАҚТИ ПУРСИШ ***

    Роҳи нодуруст (``unit.projekt``, ё роҳе, ки ба модели дигар мерасад) дар
    ``resolve_path`` ХОМӮШОНА ``None`` медиҳад — ва ``None`` дар индекс маънои
    «ҳуҷҷати бе лоиҳа» дорад, яъне барои навъи ба лоиҳа баста ЯКБОРА тамоми
    сатрҳо аз доира берун меафтоданд ё (бо ``project_nullable``) ба ҲАМА
    намоён мешуданд. Ҳарду оқибат хомӯшанд ва танҳо дар истеҳсол дида
    мешаванд. Аз ин рӯ роҳ ҳамон тавре тафтиш мешавад, ки ``file_field``.
    """
    if not kind.project_field:
        if kind.project_nullable:
            raise RuntimeError(
                f"documents.registry: навъи «{kind.code}» ``project_nullable`` дорад, "
                "вале ``project_field`` надорад — ин ҷуфт маъно надорад"
            )
        return
    _check_field_path(model, kind.project_field, kind, "project_field")
    current = model
    for part in kind.project_field.split("."):
        field = current._meta.get_field(part)
        related = getattr(field, "related_model", None)
        if related is not None:
            current = related
    label = getattr(current, "_meta", None)
    if label is None or label.label != "projects.Project":
        raise RuntimeError(
            f"documents.registry: навъи «{kind.code}» майдони «{kind.project_field}»-ро "
            f"ҳамчун роҳи лоиҳа эълон мекунад, вале он ба «projects.Project» намерасад"
        )


def _build() -> dict[str, DocumentKind]:
    from apps.permissions.constants import ALL_CODES

    known_permissions = set(ALL_CODES)
    registry: dict[str, DocumentKind] = {}
    for kind in _KINDS:
        if kind.code in registry:
            raise RuntimeError(f"documents.registry: коди такрории «{kind.code}»")
        model = _import_model(kind)
        for label, code in (
            ("view_permission", kind.view_permission),
            ("confidential_permission", kind.confidential_permission),
        ):
            if code is not None and code not in known_permissions:
                raise RuntimeError(
                    f"documents.registry: навъи «{kind.code}» дар {label} иҷозати "
                    f"«{code}»-ро талаб мекунад, вале чунин код дар "
                    f"apps/permissions/constants.py НЕСТ"
                )
        _check_file_path(model, kind)
        _check_project_path(model, kind)
        for label, path in (
            ("title_field", kind.title_field),
            ("number_field", kind.number_field),
            ("owner_field", kind.owner_field),
            ("date_field", kind.date_field),
            ("status_field", kind.status_field),
            ("confidential_field", kind.confidential_field),
        ):
            if path:
                _check_field_path(model, path, kind, label)
        registry[kind.code] = kind
    return registry


#: Реестри ягона: ``код -> DocumentKind``. Ҳангоми import сохта мешавад.
DOCUMENT_KINDS: Final[dict[str, DocumentKind]] = _build()

#: Модулҳо бо тартиби эълон (на алифбоӣ) — тартиби UI.
DOCUMENT_MODULES: Final[tuple[str, ...]] = tuple(
    dict.fromkeys(kind.module for kind in DOCUMENT_KINDS.values())
)


def require_kind(code: str) -> DocumentKind:
    """Навъро аз реестр мегирад; коди ношинос → ``DocumentKindUnknown`` (422)."""
    from apps.common import exceptions as err

    kind = DOCUMENT_KINDS.get(code)
    if kind is None:
        raise err.DocumentKindUnknown(
            details={"field": "kind", "kind": code, "known": sorted(DOCUMENT_KINDS)}
        )
    return kind


def kinds_for_permissions(has_permission: Any) -> dict[str, bool]:
    """``код -> оё сатрҳои МАХФИИ он низ намоёнанд`` барои корбари ҷорӣ.

    Навъе, ки корбар ``view_permission``-и онро надорад, дар натиҷа умуман
    НЕСТ. Маҳз ҳамин луғат филтри ҳар дархостро месозад — ниг. қоидаи амниятӣ
    дар docstring-и модул.

    ``has_permission`` callable-и ``(code) -> bool`` аст (одатан
    ``authz.has_permission``-и ба узвият баста), то реестр ба қабати
    ``apps.permissions`` вобастагии сахт нагирад.
    """
    allowed: dict[str, bool] = {}
    for code, kind in DOCUMENT_KINDS.items():
        if not has_permission(kind.view_permission):
            continue
        if kind.confidential_permission is None:
            allowed[code] = True
        else:
            allowed[code] = bool(has_permission(kind.confidential_permission))
    return allowed
