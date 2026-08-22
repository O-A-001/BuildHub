"""Реестри иҷозатҳои ПЛАТФОРМА — комилан мустақил аз ``apps.permissions``.

*** ЧАРО РЕЕСТРИ ДУЮМ, НА ``ROLE_TEMPLATES``-и мавҷуда ***

Реестри ``apps/permissions`` дар атрофи ``Membership`` сохта шудааст: ҳар
иҷозат тавассути нақши дохили ЯК ширкат ҳал мешавад. Super admin-и платформа
бошад узвияти ҳеҷ ширкате надорад ва ҳеҷ гоҳ надошта бошад ҳам — ҳақи
дидани ҳамаи ширкатҳоро дорад. Агар нақшҳои платформа ба ҳамон ҷадвал
меомаданд, ду чизи хатарнок рӯй медод:

1. Ҳар «нақши дохилӣ» метавонист иҷозати платформавӣ гирад — эскалатсияи
   имтиёз бо як сатри `assign_role`;
2. Дарвозаи `HasPermission` (ки ``HasActiveCompany``-ро талаб мекунад) барои
   корбари бе ширкат ҳамеша `company_required` медод, яъне super admin ба
   API-и худаш роҳ намеёфт.

Бинобар ин реестр СОБИТ дар код аст: нақшҳо се дона, кодҳо даҳ дона ва ҳеҷ
роҳи «илова кардани иҷозат аз UI» вуҷуд надорад. Тағйири ин ҷадвал = commit +
review.
"""

from __future__ import annotations

from typing import Final


class PlatformRole:
    """Се нақши платформа. Қиматҳо бо ``PlatformMembership.Role`` як хеланд."""

    SUPER_ADMIN: Final = "super_admin"
    SUPPORT: Final = "support"
    BILLING: Final = "billing"


class PlatformPermission:
    """Кодҳои иҷозати платформа (namespace-и ``platform.*``).

    Namespace қасдан аз кодҳои дохилӣ (``projects.view`` ва ғ.) ҷудост: ҳатто
    агар рӯзе ду реестр омехта шаванд, коди платформавӣ дар лог ва дар
    ``details.required_permission`` фавран фарқ мекунад.
    """

    ACCESS: Final = "platform.access"
    COMPANY_VIEW: Final = "platform.company_view"
    COMPANY_MANAGE: Final = "platform.company_manage"
    COMPANY_SUSPEND: Final = "platform.company_suspend"
    IMPERSONATE: Final = "platform.impersonate"
    IMPERSONATE_WRITE: Final = "platform.impersonate_write"
    BILLING_MANAGE: Final = "platform.billing_manage"
    PLAN_MANAGE: Final = "platform.plan_manage"
    AUDIT_VIEW: Final = "platform.audit_view"
    USAGE_VIEW: Final = "platform.usage_view"
    #: Саломатии АМАЛИЁТӢ: вазифаҳои ноками Celery, нокомии webhook ва
    #: таҳвили огоҳинома, ҳолати broker/анбор.
    #:
    #: 【ЧАРО КОДИ ҶУДО, НА ``usage_view``】``usage_view`` савол дар бораи
    #: МУШТАРӢ мепурсад («чанд лоиҳа сохт?»), ин бошад дар бораи ХУДИ
    #: система. Ҳарду ба ҳар се нақш дода мешаванд, вале омехтани онҳо
    #: маънои коди иҷозатро гум мекард: рӯзе, ки хондани ҳолати амалиётӣ
    #: маҳдуд шавад, ҷудо кардани он аз ҳисоботи истифода дигар мумкин
    #: набуд. Ҷудо кардани коди мавҷуда пас аз он ки касе онро дорад,
    #: тағйири вайронкунанда аст; ҷудо ТАВАЛЛУД шудан арзон аст.
    OPERATIONS_VIEW: Final = "platform.operations_view"
    #: НАВИШТАНИ амалиётӣ: ҳоло танҳо «нокомии вазифа ҳал шуд».
    #:
    #: 【ЧАРО АЗ ``operations_view`` ҶУДО】``operations_view`` ҶАВОБ ба саволи
    #: «чӣ шикастааст?» медиҳад ва он бояд ба ҳар се нақш кушода бошад.
    #: Гузоштани қайди «ҳал шуд» бошад ЭЪЛОНИ ҳолати система аст: пас аз он
    #: сатр аз рӯйхати пешфарз мебарояд ва рақами ``task_failures_open``-и
    #: панел паст мешавад. Яъне як click метавонад мушкили ҲАНӮЗ зиндаро аз
    #: чашми ҳамаи операторон пинҳон кунад. Хониш ва ин навиштан ду ваколати
    #: комилан гуногунанд ва бо ЯК код муҳофизат кардани онҳо маънои
    #: «дидан = ҳал кардан»-ро медод.
    OPERATIONS_MANAGE: Final = "platform.operations_manage"


