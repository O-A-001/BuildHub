"""Throttling-и scoped барои endpoint-ҳои навиштан ва inventory (§15).

Ин модул ба ``ScopedRateThrottle``-и DRF панҷ чизи муҳимро илова мекунад:

1. **Калиди per-company.** Cache key-и throttle ID-и ширкатро дар бар мегирад,
   бинобар ин расидани ширкати A ба ҳад ҳеҷ гоҳ ширкати B-ро маҳдуд намекунад —
   изолятсияи tenant дар сатҳи rate limit низ нигоҳ дошта мешавад.
2. **Scope вобаста ба action.** Як ViewSet метавонад барои ҳар action
   (``bulk_create``, ``change_status``, ...) scope-и алоҳида дошта бошад; он бо
   dict-и ``throttle_scope_map`` дар view эълон мешавад. DRF стандартӣ танҳо як
   ``throttle_scope``-и умумиро барои тамоми ViewSet дастгирӣ мекунад.
3. **Хондани динамикии rate-ҳо.** ``SimpleRateThrottle.THROTTLE_RATES`` дар
   вақти import banda мешавад ва ба ``override_settings`` вокуниш намедиҳад;
   мо ҳар дафъа аз ``api_settings`` мехонем, то танзимот (ва тестҳо) воқеан
   амал кунанд.
4. **Fail-closed ҳангоми нарасидани танзимот.** Агар scope дар
   ``DEFAULT_THROTTLE_RATES`` набошад, DRF ``ImproperlyConfigured`` мепартояд
   ва 500 медиҳад. Пештар ин модул ба ҷои он дархостро ХОМӮШОНА иҷозат медод —
   ва маҳз ҳамин ҳар scope-и нави дар settings фаромӯшшударо ба «бемаҳдудият»
   табдил медод, бе ҳеҷ аломати намоён. Ҳоло роҳи сеюм кор мекунад: rate-и
   эҳтиётии ``THROTTLE_UNCONFIGURED_FALLBACK`` (пешфарз ниг.
   ``UNCONFIGURED_FALLBACK_RATE``) ба кор меравад ва ``log.error`` сабт
   мешавад. Ҳимоя ҳеҷ гоҳ хомӯшона гум намешавад ва як калиди фаромӯшшуда
   API-ро бо 500 намекушад. Илова бар ин ``check_throttle_scopes`` (system
   check-и Django) ҳамон хаторо дар вақти deploy/CI ошкор мекунад, то
   танзимоти нодуруст то шаб дар log нахобад.
5. **Калиди сарҳади оммавӣ бо tenant.** ``PublicScopedRateThrottle`` сатилро
   ба ҷуфти tenant+IP мебандад — дар SSR ҳамаи дархостҳо аз як IP меоянд ва
   калиди танҳо-IP як tenant-ро воситаи хомӯш кардани ҳамаи tenant-ҳои дигар
   мекард.

Ҳангоми расидан ба ҳад DRF ``Throttled`` мепартояд, ки exception handler-и мо
онро ҳамчун ``429`` бо коди устувори ``rate_limited``
(``ErrorCode.RATE_LIMITED``) ва сарлавҳаи ``Retry-After`` render мекунад —
ниг. ``apps/common/api/exception_handler.py``.
"""

from __future__ import annotations

import logging
from typing import Any

from django.conf import settings as django_settings
from django.core.checks import Error, Tags, register
from rest_framework.permissions import SAFE_METHODS
from rest_framework.settings import api_settings
from rest_framework.throttling import ScopedRateThrottle, SimpleRateThrottle

log = logging.getLogger("buildhub.throttle")

#: Rate-и эҳтиётӣ барои scope-и дар ``DEFAULT_THROTTLE_RATES`` набуда.
#:
#: Қимат қасдан фарох аст: вазифаи он ислоҳи танзимот НЕСТ, балки нагузоштани
#: он аст, ки хатои танзимот ба сарҳади КОМИЛАН кушода табдил ёбад. Танзимоти
#: дурустро тести ``tests/test_public_throttling.py`` талаб мекунад.
UNCONFIGURED_FALLBACK_RATE = "60/min"


