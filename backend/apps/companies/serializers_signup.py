"""Сериализаторҳои бақайдгирӣ ва тасдиқи email (Phase 11.2).

Бадан ҚАСДАН сохти лона-ба-лона дорад (``account`` / ``company`` /
``workspace`` / ``plan_code``): маҳз ҳамин чор блок дар UI чор қадами формаи
ягона мебошанд, ва ҳар хатои валидатсия бо роҳи пурраи майдон
(``account.email``) бармегардад — форма фавран медонад, кадом қадамро кушояд.
Ин ба ҷои чанд дархости серверӣ ЯК дархост аст (§4).
"""

from __future__ import annotations

from rest_framework import serializers

from apps.accounts.models import User


class SignupAccountSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150, allow_blank=True, required=False, default="")
    email = serializers.EmailField()
    # Валидатсияи МАЗМУНИ парол ин ҷо НЕСТ: он аз
    # ``AUTH_PASSWORD_VALIDATORS``-и лоиҳа мегузарад (``services_signup``), то
    # қоида дар ЯК ҷо бошад ва ин ҷо нусхаи дуюми он пайдо нашавад.
    password = serializers.CharField(write_only=True, max_length=128)


class SignupCompanySerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255)
    legal_name = serializers.CharField(max_length=255, allow_blank=True, required=False, default="")
    country = serializers.CharField(max_length=64, allow_blank=True, required=False, default="")
    city = serializers.CharField(max_length=128, allow_blank=True, required=False, default="")
    timezone = serializers.CharField(max_length=64, default="Asia/Dushanbe")
    preferred_language = serializers.ChoiceField(
        choices=User.Language.choices, default=User.Language.TAJIK
    )
    currency = serializers.CharField(max_length=3, default="TJS")


class SignupWorkspaceSerializer(serializers.Serializer):
    slug = serializers.SlugField(max_length=63)
    #: Файли логотипи пеш аз tenant — ниг. эзоҳи ``services_signup.signup``.
    logo_file_id = serializers.UUIDField(required=False, allow_null=True)


class SignupSerializer(serializers.Serializer):
    account = SignupAccountSerializer()
    company = SignupCompanySerializer()
    workspace = SignupWorkspaceSerializer()
    plan_code = serializers.SlugField(max_length=50)


# --- ҷавобҳо -----------------------------------------------------------------
class SignupCompanyOutSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    name = serializers.CharField()
    slug = serializers.CharField()


class SignupSubscriptionOutSerializer(serializers.Serializer):
    plan_code = serializers.CharField()
    status = serializers.CharField()
    trial_ends_at = serializers.DateTimeField(allow_null=True)


class SignupOnboardingOutSerializer(serializers.Serializer):
    status = serializers.CharField()
    current_step = serializers.CharField()
    total = serializers.IntegerField()


class SignupResponseSerializer(serializers.Serializer):
    access = serializers.CharField()
    csrf_token = serializers.CharField()
    user = serializers.DictField()
    company = SignupCompanyOutSerializer()
    subscription = SignupSubscriptionOutSerializer()
    onboarding = SignupOnboardingOutSerializer()
    email_verification_sent = serializers.BooleanField()
    #: Танҳо дар dev/test (``OTP_EXPOSE_CODE``) — дар prod ҳеҷ гоҳ намеояд.
    debug_code = serializers.CharField(required=False)


class VerifyEmailSerializer(serializers.Serializer):
    """``{token}`` ё ``{code}`` — ҳарду бо ҳамон hash муқоиса мешаванд.

    Ду ном қасдан қабул мешавад: линки мактуб ``token``-ро мебарад, формаи
    дастӣ ``code``-ро. Дар база ҳарду ҳамон ``OTPChallenge.code_hash``-анд,
    бинобар ин ду роҳи ҷудои санҷиш лозим нест.
    """

    email = serializers.EmailField(required=False)
    token = serializers.CharField(required=False, allow_blank=True)
    code = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs):
        if not (attrs.get("token") or attrs.get("code")):
            raise serializers.ValidationError({"code": "Рамз ё токени тасдиқ лозим аст."})
        return attrs

    @property
    def secret(self) -> str:
        data = self.validated_data
        return str(data.get("token") or data.get("code") or "")


class ResendVerificationSerializer(serializers.Serializer):
    email = serializers.EmailField(required=False)


class DetailSerializer(serializers.Serializer):
    detail = serializers.CharField()
    debug_code = serializers.CharField(required=False)
