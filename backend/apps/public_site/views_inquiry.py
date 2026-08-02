"""View-ҳои қабули дархостҳои оммавӣ (Phase 4.9).

Сарҳади БЕ auth: ҳамон намунаи ``views_public.PublicSiteBaseView`` —
tenant аз host/slug ҳал мешавад, танҳо сайти published+enabled кор мекунад.
Фарқи муҳим аз endpoint-ҳои хондан:

* ``POST`` танҳо; ҳеҷ ETag ва ҳеҷ cache — ҷавоб ба ҳар дархост нав аст ва
  ``Cache-Control: no-store`` мегирад, вагарна proxy метавонист рақами
  истиноди як меҳмонро ба меҳмони дигар нишон диҳад;
* дарвозаи feature: ``feature_contact_form`` барои муроҷиат ва
  ``feature_reservations`` барои дархости банд. Хомӯш → 404 (на 403): вуҷуд
  доштани endpoint-и хомӯш худаш маълумот дар бораи танзимоти tenant медод;
* scope-и алоҳидаи throttle (``public_inquiry``) — навиштан аз хондан ҷудо
  маҳдуд мешавад. Ин қабати ДУЮМ аст; қабати аслӣ ``antispam.enforce_rate_limits``
  мебошад, ки аз рӯи телефон низ маҳдуд мекунад ва ба IP-и SSR наметобад.
  Сатили throttle аз рӯи ҷуфти tenant+IP шумурда мешавад (ниг.
  ``PublicScopedRateThrottle``), бинобар ин формаи сайти як ширкат формаи
  ширкати дигарро намебандад.

**201 ва 200.** Сатри нав — 201, такрори идемпотентӣ — 200 бо ҲАМОН бадана.
Дархости хомӯшона партофташуда (honeypot) — 202: он на сохта шуд ва на
такрор аст, ва рамзи ҷудогона ба мониторинг имкон медиҳад чунин ҳолатҳоро
бишуморад. Барои худи фиристанда ҳар се ҳолат як хел менамояд.
"""

from __future__ import annotations

from typing import Any

from drf_spectacular.utils import extend_schema
from rest_framework.request import Request
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.throttling import ThrottleScope
from apps.public_site import services_inquiry
from apps.public_site.serializers_inquiry import (
    PublicInquiryCreateSerializer,
    PublicReservationRequestCreateSerializer,
    PublicSubmissionResponseSerializer,
    submission_payload,
)
from apps.public_site.views_public import PublicSiteBaseView

#: Ҷавоби форма ҳеҷ гоҳ cache намешавад — на дар браузер, на дар proxy.
_NO_STORE = {
    "Cache-Control": "private, no-store, max-age=0",
    "Pragma": "no-cache",
    "X-Robots-Tag": "noindex, nofollow",
}


class PublicSubmissionBaseView(PublicSiteBaseView):
    """Асоси ҳарду форма: дарвозаи feature, throttle, ҷавоби бе cache."""

    #: Scope-и алоҳида. Агар калиди он дар ``DEFAULT_THROTTLE_RATES`` набошад,
    #: endpoint БЕҲИМОЯ намемонад: ``BaseScopedRateThrottle.get_rate`` ба
    #: rate-и эҳтиётӣ мегузарад ва ``log.error`` менависад. Ҳадди дурусти
    #: истеҳсолиро ҳамоно танзимот муайян мекунад — тести
    #: ``tests/test_public_throttling.py`` мавҷудияти калидро талаб мекунад.
    throttle_scope = ThrottleScope.PUBLIC_INQUIRY

    #: Номи парчами feature дар ``PublicSiteSettings``.
    feature_flag: str = ""
    #: Сабаби 404 ҳангоми хомӯш будани feature (барои ``details``).
    disabled_reason: str = ""

    def get_submission_context(self, request: Request) -> tuple[Any, str]:
        resolved, locale = self.get_public_context(request)
        if not getattr(resolved.site, self.feature_flag, False):
            raise err.NotFound(
                "Form is not available.",
                details={"reason": self.disabled_reason},
            )
        return resolved, locale

    def respond(self, result: Any) -> Response:
        """201 / 200 / 202 — ниг. docstring-и модул."""
        data = dict(PublicSubmissionResponseSerializer(submission_payload(result)).data)
        if result.silent:
            status = 202
        elif result.created:
            status = 201
        else:
            status = 200
        return Response(data, status=status, headers=_NO_STORE)