class ThrottleScope:
    """Номҳои устувори scope — дар view ва дар ``DEFAULT_THROTTLE_RATES`` як хел.

    Ин constant-ҳо танҳо барои пешгирӣ аз хатои имло ҳастанд; қимати воқеии
    маҳдудият (масалан ``"60/min"``) дар settings муайян мешавад.
    """

    PROJECT_WRITE = "project_write"
    UNIT_WRITE = "unit_write"
    UNIT_STATUS = "unit_status"
    UNIT_PRICE = "unit_price"
    UNIT_REVERSE_SALE = "unit_reverse_sale"
    BULK_CREATE = "bulk_create"
    BULK_UPDATE = "bulk_update"
    IMPORT_UPLOAD = "import_upload"
    IMPORT_CONFIRM = "import_confirm"
    MEDIA_PRESIGN = "media_presign"
    DOCUMENT_UPLOAD = "document_upload"

    # --- CRM ва банди объект (Phase 3) ---
    #: Хондани маълумоти CRM/банд — ҳадди фарох, вале ҳамоно маҳдуд, то як
    #: скрипт тамоми базаи муштариёнро дар як дақиқа кашида набарорад.
    CRM_READ = "crm_read"
    #: Ҳар навиштани оддии CRM/банд (навсозӣ, дарозкунӣ, бекоркунӣ).
    CRM_WRITE = "crm_write"
    #: Сохтани банди нав — ин ҷо ҳадди сахттар аст, зеро ҳар дархост объекти
    #: воқеиро аз бозор мегирад ва такрори бесамар зарари бизнесӣ дорад.
    CRM_RESERVATION_CREATE = "crm_reservation_create"
    #: Тасдиқи банд — амали баландхатар (объект ба `booked` мегузарад).
    CRM_RESERVATION_CONFIRM = "crm_reservation_confirm"
    #: Matching-и объектҳо: як дархост даҳҳо объектро мехонад ва дар Python хол
    #: мегузорад, бинобар ин аз хониши оддии CRM гаронтар аст ва ҳадди худро
    #: дорад — вагарна як скрипт метавонист бо такрори он CPU-и APIро банд кунад.
    CRM_MATCHING = "crm_matching"

    # --- Сарҳади оммавии бе auth (Phase 4) ---
    #: Хондани маълумоти сайти оммавӣ (bootstrap, company, каталогҳо, мазмун).
    PUBLIC_BOOTSTRAP = "public_bootstrap"
    #: Ҷустуҷӯи ягона — аз хониши оддӣ гаронтар (чанд ҷадвал дар як дархост).
    PUBLIC_SEARCH = "public_search"
    #: Формаҳои оммавӣ (муроҷиат, дархости банд) — ягона scope-и НАВИШТАН дар
    #: сарҳади бе auth, бинобар ин ҳадди он аз хондан ҷудост.
    PUBLIC_INQUIRY = "public_inquiry"

    # --- Портали муштарӣ (Phase 9.1) ---
    #: Вуруди муштарӣ — сарҳади БЕ auth, калиди сатил tenant+IP.
    PORTAL_LOGIN = "portal_login"
    #: Фаъолсозӣ бо токени даъватнома — токени якдафъаинаро масраф мекунад,
    #: бинобар ин ҳадди он аз вуруд САХТТАР аст.
    PORTAL_ACTIVATE = "portal_activate"
    #: Сохтани дархост ва паём аз портал (Phase 9.7).
    #:
    #: 【ЧАРО ДУ ҚАБАТ】Ин ҷо қабати HTTP аст ва бо ҷуфти ширкат+корбар кор
    #: мекунад. Қабати ДУЮМ дар ``portal.services_request.check_rate_limit``
    #: аст ва аз ХУДИ ҷадвал мехонад. Танҳо throttle кофӣ нест: cache
    #: муваққатист ва пас аз restart сифр мешавад, яъне маҳдудияти
    #: «10 дар як рӯз»-и §56-ро кафолат дода наметавонад.
    PORTAL_REQUEST = "portal_request"
    #: Боркунии файл аз ПОРТАЛ (Phase 9.8).
    #:
    #: 【ЧАРО SCOPE-и ҶУДОГОНА】Портал сарҳади ХУДРО мегирад: муштарӣ корбари
    #: беруна аст ва presign-и бемаҳдудият маънои сохтани ҳазорҳо сатри
    #: ``pending`` ва калиди S3-ро дошт. Аз ``portal_request`` ҷудост, зеро ба
    #: ҳар дархост чанд замима рост меояд.
    PORTAL_UPLOAD = "portal_upload"
    #: Навиштан дар сарҳади УМУМИИ файл — ``/api/v1/files/**`` (Phase 18.7).
    #:
    #: 【ЧАРО ИН ЛОЗИМ ШУД】То Phase 18 ин сарҳад ҚАСДАН бе throttle буд ва
    #: шарҳи ``PORTAL_UPLOAD`` ҳамин ҷо инро сабт мекард: «корманд корбари
    #: боварибахш аст». Probe-и зинда ин фарзияро рад кард — 150 дархости
    #: ҳамзамон пули пайвасти Postgres-ро тамом кард («too many clients
    #: already») ва ТАМОМИ backend ба 500 афтод. Ягон `429` набаромад.
    #:
    #: Ҳар `presign` як сатри `FileObject(pending)` ва як калиди S3 месозад,
    #: яъне ин ҳам DoS аст, ҳам анбори партов. Боварӣ ба корманд ҳимоя нест:
    #: як скрипти хатогӣ ё як ҳисоби дуздидашуда кофист.
    #:
    #: Ҳадди он аз ``PORTAL_UPLOAD`` баландтар аст — корманд воқеан партияи
    #: файл бор мекунад — вале ҳатман МАҲДУД.
    FILE_WRITE = "file_write"

    # --- Платформаи SaaS (Phase 11) ---
    #: Каталоги планҳо — сарҳади БЕ auth (саҳифаи `/signup` онро мехонад).
    #: Калиди сатил ҳамон tenant+IP-и ``PublicScopedRateThrottle`` аст, вале
    #: ин ҷо tenant вуҷуд НАДОРАД (каталог глобалист) ва калид амалан ба IP
    #: меафтад — маҳз ҳамон рафтори дурусти саҳифаи бақайдгирӣ.
    SAAS_PLANS = "saas_plans"
    #: Бақайдгирии ширкат (Phase 11.2) — сарҳади БЕ auth ва ЯГОНА нуқтае, ки
    #: як дархост як tenant-и пурра месозад (корбар + ширкат + обуна). Ҳад
    #: қасдан САХТ аст ва бо соат чен мешавад, на бо дақиқа: як одам дар як
    #: соат панҷ ширкат намесозад, вале бот дар як дақиқа сад-то месохт.
    SAAS_SIGNUP = "saas_signup"
    #: Тасдиқ/фиристодани такрории рамзи email (Phase 11.2). Аз ``saas_signup``
    #: ҶУДОСТ: корбари ҳақиқӣ метавонад рамзро гум кунад ва такрор пурсад, вале
    #: ҳамин ҳалқа bruteforce-и рамзи 6-рақама низ ҳаст.
    SAAS_VERIFY_EMAIL = "saas_verify_email"
    #: Webhook-и provider-и пардохт (Phase 11.9) — сарҳади БЕ auth, ки ҷои
    #: аутентификатсияро ИМЗО мегирад.
    #:
    #: 【ЧАРО SCOPE-и ҶУДО ВА ЧАРО ОН ФАРОХТАР АСТ】Ин ягона сарҳади бе auth
    #: аст, ки фиристандаи он МОШИН мебошад, на одам: provider метавонад дар
    #: як дақиқа даҳҳо ҳодиса фиристад ва пас аз нокомии шабака ҳамаро якбора
    #: такрор кунад. Ҳадди «одамӣ» (5/min) ҳамон retry-и қонуниро мебаст ва
    #: пардохт гум мешуд. Аз тарафи дигар ҳад ҳатмист: дархости бе имзо низ ба
    #: ин ҷо мерасад ва бе throttle як скрипт метавонист ҷадвали ҳодисаҳоро
    #: варам кунад. Калиди сатил tenant+IP аст, вале tenant ин ҷо вуҷуд
    #: НАДОРАД (webhook пеш аз ҳалли tenant меояд) ва он амалан ба IP меафтад.
    SAAS_WEBHOOK = "saas_webhook"

    # --- Панели платформа (Phase 11.4) ---
    #: Вуруд ба панели админи платформа — сарҳади БЕ auth бо имтиёзи БАЛАНД.
    #: Аз ``login``-и кормандӣ сахттар аст: як ҳисоби платформавии рабудашуда
    #: ба ҲАМАИ tenant-ҳо дастрасӣ медиҳад, на ба яктояш.
    PLATFORM_LOGIN = "platform_login"

    # --- Интегратсияҳо ва API-и берунӣ (Phase 12) ---
    #: Хондан аз ``/api/ext/v1/**`` — сарҳади МОШИНӢ.
    #:
    #: 【ЧАРО ҲАД АЗ ``crm_read``-и ДОХИЛӢ ФАРОХТАР АСТ】Фиристанда одам нест:
    #: интегратсияи муқаррарӣ маълумотро бо саҳифа-саҳифа мекашад ва ҳадди
    #: «одамӣ» маҳз ҳамон синхронизатсияи қонуниро мебаст. Ҳимояи АСОСИИ ин
    #: сарҳад ҳадди ФУРӮХТАШУДАи ``api_requests_month`` аст (429 бо
    #: ``api_rate_limit_exceeded``); ин scope сатили ЛАҲЗАВӢ аст ва танҳо
    #: таркиши якбораро мулоим мекунад.
    API_EXT_READ = "api_ext_read"
    #: Навиштан аз ``/api/ext/v1/**`` — панҷ баробар тангтар аз хондан.
    API_EXT_WRITE = "api_ext_write"
    #: Идораи худи калидҳо (``/api/v1/integrations/api-keys/**``).
    #:
    #: 【ЧАРО ИН ҶО САХТТАРИН АСТ】Ҳар дархости муваффақ як эътимодномаи НАВи
    #: доимӣ месозад. Ин ҳамон сатҳи хатари ``platform_impersonate`` аст, бо
    #: як фарқ: калид пас аз сохтан абадӣ зинда мемонад.
    API_KEY_MANAGE = "api_key_manage"
    #: Идораи webhook-ҳо (endpoint, сирр, такрори таҳвил).
    WEBHOOK_MANAGE = "webhook_manage"

    # --- Маркази ҳуҷҷат (Phase 13) ---
    #: Ҷустуҷӯи cross-domain рӯи индекси ҳуҷҷат.
    #:
    #: 【ЧАРО SCOPE-и ҶУДО АЗ ХОНИШИ ОДДӢ】Як дархости ҷустуҷӯ ба ҷадвали
    #: денормализатсияшудаи ДАҲҲО ҲАЗОР сатрӣ бо ``tsquery`` мезанад ва
    #: натиҷаро бо ``SearchRank`` тартиб медиҳад — яъне аз ``GET /documents/``-и
    #: оддӣ ба маротиб гаронтар аст. Ҳамон мантиқи ``CRM_MATCHING`` ва
    #: ``PUBLIC_SEARCH``: гаронтар → ҳадди худ.
    DOCUMENT_SEARCH = "document_search"
    #: Содироти реестри ҳуҷҷат.
    #:
    #: Ҳадди САХТ (даҳ дар дақиқа): содирот тамоми саҳифаро дар як дархост
    #: месозад ва такрори он ҳам базаро бор мекунад, ҳам роҳи осони кашидани
    #: тамоми феҳристи ҳуҷҷатҳо мешавад.
    DOCUMENT_EXPORT = "document_export"

    # --- Маркази иртибот (Phase 14) ---
    #
    # 【ЧАРО ИН СЕ SCOPE АЗ ҲАМАИ ПЕШТАРА ФАРҚ МЕКУНАНД】
    # Дар ҳамаи scope-ҳои боло ҳад захираи МО-ро муҳофизат мекунад: CPU,
    # база, анбор. Ин ҷо ҳад ба ҷои он ҷаҳони БЕРУНро муҳофизат мекунад —
    # почтаи муштарӣ, телефони ӯ ва обрӯи домени фиристандаи мо. Оқибати
    # аз ҳад гузаштан на «сервер суст шуд», балки «домени мо ба рӯйхати сиёҳи
    # spam афтод» ё «мизоҷ ҳисоби худро баст» мебошад — ва ҳарду
    # БЕБОЗГАШТАНД. Аз ин рӯ рақамҳо аз scope-ҳои хониш ба маротиб сахттаранд.
    #
    #: Фиристодани ЯК паём. 30/дақиқа — суръати одами воқеӣ дар кор бо мизоҷ
    #: (як паём дар ду сония аллакай зуд аст).
    MESSAGE_SEND = "message_send"
    #: Фиристодани ОММАВӢ. 5/дақиқа ва ин қасдан «хеле кам» менамояд: як
    #: дархост метавонад ҳазорон гирандаро дар бар гирад, яъне ҳад дар асл
    #: даҳҳо ҳазор паём/дақиқа иҷозат медиҳад. Ҳимояи ВОҚЕИИ ин ҷо
    #: ``message_bulk_limit_exceeded`` (шумораи гирандагон) аст; ин сатил
    #: танҳо аз такрори тасодуфии тугма ва аз скрипти вайроншуда муҳофизат
    #: мекунад.
    MESSAGE_SEND_BULK = "message_send_bulk"
    #: Пешнамоиши қолаб — ``render`` бе фиристодан. Ҳадди фарохтарин (60/дақ),
    #: зеро ин амали ТАҲРИР аст: муаллиф матнро менависад ва натиҷаро зуд-зуд
    #: мебинад. Ҳад ҳамоно лозим аст — ``render`` контексти дилхоҳ мегирад ва
    #: бе сатил ба роҳи арзони бор кардани сервер табдил меёфт.
    TEMPLATE_PREVIEW = "template_preview"

    # --- BuildHub Field (Phase 15) ---
    #: Ҷамъбасти «рӯзи ман» — ``GET /api/v1/field/today/``.
    #:
    #: 【ЧАРО SCOPE-и ҶУДО АЗ ХОНИШИ ОДДӢ】Як дархост ҳашт бахшро якбора
    #: месозад: ҳар бахш як ``aggregate`` + як пешнамоиш, ва сабади тасдиқ рӯи
    #: нӯҳ навъ федератсия мешавад. Яъне як ``GET`` ба ҷои 8–10 дархости
    #: алоҳида кор мекунад ва мувофиқан аз ҳар кадоми онҳо гаронтар аст.
    #: Илова бар ин фиристандаи он PWA аст, ки ҷамъбастро ҳангоми ҲАР бозгашт
    #: ба экран нав мекунад — маҳз ҳамон намунаи такрори зуд, ки сатили ҷудо
    #: мехоҳад. Бо scope-и умумии хониш як телефони дар ҷайб мондаи прораб
    #: метавонист буҷаи ҳамаи endpoint-ҳои дигари ҳамон корбарро масраф кунад.
    FIELD_TODAY = "field_today"

    # --- Барқарорсозии парол (Phase 16) ---
    #
    # 【ЧАРО ИН ДУ SCOPE ИН ҶО ЭЪЛОН МЕШАВАНД】Нусхаи аввали ҷараён ба ҷои
    # ``throttle_scope``-и view як throttle-и худсохт бо ``get_scope()``-и
    # override-шуда дошт. Натиҷа: ``_view_declared_scopes`` онҳоро ҲЕҶ ГОҲ
    # намедид, ``check_throttle_scopes`` хомӯш мемонд ва ҳадҳо аз
    # ``DEFAULT_THROTTLE_RATES`` умуман хонда намешуданд — яъне ops наметавонист
    # онҳоро танзим кунад ва санҷиши системавӣ фаромӯшшавии калидро ошкор
    # намекард. Ҳоло ҳарду ҳамон роҳи ҳамаи scope-ҳои дигарро мераванд.
    #
    #: Дархости истиноди барқарорсозӣ — сарҳади БЕ auth, ки ҳар дархости
    #: муваффақи он ба почтаи БЕГОНА нома мефиристад.
    PASSWORD_RESET = "password_reset"
    #: Гузоштани пароли нав бо токени истинод — зинаи дуюми ҳамон ҷараён.
    PASSWORD_RESET_CONFIRM = "password_reset_confirm"

    # --- Танзими 2FA (Phase 18) ---
    #: Оғози танзими TOTP — ``POST /api/v1/auth/2fa/setup/``.
    #:
    #: 【ЧАРО ИН SCOPE ПАЙДО ШУД】Endpoint БО auth аст, вале ҳадди он ҳеҷ гоҳ
    #: набуд. Ҳар дархост як сирри нави крипто месозад, ва пас аз ислоҳи
    #: Phase 18 он ПАРОЛРО низ месанҷад — яъне бе сатил ба ҳалқаи ройгони
    #: санҷиши парол дар доираи як access-токен табдил меёфт. Ҳад «одамӣ»
    #: аст: касе дар як дақиқа даҳ бор authenticator-и нав насб намекунад.
    TOTP_SETUP = "totp_setup"


