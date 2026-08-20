"""Индекси ҶУСТУҶӮИ денормализатсияшудаи ҳамаи ҳуҷҷатҳо (Phase 13).

*** ЧАРО ҶАДВАЛИ ҶУДО ВА НА ``UNION`` ***

Маркази ҳуҷҷат бояд рӯи 24 модели гуногун як рӯйхати ЯГОНА бо тартиб,
пагинатсия ва ҷустуҷӯ диҳад. Роҳи «бе ҷадвал» ``UNION``-и 24 ``SELECT``
мешуд — ва он се масъалаи ҳалнашаванда дорад:

1. ҳар модел майдонҳои ХУДРО дорад (``caption``/``title``/``issuer``), яъне
   ``UNION`` бе тарҷумаи ҳар сатр умуман ҷамъ намешавад;
2. ``ORDER BY`` + ``LIMIT`` рӯи ``UNION`` маънои сканкунии ПУРРАИ ҳар 24
   ҷадвалро дорад — саҳифаи дуюми рӯйхат аллакай сонияҳо мехӯрад;
3. ҷустуҷӯи матнӣ рӯи ``UNION`` ҳеҷ индексро истифода бурда наметавонад.

Бинобар ин як ҷадвали ҲОСИЛАВӢ (derived) сохта мешавад. Он ҲЕҶ ГОҲ манбаи
ҳақиқат нест: сатрро ``services_index`` аз объекти домен месозад ва
``rebuild_document_index`` онро пурра аз нав сохта метавонад. Гум шудани ин
ҷадвал маънои гум шудани ҳеҷ маълумоти кориро НАДОРАД.

*** ЧАРО ``object_id`` FK НЕСТ ***

Ҳамон қарори ``apps/procurement/models_foundation.py::ApprovalDecision``: як
сатр метавонад ба ҳар яке аз 24 модел ишора кунад ва FK-и generic дар Django
ё ``ContentType`` мехоҳад (ҷадвали иловагӣ дар ҳар ``JOIN``), ё 24 майдони
nullable. Ҷуфти ``(kind, object_id)`` ҳамон корро бе ҳеҷ кадоми онҳо мекунад,
ва ``kind`` аллакай аз реестри КОД санҷида мешавад.

Оқибати ошкор: сатри индекс метавонад ба объекти НЕСТШУДА ишора кунад.
Ин ҳолат ``DOCUMENT_INDEX_STALE`` (409) медиҳад — на 404 — то мизоҷ бифаҳмад,
ки ҷавоби дуруст «reindex», на «ҳуҷҷат вуҷуд надошт».

*** ҶУСТУҶӮИ МАТНӢ: ДУ РОҲ ВА ЧАРО ***

Ин аввалин ҷорисозии Full-Text Search дар лоиҳа аст.

**Конфигуратсияи забон — ``simple`` ва на ``english``/``russian``.** PostgreSQL
луғати тоҷикӣ УМУМАН надорад. ``english`` калимаҳои тоҷикӣ/русиро нодуруст
реша мекунад (``sozish`` ва ``sozand`` ба як реша намеафтанд, вале ``sending``
ва ``send`` меафтанд — яъне натиҷа барои корбари мо тасодуфӣ мешавад), ва
``russian`` бо матни тоҷикӣ ҳамон хатоеро мекунад. ``simple`` реша намекунад
ва stop-word нест: он матнро танҳо ба токенҳои хурдҳарфӣ мешиканад. Барои
лоиҳаи сеzабона (тоҷикӣ/русӣ/англисӣ) ин ягона интихоби ПЕШБИНИШАВАНДА аст.
Ивази он баъдтар танҳо ба reindex ниёз дорад, на ба мигратсия.

**Вазнҳо.** ``title``=A, ``number``=A, ``filename``=B, ``owner_label``=C.
Рақами ҳуҷҷат ҳамон қадар муҳим аст, ки ном: корбар аксаран маҳз рақамро
меҷӯяд. Номи файл поёнтар аст (он аксаран ``scan_001.pdf`` мешавад), ва номи
соҳиб танҳо контекст медиҳад.

**SQLite.** Тестҳо дар SQLite мераванд ва он на ``tsvector`` дорад, на
``GIN``. Ҳал:

* ``search_vector`` ҲАМЕША эълон мешавад. Дар SQLite сутун бо навъи
  ношиноси ``tsvector`` сохта мешавад — SQLite навъҳоро динамикӣ мешуморад ва
  инро қабул мекунад; ҳеҷ гоҳ пур карда намешавад ва ҳеҷ гоҳ хонда намешавад.
* Индекси ``GIN`` дар ``Meta.indexes`` НЕСТ. Он дар МИГРАТСИЯ бо
  ``RunPython`` сохта мешавад, ки ``schema_editor.connection.vendor``-ро
  месанҷад. Сабаб: ``Meta.indexes`` ба ҲОЛАТИ мигратсия меафтад ва
  ``makemigresions --check`` дар SQLite ва PostgreSQL натиҷаи ГУНОГУН медод —
  яъне як файли мигратсия барои ду муҳит кор намекард. Бо ``RunPython`` худи
  файл дар ҳарду муҳит ЯКХЕЛА аст ва танҳо иҷрои он фарқ мекунад.
* Ҷустуҷӯ дар SQLite ба ``icontains``-и fallback мегузарад — ниг.
  ``services_index.search_index``.
"""

from __future__ import annotations

from django.contrib.postgres.search import SearchVectorField
from django.db import models

from apps.common.models import TenantOwnedModel

__all__ = ["DocumentIndexEntry"]