#: Ҳамаи кодҳои эътирофшуда — ҳар коди берун аз ин рӯйхат хатои эълон аст.
PLATFORM_PERMISSION_CODES: Final[tuple[str, ...]] = (
    PlatformPermission.ACCESS,
    PlatformPermission.COMPANY_VIEW,
    PlatformPermission.COMPANY_MANAGE,
    PlatformPermission.COMPANY_SUSPEND,
    PlatformPermission.IMPERSONATE,
    PlatformPermission.IMPERSONATE_WRITE,
    PlatformPermission.BILLING_MANAGE,
    PlatformPermission.PLAN_MANAGE,
    PlatformPermission.AUDIT_VIEW,
    PlatformPermission.USAGE_VIEW,
    PlatformPermission.OPERATIONS_VIEW,
    PlatformPermission.OPERATIONS_MANAGE,
)

#: нақш → кодҳо. Ин ЯГОНА манбаи ҳақиқати иҷозати платформа аст.
#:
#: 【ЧАРО ``support`` ҳақи ``company_suspend`` НАДОРАД】Боздоштани ширкат
#: амали ТИҶОРАТӢ аст (шартнома, пардохт), на техникӣ. Оператори дастгирӣ
#: бояд битавонад муштариро ТАМОШО кунад ва ба ӯ бо сессияи дастгирӣ кӯмак
#: расонад, вале хомӯш кардани тамоми ширкат аз доираи ӯ берун аст.
#:
#: 【ЧАРО ``billing`` ҳақи ``impersonate`` НАДОРАД】Вуруд ба ҳисоби корбар
#: барои кори молиявӣ лозим нест: ҳисоб ва план аз панели худи платформа
#: идора мешаванд. Ҳар ҳақи иловагӣ дар ин ҷадвал бояд бо ЭҲТИЁҶ асоснок
#: шавад, на бо «шояд лозим шавад».
#:
#: 【ЧАРО ``billing`` ҳақи ``operations_manage`` НАДОРАД】Хондани саҳифаи
#: амалиётӣ ба ҳар се нақш лозим аст (нокомии таҳвили ҳисобнома маҳз он ҷо
#: дида мешавад), вале қайди «ҳал шуд» ваъдаи ТЕХНИКӢ аст: касе, ки онро
#: мегузорад, мегӯяд «ман сабабро фаҳмидам ва он дигар такрор намешавад».
#: Оператори billing чунин ваъда дода наметавонад — ӯ ба лог ва ба worker
#: дастрасӣ надорад. Аз ин рӯ ӯ мушкилро МЕБИНАД, вале онро аз чашми
#: дигарон пинҳон карда наметавонад.
PLATFORM_PERMISSIONS: Final[dict[str, tuple[str, ...]]] = {
    PlatformRole.SUPER_ADMIN: PLATFORM_PERMISSION_CODES,
    PlatformRole.SUPPORT: (
        PlatformPermission.ACCESS,
        PlatformPermission.COMPANY_VIEW,
        PlatformPermission.IMPERSONATE,
        PlatformPermission.AUDIT_VIEW,
        PlatformPermission.USAGE_VIEW,
        PlatformPermission.OPERATIONS_VIEW,
        PlatformPermission.OPERATIONS_MANAGE,
    ),
    PlatformRole.BILLING: (
        PlatformPermission.ACCESS,
        PlatformPermission.COMPANY_VIEW,
        PlatformPermission.BILLING_MANAGE,
        PlatformPermission.PLAN_MANAGE,
        PlatformPermission.USAGE_VIEW,
        PlatformPermission.OPERATIONS_VIEW,
    ),
}


class PlatformThrottleScope:
    """Scope-ҳои throttle-и платформа.

    Онҳо ҳанӯз дар ``REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]`` НЕСТАНД —
    ``config/settings/base.py`` соҳиби агенти дигар аст. То он вақт
    ``BaseScopedRateThrottle.get_rate()`` rate-и эҳтиётиро истифода мебарад
    (fail-closed, ниг. ``apps/common/throttling.py`` §4) ва
    ``check_throttle_scopes`` пас аз васл шудани URL-ҳо онҳоро талаб мекунад.
    """

    #: Ҳар хониши панели платформа (dashboard, рӯйхат, тафсилот, audit).
    READ: Final = "platform_read"
    #: Навиштани оддии платформа (идораи ``PlatformMembership``).
    WRITE: Final = "platform_write"
    #: Боздоштан/барқарор кардани ширкат — амали баландхатари бебозгашт.
    SUSPEND: Final = "platform_suspend"
    #: Кушодани сессияи дастгирӣ — ҳадди САХТТАРИН дар тамоми система.
    IMPERSONATE: Final = "platform_impersonate"