#: Ҳамаи scope-ҳое, ки ин модул интизор аст (барои санҷиши танзимот).
INVENTORY_SCOPES: tuple[str, ...] = (
    ThrottleScope.PROJECT_WRITE,
    ThrottleScope.UNIT_WRITE,
    ThrottleScope.UNIT_STATUS,
    ThrottleScope.UNIT_PRICE,
    ThrottleScope.UNIT_REVERSE_SALE,
    ThrottleScope.BULK_CREATE,
    ThrottleScope.BULK_UPDATE,
    ThrottleScope.IMPORT_UPLOAD,
    ThrottleScope.IMPORT_CONFIRM,
    ThrottleScope.MEDIA_PRESIGN,
    ThrottleScope.DOCUMENT_UPLOAD,
    # Phase 18.7 — сарҳади умумии файл. Ин ҷо, на дар гурӯҳи нав: он ҳамон
    # оилаи «навиштан ба анбор» аст ва `check_throttle_scopes` ҳамаи гурӯҳро
    # якҷоя месанҷад.
    ThrottleScope.FILE_WRITE,
)

#: Scope-ҳои CRM ва банди объект (Phase 3).
CRM_SCOPES: tuple[str, ...] = (
    ThrottleScope.CRM_READ,
    ThrottleScope.CRM_WRITE,
    ThrottleScope.CRM_RESERVATION_CREATE,
    ThrottleScope.CRM_RESERVATION_CONFIRM,
    ThrottleScope.CRM_MATCHING,
)

