"""Serializer-ҳои контакти CRM бо ниқобкунии маълумоти ҳассос.

**Модели ҳимоя.** Чор майдон ҳассос ҳисоб мешаванд: ``document_reference``,
``primary_phone``, ``email`` ва ``notes``. Қоида дуқабата аст:

* **LIST** — ``document_reference`` ва ``notes`` УМУМАН барнамегарданд, телефон
  ва email ҳамеша НИҚОБШУДА. Сабаб: маҳз рӯйхат сатҳи хатари ҷиддист — як
  дархост бо ``page_size=200`` тамоми пойгоҳи муштариёнро содир мекунад.
  Иҷозати ``crm_contact.view_sensitive`` ҳам ин ҷо кор намекунад: барои дидани
  маълумоти пурра корбар бояд контакти МУШАХХАСро кушояд, ва он кушодан дар
  журнали аудит як сатри ҷудогона мемонад.
* **DETAIL** — маълумоти пурра танҳо бо иҷозати ``crm_contact.view_sensitive``;
  вагарна ҳамон шакли ниқобшуда («+992•••••6161»).

Санҷиши иҷозат як бор дар як дархост ҳисоб мешавад (``_can_view_sensitive``),
вагарна рӯйхати 200-сатра 200 дархости RBAC мекард.
"""

from __future__ import annotations

from typing import Any, cast

from rest_framework import serializers

from apps.accounts.models import User
from apps.common.serializers import UserNameField

from . import services_contacts as services
from .models import CRMContact
from .normalizers import build_display_name, normalize_email, normalize_phone

#: Иҷозате, ки дидани маълумоти ҳассосро дар DETAIL мекушояд.
VIEW_SENSITIVE_PERMISSION = "crm_contact.view_sensitive"


class _SensitiveContactMixin:
    """Мантиқи муштараки «пурра ё ниқобшуда» барои serializer-ҳои контакт."""

    #: Агар ``True`` бошад, майдонҳо ҳатто бо иҷозат ҳам ниқоб мемонанд (LIST).
    always_mask: bool = False
    #: Натиҷаи санҷиши RBAC, як бор дар як дархост ҳисоб мешавад.
    _sensitive_cache: bool | None = None

    @property
    def _can_view_sensitive(self) -> bool:
        """Иҷозати ``crm_contact.view_sensitive``, як бор ҳисобшуда ва кэшшуда."""
        if self.always_mask:
            return False
        if self._sensitive_cache is not None:
            return self._sensitive_cache

        context = cast(Any, self).context
        membership = context.get("membership")
        if membership is None:
            request = context.get("request")
            membership = getattr(request, "membership", None)
        from apps.permissions.services import authz

        allowed = membership is not None and authz.has_permission(
            membership, VIEW_SENSITIVE_PERMISSION
        )
        self._sensitive_cache = allowed
        return allowed

    def _sensitive(self, obj: CRMContact, field: str) -> str:
        raw = getattr(obj, field, "") or ""
        if self._can_view_sensitive:
            return raw
        return cast(str, services.mask_contact_value(field, raw))

    def get_primary_phone(self, obj: CRMContact) -> str:
        return self._sensitive(obj, "primary_phone")

    def get_email(self, obj: CRMContact) -> str:
        return self._sensitive(obj, "email")

    def get_document_reference(self, obj: CRMContact) -> str:
        return self._sensitive(obj, "document_reference")

    def get_notes(self, obj: CRMContact) -> str:
        return self._sensitive(obj, "notes")


