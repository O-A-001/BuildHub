"""Розигии маркетингӣ ва бекоркунии обуна — дарвоза дар қабати ФИРИСТОДАН.

*** МАСЪАЛАЕ, КИ ИН МОДУЛ ҲАЛ МЕКУНАД ***

``CRMContact.marketing_consent`` аз чор роҳ пур мешавад (форма аз сайт, CRM API,
API-и берунӣ ``/api/ext/v1/``, табдили lead) ва аудити Phase 14 нишон дод, ки
**ҳеҷ ҷои код онро намехонад**. Ҷустуҷӯи калимаҳои ``unsubscribe``/``opt_out``
дар тамоми лоиҳа сифр натиҷа дод. Яъне: розигӣ ҷамъоварӣ мешуд, вале ба ҳеҷ
чиз таъсир намерасонд ва роҳи бекор кардани он умуман вуҷуд надошт.

*** ЧАРО ДАРВОЗА ДАР ҚАБАТИ ФИРИСТОДАН АСТ, НА ДАР UI ***

Чекбокси «танҳо ба розишудагон фирист» дар экрани хабарнома як хати дифоъ аст
ва ҳамон лаҳза убур мешавад, ки роҳи ДУЮМ пайдо шавад: содироти рӯйхат ба
CSV, автоматизатсияи «ба ҳамаи lead-ҳои ҳафтаи гузашта фирист», интегратсияи
берунӣ, ё скрипти яквақтаи маркетолог. Ҳар яке аз онҳо UI-ро намебинад.

Аз ин рӯ ягона ҷои санҷиш ҳамин ҷост ва он аз ``require_marketing_consent``
ИСТИСНО мепартояд — на ``False`` бармегардонад. Қимати бозгашти нодида
монданашуда хатои хомӯш аст; истисно нест.

*** ҚОИДАИ ЯГОНА ***

Паёми маркетингӣ танҳо ба гирандае меравад, ки ҲАР СЕ шарт дорад:

1. ``marketing_consent=True`` — розигии ошкор;
2. ``consent_at IS NOT NULL`` — розигӣ САНА дорад (розигии бе сана исбот
   намешавад; дар сатҳи база бо ``ck_crm_contact_marketing_consent_dated``
   низ манъ карда шудааст);
3. ``MarketingOptOut.unsubscribed_at IS NULL`` барои ҲАМОН нуқтаи тамос —
   яъне обуна баъдтар бекор нашудааст.

Огоҳиномаи ТРАНЗАКСИОНӢ (рамзи OTP, ҳисобнома, тасдиқи ҳуҷҷат) аз ин қоида
комилан ОЗОД аст ва ҳеҷ гоҳ аз ин модул намегузарад — ниг.
``NotificationCategory``/``MANDATORY_CATEGORIES`` дар ``services_gate.py``.
Ҳамроҳ кардани ин ду маънои онро дошт, ки муштарии аз хабарнома даст кашида
рамзи вуруди худро намегирад.

*** КОДҲОИ ХАТО ***

Коди ``message_consent_required`` (403) аз реестри муштараки
``apps/common/api/errors.py`` (мавҷи §W0-B) гирифта мешавад — коди нав ин ҷо
СОХТА намешавад. Сабаби дақиқ дар ``details.reason`` меравад
(``marketing_consent_missing``, ``marketing_unsubscribed``, …) ва рӯйхати
``ConsentReason`` устувор аст: мизоҷ метавонад ба он такя кунад.

``details`` ҳеҷ гоҳ e-mail ё телефон дар бар намегирад — ҷавоби хато ба log ва
ба Sentry меравад ва он ҷо ҷои маълумоти шахсӣ нест (ҳамон қарордоди
``MessageConsentRequired``).

*** НУҚТАИ ВАСЛ БО РЕЕСТРИ ҚОЛАБҲО ***

``apps/notifications/templates.py`` (мавҷи §W0-B) реестри ``TEMPLATE_REGISTRY``
ва ``TemplateCategory`` (``transactional``/``marketing``)-ро дорад. Ин модул
нусхаи дуюми он реестрро НАМЕСОЗАД: ``template_requires_consent`` худи
ҳамон реестрро мехонад ва танҳо ``category == marketing``-ро ба дарвоза
мебарад. Import ихтиёрӣ аст, то тартиби мавҷҳо ҳеҷ гоҳ ин модулро нашиканад.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any, Final
from urllib.parse import quote

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone
from django.utils.crypto import salted_hmac

from apps.common import exceptions as err
from apps.common.utils import normalize_email, normalize_phone
from apps.common.utils.security import hash_token

from .models import MarketingOptOut

log = logging.getLogger("buildhub.notifications")

__all__ = [
    "ConsentReason",
    "MarketingAudience",
    "MarketingConsentDenied",
    "MarketingRecipient",
    "UnsubscribeTokenInvalid",
    "build_unsubscribe_url",
    "confirm_unsubscribe_token",
    "is_unsubscribed",
    "issue_unsubscribe_token",
    "require_marketing_consent",
    "require_template_consent",
    "template_requires_consent",
    "unsubscribe",
    "unsubscribe_url_base",
    "unsubscribe_url_for",
    "unsubscribe_urls_for",
]


class ConsentReason:
    """Сабабҳои УСТУВОРИ рад — ба ``details.reason`` ва ба log мераванд."""

    #: Гиранда умуман ҳеҷ нуқтаи тамос надорад (email ва телефон ҳарду холӣ).
    NO_CONTACT_POINT: Final = "marketing_no_contact_point"
    #: ``marketing_consent=False`` — розигӣ дода нашудааст.
    CONSENT_MISSING: Final = "marketing_consent_missing"
    #: Байрақ ҳаст, вале ``consent_at`` нест — розигии беэътибор.
    CONSENT_UNDATED: Final = "marketing_consent_undated"
    #: Обуна бекор карда шудааст.
    UNSUBSCRIBED: Final = "marketing_unsubscribed"
    #: Токени бекоркунӣ ба ҳеҷ сатр рост намеояд.
    TOKEN_INVALID: Final = "unsubscribe_token_invalid"


class MarketingConsentDenied(err.MessageConsentRequired):
    """Паёми маркетингӣ ба ин гиранда фиристода намешавад.

    Аз ``MessageConsentRequired``-и реестри муштарак (403,
    ``message_consent_required``) мерос мегирад ва танҳо ``details.reason``-ро
    илова мекунад. Синфи ҶУДО лозим аст, то даъваткунанда маҳз ҳамин ҳолатро
    аз хатоҳои дигари домен ҷудо карда тавонад (``except
    MarketingConsentDenied``), вале мизоҷи HTTP ҳамон коди ягонаро мебинад.

    403, на 422: ин манъи ҲУҚУҚист. Мизоҷ бадани дархостро ислоҳ карда
    наметавонад — ягона роҳ гирифтани розигии ошкор аст.
    """

    default_message = "Ин гиранда ба паёми маркетингӣ розигӣ надодааст."

    def __init__(self, reason: str, **kwargs: Any) -> None:
        self.reason = reason
        details = dict(kwargs.pop("details", None) or {})
        details.setdefault("category", "marketing")
        details.setdefault("reason", reason)
        super().__init__(details=details, **kwargs)


class UnsubscribeTokenInvalid(err.AppError):
    """Токени бекоркунӣ ба ҳеҷ сатр рост намеояд.

    Коди УМУМИИ ``not_found`` (404), на коди домен: ҳамон ҷавоб барои токени
    комилан ихтироъшуда, барои токени кӯҳнаи ҳазфшуда ва барои токени ширкати
    дигар меравад. Коди мушаххастар ба ин сарҳади БЕ AUTH имкони фарқ кардани
    «токен вуҷуд надорад» аз «токен ҳаст, вале аз они шумо нест» медод — яъне
    оракули мавҷудият.
    """

    code = err.ErrorCode.NOT_FOUND
    http_status = 404
    default_message = "Истиноди бекоркунӣ эътибор надорад."

    def __init__(self, **kwargs: Any) -> None:
        self.reason = ConsentReason.TOKEN_INVALID
        details = dict(kwargs.pop("details", None) or {})
        details.setdefault("reason", ConsentReason.TOKEN_INVALID)
        super().__init__(details=details, **kwargs)


@dataclass(frozen=True)
class MarketingRecipient:
    """Гиранда дар шакли БЕТАРАФ аз модел.

    Ҳамон қарори ``services_gate.ChannelPreference``: дарвоза набояд донад, ки
    сатр ``CRMContact`` аст, ``CustomerProfile`` ё танҳо як e-mail аз рӯйхати
    воридотӣ. Ҳар се тавассути ``MarketingAudience.recipient_of`` ба ҳамин
    сохтори оддӣ табдил меёбанд.
    """

    email: str = ""
    phone: str = ""
    consent: bool = False
    consent_at: Any = None

    @property
    def has_contact_point(self) -> bool:
        return bool(self.email or self.phone)


def _normalized(email: str = "", phone: str = "") -> tuple[str, str]:
    return normalize_email(email or ""), normalize_phone(phone or "")


class MarketingAudience:
    """Қоидаи ЯГОНАи «ба кӣ паёми маркетингӣ мебарояд».

    Синф аст, на функсияи озод, то ҳамаи се шарт дар як ҷо бошанд ва ҳеҷ кас
    натавонад «нисфи» қоидаро истифода барад (масалан танҳо ``consent``-ро
    санҷад ва бекоркуниро фаромӯш кунад — маҳз ҳамин хато дар аксари
    системаҳо рӯй медиҳад).
    """

    def __init__(self, company) -> None:
        self.company = company

    # --- табдили гиранда -----------------------------------------------------
    @staticmethod
    def recipient_of(target: Any) -> MarketingRecipient:
        """Ҳар шакли гирандаро ба ``MarketingRecipient`` табдил медиҳад.

        Сатри оддӣ ҳамчун e-mail ё телефон хонда мешавад ва розигии он НОМАЪЛУМ
        аст — яъне ``consent=False``. Ин қасдан аст: «фиристодан ба рӯйхати
        сатрҳо» набояд роҳи осони убури розигӣ шавад.
        """
        if isinstance(target, MarketingRecipient):
            return target
        if isinstance(target, str):
            value = target.strip()
            if "@" in value:
                return MarketingRecipient(email=normalize_email(value))
            return MarketingRecipient(phone=normalize_phone(value))
        email, phone = _normalized(
            getattr(target, "email", "") or "",
            getattr(target, "primary_phone", "") or getattr(target, "phone", "") or "",
        )
        return MarketingRecipient(
            email=email,
            phone=phone,
            consent=bool(getattr(target, "marketing_consent", False)),
            consent_at=getattr(target, "consent_at", None),
        )

    # --- худи қоида ----------------------------------------------------------
    def denial_reason(self, target: Any) -> str:
        """``""`` агар иҷозат бошад; вагарна коди ``ConsentReason``.

        Тартиб МАЪНОДОР аст: аввал набудани нуқтаи тамос (ҳеҷ чиз фиристодан
        мумкин нест), баъд розигӣ, баъд санаи он ва танҳо дар охир бекоркунӣ —
        то ҷустуҷӯи база танҳо вақте иҷро шавад, ки ду шарти аввал гузаштаанд.
        """
        recipient = self.recipient_of(target)
        if not recipient.has_contact_point:
            return ConsentReason.NO_CONTACT_POINT
        if not recipient.consent:
            return ConsentReason.CONSENT_MISSING
        if recipient.consent_at is None:
            return ConsentReason.CONSENT_UNDATED
        if is_unsubscribed(company=self.company, email=recipient.email, phone=recipient.phone):
            return ConsentReason.UNSUBSCRIBED
        return ""

    def allows(self, target: Any) -> bool:
        return not self.denial_reason(target)

    def filter(self, targets: Any) -> list[Any]:
        """Аз ҳар iterable танҳо гирандагони иҷозатдодашударо мемонад."""
        return [target for target in targets if self.allows(target)]


def require_marketing_consent(target: Any, *, company) -> MarketingRecipient:
    """Дарвоза: агар қоида иҷозат надиҳад — ИСТИСНО.

    Маҳз функсияи истиснопартоянда қабати ҳатмии фиристодан аст. ``allows()``
    барои филтр кардани рӯйхат хуб аст, вале дар роҳи фиристодани ЯК паём
    қимати бозгашт метавонад нодида монад — истисно наметавонад.
    """
    audience = MarketingAudience(company)
    reason = audience.denial_reason(target)
    if reason:
        raise MarketingConsentDenied(reason)
    return audience.recipient_of(target)


# --- бекоркунии обуна ---------------------------------------------------------
def _lookup(*, company, email: str, phone: str) -> MarketingOptOut | None:
    """Сатри нуқтаи тамос дар доираи ҲАМИН ширкат.

    Ҷустуҷӯ бо ``OR``: як сатр метавонад ҳам email, ҳам телефон дошта бошад ва
    гиранда бо яке аз онҳо шинохта мешавад.
    """
    company_id = getattr(company, "pk", company)
    if company_id is None:
        return None
    queryset = MarketingOptOut.objects.filter(company_id=company_id)
    if email and phone:
        from django.db.models import Q

        return queryset.filter(Q(email=email) | Q(phone=phone)).order_by("created_at").first()
    if email:
        return queryset.filter(email=email).first()
    if phone:
        return queryset.filter(phone=phone).first()
    return None


def is_unsubscribed(*, company, email: str = "", phone: str = "") -> bool:
    """Оё ин нуқтаи тамос дар ҲАМИН ширкат обунаро бекор кардааст."""
    email, phone = _normalized(email, phone)
    if not email and not phone:
        return False
    row = _lookup(company=company, email=email, phone=phone)
    return bool(row and row.unsubscribed_at is not None)


#: Намаки ``salted_hmac`` барои ҳосил кардани токен — ниг. ``_derived_token``.
#:
#: Сатр УСТУВОР аст ва ҳеҷ гоҳ тағйир дода намешавад: тағйири он ҳамаи
#: истинодҳои фиристодашударо якбора беэътибор мекунад.
TOKEN_KEY_SALT: Final = "apps.notifications.services_consent.unsubscribe"


def _derived_token(row: MarketingOptOut) -> str:
    """Токени ТАКРОРАН ҲИСОБШАВАНДА барои як сатри ``MarketingOptOut``.

    *** МАСЪАЛАЕ, КИ ИН ФУНКСИЯ ҲАЛ МЕКУНАД ***

    Нусхаи пешинаи ``issue_unsubscribe_token`` токени ТАСОДУФӢ месохт ва танҳо
    hash-и онро нигоҳ медошт. Барои сатри НАВ ин кор мекард, вале барои сатри
    МАВҶУДА токени хом дигар барқарор намешуд ва функсия ``None``
    бармегардонд. Оқибати амалӣ: **кампанияи ДУЮМ ба ҳамон гиранда мактуберо
    мефиристод, ки дар он истиноди «бекор кардани обуна» умуман набуд** —
    ҳамон вайронкунии GDPR/CAN-SPAM, ки худи ин модул барои бастани он сохта
    шудааст. Худи docstring-и кӯҳна инро ҳамчун «ваъдаи иҷронашуда» эътироф
    мекард.

    Ҳалли он: токен аз ``SECRET_KEY`` ва идентификатори ҳамон сатр ҲОСИЛ
    мешавад. Хосиятҳо:

    * **Устувор** — ҳамон сатр ҳамеша ҳамон токенро медиҳад, яъне истиноди
      паёми кӯҳна кор мекунад (талаби docstring-и модели ``MarketingOptOut``).
    * **Барқароршаванда** — ҳар фиристодани нав онро аз нав ҳисоб мекунад ва
      ҳеҷ гоҳ бе истинод намемонад.
    * **Ошкорнашаванда** — ``pk`` бе ``SECRET_KEY`` ҳеҷ чиз намедиҳад, ва аз
      худи токен на ширкат, на e-mail барқарор карда намешавад.

    ``token_hash`` ҳамчун ЯГОНА роҳи ҷустуҷӯ мемонад (``_row_for_token``), яъне
    сарҳади оммавӣ тағйир намеёбад ва ҳеҷ токени хом дар база нигоҳ дошта
    намешавад.

    【НАРХИ ОШКОР】Тағйири ``SECRET_KEY`` ҳамаи истинодҳои фиристодашударо
    беэътибор мекунад. Ин ҳамон нархест, ки ҳар токени ба ``SECRET_KEY``
    бастаи лоиҳа медиҳад (``PasswordResetTokenGenerator``-и худи Django низ),
    ва он аз хатари «истиноди бекоркунӣ умуман нест» ба маротиб хурдтар аст.
    """
    return salted_hmac(TOKEN_KEY_SALT, str(row.pk), algorithm="sha256").hexdigest()


def issue_unsubscribe_token(
    *, company, email: str = "", phone: str = "", source: str = ""
) -> tuple[MarketingOptOut, str]:
    """Токени УСТУВОРИ бекоркунӣ барои як нуқтаи тамос.

    ``(row, raw_token)`` бармегардонад ва ``raw_token`` ҲАМЕША пур аст — ҳам
    барои сатри нав, ҳам барои сатри аллакай мавҷуда. Ниг. ``_derived_token``
    барои сабаби ин тағйир (қаблан сатри мавҷуда ``None`` мегирифт ва мактуби
    дуюм бе истинод мерафт).

    Сатри МЕРОСӢ, ки ҳанӯз токени тасодуфии нусхаи кӯҳнаро дорад, ҳангоми
    аввалин даъват ба шакли ҳосилшаванда мегузарад. Ин бехатар аст ва санҷида
    шуд: то ин мавҷ ``issue_unsubscribe_token`` ТАНҲО аз тестҳо даъват мешуд,
    яъне ҳеҷ токени кӯҳна ҳеҷ гоҳ ба ҳеҷ гиранда нарафтааст.
    """
    email, phone = _normalized(email, phone)
    if not email and not phone:
        raise MarketingConsentDenied(ConsentReason.NO_CONTACT_POINT)

    existing = _lookup(company=company, email=email, phone=phone)
    if existing is not None:
        return existing, _ensure_derived_token(existing)

    row = MarketingOptOut(company=company, email=email, phone=phone, source=source)
    # ``UUIDModel`` калидро дар Python месозад, бинобар ин токен ПЕШ аз
    # ``INSERT`` ҳисоб карда мешавад ва ҳеҷ навсозии дуюм лозим намеояд.
    raw = _derived_token(row)
    row.token_hash = hash_token(raw)
    try:
        with transaction.atomic():
            row.save()
    except IntegrityError:
        # Мусобиқа: ду фиристодани ҳамзамон барои ҳамон нуқтаи тамос. Ғолиб
        # сатри аллакай сохташуда аст — ҳамон намунаи ``resolve_contact``.
        raced = _lookup(company=company, email=email, phone=phone)
        if raced is None:
            raise
        return raced, _ensure_derived_token(raced)
    return row, raw


def _ensure_derived_token(row: MarketingOptOut) -> str:
    """Токени ҳосилшаванда; сатри мероси тасодуфиро як бор мекӯчонад."""
    raw = _derived_token(row)
    expected = hash_token(raw)
    if row.token_hash != expected:
        row.token_hash = expected
        row.save(update_fields=["token_hash", "updated_at"])
    return raw


# =============================================================================
# ИСТИНОДИ ОММАВИИ «БЕКОР КАРДАНИ ОБУНА»
# =============================================================================
#: Номи танзимоти асоси истинод — ниг. ``unsubscribe_url_base``.
UNSUBSCRIBE_URL_SETTING: Final = "MARKETING_UNSUBSCRIBE_URL_BASE"

#: Роҳи саҳифаи оммавӣ дар панели идоракунӣ (``app/unsubscribe/page.tsx``).
UNSUBSCRIBE_PATH: Final = "/unsubscribe"


def unsubscribe_url_base() -> str:
    """Асоси истиноди оммавии бекоркунӣ — БЕ ``Host``-и дархост.

    *** ЧАРО АЗ ``Host`` ГИРИФТА НАМЕШАВАД ***

    Ҳамон қоидаи ``PORTAL_ACTIVATION_URL_BASE``/``PASSWORD_RESET_URL_BASE``
    (``config/settings/base.py``): ``ALLOWED_HOSTS`` wildcard-и tenant дорад,
    бинобар ин ``Host: attacker.localhost`` истиноди воқеиро ба домени бегона
    мефиристод. Асос ҳамеша аз танзимот меояд.

    *** ЧАРО FALLBACK АЗ ``PASSWORD_RESET_URL_BASE`` ***

    Калиди ``MARKETING_UNSUBSCRIBE_URL_BASE`` ҷои худро дар
    ``config/settings/base.py`` мегирад — вале он файл дар ҳамин мавҷ ба
    агенти дигар тааллуқ дорад ва даст расондан ба он манъ аст. Бе fallback
    мактуби маркетингӣ то он лаҳза бе истинод мемонд, яъне маҳз ҳамон
    камбудии ҳуқуқӣ идома меёфт.

    Fallback асоси ҳамон панели КОРМАНДРО (``PASSWORD_RESET_URL_BASE`` →
    ``http://host/reset-password``) мегирад ва қисми охирини роҳро бо
    ``/unsubscribe`` иваз мекунад — саҳифаи оммавӣ дар ҳамон Next.js app
    зиндагӣ мекунад ва ҳамон қарордоди ``?token=``-ро истифода мебарад.

    Қарзи ОШКОР (дар ҳисоботи мавҷ низ сабт шуд): пас аз озод шудани
    ``base.py`` бояд калиди ошкор ва дарвозаи ``production.py`` илова шаванд —
    вагарна дар истеҳсол fallback метавонад ба хости нодуруст расад.
    """
    explicit = str(getattr(settings, UNSUBSCRIBE_URL_SETTING, "") or "").strip()
    if explicit:
        return explicit.rstrip("/")
    reset_base = str(getattr(settings, "PASSWORD_RESET_URL_BASE", "") or "").strip().rstrip("/")
    if not reset_base:
        return ""
    origin, _, _tail = reset_base.rpartition("/")
    return f"{origin or reset_base}{UNSUBSCRIBE_PATH}"


def build_unsubscribe_url(raw_token: str) -> str:
    """``<асос>?token=<токен>`` ё ``""`` агар асос танзим нашуда бошад.

    Токен ба ``query string`` меравад, на ба сегменти роҳ — ҳамон қарордоди
    ``build_activation_url``: саҳифаи Next.js онро бо ``useSearchParams()``
    мехонад ва сегменти динамикӣ (``[token]``) надорад.
    """
    token = str(raw_token or "").strip()
    base = unsubscribe_url_base()
    if not token or not base:
        return ""
    return f"{base}?token={quote(token, safe='')}"


def unsubscribe_urls_for(*, company, emails, source: str = "") -> dict[str, str]:
    """Истиноди бекоркунӣ барои РӮЙХАТИ e-mail — бо ЯК пурсиши ҷустуҷӯ.

    Калиди натиҷа маҳз ҳамон сатрест, ки даъваткунанда дод (на шакли
    нормализатсияшуда): партия ``_Target.email``-и хомро дар даст дорад ва
    набояд қоидаи нормализатсияро такрор кунад — ниг. ``_normalized``.

    *** ЧАРО ФУНКСИЯИ ПАРТИЯВӢ ЛОЗИМ ШУД ***

    ``unsubscribe_url_for`` барои ҳар гиранда як ``SELECT`` мезад. Дар эълони
    5 000-нафара ин 5 000 пурсиши иловагӣ болои ҳамон қадар пурсиши розигӣ буд.
    Ин ҷо сатрҳои МАВҶУДА як бор гирифта мешаванд ва танҳо барои гирандаи нав
    ``INSERT`` меравад.

    Гирандаи бе e-mail ва хатои сохтани сатр хомӯшона партофта мешаванд:
    ``services_bulk`` худаш қарор мегирад, ки бе истинод мактуб НАФИРИСТАД.
    """
    wanted: dict[str, str] = {}
    for raw in emails:
        normalized, _phone = _normalized(str(raw or ""), "")
        if normalized:
            wanted[str(raw)] = normalized
    if not wanted:
        return {}
    if not unsubscribe_url_base():
        log.warning(
            "unsubscribe_url_base_missing",
            extra={"event": "unsubscribe_url_base_missing", "setting": UNSUBSCRIBE_URL_SETTING},
        )
        return {}
    existing = {
        row.email: row
        for row in MarketingOptOut.objects.filter(
            company=company, email__in=sorted(set(wanted.values()))
        )
    }
    result: dict[str, str] = {}
    for original, normalized in wanted.items():
        row = existing.get(normalized)
        try:
            if row is not None:
                token = _ensure_derived_token(row)
            else:
                _row, token = issue_unsubscribe_token(
                    company=company, email=normalized, source=source
                )
        except Exception:
            log.warning(
                "unsubscribe_token_issue_failed",
                extra={"event": "unsubscribe_token_issue_failed"},
            )
            continue
        url = build_unsubscribe_url(token)
        if url:
            result[original] = url
    return result


def unsubscribe_url_for(*, company, email: str = "", phone: str = "", source: str = "") -> str:
    """Истиноди тайёр барои як нуқтаи тамос — ``""`` агар имконнопазир бошад.

    Ин ягона даъвате мебошад, ки қабати фиристодан лозим дорад: он токенро
    таъмин мекунад (сатрро месозад ё мавҷударо мегирад) ва URL-ро месозад.

    Ҳеҷ истисно берун намебарояд: гирандаи бе e-mail ва танзимоти нопурраи
    асос набояд тамоми партияро афтонанд — онҳо ``""`` медиҳанд ва
    даъваткунанда худаш қарор мегирад (ниг. ``services_bulk._unsubscribe_urls``).
    """
    try:
        _row, raw = issue_unsubscribe_token(
            company=company, email=email, phone=phone, source=source
        )
    except Exception:
        log.warning(
            "unsubscribe_token_issue_failed",
            extra={"event": "unsubscribe_token_issue_failed"},
        )
        return ""
    return build_unsubscribe_url(raw)


def confirm_unsubscribe_token(token: str) -> dict[str, bool]:
    """``GET``-и тасдиқ: оё токен эътибор дорад ва оё аллакай бекор шудааст.

    *** ЧАРО ҶАВОБ ҲЕҶ PII НАДОРАД ***

    Саҳифаи тасдиқ бе ягон auth кушода мешавад ва истинод метавонад ба даст
    афтад (форвард, log-и почта, таърихи браузер). Бозгардонидани e-mail ё
    номи ширкат ин endpoint-ро ба оракули «оё ин токен ба фалон одам тааллуқ
    дорад» табдил медод. Ҷавоб танҳо ду байрақ дорад; худи корбар медонад, ки
    аз кадом паём омадааст.
    """
    row = _row_for_token(token)
    if row is None:
        return {"valid": False, "unsubscribed": False}
    return {"valid": True, "unsubscribed": row.unsubscribed_at is not None}


def _row_for_token(token: str) -> MarketingOptOut | None:
    value = (token or "").strip()
    if not value:
        return None
    return MarketingOptOut.objects.filter(token_hash=hash_token(value)).first()


def unsubscribe(*, token: str, source: str = "email_link") -> MarketingOptOut:
    """Обунаро бо токен бекор мекунад — ИДЕМПОТЕНТ.

    Такрори дархост бехатар аст: ``unsubscribed_at`` танҳо як бор гузошта
    мешавад ва санаи аслӣ нигоҳ дошта мешавад. Ин муҳим аст, зеро мизоҷони
    почта истинодҳоро ПЕШАКӢ мекушоянд (сканери зиддивирусӣ) ва як истинод
    метавонад чанд бор зада шавад.

    Токени бегона ``MarketingConsentDenied``-и коди ``unsubscribe_token_invalid``
    медиҳад — ҳамон ҷавоб барои токени комилан ихтироъшуда ва барои токени
    ширкати дигар, то ин endpoint мавҷудияти сатрро ошкор накунад.
    """
    row = _row_for_token(token)
    if row is None:
        raise UnsubscribeTokenInvalid
    if row.unsubscribed_at is None:
        row.unsubscribed_at = timezone.now()
        row.source = source or row.source
        row.save(update_fields=["unsubscribed_at", "source", "updated_at"])
        log.info(
            "marketing_unsubscribed",
            extra={"event": "marketing_unsubscribed", "opt_out_id": str(row.pk)},
        )
    return row


# --- васл бо реестри ҚОЛАБҲО (§W0-B) ------------------------------------------
def template_requires_consent(template_code: str) -> bool:
    """Оё ин қолаб аз дарвозаи розигӣ мегузарад.

    Ҷавоб аз реестри ЯГОНАИ ``apps/notifications/templates.py`` меояд
    (``TemplateDefinition.category``). Ин ҷо ҳеҷ рӯйхати дуюми қолабҳо
    нигоҳ дошта намешавад: ду рӯйхат маънои онро дошт, ки қолаби нави
    маркетингӣ дар яктояш пайдо мешавад ва дар дигараш не — ва маҳз он
    қолаб бе розигӣ мебарояд.

    Import ихтиёрӣ аст. Реестри қолабҳо ба мавҷи §W0-B тааллуқ дорад ва
    метавонад дар як лаҳза ҳанӯз мавҷуд набошад; дар он ҳолат ҷавоб
    ``False`` мешавад — яъне ҳеҷ паём ХОМӮШОНА баста намешавад ва дарвоза
    ҳамоно тавассути ``require_marketing_consent``-и ошкор кор мекунад.
    """
    try:
        from .templates import TEMPLATE_REGISTRY, TemplateCategory
    except ImportError:  # pragma: no cover — реестри қолаб ҳанӯз нест
        return False
    definition = TEMPLATE_REGISTRY.get(str(template_code))
    if definition is None:
        return False
    return getattr(definition, "category", "") == TemplateCategory.MARKETING


def require_template_consent(*, template_code: str, target: Any, company) -> None:
    """Дарвоза дар роҳи фиристодани қолаб — як сатр барои қабати канал.

    Қолаби ``transactional`` бе ягон санҷиш мегузарад (рамзи OTP набояд аз
    розигии маркетингӣ вобаста бошад); қолаби ``marketing`` аз ҳамон се шарти
    ``MarketingAudience`` мегузарад.
    """
    if not template_requires_consent(template_code):
        return
    require_marketing_consent(target, company=company)