#: Scope-ҳои сарҳади оммавӣ (Phase 4) — ҳар се ҲАТМАН дар танзимот бошанд.
PUBLIC_SCOPES: tuple[str, ...] = (
    ThrottleScope.PUBLIC_BOOTSTRAP,
    ThrottleScope.PUBLIC_SEARCH,
    ThrottleScope.PUBLIC_INQUIRY,
)

#: Scope-ҳои портали муштарӣ (Phase 9) — ҲАМА ҲАТМАН дар танзимот бошанд.
PORTAL_SCOPES: tuple[str, ...] = (
    ThrottleScope.PORTAL_LOGIN,
    ThrottleScope.PORTAL_ACTIVATE,
    ThrottleScope.PORTAL_REQUEST,
    ThrottleScope.PORTAL_UPLOAD,
)

#: Scope-ҳои платформаи SaaS (Phase 11) — ҲАТМАН дар танзимот бошанд.
#:
#: Ба ``check_throttle_scopes`` ошкоро илова мешавад (ҳамон қарори
#: ``PUBLIC_SCOPES``/``PORTAL_SCOPES``): каталоги планҳо сарҳади бе auth аст ва
#: набудани rate дар settings онро ба сатили эҳтиётӣ мепартофт.
SAAS_SCOPES: tuple[str, ...] = (
    ThrottleScope.SAAS_PLANS,
    ThrottleScope.SAAS_SIGNUP,
    ThrottleScope.SAAS_VERIFY_EMAIL,
    ThrottleScope.SAAS_WEBHOOK,
)

#: Scope-ҳои панели платформа (Phase 11.4) — ҲАТМАН дар танзимот бошанд.
#:
#: 【ЧАРО TUPLE-и ҶУДО ВА ЧАРО ОШКОРО ДАР `check_throttle_scopes`】Дарси
#: `LoginView`/`InvitationAcceptView`: онҳо `throttle_scope`-и оддӣ доранд,
#: вале `throttle_classes` эълон НАМЕКУНАНД, бинобар ин
#: ``routed_throttle_scopes()`` онҳоро НАМЕБИНАД ва санҷиши система аз назар
#: дур мемонад. Сарҳадҳои БЕ auth-и мо ҳамеша ба tuple-и групавӣ илова
#: мешаванд, то мавҷудияти rate новобаста аз он ки view чӣ гуна навишта
#: шудааст, талаб карда шавад.
PLATFORM_SCOPES: tuple[str, ...] = (
    ThrottleScope.PLATFORM_LOGIN,
    # Чор scope-и кории панел дар `apps/platform_admin/constants.py` эълон
    # мешаванд (он апп соҳиби реестри худ аст). Ин ҷо онҳо ошкоро такрор
    # мешаванд, то `check_throttle_scopes` мавҷудияти rate-ро ҳатто пеш аз
    # васл шудани URL-ҳо талаб кунад.
    "platform_read",
    "platform_write",
    "platform_suspend",
    "platform_impersonate",
)