class ContactListSerializer(_SensitiveContactMixin, serializers.ModelSerializer):
    """Рӯйхати контактҳо — ҳамеша бо маълумоти ҳассоси ниқобшуда.

    ``assigned_to_name`` танҳо намоишист ва маълумоти ҳассос НЕСТ: он номи
    ходими ширкат аст, на маълумоти муштарӣ, бинобар ин ба қоидаи ниқобкунӣ
    дахл надорад. Он аз сатри ``select_related("assigned_to")`` хонда мешавад.
    """

    always_mask = True

    primary_phone = serializers.SerializerMethodField()
    email = serializers.SerializerMethodField()
    assigned_to_name = UserNameField(source="assigned_to")

    class Meta:
        model = CRMContact
        fields = [
            "id",
            "contact_type",
            "display_name",
            "first_name",
            "last_name",
            "organization_name",
            "primary_phone",
            "email",
            "preferred_language",
            "country",
            "region",
            "city",
            "assigned_to",
            "assigned_to_name",
            "is_vip",
            "is_blacklisted",
            "is_active",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class ContactDetailSerializer(_SensitiveContactMixin, serializers.ModelSerializer):
    """Контакти пурра; чор майдони ҳассос танҳо бо иҷозат ошкор мешаванд."""

    primary_phone = serializers.SerializerMethodField()
    email = serializers.SerializerMethodField()
    document_reference = serializers.SerializerMethodField()
    notes = serializers.SerializerMethodField()
    #: Ба frontend мегӯяд, ки маълумоти дидашуда пурра аст ё ниқобшуда — то он
    #: тугмаи «нусхабардорӣ»-ро дар ҳолати ниқобшуда нишон надиҳад.
    sensitive_masked = serializers.SerializerMethodField()

    class Meta:
        model = CRMContact
        fields = [
            "id",
            "contact_type",
            "first_name",
            "last_name",
            "middle_name",
            "display_name",
            "organization_name",
            "tax_id",
            "registration_number",
            "primary_phone",
            "secondary_phone",
            "email",
            "preferred_language",
            "country",
            "region",
            "city",
            "district",
            "address",
            "birth_date",
            "gender",
            "document_reference",
            "notes",
            "marketing_consent",
            "personal_data_consent",
            "consent_source",
            "consent_at",
            "is_vip",
            "is_blacklisted",
            "blacklist_reason",
            "assigned_to",
            "created_by",
            "updated_by",
            "is_active",
            "archived_at",
            "created_at",
            "updated_at",
            "row_version",
            "sensitive_masked",
        ]
        read_only_fields = fields

    def get_sensitive_masked(self, obj: CRMContact) -> bool:
        return not self._can_view_sensitive


class ContactWriteSerializer(serializers.ModelSerializer):
    """Сохтан ва навсозии контакт.

    ``force`` майдони модел нест — он қарори корбарро мебарад («ман медонам,
    ки дубликат аст, ба ҳар ҳол созед») ва дар ``validate`` аз ``attrs``
    бардошта мешавад, то ба ``Model(**validated_data)`` наафтад.
    """

    force = serializers.BooleanField(write_only=True, required=False, default=False)

    class Meta:
        model = CRMContact
        fields = [
            "contact_type",
            "first_name",
            "last_name",
            "middle_name",
            "display_name",
            "organization_name",
            "tax_id",
            "registration_number",
            "primary_phone",
            "secondary_phone",
            "email",
            "preferred_language",
            "country",
            "region",
            "city",
            "district",
            "address",
            "birth_date",
            "gender",
            "document_reference",
            "notes",
            "marketing_consent",
            "personal_data_consent",
            "consent_source",
            "consent_at",
            "is_vip",
            "is_blacklisted",
            "blacklist_reason",
            "assigned_to",
            "is_active",
            "force",
        ]
        # Ягонагии телефон/email дар қабати service тафтиш мешавад: он 409-и
        # соҳавӣ бо ID-и дубликат медиҳад, дар ҳоле ки validator-и сатҳи
        # serializer танҳо 400-и умумӣ медод ва UI контакти мавҷударо
        # нишон дода наметавонист.

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._force = False
        # Масъул бояд узви ҲАМИН ширкат бошад — вагарна корбари ширкати дигар
        # ба контакт таъин мешуд ва ҷудокунии tenant вайрон мегашт.
        request = self.context.get("request")
        company = getattr(request, "company", None) if request else None
        field = self.fields.get("assigned_to")
        if isinstance(field, serializers.RelatedField):
            field.queryset = User.objects.filter(
                memberships__company=company,
                memberships__status="active",
                memberships__deleted_at__isnull=True,
            ).distinct()

    @property
    def force_requested(self) -> bool:
        """Оё корбар сохтани дубликатро ошкоро талаб кардааст?

        Ном қасдан аз майдони ``force`` фарқ мекунад: атрибути ҳамном
        ``serializers.BooleanField``-ро дар бадани синф пахш мекард ва
        ``SerializerMetaclass`` онро ҳамчун майдон намедид.
        """
        return self._force

    def validate(self, attrs):
        self._force = bool(attrs.pop("force", False))
        instance = cast("CRMContact | None", self.instance)

        def pick(field: str, default: Any = "") -> Any:
            if field in attrs:
                return attrs[field]
            return getattr(instance, field, default) if instance is not None else default

        # Нормализатсия ҲАМЕША дар ҳамин ҷо — ҳеҷ роҳи вуруд шакли хомро ба
        # майдонҳои муқоиса гузошта наметавонад.
        for field in ("primary_phone", "secondary_phone"):
            if field in attrs:
                attrs[field] = normalize_phone(attrs[field])
        if "email" in attrs:
            attrs["email"] = normalize_email(attrs["email"])

        contact_type = pick("contact_type", CRMContact.ContactType.PERSON)
        first_name = pick("first_name")
        last_name = pick("last_name")
        organization_name = pick("organization_name")
        if contact_type == CRMContact.ContactType.COMPANY and not organization_name:
            raise serializers.ValidationError(
                {"organization_name": "Барои контакти ташкилот номи ташкилот ҳатмист."}
            )
        if contact_type == CRMContact.ContactType.PERSON and not (first_name or last_name):
            raise serializers.ValidationError(
                {"first_name": "Барои контакти шахс ном ё насаб ҳатмист."}
            )

        display_name = (attrs.get("display_name") or "").strip()
        if not display_name:
            attrs["display_name"] = build_display_name(
                contact_type,
                first_name=first_name,
                last_name=last_name,
                middle_name=pick("middle_name"),
                organization_name=organization_name,
            )

        # *** САНАИ РОЗИГӢ ХУДКОР ШТАМП МЕШАВАД ***
        #
        # Phase 14 дар сатҳи база `ck_crm_contact_marketing_consent_dated`-ро
        # гузошт: `marketing_consent=True` бе `consent_at` дигар қабул
        # намешавад. Ин дуруст аст — «розигии бе сана» ҳангоми ҳисоботи
        # ҳуқуқӣ ҳеҷ чизро исбот намекунад.
        #
        # Вале мизоҷони мавҷуд танҳо парчамро мефиристанд, ва бе ин штамп
        # дархости муқаррарии `PATCH` ба `IntegrityError` → 500 мерасид.
        # Сервер санаро худаш мегузорад: ин ягона лаҳзаест, ки мо воқеан
        # медонем — лаҳзаи расидани розигӣ.
        #
        # Штамп ТАНҲО ҳангоми набудани сана кор мекунад. Агар контакт аллакай
        # `consent_at` дошта бошад, он ДАСТ НАМЕХӮРАД — вагарна ҳар навсозии
        # оддии контакт таърихи аслии розигиро ба имрӯз мекӯчонд ва далели
        # ҳуқуқӣ гум мешуд.
        if pick("marketing_consent", False) and not pick("consent_at", None):
            from django.utils import timezone

            attrs["consent_at"] = timezone.now()
        return attrs


class ContactArchiveSerializer(serializers.Serializer):
    """Дархости бойгонӣ — version ҳатмист, сабаб тавсия мешавад."""

    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField()


class ContactRestoreSerializer(serializers.Serializer):
    """Дархости барқарорсозӣ аз бойгонӣ."""

    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField()


class ContactMergeSerializer(serializers.Serializer):
    """Дархости муттаҳидсозӣ.

    Ҳарду version ҳатмист: муттаҳидсозӣ ДУ сатрро тағйир медиҳад, бинобар ин
    клиент бояд тасдиқ кунад, ки ҳардуяшро дар ҳолати ҷорӣ дидааст. Сабаб низ
    ҳатмист — ин амали бебозгашт барои корбар аст ва журнал бояд «чаро»-ро
    дошта бошад.
    """

    #: Номи майдон қасдан ``source_id`` аст, на ``source``: ``source`` дар DRF
    #: атрибути хизматии худи ``Field`` аст ва майдони ҳамном ҳам хонандаро ва
    #: ҳам type checker-ро ба иштибоҳ меандозад.
    source_id = serializers.UUIDField()
    expected_version = serializers.IntegerField()
    expected_source_version = serializers.IntegerField()
    field_choices = serializers.DictField(
        child=serializers.ChoiceField(choices=["target", "source"]),
        required=False,
        default=dict,
    )
    reason = serializers.CharField(max_length=255)

    def validate_field_choices(self, value):
        unknown = sorted(set(value) - set(services.MERGEABLE_FIELDS))
        if unknown:
            raise serializers.ValidationError(
                f"Майдонҳои номаълум: {', '.join(unknown)}",
            )
        return value
