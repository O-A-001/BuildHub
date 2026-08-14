"""Серияликунандаҳои делегатсия ва сабади тасдиқ (Phase 13, W1-A).

*** ЧАРО СЕРИАЛИЗАТОРИ ҶУДО БАРОИ ХОНИШ ВА НАВИШТАН ***

Ҳамон қарордоди ``executive/serializers_risk.py``: ``ModelSerializer``-и
дуҷониба барои ин модел хатарнок мебуд — ``delegator``/``delegate`` пас аз
сохтан ТАҒЙИРНОПАЗИРанд (ниг. ``services_delegation.update_delegation``), ва
serializer-и умумӣ онҳоро ба ``PATCH`` мекушод.

*** ЧАРО САНАҲО ``DateTimeField``-и ҲАТМӢ МЕБОШАНД ***

Делегатсия дар як рӯз ду маротиба иваз шуда метавонад («аз соати 14»), ва
``DateField`` тирезаро ба шабонарӯзи пурра васеъ мекард. Тиреза бо СОАТ
муайян мешавад, бинобар ин ҳарду майдон ``DateTimeField``-и ҳатмианд — ҳамон
қарори ``ApiKey.expires_at``.
"""

from __future__ import annotations

from typing import Any

from rest_framework import serializers

from .models_approval import ApprovalDelegation

__all__ = [
    "ApprovalDecideSerializer",
    "ApprovalDelegationCreateSerializer",
    "ApprovalDelegationRevokeSerializer",
    "ApprovalDelegationSerializer",
    "ApprovalDelegationUpdateSerializer",
    "ApprovalInboxItemSerializer",
    "ApprovalInboxSerializer",
    "ApprovalKindSerializer",
    "approval_kind_catalog",
    "inbox_payload",
]

MAX_REASON = 2000


class _MembershipRefSerializer(serializers.Serializer):
    """``{membership_id, user_id, display_name}`` — ЯК шакл дар тамоми модул."""

    membership_id = serializers.CharField()
    user_id = serializers.CharField()
    display_name = serializers.CharField()


class ApprovalDelegationSerializer(serializers.ModelSerializer):
    """Хониши як делегатсия."""

    delegator = serializers.SerializerMethodField()
    delegate = serializers.SerializerMethodField()
    is_live = serializers.SerializerMethodField()

    class Meta:
        model = ApprovalDelegation
        fields = [
            "id",
            "delegator",
            "delegate",
            "starts_at",
            "ends_at",
            "document_types",
            "reason",
            "is_active",
            "is_live",
            "revoked_at",
            "row_version",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_delegator(self, obj: ApprovalDelegation) -> dict[str, str]:
        return _ref(obj.delegator)

    def get_delegate(self, obj: ApprovalDelegation) -> dict[str, str]:
        return _ref(obj.delegate)

    def get_is_live(self, obj: ApprovalDelegation) -> bool:
        """Оё делегатсия МАҲЗ ҲОЗИР кор мекунад.

        ``is_active`` кофӣ нест: сатри фаъоли ояндаи моҳи оянда ҳанӯз ҳеҷ
        ҳуқуқ намедиҳад ва рӯйхат бояд инро ОШКОР нишон диҳад — вагарна корбар
        боварӣ ҳосил мекунад, ки супоришҳояш аллакай мекӯчанд.
        """
        return obj.is_live()


def _ref(membership) -> dict[str, str]:
    user = getattr(membership, "user", None)
    full_name = getattr(user, "get_full_name", None) if user is not None else None
    display = (full_name() if callable(full_name) else "") or getattr(user, "email", "")
    return {
        "membership_id": str(membership.pk),
        "user_id": str(membership.user_id),
        "display_name": str(display or ""),
    }


class ApprovalDelegationCreateSerializer(serializers.Serializer):
    """Сохтани делегатсия.

    ``delegator`` ихтиёрист: набудани он маънои «барои ХУДАМ»-ро дорад — ҳолати
    маъмулӣ набояд як майдони иловагӣ талаб кунад. Ҳар қимати ошкоро додашуда
    аз дарвозаи ``approval.delegate_for_others`` мегузарад.
    """

    delegator = serializers.UUIDField(required=False, allow_null=True)
    delegate = serializers.UUIDField()
    starts_at = serializers.DateTimeField()
    ends_at = serializers.DateTimeField()
    document_types = serializers.ListField(
        child=serializers.CharField(max_length=64), required=False, default=list
    )
    reason = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=MAX_REASON
    )