#: Scope-ҳои интегратсия ва API-и берунӣ (Phase 12) — ҲАТМАН дар танзимот бошанд.
#:
#: 【ЧАРО TUPLE-и ҶУДО ВА ЧАРО ОШКОРО ДАР `check_throttle_scopes`】Ҳамон дарси
#: ``PLATFORM_SCOPES``: ``routed_throttle_scopes()`` танҳо view-ҳоеро мебинад,
#: ки ``throttle_classes``-и ин модулро ЭЪЛОН мекунанд. Сарҳади ``/api/ext/v1/``
#: сарҳади БЕРУНИСТ ва фаромӯш кардани як rate дар settings онро ба сатили
#: эҳтиётии фарох мепартофт — маҳз он ҷое, ки ҳад бештар аз ҳама лозим аст.
#: ``webhook_manage`` ҳатто пеш аз пайдо шудани view-и худ ин ҷо номбар
#: мешавад (мавҷи ``W0-B``), то он рӯзи васлшавӣ бе rate намонад.
API_SCOPES_THROTTLE: tuple[str, ...] = (
    ThrottleScope.API_EXT_READ,
    ThrottleScope.API_EXT_WRITE,
    ThrottleScope.API_KEY_MANAGE,
    ThrottleScope.WEBHOOK_MANAGE,
)

#: Scope-ҳои маркази ҳуҷҷат (Phase 13) — ҲАТМАН дар танзимот бошанд.
#:
#: 【ЧАРО TUPLE-и ҶУДО ВА ЧАРО ОШКОРО ДАР `check_throttle_scopes`】Ҳамон дарси
#: `PLATFORM_SCOPES`/`API_SCOPES_THROTTLE`: `routed_throttle_scopes()` танҳо
#: view-ҳоеро мебинад, ки `throttle_classes`-и ҲАМИН модулро ЭЪЛОН мекунанд.
#: `document_export` ҳатто пеш аз пайдо шудани view-и худ ин ҷо номбар мешавад
#: (содирот мавҷи 1 аст), то он рӯзи васлшавӣ бе rate намонад — маҳз он ҷое, ки
#: ҳад бештар аз ҳама лозим аст.
DOCUMENT_SCOPES: tuple[str, ...] = (
    ThrottleScope.DOCUMENT_SEARCH,
    ThrottleScope.DOCUMENT_EXPORT,
)

#: Scope-ҳои маркази иртибот (Phase 14) — ҲАТМАН дар танзимот бошанд.
#:
#: 【ЧАРО TUPLE-и ҶУДО ВА ЧАРО ОШКОРО ДАР `check_throttle_scopes`】Ҳамон дарси
#: `PLATFORM_SCOPES`/`API_SCOPES_THROTTLE`/`DOCUMENT_SCOPES`:
#: `routed_throttle_scopes()` танҳо view-ҳоеро мебинад, ки `throttle_classes`-и
#: ҲАМИН модулро ЭЪЛОН мекунанд. Ҳар се scope ҳанӯз view надоранд (мавҷи W1) ва
#: маҳз барои ҳамин ин ҷо ошкоро номбар мешаванд: рӯзи васлшавӣ онҳо бе rate
#: намемонанд.
#:
#: Дар ин домен нархи хатогӣ аз ҳамаи блокҳои пештара баландтар аст: scope-и бе
#: rate ба сатили эҳтиётии `60/min` меафтад ва `message_send_bulk` бо он
#: 60 партияи оммавӣ дар як дақиқа иҷозат медод — яъне даҳҳо ҳазор мактуб пеш
#: аз он ки касе камбудиро пай барад.
MESSAGING_SCOPES: tuple[str, ...] = (
    ThrottleScope.MESSAGE_SEND,
    ThrottleScope.MESSAGE_SEND_BULK,
    ThrottleScope.TEMPLATE_PREVIEW,
)

#: Scope-ҳои BuildHub Field (Phase 15) — ҲАТМАН дар танзимот бошанд.
#:
#: 【ЧАРО TUPLE-и ҶУДО ВА ЧАРО ОШКОРО ДАР `check_throttle_scopes`】Ҳамон дарси
#: `PLATFORM_SCOPES`/`DOCUMENT_SCOPES`/`MESSAGING_SCOPES`:
#: `routed_throttle_scopes()` танҳо view-ҳоеро мебинад, ки `throttle_classes`-и
#: ҲАМИН модулро ЭЪЛОН мекунанд ва танҳо он вақт, ки URL-и онҳо аллакай васл
#: шудааст. `FieldTodayView` ҳарду шартро иҷро мекунад, вале ба рӯйхат ОШКОРО
#: илова мешавад: вобастагӣ ба тарзи навиштани view маҳз ҳамон чизест, ки
#: `LoginView`-ро аз назари санҷиш дур монда буд.
FIELD_SCOPES: tuple[str, ...] = (ThrottleScope.FIELD_TODAY,)

#: Scope-ҳои ҷараёни аутентификатсия, ки ошкоро талаб карда мешаванд (Phase 18).
#:
#: 【ЧАРО ОШКОРО】``TOTPSetupView`` throttle-и ҲАМИН модулро эълон мекунад ва
#: ``routed_throttle_scopes()`` онро мебинад — вале ҳамон дарси
#: ``FIELD_SCOPES``: вобастагӣ ба тарзи навиштани як view хеле нозук аст.
#: Ин ҷо scope новобаста аз URLconf талаб карда мешавад.
AUTH_SCOPES: tuple[str, ...] = (ThrottleScope.TOTP_SETUP,)

#: Атрибути дархост бо идентификатори tenant-и ТАСДИҚШУДА.
#:
#: Онро қабати view пас аз ҳалли воқеии tenant мегузорад (ниг.
#: ``apps.public_site.views_public.PublicSiteBaseView.resolve_public_tenant``).
#: Ин ҷо қасдан вобастагии баръакс нест: ``apps.common`` набояд ба
#: ``apps.public_site`` import дошта бошад, бинобар ин алоқа тавассути як
#: атрибути номаш собит меравад.
PUBLIC_TENANT_IDENT_ATTR = "public_tenant_ident"