class DocumentIndexEntry(TenantOwnedModel):
    """Як сатри реестри федератсияшуда — сояи ЯК ҳуҷҷати домен.

    ЭЗОҲ оид ба ``deleted_at``: ин модел аз ``TenantOwnedModel`` меояд ва
    майдони soft-delete-ро мерос мегирад, вале индекс онро ҲЕҶ ГОҲ истифода
    намебарад. Сатри ҳосилавӣ бойгонӣ намешавад — вақте ҳуҷҷат нест мешавад,
    сатр ПУРРА нест карда мешавад (``remove_from_index``). Soft-delete ин ҷо
    танҳо сатрҳои «арвоҳ» месохт, ки reindex онҳоро аз нав зинда мекард.
    """

    #: Коди навъ аз ``apps.documents.registry.DOCUMENT_KINDS``. Ҳамчун
    #: ``choices`` эълон НАМЕШАВАД: вагарна ҳар илова ба реестр мигратсияи
    #: беҳуда талаб мекард, дар ҳоле ки манбаи ҳақиқат реестри КОД аст.
    kind = models.CharField(max_length=64, db_index=True)
    #: ID-и объекти АСЛӢ дар ҷадвали домен. FK НЕСТ — ниг. docstring-и модул.
    object_id = models.UUIDField()

    #: --- майдонҳои намоиш ва ҷустуҷӯ ---
    title = models.CharField(max_length=500, blank=True, default="")
    number = models.CharField(max_length=128, blank=True, default="")
    filename = models.CharField(max_length=255, blank=True, default="")
    #: Матни хондашавандаи соҳиб (``str(owner)``) — барои намоиш ва ҷустуҷӯ.
    owner_label = models.CharField(max_length=255, blank=True, default="")
    #: ID-и объекти соҳиб — филтри ``?owner_id=`` ва ``url_template``.
    owner_id = models.UUIDField(null=True, blank=True)

    #: --- майдонҳои филтр ---
    module = models.CharField(max_length=32, db_index=True)
    #: Оё сатр иҷозати ``confidential_permission``-и навъро талаб мекунад.
    is_confidential = models.BooleanField(default=False)
    #: ID-и ЛОИҲАи ҳуҷҷат — доираи лоиҳа (ниг. ``registry.project_field``).
    #:
    #: FK НЕСТ, ҳамон сабаби ``file_id``/``owner_id``: индекс сатри ҳосилавист
    #: ва набояд ҳазфи лоиҳаро бо ``PROTECT`` банд кунад ё бо ``CASCADE``
    #: сатрҳои навъҳои дигарро бо худ бибарад.
    #:
    #: ``NULL`` ДУ маънои гуногун дорад ва фарқи онҳо аз реестр меояд, на аз
    #: худи сутун: барои навъи ``project_field=None`` — «ба лоиҳа баста нест,
    #: умумиширкатӣ»; барои навъи ``project_nullable=False`` — «маълум нест,
    #: ПИНҲОН». Мантиқ ЯК ҷо аст: ``services_index.index_queryset``.
    project_id = models.UUIDField(null=True, blank=True)
    status = models.CharField(max_length=32, blank=True, default="")
    #: Санаи КОРИИ ҳуҷҷат (аз ``DocumentKind.date_field``), вагарна санаи
    #: сохтани объект. Ҳамеша пур аст, то тартиби рӯйхат «сӯрохӣ» надошта бошад.
    document_date = models.DateField(null=True, blank=True)
    #: ID-и ``files.FileObject`` — барои гирифтани URL-и presigned аз
    #: ``apps.files``. FK НЕСТ ва ин ҚАСДАН аст: индекс набояд нест кардани
    #: файлро бо ``PROTECT`` банд кунад.
    file_id = models.UUIDField(null=True, blank=True)

    #: --- ҷустуҷӯ ---
    #: Танҳо дар PostgreSQL пур мешавад — ниг. docstring-и модул.
    search_vector = SearchVectorField(null=True, blank=True)
    indexed_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "documents_index_entry"
        constraints = [
            # Як ҳуҷҷати домен = ЯК сатри индекс. Бе ин маҳдудият ду reindex-и
            # ҳамзамон (task-и шабона + сигнал) сатри дубора месохтанд ва
            # рӯйхат ҳуҷҷатро ду бор нишон медод.
            models.UniqueConstraint(
                fields=["company", "kind", "object_id"],
                name="uq_document_index_company_kind_object",
            )
        ]
        indexes = [
            # Тартиби ПЕШФАРЗи рӯйхат: охирин ҳуҷҷатҳои як модул.
            models.Index(
                fields=["company", "module", "-document_date"],
                name="ix_docindex_company_module_dt",
            ),
            # Филтри ``?kind=`` ва ҳамчунин ҷустуҷӯи сатр ҳангоми reindex.
            models.Index(fields=["company", "kind"], name="ix_docindex_company_kind"),
            models.Index(fields=["company", "owner_id"], name="ix_docindex_company_owner"),
            # Доираи лоиҳа ба ҲАР пурсиши реестр/ҷустуҷӯ/содирот зада мешавад
            # (``kind`` + ``project_id``), бинобар ин ҷуфти он индекс мегирад.
            models.Index(fields=["company", "project_id"], name="ix_docindex_company_project"),
        ]
        # ДИҚҚАТ: ``GinIndex(fields=["search_vector"])`` ҚАСДАН ин ҷо НЕСТ —
        # он дар мигратсия бо санҷиши vendor сохта мешавад (ниг. docstring).
        ordering = ["-document_date", "-created_at"]

    def __str__(self) -> str:
        return f"{self.kind}:{self.title or self.number or self.object_id}"