#: Барои ҳисобот ва тестҳо: ҳар чор scope бояд ба settings илова шавад.
PLATFORM_THROTTLE_SCOPES: Final[tuple[str, ...]] = (
    PlatformThrottleScope.READ,
    PlatformThrottleScope.WRITE,
    PlatformThrottleScope.SUSPEND,
    PlatformThrottleScope.IMPERSONATE,
)

#: Ҳадди боло барои мӯҳлати сессияи дастгирӣ (дақиқа).
#:
#: Сессияи дастгирӣ калиди ҳисоби бегона аст; ҳар дақиқаи иловагӣ хатари
#: соф аст. Як соат барои ҳалли масъалаи муштарӣ кофист ва такрор кушодан
#: сабаби НАВ ва сатри НАВи audit талаб мекунад.
SUPPORT_SESSION_MAX_TTL_MINUTES: Final[int] = 60

#: Мӯҳлати пешфарз, агар клиент онро надиҳад.
SUPPORT_SESSION_DEFAULT_TTL_MINUTES: Final[int] = 30

#: Claim-и токен, ки сессияи дастгириро нишон медиҳад.
CLAIM_IMPERSONATED: Final = "impersonated"
#: Claim бо ID-и super admin-и ВОҚЕӢ (``actor``). Номи `act_sub` аз RFC 8693
#: («actor») гирифта шудааст, то дар лог фарқи он аз `sub` намоён бошад.
CLAIM_ACT_SUB: Final = "act_sub"
#: Claim бо ID-и сатри ``SupportSession``.
CLAIM_SUPPORT_SESSION_ID: Final = "support_session_id"

#: Роҳҳое, ки барои токени сессияи дастгирӣ бо ҲАР метод пӯшидаанд.
#:
#: Танҳо як унсур дорад ва ҳамин кофист: панели худи платформа. Токени
#: impersonation корбари ҲАДАФро ифода мекунад, вале дар он `act_sub`-и super
#: admin нишастааст — агар он ба `/platform/**` роҳ меёфт, занҷири «ман худам
#: ба худам ҳуқуқ додам» пайдо мешуд. Дарвозаи `IsPlatformStaff` ҳам инро
#: мебандад (корбари ҳадаф узвияти платформа надорад), вале ду қулф барои
#: чунин роҳ кам нест.
IMPERSONATION_FORBIDDEN_PATH_MARKERS: Final[tuple[str, ...]] = ("/platform/",)

#: Амалҳои НАВИШТАН, ки дар сессияи дастгирӣ ҲАТТО бо ``read_only=False`` манъанд.
#:
#: 【ЧАРО РӮЙХАТИ РОҲ, НА РӮЙХАТИ VIEW】Дарвоза дар қабати аутентификатсия
#: кор мекунад (ниг. ``authn_hooks``) — он ҷо ҳанӯз ҳеҷ view ҳал нашудааст ва
#: ягона чизи боэътимод роҳи дархост аст. Ҳар сатр бо ``in request.path``
#: санҷида мешавад, бинобар ин префикси зерроҳҳо низ пӯшонида мешавад.
#:
#: Мантиқи интихоб: ҳар чизе, ки метавонад дастрасии ДОИМӢ диҳад (парол, 2FA,
#: сессия, соҳибӣ) ё ПУЛ ҳаракат кунонад. Онҳо аз доираи «кӯмак ба муштарӣ»
#: берунанд ва ҳеҷ гоҳ аз номи муштарӣ иҷро намешаванд. Хондан манъ НЕСТ:
#: оператори дастгирӣ бояд ҳисоби муштариро БУБИНАД, то бифаҳмад чӣ шуд.
IMPERSONATION_RESTRICTED_WRITE_MARKERS: Final[tuple[str, ...]] = (
    "/auth/password",
    "/auth/change-password",
    "/auth/2fa",
    "/auth/totp",
    "/auth/sessions",
    "/auth/logout-all",
    "/memberships/transfer-owner",
    "/transfer-ownership",
    "/subscriptions/",
    "/billing/",
    "/payments/",
    "/security/",
)