#: Харитаи тайёри scope барои ``ReservationViewSet``.
#:
#: Ҳар action ошкоро номбар шудааст: калиди набуда маънои «бе маҳдудият»-ро
#: дорад, бинобар ин рӯйхати пурра дар як ҷо нигоҳ дошта мешавад ва action-и нав
#: фаромӯш намешавад.
RESERVATION_THROTTLE_SCOPES: dict[str, str] = {
    "list": ThrottleScope.CRM_READ,
    "retrieve": ThrottleScope.CRM_READ,
    "history": ThrottleScope.CRM_READ,
    "allowed_actions": ThrottleScope.CRM_READ,
    "create": ThrottleScope.CRM_RESERVATION_CREATE,
    "holds": ThrottleScope.CRM_RESERVATION_CREATE,
    "confirm": ThrottleScope.CRM_RESERVATION_CONFIRM,
    "extend": ThrottleScope.CRM_WRITE,
    "cancel": ThrottleScope.CRM_WRITE,
    "release": ThrottleScope.CRM_WRITE,
    "default": ThrottleScope.CRM_WRITE,
}

#: Харитаи scope барои ``LeadViewSet`` — ТАНҲО ``match_units``.
#:
#: Ин ҷо қасдан калиди ``"default"`` НЕСТ. Калиди набуда маънои «бе
#: маҳдудият»-ро дорад, бинобар ин action-ҳои мавҷудаи lead (``list``,
#: ``change_status``, ``convert``, ...) маҳз ҳамон рафтори пештараи худро нигоҳ
#: медоранд ва илова кардани matching ҳеҷ чизи кориро намешиканад.
LEAD_THROTTLE_SCOPES: dict[str, str] = {"match_units": ThrottleScope.CRM_MATCHING}


# --- танзимот ----------------------------------------------------------------
def unconfigured_fallback_rate() -> str:
    """Rate-и эҳтиётӣ барои scope-и танзимнашуда (setting → пешфарзи код)."""
    configured = getattr(django_settings, "THROTTLE_UNCONFIGURED_FALLBACK", "")
    return str(configured) if configured else UNCONFIGURED_FALLBACK_RATE


def missing_throttle_scopes(scopes: tuple[str, ...]) -> tuple[str, ...]:
    """Аз рӯйхати додашуда онҳоеро медиҳад, ки дар танзимот rate НАДОРАНД.

    Барои тестҳо ва скриптҳои deploy: fail-closed ҳимояро нигоҳ медорад, вале
    ҳадди воқеиро ҳамоно ``DEFAULT_THROTTLE_RATES`` муайян мекунад ва набудани
    калид бояд ошкор шавад.
    """
    rates: dict[str, Any] = api_settings.DEFAULT_THROTTLE_RATES or {}
    return tuple(scope for scope in scopes if not rates.get(scope))


def _view_declared_scopes(view_cls: type) -> set[str]:
    """Scope-ҳои як view — танҳо агар он throttle-и ҲАМИН модулро истифода барад."""
    throttles = getattr(view_cls, "throttle_classes", None) or ()
    if not any(
        isinstance(cls, type) and issubclass(cls, BaseScopedRateThrottle) for cls in throttles
    ):
        return set()
    scopes: set[str] = set()
    scope = getattr(view_cls, "throttle_scope", None)
    if scope:
        scopes.add(str(scope))
    scope_map = getattr(view_cls, "throttle_scope_map", None)
    if isinstance(scope_map, dict):
        scopes.update(str(value) for value in scope_map.values() if value)
    return scopes


def routed_throttle_scopes() -> set[str]:
    """Ҳамаи scope-ҳое, ки view-ҳои дар URLconf сабтшуда эълон мекунанд.

    Рӯйхати дастӣ қасдан нест: маҳз рӯйхати дастӣ буд, ки ``public_inquiry``-ро
    аз назар дур монд. Ҳар роҳи нав худ ба худ ба санҷиш меафтад.
    """
    from django.urls import get_resolver

    scopes: set[str] = set()
    # URLconf-и вайрон вазифаи ин санҷиш нест — онро ``check_url_config``-и
    # худи Django гузориш медиҳад; ин ҷо танҳо бесадо мегузарем.
    try:
        stack = list(get_resolver().url_patterns)
    except Exception:
        return scopes
    while stack:
        entry = stack.pop()
        nested = getattr(entry, "url_patterns", None)
        if nested is not None:
            try:
                stack.extend(nested)
            except Exception:
                pass
            continue
        view_cls = getattr(getattr(entry, "callback", None), "cls", None)
        if isinstance(view_cls, type):
            scopes |= _view_declared_scopes(view_cls)
    return scopes


@register(Tags.security)
def check_throttle_scopes(app_configs: Any = None, **kwargs: Any) -> list[Error]:
    """Ҳар scope-и эълоншуда бояд дар ``DEFAULT_THROTTLE_RATES`` rate дошта бошад.

    Чаро санҷиши сатҳи оғоз лозим аст. Fail-closed-и ``get_rate()`` танҳо
    оқибатро мулоим мекунад (rate-и эҳтиётӣ ба ҷои «бемаҳдудият»), вале худи
    хатои танзимотро ислоҳ намекунад: ҳадди истеҳсолиро ҳамоно settings
    муайян мекунад. Ин санҷиш нокомиро ба вақти deploy/CI мебарорад, на ба
    log-и шабона.

    ЭЗОҲ оид ба сабт: санҷиш ҳангоми import-и ҳамин модул сабт мешавад,
    бинобар ин ``apps/common/apps.py`` бояд онро дар ``ready()`` import кунад
    (ниг. ``needs_from_orchestrator``); бе он санҷиш содда кор намекунад ва
    ҳимояи runtime-и fail-closed мемонад.
    """
    rates: dict[str, Any] = api_settings.DEFAULT_THROTTLE_RATES or {}
    declared = (
        routed_throttle_scopes()
        | set(PUBLIC_SCOPES)
        | set(PORTAL_SCOPES)
        | set(SAAS_SCOPES)
        | set(PLATFORM_SCOPES)
        | set(API_SCOPES_THROTTLE)
        | set(DOCUMENT_SCOPES)
        | set(MESSAGING_SCOPES)
        | set(FIELD_SCOPES)
        | set(AUTH_SCOPES)
    )
    missing = sorted(scope for scope in declared if not rates.get(scope))
    if not missing:
        return []
    return [
        Error(
            "Ин throttle scope-ҳо дар DEFAULT_THROTTLE_RATES нестанд: " + ", ".join(missing),
            hint=(
                "Барои ҳар scope дар REST_FRAMEWORK['DEFAULT_THROTTLE_RATES'] "
                "калид илова кунед. То он вақт дархостҳо бо rate-и эҳтиётии "
                f"{unconfigured_fallback_rate()} маҳдуд мешаванд, на бо ҳадди "
                "пешбинишудаи endpoint."
            ),
            id="buildhub.E001",
        )
    ]