class ApprovalDelegationUpdateSerializer(serializers.Serializer):
    """Таҳрири тиреза/доира. ``expected_version`` ҲАТМИСТ (қулфи оптимистӣ)."""

    expected_version = serializers.IntegerField(min_value=0)
    starts_at = serializers.DateTimeField(required=False)
    ends_at = serializers.DateTimeField(required=False)
    document_types = serializers.ListField(
        child=serializers.CharField(max_length=64), required=False
    )
    reason = serializers.CharField(required=False, allow_blank=True, max_length=MAX_REASON)


class ApprovalDelegationRevokeSerializer(serializers.Serializer):
    """Бекоркунӣ. ``expected_version`` ихтиёрист — ниг. ``revoke_delegation``."""

    expected_version = serializers.IntegerField(min_value=0, required=False)
    reason = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=MAX_REASON
    )


# =============================================================================
# Сабад
# =============================================================================
class ApprovalInboxItemSerializer(serializers.Serializer):
    """Як банди сабад — қарордоди ОММАВӢ бо frontend."""

    kind = serializers.CharField()
    label_key = serializers.CharField()
    module = serializers.CharField()
    document_id = serializers.CharField()
    title = serializers.CharField()
    number = serializers.CharField()
    requested_at = serializers.DateTimeField()
    requested_by = serializers.DictField(child=serializers.CharField())
    amount = serializers.CharField(allow_null=True)
    currency = serializers.CharField()
    project_id = serializers.CharField(allow_null=True)
    status = serializers.CharField()
    step_sequence = serializers.IntegerField(allow_null=True)
    url = serializers.CharField()
    #: ``None`` = супориши ХУДИ корбар; вагарна «аз номи кӣ».
    on_behalf_of = _MembershipRefSerializer(allow_null=True)
    overdue = serializers.BooleanField()
    can_decide = serializers.BooleanField()
    available_decisions = serializers.ListField(child=serializers.CharField())
    needs_expected_version = serializers.BooleanField()
    row_version = serializers.IntegerField(allow_null=True)
    decision_endpoint = serializers.CharField(allow_null=True)


class ApprovalInboxSerializer(serializers.Serializer):
    generated_at = serializers.DateTimeField()
    count = serializers.IntegerField()
    counts_by_module = serializers.DictField(child=serializers.IntegerField())
    items = ApprovalInboxItemSerializer(many=True)


class ApprovalDecideSerializer(serializers.Serializer):
    """Қарор аз сабад.

    ``expected_version`` ихтиёрист дар СХЕМА ва ҳатмист барои навъҳое, ки
    сервиси домени онҳо қулфи оптимистӣ дорад — санҷиш дар қабати service
    меравад (``services_inbox.decide``). Ҳамон қарори
    ``executive/serializers_alert.py``: як қоида набояд дар ду ҷо зиндагӣ кунад.
    """

    decision = serializers.ChoiceField(choices=["approved", "rejected"])
    reason = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=MAX_REASON
    )
    expected_version = serializers.IntegerField(min_value=0, required=False, allow_null=True)


# =============================================================================
# Каталоги навъҳои тасдиқ
# =============================================================================
class ApprovalKindSerializer(serializers.Serializer):
    """Як банди ``GET /documents/approval-kinds/`` — қарордоди ОММАВӢ.

    ``label_key`` калиди ТАРҶУМА аст, на матни тайёр — ҳамон қарори
    ``DocumentKindSerializer`` ва ``FeatureDefinitionSerializer``.
    """

    code = serializers.CharField()
    label_key = serializers.CharField()
    module = serializers.CharField()
    #: ``engine`` (муҳаррики марказӣ) ё коди домен (``construction``/``portal``).
    #:
    #: ``type: ignore`` ҲАТМИСТ ва бехатар: ``Field.source`` атрибути дохилии
    #: DRF аст, вале ``SerializerMetaclass`` ҳар майдони ЭЪЛОНшударо аз фазои
    #: синф БЕРУН мекашад (``attrs.pop``) ва ба ``_declared_fields`` мегузорад
    #: — яъне бархӯрди ном дар runtime вуҷуд надорад. Номи ``source`` қасдан
    #: нигоҳ дошта мешавад: он ҳамон ``InboxKind.source`` аст ва қарордоди
    #: оммавӣ бо frontend.
    source = serializers.CharField()  # type: ignore[assignment]
    #: 【МАЙДОНИ АСОСИИ ИН САРҲАД】Оё делегатсия барои ин навъ ВОҚЕАН кор
    #: мекунад. Бе он UI навъи «интихобшаванда, вале беэътибор» пешниҳод мекард
    #: — ниг. ``services_inbox.DELEGATABLE_SOURCES``.
    supports_delegation = serializers.BooleanField()
    view_permission = serializers.CharField()
    decide_permission = serializers.CharField()
    decisions = serializers.ListField(child=serializers.CharField())
    needs_expected_version = serializers.BooleanField()
    #: Оё корбари ҶОРӢ бандҳои ин навъро дар сабад мебинад.
    can_view = serializers.BooleanField()
    #: Оё корбари ҶОРӢ метавонад қарор гирад.
    can_decide = serializers.BooleanField()


