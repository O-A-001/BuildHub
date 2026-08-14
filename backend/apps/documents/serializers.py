"""Серияликунандаҳои маркази ҳуҷҷат (Phase 13).

Ҳар се серияликунанда ТАНҲО-ХОНИШанд: маркази ҳуҷҷат ҳеҷ чиз намесозад ва
ҳеҷ чиз таҳрир намекунад. Сохтан/таҳрир ҳамеша дар endpoint-и ДОМЕН мемонад
(``/construction/documents/``, ``/units/<id>/documents/``…) — вагарна ду роҳи
навиштан ба як сатр пайдо мешуд ва қоидаҳои кории домен (ревизия, тасдиқ,
квотаи план) аз назар дур мемонданд.
"""

from __future__ import annotations

from typing import Any

from rest_framework import serializers

from .models_index import DocumentIndexEntry
from .registry import DOCUMENT_KINDS

__all__ = ["DocumentIndexEntrySerializer", "DocumentKindSerializer", "entry_url"]


def entry_url(entry: Any) -> str:
    """URL-и frontend барои як сатри индекс — ЯГОНА ҷои ҳосили шаблон.

    Функсияи сатҳи модул аст, на танҳо методи serializer: содироти CSV
    (``services_export``) ҳамон сутуни ``url``-ро месозад ва такрори мантиқ
    маънои ду URL-и ба ҳам нобаробарро дар JSON ва дар файл медошт.

    Шаблони вайрон набояд тамоми рӯйхатро бо 500 кушад — сатр бе URL мемонад
    ва тести ``test_every_kind_url_template_renders`` онро мегирад.
    """
    kind = DOCUMENT_KINDS.get(entry.kind)
    if kind is None:
        return ""
    try:
        return kind.url_template.format(
            id=entry.object_id,
            owner_id=entry.owner_id or "",
            kind=entry.kind,
        )
    except (KeyError, IndexError):
        return ""


class DocumentKindSerializer(serializers.Serializer):
    """Як банди каталоги реестр — ``GET /documents/kinds/``.

    ``label_key`` калиди ТАРҶУМА аст, на матни тайёр: ҳамон қарори
    ``FeatureDefinitionSerializer`` ва ``EventDefinition`` — каталог ба забон
    вобаста нест ва дар тестҳо устувор мемонад.
    """

    code = serializers.CharField()
    label_key = serializers.CharField()
    module = serializers.CharField()
    view_permission = serializers.CharField()
    confidential_permission = serializers.CharField(allow_null=True)
    url_template = serializers.CharField()
    has_approval = serializers.BooleanField()
    #: Оё корбари ҶОРӢ сатрҳои махфии ин навъро мебинад. Навъе, ки корбар
    #: ``view_permission``-и онро надорад, дар ҷавоб УМУМАН нест.
    can_view_confidential = serializers.BooleanField()


class DocumentIndexEntrySerializer(serializers.ModelSerializer):
    """Як сатри реестри федератсияшуда.

    ``url`` аз ``DocumentKind.url_template`` ҳосил мешавад — ЯК ҷадвал барои
    тамоми марказ, ҳамон қарордоди ``executive.services_inbox.SOURCE_URL_TEMPLATES``.
    Навъи бе шаблон сатри холӣ мегирад ва ин дар тест ошкор мешавад, на дар
    браузери корбар.
    """

    label_key = serializers.SerializerMethodField()
    url = serializers.SerializerMethodField()

    class Meta:
        model = DocumentIndexEntry
        fields = [
            "id",
            "kind",
            "label_key",
            "object_id",
            "module",
            "title",
            "number",
            "filename",
            "owner_id",
            "owner_label",
            "status",
            "document_date",
            "is_confidential",
            "file_id",
            "url",
            # ``indexed_at`` ҚАСДАН дар ҷавоб аст: индекс метавонад то як
            # шабонарӯз кӯҳна бошад (қарзи ошкори мавҷи W0-A) ва мизоҷ бояд
            # синну соли сатрро БУБИНАД, на тахмин кунад.
            "indexed_at",
        ]
        read_only_fields = fields

    def get_label_key(self, obj: DocumentIndexEntry) -> str:
        kind = DOCUMENT_KINDS.get(obj.kind)
        return kind.label_key if kind else ""

    def get_url(self, obj: DocumentIndexEntry) -> str:
        return entry_url(obj)


def kind_catalog(allowed: dict[str, bool]) -> list[dict[str, Any]]:
    """Каталоги навъҳо барои корбари ҶОРӢ.

    ``allowed`` аз ``registry.kinds_for_permissions`` меояд. Навъе, ки дар он
    нест, ба каталог НАМЕАФТАД: рӯйхати навъҳо низ маълумот аст (он мегӯяд,
    кадом модулҳо дар ширкат кор мекунанд), ва корбари бе иҷозат набояд онро
    бубинад.
    """
    return [
        {
            "code": kind.code,
            "label_key": kind.label_key,
            "module": kind.module,
            "view_permission": kind.view_permission,
            "confidential_permission": kind.confidential_permission,
            "url_template": kind.url_template,
            "has_approval": kind.has_approval,
            "can_view_confidential": allowed[kind.code],
        }
        for kind in DOCUMENT_KINDS.values()
        if kind.code in allowed
    ]