class BaseScopedRateThrottle(ScopedRateThrottle):
    """Асоси ҳамаи throttle-ҳои BuildHub: муайянкунии scope + калиди cache.

    Зерсинфҳо танҳо ``get_ident`` -и худро (``build_ident``) месозанд: ҳамин
    ҷузъи калид аст, ки муайян мекунад «сатил» (bucket) ба кӣ тааллуқ дорад —
    ба корбар, ба ширкат ё ба ҷуфти корбар+ширкат.
    """

    #: Атрибути view бо scope-и ягона (мутобиқати пурра бо DRF).
    scope_attr = "throttle_scope"
    #: Атрибути view бо харитаи ``{action: scope}``; калиди ``"default"`` фолбэк.
    scope_map_attr = "throttle_scope_map"
    #: Агар True бошад, ``GET/HEAD/OPTIONS`` тамоман маҳдуд намешаванд.
    exempt_safe_methods = False
    #: Префикси кӯтоҳ, то калидҳои синфҳои гуногун бо ҳам омехта нашаванд.
    ident_prefix = "s"

    # --- муайянкунии scope ---------------------------------------------------
    def get_scope(self, request, view) -> str | None:
        """Scope-и амалкунандаро аз view мегирад (аввал харита, баъд атрибут)."""
        scope_map = getattr(view, self.scope_map_attr, None)
        if isinstance(scope_map, dict):
            action = getattr(view, "action", None)
            scope = scope_map.get(action) if action else None
            if not scope:
                scope = scope_map.get("default")
            if scope:
                return str(scope)
        scope = getattr(view, self.scope_attr, None)
        return str(scope) if scope else None

    def get_rate(self) -> str | None:
        """Rate-ро ҳар дафъа аз ``api_settings`` мехонад (на аз cache-и синф).

        Scope-и дар танзимот НАБУДА хатои танзимот аст, на «бе маҳдудият»:
        ба ҷои иҷозати хомӯшона rate-и эҳтиётӣ бармегардад ва ``log.error``
        сабт мешавад (ниг. банди 4-и docstring-и модул). Ҳамин fail-closed
        кафолат медиҳад, ки scope-и нави дар settings фаромӯшшуда endpoint-ро
        бе ҳимоя намегузорад.
        """
        scope = getattr(self, "scope", None)
        if not scope:
            return None
        rates = api_settings.DEFAULT_THROTTLE_RATES or {}
        rate = rates.get(scope)
        if not rate:
            fallback = unconfigured_fallback_rate()
            log.error(
                "throttle_scope_not_configured",
                extra={
                    "event": "throttle_scope_not_configured",
                    "scope": scope,
                    "fallback_rate": fallback,
                },
            )
            return fallback
        return str(rate)

    # --- ҷузъҳои калид -------------------------------------------------------
    def user_ident(self, request) -> str:
        """Идентификатори корбар; барои меҳмон — IP (ҳамон рафтори DRF)."""
        user = getattr(request, "user", None)
        if user is not None and getattr(user, "is_authenticated", False):
            return f"u{user.pk}"
        return f"ip{self.get_ident(request)}"

    def company_ident(self, request) -> str | None:
        """Идентификатори ширкат, агар tenant ҳал шуда бошад.

        Throttle пас аз ``check_permissions`` иҷро мешавад, бинобар ин барои
        endpoint-ҳои муҳофизатшуда ``request.company`` аллакай муайян аст.
        """
        company = getattr(request, "company", None)
        company_id = getattr(company, "pk", None)
        return f"c{company_id}" if company_id else None

    def build_ident(self, request) -> str:
        """Ҷузъи «соҳиби сатил»-и калид. Зерсинфҳо инро иваз мекунанд."""
        return self.user_ident(request)

    def get_cache_key(self, request, view) -> str | None:
        return self.cache_format % {
            "scope": self.scope,
            "ident": f"{self.ident_prefix}:{self.build_ident(request)}",
        }

    # --- ҷараёни асосӣ -------------------------------------------------------
    def allow_request(self, request, view) -> bool:
        """Scope-ро ҳал мекунад, баъд ба мантиқи оддии SimpleRateThrottle мегузарад."""
        if self.exempt_safe_methods and request.method in SAFE_METHODS:
            return True

        self.scope = self.get_scope(request, view)
        if not self.scope:
            # View маҳдудият талаб намекунад.
            return True

        self.rate = self.get_rate()
        if not self.rate:
            return True

        self.num_requests, self.duration = self.parse_rate(self.rate)
        if not self.num_requests or not self.duration:
            return True

        # ScopedRateThrottle.allow_request-ро мегузарем, зеро он scope-ро аз нав
        # аз ``view.throttle_scope`` мехонад ва харитаи action-ро намебинад.
        return SimpleRateThrottle.allow_request(self, request, view)


class UserScopedRateThrottle(BaseScopedRateThrottle):
    """Як сатил барои ҳар корбар — новобаста аз он ки дар кадом ширкат аст.

    Барои амалҳое, ки сарбории онҳо ба худи корбар вобаста аст (масалан
    presign-и файл), на ба ҳаҷми маълумоти ширкат.
    """

    ident_prefix = "u"

    def build_ident(self, request) -> str:
        return self.user_ident(request)


class CompanyScopedRateThrottle(BaseScopedRateThrottle):
    """Сатил барои ҷуфти **ширкат + корбар** — маҳдудияти пешфарзи BuildHub.

    Ҳамин синф кафолат медиҳад, ки:

    * як корбари серкор дар ширкати A ҳамкорони худро дар ҳамон ширкат маҳдуд
      намекунад (ID-и корбар дар калид аст);
    * ҳамон корбар, ки ба ду ширкат тааллуқ дорад, барои ҳар ширкат сатили
      ҷудогона дорад (ID-и ширкат дар калид аст).

    Агар tenant ҳал нашуда бошад (масалан endpoint-и пеш аз login), калид ба
    корбар/IP бармегардад, то маҳдудият комилан гум нашавад.
    """

    ident_prefix = "cu"

    def build_ident(self, request) -> str:
        company = self.company_ident(request)
        user = self.user_ident(request)
        return f"{company}:{user}" if company else user


class CompanyWideRateThrottle(BaseScopedRateThrottle):
    """Як сатили муштарак барои тамоми ширкат.

    Барои амалиёти вазнин (import, bulk), ки захираро дар сатҳи tenant
    масраф мекунанд: даҳ корбари як ширкат наметавонанд бо ҳам ҳадро даҳ баробар
    зиёд кунанд. Ҳангоми набудани tenant ба калиди корбар бармегардад.
    """

    ident_prefix = "c"

    def build_ident(self, request) -> str:
        return self.company_ident(request) or self.user_ident(request)


