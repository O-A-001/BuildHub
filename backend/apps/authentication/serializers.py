"""Request/response serializers for auth endpoints (mostly input validation)."""

from __future__ import annotations

from rest_framework import serializers

from apps.accounts.serializers import UserSerializer

#: Каналҳои имконпазири OTP. Ба сатри алоҳида бароварда шудааст, то
#: ``SPECTACULAR_SETTINGS["ENUM_NAME_OVERRIDES"]`` ба ҳамин маҷмӯи АЙНАН як
#: choice ишора карда тавонад ва компоненти enum номи маънодор гирад
#: (``OTPChannelEnum`` ба ҷои ``Channel91eEnum``). Қиматҳо бетағйиранд.
OTP_CHANNEL_CHOICES = ["sms", "email"]

#: Purpose-ҳои сарҳади ОММАВИИ ``/auth/otp/**``.
#:
#: *** ЧАРО ``password_reset`` ДАР ИН РӮЙХАТ НЕСТ ***
#:
#: Он ҷо буд ва се камбудии ҷиддӣ дод: ҳамлагари бе auth сатри
#: ``purpose=password_reset``-и почтаи БЕГОНАро месохт, бо он cooldown-и
#: барқарорсозии қурбониро абадӣ мебаст, бо фарқи 429/200 мавҷудияти ҳисобро
#: мехонд ва — бадтарин — ҳамон сатр коди 6-РАҚАМА дошт, ки
#: ``/password/reset/confirm/`` онро қабул мекард. Барқарорсозӣ ҷараёни
#: ХУДРО дорад (``/auth/password/reset/``) ва сатри онро танҳо
#: ``services.request_password_reset`` месозад; худи сервис низ ин purpose-ро
#: рад мекунад (``services.PRIVATE_OTP_PURPOSES``) — ин ҷо танҳо қабати
#: аввали ҳамон инвариант аст.
OTP_PUBLIC_PURPOSE_CHOICES = ["login", "phone_verification", "invitation"]


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(help_text="email ё телефон")
    password = serializers.CharField(style={"input_type": "password"}, trim_whitespace=False)
    totp_code = serializers.CharField(required=False, allow_blank=True)


class RefreshSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class SelectCompanySerializer(serializers.Serializer):
    company_id = serializers.UUIDField()


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(trim_whitespace=False)
    new_password = serializers.CharField(trim_whitespace=False)


class PasswordResetRequestSerializer(serializers.Serializer):
    """Дархости истиноди барқарорсозӣ (Phase 16).

    *** ЧАРО ТАНҲО ``email``, НА ``identifier``-и вуруд ***

    ``LoginSerializer`` ҳам телефон, ҳам почтаро қабул мекунад, зеро он ҷо
    сирр (парол) аллакай дар дасти корбар аст. Ин ҷо сервер сиррро ХУДАШ ба
    гиранда мефиристад, бинобар ин канал бояд ҳамонест, ки бо ҳисоб
    тасдиқшуда алоқаманд аст. Барқарорсозӣ бо SMS канали дигари таҳвил ва
    хароҷоти дигар аст — он ҷои худро дар мавҷи алоҳида мегирад (ниг.
    «қарзи ошкор» дар ҳисобот).
    """

    email = serializers.EmailField(help_text="Почтаи электронии ҳисоб")


class PasswordResetConfirmSerializer(serializers.Serializer):
    """Гузоштани пароли нав бо истиноди почта.

    ``challenge_id`` ва ``token`` ҲАРДУ аз ҳамон истинод меоянд
    (``?cid=…&token=…``): якум сатри дурустро меёбад, дуюм соҳибии почтаро
    исбот мекунад. Ҷудо кардани онҳо қасдан аст — ниг. шарҳи «ЧАРО ҲАМ
    ``challenge_id``, ҲАМ ТОКЕН ДАР ИСТИНОД» дар ``services.py``.
    """

    challenge_id = serializers.UUIDField(help_text="Параметри `cid`-и истиноди почта")
    token = serializers.CharField(
        trim_whitespace=False, help_text="Параметри `token`-и истиноди почта"
    )
    new_password = serializers.CharField(trim_whitespace=False, help_text="Пароли нав")


