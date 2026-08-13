"""Сарҳади ОММАВИИ бақайдгирӣ ва тасдиқи email (Phase 11.2).

*** ЧАРО ``throttle_classes`` ОШКОРО ЭЪЛОН МЕШАВАД ***

``LoginView`` ва ``InvitationAcceptView`` ``throttle_scope``-и оддӣ доранд,
вале ``throttle_classes`` эълон НАМЕКУНАНД. Дар натиҷа
``routed_throttle_scopes()`` онҳоро НАМЕБИНАД (вай маҳз аз рӯи синфи
throttle-и BuildHub филтр мекунад) ва system check-и ``check_throttle_scopes``
аз болои онҳо мегузарад — яъне калиди фаромӯшшуда дар settings ҳеҷ огоҳӣ
намедиҳад. Ҳамаи view-ҳои ин файл ҳам ``throttle_classes``-и ошкор доранд ва
ҳам scope-ҳояшон ба ``SAAS_SCOPES`` илова шудаанд: ду роҳи мустақил, то
хомӯш мондани сарҳад ғайриимкон бошад.

*** ЧАРО ``PublicScopedRateThrottle`` ***

Дар signup tenant ҳанӯз ВУҶУД НАДОРАД, бинобар ин калиди сатил амалан ба IP
меафтад — маҳз рафтори дурусти саҳифаи бақайдгирӣ. Ҳамон синф пас аз он ки
tenant пайдо шуд (ҳолати `resend` барои корбари воридшуда) сатили дақиқтар
медиҳад, бе тағйири код.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.serializers import UserSerializer
from apps.authentication import cookies
from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.throttling import PublicScopedRateThrottle, ThrottleScope

from . import services_signup
from .onboarding_steps import ONBOARDING_STEPS
from .serializers_signup import (
    DetailSerializer,
    ResendVerificationSerializer,
    SignupResponseSerializer,
    SignupSerializer,
    VerifyEmailSerializer,
)

SIGNUP_TAG = "saas-signup"


class SignupView(APIView):
    """``POST /api/v1/signup/`` — аз меҳмон то ширкати кории тайёр.

    ``@idempotent`` ин ҷо ҲАТМӢ аст (бе ``required=False``): дукарата пахш
    кардани тугмаи «Сохтан» ё такрори шабакавӣ метавонист ДУ tenant-и пурра
    созад — гаронтарин такрори системаи мо. Frontend бо ҳар кӯшиши форма як
    ``Idempotency-Key`` месозад ва такрори он ҳамон ҷавоби аввалро мегирад.
    """

    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes = [PublicScopedRateThrottle]
    throttle_scope = ThrottleScope.SAAS_SIGNUP

    @extend_schema(
        tags=[SIGNUP_TAG],
        summary="Бақайдгирии ширкати нав (як дархост)",
        request=SignupSerializer,
        responses={201: SignupResponseSerializer},
    )
    @idempotent("saas_signup")
    def post(self, request):
        data = SignupSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        result = services_signup.signup(
            account=data.validated_data["account"],
            company=data.validated_data["company"],
            workspace=data.validated_data["workspace"],
            plan_code=data.validated_data["plan_code"],
            request=request,
        )
        subscription = result["subscription"]
        onboarding = result["onboarding"]
        payload = {
            "access": result["access"],
            "user": UserSerializer(result["user"]).data,
            "company": {
                "id": str(result["company"].id),
                "name": result["company"].name,
                "slug": result["company"].slug,
            },
            "subscription": {
                "plan_code": subscription.plan_code,
                "status": subscription.status,
                # ``isoformat()``, на объекти ``datetime``: ҷавоби ин view дар
                # ``IdempotencyRecord.response_body`` (JSONField) нигоҳ дошта
                # мешавад ва такрори дархост маҳз ҳамон баданро баргардонад.
                # Объекти хом ҳангоми сабт ба ``TypeError`` мебурд — яъне
                # идемпотентӣ маҳз дар ҳолати муваффақ мешикаст.
                "trial_ends_at": (
                    subscription.trial_ends_at.isoformat()
                    if subscription.trial_ends_at is not None
                    else None
                ),
            },
            "onboarding": {
                "status": onboarding.status,
                "current_step": onboarding.current_step,
                "total": len(ONBOARDING_STEPS),
            },
            "email_verification_sent": True,
        }
        if result["verification_code"] is not None:  # танҳо dev/test
            payload["debug_code"] = result["verification_code"]
        response = Response(payload, status=201)
        # Refresh ҳамеша дар cookie-и HttpOnly меравад — ҳамон қарордоди
        # ``LoginView``: JavaScript ба он дастрасӣ надорад.
        response.data["csrf_token"] = cookies.set_auth_cookies(response, result["refresh"])
        return response


class _EmailBoundView(APIView):
    """Асоси ду view-и тасдиқ: email аз бадан ё аз корбари воридшуда.

    Сарҳад ҳам барои меҳмон (линки мактуб дар браузери дигар) ва ҳам барои
    корбари воридшуда кор мекунад, бинобар ин ``authentication_classes``
    пешфарз мемонад ва иҷозат ``AllowAny`` аст.
    """

    permission_classes = [AllowAny]
    throttle_classes = [PublicScopedRateThrottle]
    throttle_scope = ThrottleScope.SAAS_VERIFY_EMAIL

    @staticmethod
    def resolve_email(request, provided: str | None) -> str:
        if provided:
            return provided
        user = getattr(request, "user", None)
        if user is not None and getattr(user, "is_authenticated", False):
            return user.email
        raise err.ValidationError(
            "Email лозим аст.",
            details=[{"field": "email", "code": "required", "message": "email лозим аст."}],
        )


class VerifyEmailView(_EmailBoundView):
    """``POST /api/v1/signup/verify-email/`` — ``{token}`` ё ``{code}``."""

    @extend_schema(
        tags=[SIGNUP_TAG],
        summary="Тасдиқи email пас аз бақайдгирӣ",
        request=VerifyEmailSerializer,
        responses={200: DetailSerializer},
    )
    def post(self, request):
        data = VerifyEmailSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        email = self.resolve_email(request, data.validated_data.get("email"))
        services_signup.verify_email(email=email, code=data.secret, request=request)
        return Response({"detail": "Email тасдиқ шуд."})


class ResendVerificationView(_EmailBoundView):
    """``POST /api/v1/signup/resend-verification/`` — рамзи нав."""

    @extend_schema(
        tags=[SIGNUP_TAG],
        summary="Фиристодани такрории рамзи тасдиқи email",
        request=ResendVerificationSerializer,
        responses={200: DetailSerializer},
    )
    def post(self, request):
        from apps.accounts.models import User
        from apps.common.utils import normalize_email

        data = ResendVerificationSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        email = self.resolve_email(request, data.validated_data.get("email"))
        user = User.objects.filter(email=normalize_email(email)).first()
        payload = {"detail": "Агар чунин ҳисоб бошад, рамз фиристода шуд."}
        # Ҷавоб барои ҳисоби НАБУДА ҳамон аст — вагарна ин endpoint ба
        # рӯйхатбарории email-ҳои сабтшуда табдил меёфт.
        if user is not None and user.email_verified_at is None:
            _challenge, exposed = services_signup.issue_email_verification(user, request=request)
            if exposed is not None:  # танҳо dev/test
                payload["debug_code"] = exposed
        return Response(payload)