class PublicScopedRateThrottle(BaseScopedRateThrottle):
    """Сатили сарҳади ОММАВӢ: ҷуфти **tenant + IP**, на танҳо IP.

    Чаро на танҳо IP. Дар SSR ҳамаи fetch-ҳои Next.js аз ЯК IP-и контейнери
    frontend меоянд. Бо калиди танҳо-IP ҳамаи tenant-ҳо як сатилро тақсим
    мекарданд: сайти ширкати A бо трафики муқаррарии худ ҳадро пур мекард ва
    ``/tg/search``-и ҳамаи ширкатҳои дигар 429 мегирифт — яъне як tenant
    метавонист сайти дигаронро хомӯш кунад.

    Чаро на танҳо tenant. Ҳамон tenant аз браузерҳои воқеӣ низ хонда мешавад;
    агар калид танҳо tenant мебуд, як меҳмони бадният ё як crawler тамоми
    буҷаи ҳамон сайтро барои ҳамаи меҳмонони дигар масраф мекард. Ҷуфт ҳарду
    ҳолатро мепӯшонад.

    **Калид аз tenant-и ТАСДИҚШУДА меояд, на аз сарлавҳа.** Ҷузъи tenant-ро
    қабати view пас аз ҳалли воқеӣ (DB/cache) мегузорад. Бинобар ин сарлавҳаи
    ҷаълии ``X-Public-Site-Slug`` сатили нав НАМЕсозад: slug-и ношинос ҳал
    намешавад ва дархост ба сатили умумии IP меафтад — яъне бот бо иваз
    кардани сарлавҳа буҷаи худро зиёд карда наметавонад.
    """

    ident_prefix = "pub"

    def public_tenant_ident(self, request) -> str | None:
        """Ҷузъи tenant, агар view онро аз ҳалли тасдиқшуда гузошта бошад."""
        ident = getattr(request, PUBLIC_TENANT_IDENT_ATTR, None)
        return str(ident) if ident else None

    def build_ident(self, request) -> str:
        tenant = self.public_tenant_ident(request)
        client = self.user_ident(request)
        return f"{tenant}:{client}" if tenant else client


class WriteScopedRateThrottle(CompanyScopedRateThrottle):
    """Мисли ``CompanyScopedRateThrottle``, вале дархостҳои хондан озоданд.

    Барои ViewSet-ҳое муфид аст, ки як ``throttle_scope``-и умумӣ доранд, вале
    танҳо навиштан бояд маҳдуд шавад (``list``/``retrieve`` бемаҳдуд мемонанд).
    """

    exempt_safe_methods = True


#: Атрибути дархост бо ҳолати охирини сатили throttle.
#:
#: Онро ``ApiKeyScopedRateThrottle`` мегузорад ва
#: ``apps.integrations.mixins.RateLimitHeadersMixin`` онро ба сарлавҳаҳои
#: ``RateLimit-*`` табдил медиҳад. Вобастагии баръакс қасдан нест: ``apps.common``
#: набояд ба ``apps.integrations`` import дошта бошад (ҳамон қарори
#: ``PUBLIC_TENANT_IDENT_ATTR``).
RATE_LIMIT_STATE_ATTR = "buildhub_rate_limit_state"


class ApiKeyScopedRateThrottle(BaseScopedRateThrottle):
    """Сатил барои ҲАР КАЛИДИ API — на барои корбар ва на барои ширкат.

    *** ЧАРО КАЛИД, НА ШИРКАТ ***

    Як ширкат метавонад чанд интегратсия дошта бошад: синхронизатсияи шабонаи
    анбор, bot-и Telegram ва скрипти яквақтаи муҳосиб. Бо сатили умумии
    ширкат скрипти нодурусти яке аз онҳо ҳамаи боқимондаро хомӯш мекард — ва
    соҳиби ширкат ҳатто намедонист кадомаш айбдор аст. Калид ягона воҳидест,
    ки ҳам ҷудокунандаи қатъист, ҳам дар UI ном дорад ва ҳам бо як тугма
    бекор карда мешавад.

    *** ЧАРО ФОЛБЭК ЛОЗИМ АСТ ***

    Ҳамон endpoint метавонад бо токени муқаррарии мизи корӣ низ кушода шавад
    (масалан барои пешнамоиш дар UI-и «Интегратсия»). Дар он ҳолат
    ``request.auth`` ``api_key_id`` надорад ва калид ба рафтори базавии
    ``BaseScopedRateThrottle`` (корбар/IP) бармегардад — на ба «бе маҳдудият».
    """

    ident_prefix = "ak"

    def build_ident(self, request) -> str:
        auth = getattr(request, "auth", None)
        api_key_id = None
        if auth is not None:
            try:
                api_key_id = auth.get("api_key_id")
            except (AttributeError, TypeError):
                api_key_id = None
        if api_key_id:
            return f"k{api_key_id}"
        return super().build_ident(request)

    def allow_request(self, request, view) -> bool:
        allowed = super().allow_request(request, view)
        self._record_state(request, allowed)
        return allowed

    def _record_state(self, request, allowed: bool) -> None:
        """Ҳолати сатилро барои сарлавҳаҳои ``RateLimit-*`` нигоҳ медорад.

        Худи DRF ин сарлавҳаҳоро НАМЕДИҲАД ва ҳеҷ ҷои дигар ба ҳолати сатил
        дастрасӣ надорад: ``check_throttles`` объекти throttle-ро дар
        тағйирёбандаи маҳаллӣ месозад ва пас аз бозгашт мепартояд. Аз ин рӯ
        ҳолат маҳз ҳамин ҷо ба ``request`` часпонида мешавад — ягона объекте,
        ки то ``finalize_response`` зинда мемонад.
        """
        scope = getattr(self, "scope", None)
        history = getattr(self, "history", None)
        if not scope or history is None or not self.num_requests or not self.duration:
            return
        used = len(history)
        if not allowed:
            # Ҳангоми рад ``history`` сабти ҷориро НАДОРАД — сатил аллакай пур
            # аст ва боқимонда сифр мешавад.
            used = self.num_requests
        reset = self.duration
        if history:
            reset = int(self.duration - (self.now - history[-1]))
        setattr(
            request,
            RATE_LIMIT_STATE_ATTR,
            {
                "limit": int(self.num_requests),
                "remaining": max(int(self.num_requests) - int(used), 0),
                "reset": max(int(reset), 0),
            },
        )