class TOTPSetupSerializer(serializers.Serializer):
    """Оғози танзими 2FA.

    ``password`` ТАНҲО он вақт ҳатмист, ки корбар аллакай дастгоҳи ТАСДИҚШУДА
    дорад — иваз кардани он ҳамон эътимодномаеро мехоҳад, ки хомӯш кардан
    (``TOTPDisableSerializer``) мехоҳад. Барои насби АВВАЛИН майдон холӣ
    мемонад ва ҷараёни муқаррарӣ тағйир намеёбад.
    """

    password = serializers.CharField(
        required=False,
        allow_blank=True,
        trim_whitespace=False,
        help_text="Пароли ҷорӣ — ҳатмӣ танҳо ҳангоми иваз кардани дастгоҳи фаъол",
    )


class TOTPConfirmSerializer(serializers.Serializer):
    code = serializers.CharField()


class TOTPDisableSerializer(serializers.Serializer):
    password = serializers.CharField(trim_whitespace=False)


class OTPRequestSerializer(serializers.Serializer):
    purpose = serializers.ChoiceField(choices=OTP_PUBLIC_PURPOSE_CHOICES)
    channel = serializers.ChoiceField(choices=OTP_CHANNEL_CHOICES, default="sms")
    target = serializers.CharField()


class OTPVerifySerializer(OTPRequestSerializer):
    code = serializers.CharField()


# ---------------------------------------------------------------------------
# Сериализаторҳои ҷавоб (response) — ТАНҲО барои ҳуҷҷатнигории OpenAPI.
# Онҳо дар вақти иҷро (runtime) истифода намешаванд ва шакли payload-и
# мавҷударо тағйир намедиҳанд; вазифаашон бартараф кардани огоҳии
# drf-spectacular "unable to guess serializer" барои APIView-ҳо мебошад.
# ---------------------------------------------------------------------------


class AuthCompanyBriefSerializer(serializers.Serializer):
    """Маълумоти мухтасари ширкат дар рӯйхати аъзогиҳои корбар."""

    id = serializers.UUIDField(help_text="ID-и ширкат")
    name = serializers.CharField(help_text="Номи ширкат")
    slug = serializers.CharField(help_text="Slug-и ширкат")
    membership_id = serializers.UUIDField(help_text="ID-и аъзогии корбар дар ин ширкат")
    job_title = serializers.CharField(allow_blank=True, help_text="Вазифаи корбар дар ин ширкат")


class LoginResponseSerializer(serializers.Serializer):
    """Ҷавоби муваффақи воридшавӣ.

    ЭЗОҲ: `refresh` дар ин ҷо НЕСТ — он дар cookie-и HttpOnly (`bh_refresh`)
    фиристода мешавад, то JavaScript (ва бинобар ин XSS) ба он дастрасӣ
    надошта бошад. Ба ҷои он `csrf_token` бармегардад, ки клиент онро дар
    сарлавҳаи `X-CSRF-Token` бармегардонад.
    """

    access = serializers.CharField(help_text="Токени дастрасӣ (кӯтоҳмуддат)")
    csrf_token = serializers.CharField(
        help_text="Қимати CSRF барои сарлавҳаи X-CSRF-Token (double-submit)"
    )
    user = UserSerializer(help_text="Профили корбари воридшуда")
    companies = AuthCompanyBriefSerializer(
        many=True, help_text="Ширкатҳое, ки корбар дар онҳо аъзогии фаъол дорад"
    )


class TokenPairResponseSerializer(serializers.Serializer):
    """Натиҷаи гардиши (rotation) токен.

    Токени нави refresh дар cookie-и HttpOnly гузошта мешавад, на дар бадан.
    """

    access = serializers.CharField(help_text="Токени нави дастрасӣ")
    csrf_token = serializers.CharField(help_text="Қимати нави CSRF")


