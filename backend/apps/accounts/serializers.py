"""Serializers for the User (safe output; no PII beyond what the owner sees).

*** ДУ SERIALIZER-и ҶУДО: ЯКЕ БАРОИ ХОНДАН, ЯКЕ БАРОИ НАВИШТАН ***

``UserSerializer`` ҳамон serializer-и ХОНИШ мемонад ва ``read_only_fields =
fields`` дар он ҚАСДАН боқӣ мондааст. Ин на танбалӣ, балки ҳимоя аст: ҳамин як
объект дар ҷавоби ``/auth/login/``, ``/auth/me/``, ``/auth/select-company/`` ва
даҳҳо ҷои дигар render мешавад. Агар ба он ҳатто ЯК майдони навишташаванда
илова шавад, ҳар view-и оянда, ки бо одати DRF ``UserSerializer(instance,
data=request.data)`` менависад, фавран роҳи навишти ПИНҲОН мегирад — ва рӯйхати
майдонҳои он ``email``, ``is_active`` ва ``*_verified_at``-ро дар бар мегирад,
яъне гирифтани ҳисоби каси дигар (ивази email) ё «тасдиқи» худсаронаи почта.

Бинобар ин навиштан ба serializer-и ҶУДОГОНАи ``UserPreferencesSerializer``
бароварда шуд, ки рӯйхати САФЕДи худро дорад ва ба модел ТАНҲО ҳамон рӯйхатро
мерасонад.
"""

from __future__ import annotations

from typing import ClassVar

from rest_framework import serializers

from apps.common.locale import LOCALES

from .models import User


class UserSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "email",
            "phone",
            "first_name",
            "last_name",
            "full_name",
            "preferred_language",
            "timezone",
            "is_active",
            "email_verified_at",
            "phone_verified_at",
            "last_login",
            "created_at",
        ]
        # ХОНИШ АСТ ВА ХОНИШ МЕМОНАД — сабаб дар docstring-и модул.
        read_only_fields = fields


class UserPreferencesSerializer(serializers.Serializer):
    """Ягона роҳи НАВИШТи профили ХУДИ корбар — рӯйхати САФЕДи афзалиятҳо.

    *** ЧАРО ``Serializer``, НА ``ModelSerializer`` ***

    ``ModelSerializer`` бо ``fields``/``exclude`` кор мекунад, яъне амният ба
    рӯйхати МАНЪ такя мекард: майдони нави модел (масалан ``is_superuser``-и
    ``PermissionsMixin`` ё ``password``) метавонист бо фаромӯшӣ ба доира афтад.
    ``Serializer``-и оддӣ баръакс кор мекунад — вай ТАНҲО майдонҳои дар ин ҷо
    ОШКОРО эълоншударо мешиносад. Ҳар калиди дигари бадан (``email``,
    ``is_staff``, ``is_active``, ``email_verified_at``, ``password``) ба
    ``validated_data`` УМУМАН намерасад, бинобар ин mass assignment аз рӯи сохт
    имконнопазир аст, на аз рӯи диққати муаллиф.

    *** ҚАБАТИ ДУЮМ: ``update_fields`` ***

    Ҳатто агар рӯзе ба ин ҷо майдони изофӣ илова шавад, ``update()`` ба базаи
    маълумот танҳо сутунҳои ``WRITABLE_FIELDS``-ро менависад. Ду қабат барои он
    ки хатои як қабат ба ҳисоби корбар нарасад.

    *** ЧАРО БАДАНИ БЕ ЯГОН АФЗАЛИЯТИ ШИНОХТА 400 МЕГИРАД ***

    Бе ин санҷиш ``PATCH {"email": "attacker@evil.tld"}`` ``200 OK``
    мегирифт — ҳеҷ чиз иваз намешуд, вале ҷавоб муваффақият эълон мекард. Ҳам
    барои мизоҷи ҳақиқӣ (хатои имло дар номи майдон хомӯш мемонд), ҳам барои
    таҳлили лог ин ҷавоби ДУРӮҒ буд. Акнун чунин дархост ошкоро рад мешавад.
    """

    #: Сутунҳое, ки ин сарҳад ба базаи маълумот навишта МЕТАВОНАД.
    WRITABLE_FIELDS: ClassVar[tuple[str, ...]] = ("preferred_language",)

    #: Забони афзалиятноки корбар — зинаи 2-и ``apps.common.locale.resolve_locale``.
    #:
    #: ``choices`` маҳз аз ``LOCALES`` меояд, на аз ``User.Language.choices``:
    #: манбаи ҳақиқати забонҳои маҳсулот ҳамон модули ``locale`` аст, ва тести
    #: мувофиқати ин ду рӯйхат аллакай мавҷуд аст. Рамзи ношинос ``400``
    #: ``validation_error`` бо ``code="invalid_choice"`` медиҳад.
    preferred_language = serializers.ChoiceField(choices=list(LOCALES))

    def validate(self, attrs: dict) -> dict:
        if not attrs:
            raise serializers.ValidationError(
                "Ҳеҷ афзалияти шинохта фиристода нашуд.", code="no_known_preference"
            )
        return attrs

    def update(self, instance: User, validated_data: dict) -> User:
        changed = [field for field in self.WRITABLE_FIELDS if field in validated_data]
        for field in changed:
            setattr(instance, field, validated_data[field])
        if changed:
            # ``updated_at`` ``auto_now`` аст: бе он дар ``update_fields`` Django
            # умуман ба он даст намерасонад ва вақти тағйир кӯҳна мемонад.
            instance.save(update_fields=[*changed, "updated_at"])
        return instance