def approval_kind_catalog(kinds: dict[str, Any], *, has_permission) -> list[dict[str, Any]]:
    """Каталоги навъҳои тасдиқ барои корбари ҶОРӢ.

    *** ЧАРО ИН РӮЙХАТ АЗ РӮИ ИҶОЗАТ ФИЛТР НАМЕШАВАД ***

    ``documents/serializers.py::kind_catalog`` навъҳои бе иҷозатро ПАРТОФТА
    мефиристад, ва он ҷо ин дуруст аст. Ин ҷо не — ва фарқ қасдан аст.

    Каталоги мазкур маълумоти ширкат НЕСТ: он аз реестри КОД сохта мешавад
    (ҳафт spec-и муҳаррики марказӣ + ду навъи домен) ва на шумора дорад, на
    сатр, на далели мавҷудияти ҳуҷҷат. Ягона хабари он «дар ин система тасдиқи
    ҳисобнома вуҷуд дорад» аст — ҳамон чизе, ки каталоги иҷозатҳо аллакай ба
    ҳар узв мегӯяд.

    Ва ҳамзамон филтр кардани он як истеъмолкунандаро МЕШИКАСТ: маъмури
    дорои ``approval.delegate_for_others`` метавонад делегатсияро барои
    директори молия созад, вале худаш ``finance.view`` надорад — бо филтр ӯ
    рӯйхати холӣ мегирифт ва доираи делегатсияро умуман муайян карда
    наметавонист.

    Ба ҷои пинҳон кардан ҳар банд ДУ байрақи ошкор мегирад — ``can_view`` ва
    ``can_decide`` — то UI фарқи «ин навъ вуҷуд дорад» ва «ман бо он кор карда
    метавонам»-ро БУБИНАД, на тахмин кунад.
    """
    return [
        {
            "code": row.code,
            "label_key": row.label_key,
            "module": row.module,
            "source": row.source,
            "supports_delegation": row.supports_delegation,
            "view_permission": row.view_permission,
            "decide_permission": row.decide_permission,
            "decisions": list(row.decisions),
            "needs_expected_version": row.needs_expected_version,
            "can_view": bool(has_permission(row.view_permission)),
            "can_decide": bool(has_permission(row.decide_permission)),
        }
        # Тартиби ДЕТЕРМИНИСТӢ: аввал навъҳои делегатсиядор (маҳз онҳо ба
        # рӯйхати доираи делегатсия мераванд), сипас аз рӯи код.
        for row in sorted(kinds.values(), key=lambda k: (not k.supports_delegation, k.code))
    ]


def inbox_payload(items: list[dict[str, Any]], *, generated_at) -> dict[str, Any]:
    """Ҷавоби сабад бо ҳисоби модулҳо.

    ``counts_by_module`` барои экрани сарлавҳа лозим аст («харид 3, молия 1»)
    ва ин ҷо ҳисоб мешавад, на дар frontend: ду ҷои ҳисоб ду рақами гуногун
    медод, вақте ки ҳадди ``MAX_INBOX_ITEMS`` кор мекард.
    """
    counts: dict[str, int] = {}
    for item in items:
        counts[item["module"]] = counts.get(item["module"], 0) + 1
    return {
        "generated_at": generated_at,
        "count": len(items),
        "counts_by_module": counts,
        "items": items,
    }