class LogoutAllResponseSerializer(serializers.Serializer):
    """Натиҷаи хуруҷ аз ҳамаи сессияҳо."""

    revoked = serializers.IntegerField(help_text="Шумораи сессияҳои бекоршуда")


class MeResponseSerializer(serializers.Serializer):
    """Контексти ҷории корбар: профил, ширкати фаъол ва иҷозатҳо."""

    user = UserSerializer(help_text="Профили корбари ҷорӣ")
    current_company_id = serializers.UUIDField(
        allow_null=True, help_text="ID-и ширкати интихобшуда дар сессияи ҷорӣ"
    )
    permissions = serializers.ListField(
        child=serializers.CharField(),
        help_text="Рамзҳои иҷозатҳо дар доираи ширкати ҷорӣ",
    )
    companies = AuthCompanyBriefSerializer(many=True, help_text="Ширкатҳои дастраси корбар")


class MePreferencesResponseSerializer(serializers.Serializer):
    """Профили корбар пас аз навсозии афзалиятҳо.

    Ҷавоб маҳз ҳамон ``UserSerializer``-и ХОНИШ аст, на инъикоси баданиe, ки
    мизоҷ фиристод. Ин қасдан аст: мизоҷ ҳолати ВОҚЕИИ сабтро мебинад, бинобар
    ин майдони нодидагирифташуда (масалан ``email``, ки ин сарҳад ҳеҷ гоҳ
    наменависад) дар ҷавоб бетағйир пайдо мешавад ва «гӯё иваз шуд» намемонад.
    """

    user = UserSerializer(help_text="Профили нави корбар")


class CompanyListResponseSerializer(serializers.Serializer):
    """Рӯйхати ширкатҳое, ки корбар ба онҳо дастрасӣ дорад."""

    results = AuthCompanyBriefSerializer(many=True)


class SelectedCompanySerializer(serializers.Serializer):
    """Ширкати интихобшуда (танҳо id ва ном)."""

    id = serializers.UUIDField(help_text="ID-и ширкат")
    name = serializers.CharField(help_text="Номи ширкат")


class SelectCompanyResponseSerializer(serializers.Serializer):
    """Ҷавоби интихоби ширкат: токени нави дастрасӣ бо контексти ширкат."""

    access = serializers.CharField(help_text="Токени дастрасӣ бо company_id-и нав")
    company = SelectedCompanySerializer(help_text="Ширкати интихобшуда")


class DetailResponseSerializer(serializers.Serializer):
    """Ҷавоби оддии матнӣ (паём барои корбар)."""

    detail = serializers.CharField(help_text="Паёми натиҷа")


class TOTPSetupResponseSerializer(serializers.Serializer):
    """Маълумоти оғози танзими 2FA (TOTP)."""

    secret = serializers.CharField(help_text="Калиди махфии TOTP (base32)")
    provisioning_uri = serializers.CharField(
        help_text="otpauth:// URI барои сканкунӣ дар барномаи authenticator"
    )


class TOTPConfirmResponseSerializer(serializers.Serializer):
    """Рамзҳои барқарорсозӣ, ки пас аз тасдиқи TOTP як маротиба нишон дода мешаванд."""

    recovery_codes = serializers.ListField(
        child=serializers.CharField(), help_text="Рамзҳои якдафъаинаи барқарорсозӣ"
    )


class OTPRequestResponseSerializer(serializers.Serializer):
    """Ҷавоби дархости OTP; `debug_code` танҳо дар режими dev/test бармегардад."""

    detail = serializers.CharField(help_text="Паёми натиҷа")
    debug_code = serializers.CharField(
        required=False,
        help_text="Рамзи OTP — танҳо ҳангоми фаъол будани OTP_EXPOSE_CODE (dev/test)",
    )