class PublicInquiryCreateView(PublicSubmissionBaseView):
    """``POST /api/public/v1/inquiries/`` — формаи муроҷиати оммавӣ."""

    feature_flag = "feature_contact_form"
    disabled_reason = "PUBLIC_CONTACT_FORM_DISABLED"

    @extend_schema(
        tags=["public-inquiry"],
        operation_id="public_inquiry_create",
        request=PublicInquiryCreateSerializer,
        responses=PublicSubmissionResponseSerializer,
        description=(
            "Муроҷиати оммавӣ аз формаи сайт. Ризоият ҲАТМИСТ. Квартира ва "
            "лоиҳа танҳо бо `public_slug` зикр мешаванд (ID-и хом қабул "
            "намешавад). Дархост дар CRM занҷири Contact → Lead → UnitInterest "
            "→ Activity месозад. Ҷавоб танҳо рақами истинод ва калидҳои i18n "
            "дорад — ҳеҷ маълумот дар бораи ҳолати квартира. Такрори ҳамон "
            "форма сатри нав НАМЕСОЗАД (200 бо ҳамон рақам). Хатоҳо: 400 "
            "`validation_error`, 404 `not_found` (форма хомӯш) / "
            "`apartment_not_public`, 404 `tenant_not_found` / "
            "`site_not_published`, 429 `rate_limited`."
        ),
    )
    def post(self, request: Request) -> Response:
        resolved, locale = self.get_submission_context(request)
        serializer = PublicInquiryCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = services_inquiry.submit_inquiry(
            company=resolved.company,
            site=resolved.site,
            locale=locale,
            payload=serializer.validated_data,
            request=request,
        )
        return self.respond(result)


class PublicReservationRequestCreateView(PublicSubmissionBaseView):
    """``POST /api/public/v1/reservation-requests/`` — дархости банд.

    ДИҚҚАТ: ин endpoint банд НАМЕСОЗАД ва ҳолати квартираро тағйир НАМЕДИҲАД.
    Он танҳо дархостро сабт мекунад; банди воқеӣ пас аз тасдиқи менеҷер
    тавассути ``services_inquiry.convert_reservation_request`` сохта мешавад.
    """

    feature_flag = "feature_reservations"
    disabled_reason = "PUBLIC_RESERVATIONS_DISABLED"

    @extend_schema(
        tags=["public-inquiry"],
        operation_id="public_reservation_request_create",
        request=PublicReservationRequestCreateSerializer,
        responses=PublicSubmissionResponseSerializer,
        description=(
            "Дархости банди квартира аз сайти оммавӣ. Банди тасдиқшуда СОХТА "
            "НАМЕШАВАД: дархост ҳолати `new` мегирад ва то тасдиқи менеҷер "
            "ҳолати квартира тағйир намеёбад. `apartment` (public_slug) "
            "ҲАТМИСТ; квартираи нанашршуда ё аз tenant-и дигар 404 медиҳад. "
            "Агар квартира аллакай банд/фурӯхта бошад, ҷавоб ҲАМОН ҷавоби "
            "муваффақият аст — сарҳади оммавӣ ҳолати инвентарро ошкор "
            "намекунад. Хатоҳо: 400 `validation_error`, 404 `not_found` "
            "(feature хомӯш) / `apartment_not_public`, 429 `rate_limited`."
        ),
    )
    def post(self, request: Request) -> Response:
        resolved, locale = self.get_submission_context(request)
        serializer = PublicReservationRequestCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = services_inquiry.submit_reservation_request(
            company=resolved.company,
            site=resolved.site,
            locale=locale,
            payload=serializer.validated_data,
            request=request,
        )
        return self.respond(result)
