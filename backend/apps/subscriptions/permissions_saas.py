"""Дарвозаи DRF-и имкониятҳо — ``RequiresFeature`` (Phase 11 W0).

*** ҚОИДАИ АСОСӢ: ИЛОВА, НА ИВАЗ ***

``RequiresFeature`` ``HasActiveCompany``-ро ИВАЗ НАМЕКУНАД ва аз он мерос
НАМЕГИРАД. Он ба рӯйхат ИЛОВА мешавад::

    permission_classes = [HasPermission, RequiresFeature]
    required_permission = "finance.view"
    required_feature = "finance"

Чаро ин чунин муҳим аст. Агар ``RequiresFeature`` аз ``HasActiveCompany``
мерос мегирифт, васваса пайдо мешуд, ки онро ба ҷои ``HasPermission``
гузоранд — ва ҳамон лаҳза дарвозаи RBAC гум мешуд: ҳар корбари ширкате, ки
плани дуруст дорад, ба endpoint роҳ меёфт, новобаста аз нақшаш. Ду дарвоза
ду савол мепурсанд ва ҳарду бояд ҷавоб гиранд:

    HasPermission  → «оё ИН КОРБАР ҳақ дорад?»  (RBAC)
    RequiresFeature → «оё ИН ШИРКАТ харидааст?» (обуна)

DRF ҳамаи синфҳои рӯйхатро бо `AND` месанҷад, бинобар ин тартиб танҳо ба
коди хатои АВВАЛИН таъсир мекунад. Тартиби тавсияшуда маҳз ҳамин аст:
``HasPermission`` аввал меистад, то корбари бе иҷозат 403-и `permission_denied`
гирад, на харитаи планҳои ширкатро.

*** ҲОЛАТИ ``required_feature`` НАБУДА ***

Дарвоза fail-OPEN аст: view-и бе ``required_feature`` мегузарад. Ин ҚАСДАН
чунин аст ва аз намунаи ``HasPermission._required_code`` фарқ НАМЕКУНАД —
илова кардани ``RequiresFeature`` ба рӯйхат амали ОШКОРИ муаллифи view аст;
касе ки онро менависад ва feature-ро эълон намекунад, хатои имло кардааст,
на дарвозаро фаромӯш. Барои ҳамин ҳолат тест ҳаст.

*** ВАСЛ ШУД (W5) ***

Дарвоза акнун ба view-ҳои РЕШАГИИ ҳамаи модулҳои домен васл шудааст:
``crm``/``reservations``, ``construction``, ``procurement``, ``warehouse``,
``equipment``, ``finance``, ``workforce``, ``executive``, сарҳади КОРМАНДи
портал (``/api/v1/customers/**`` → ``customer_portal``) ва сарҳади ИДОРАИ
вебсайт (``/api/v1/public-site/**`` → ``public_website``).

Се сарҳад ҚАСДАН берун монданд:

* ``/api/public/v1/**`` — муштарии ниҳоӣ ҳеҷ план надорад ва набояд дошта
  бошад; вебсайти оммавӣ бо ``public_website`` дар сатҳи ИДОРА идора мешавад,
  на дар сатҳи хонандаи анонимӣ;
* ``/api/v1/portal/**`` — худи МУШТАРӢ. Ӯ ҳеҷ гоҳ обунаро нахаридааст ва
  паст кардани плани ширкат набояд ӯро аз ҳисоб, шартнома ва графики
  пардохти ХУДАШ ҷудо кунад. Ин қарори маҳсулот аст, на камбудӣ;
* ҳастаи маҳсул (auth, accounts, memberships, companies, permissions, audit,
  files, notifications, subscriptions, platform_admin, projects, properties)
  — дар ҲАМАИ планҳо кушода.

*** FAIL-OPEN ВАҚТЕ ПЛАН ТАМОМАН МУАЙЯН НАШУДААСТ ***

``provision_company`` обунаи ``plan_code="trial"`` бо ``plan=None`` месозад:
каталоги план seed-и ҶУДОГОНА аст (``seed_plans``) ва метавонад иҷро нашуда
бошад. Барои чунин ширкат ``merged_entitlements()`` луғати ХОЛӢ аст.

Агар дарвоза ин ҳолатро fail-closed мехонд, ҳар ширкати мавҷуда (ва ҳар
тести домен) фардо 403 мегирифт — яъне васл кардани дарвоза худаш ба
хомӯшкунии маҳсул табдил меёфт. Аз ин рӯ ин ҷо ва ТАНҲО ин ҷо fail-OPEN аст:

    манбаи entitlement нест (``plan`` холӣ + override холӣ) → дарвоза мегузарад

Ин истисно ба «плани starter finance надорад» ДАХЛ НАДОРАД: он ҷо план ҲАСТ
ва ``has_feature`` ошкоро ``False`` медиҳад → 403. Истисно танҳо ҳолати
«нархнома ба ин ширкат ҳанӯз расонида нашудааст»-ро мепӯшонад ва дар
``services_entitlements.has_entitlement_source`` ном гирифтааст.
"""

from __future__ import annotations

from collections.abc import Callable
from functools import wraps
from typing import Any

from rest_framework.permissions import BasePermission


from apps.common import exceptions as err

from .feature_registry import Feature

from . import services_entitlements as entitlements

__all__ = ["RequiresFeature", "require_feature_gate"]


class RequiresFeature(BasePermission):
    """Талаб мекунад, ки плани ширкат ``view.required_feature``-ро дошта бошад.

    Коди феҳристро аз се манбаъ мегирад (аз мушаххас ба умумӣ):

    1. ``view.get_required_feature(request)`` — вақте feature аз action
       вобаста аст;
    2. ``view.required_features`` — луғати ``{action: feature}`` бо калиди
       ``"default"`` (ҳамон шакли ``HasPermission.required_permissions``);
    3. ``view.required_feature`` — сатри оддӣ.
    """

    def _required_feature(self, request, view) -> str | None:
        if hasattr(view, "get_required_feature"):
            return view.get_required_feature(request)
        mapping = getattr(view, "required_features", None)
        if isinstance(mapping, dict):
            action = getattr(view, "action", None)
            return (mapping.get(action) if action else None) or mapping.get("default")
        return getattr(view, "required_feature", None)

    def has_permission(self, request, view) -> bool:
        feature = self._required_feature(request, view)
        if not feature:
            return True
        company = getattr(request, "company", None)
        if company is None:
            # Tenant ҳанӯз ҳал нашудааст. Ин синф ҲЕҶ ГОҲ танҳо истода
            # наметавонад — ``HasActiveCompany`` (тавассути ``HasPermission``)
            # бояд дар ҳамон рӯйхат бошад ва маҳз ӯ коди дурусти
            # ``company_required``-ро медиҳад. Ин ҷо fail-closed мемонем, то
            # рӯйхати нодурусти permission ба дарвозаи КУШОДА табдил наёбад.
            raise err.CompanyRequired()
        # ЯК даъват = ЯК дархости база. Дарвоза дар ҳар дархости ҳар модул
        # кор мекунад, бинобар ин нархи он қасдан ба як ``SELECT`` маҳдуд аст
        # (ниг. ``services_entitlements.gate_feature``). Ҳамон ҷо ҳам қарори
        # fail-open-и «план муайян нашудааст» ҷойгир аст.
        entitlements.gate_feature(company, feature)
        return True


class RequiresAdvancedAnalytics(BasePermission):
    """Илова бар дарвозаи МОДУЛ, имконияти ``advanced_analytics``-ро талаб мекунад.

    *** ЧАРО СИНФИ ҶУДО, НА ``required_feature`` ***

    ``RequiresFeature`` ЯК код мегирад, ва ҳар endpoint-и analytics аллакай
    коди МОДУЛИ худро дорад (``crm``, ``construction``, ``finance``…). Ин ҷо
    ДУ дарвоза лозим аст: модул ВА таҳлили амиқ.

    *** ЧАРО СИНФ, НА ДЕКОРАТОР ***

    Барои содирот декоратори ``require_feature_gate`` кофӣ буд — он ҷо як
    метод буд. Ин ҷо дарвоза ба синфи АСОСИИ ҳар модул гузошта мешавад ва
    даҳҳо зерсинф онро мерос мегиранд. Зерсинфе, ки рӯзе ``get``-ро аз нав
    менависад, декораторро хомӯшона гум мекард; синфи иҷозат дар қабати DRF
    кор мекунад ва аз бекоркунии метод вобаста нест.

    *** МАРЗИ МАҲСУЛОТ ***

    Нархнома ду планро маҳз бо ҳамин ҷудо мекунад::

        starter       490  — «Барои дастаи хурд: фурӯш, сохтмон ва анбор.»
        professional 1490  — «Ҳамаи модулҳо, содирот ва ТАҲЛИЛИ АМИҚ.»

    Яъне ``starter`` модулҳои худро пурра мегирад — рӯйхат, сохтан, ҳолат,
    ҳисобот — вале қабати ``*/analytics/*`` имконияти ҷудогонаи фурӯхташаванда
    аст. То ин ҷо ``Feature.ADVANCED_ANALYTICS`` дар тамоми ``apps/`` СИФР
    истифода дошт: он фурӯхта мешуд ва ҳеҷ ҷо талаб намешуд.

    ``executive`` ба ин дарвоза дохил НАМЕШАВАД: он модули ҶУДОГОНА аст ва
    коди ``Feature.EXECUTIVE``-и худро дорад.
    """

    message = "Имконият дар плани ҷорӣ нест."

    def has_permission(self, request, view) -> bool:
        company = getattr(request, "company", None)
        if company is None:
            # Ҳамон қоидаи ``RequiresFeature``: tenant ҳанӯз ҳал нашудааст,
            # коди дурустро ``HasActiveCompany`` медиҳад — ин ҷо fail-closed.
            return False
        entitlements.gate_feature(company, Feature.ADVANCED_ANALYTICS)
        return True


def require_feature_gate(feature: str) -> Callable:
    """Декоратор барои view-и ФУНКСИОНАЛӢ (``@api_view``) ва методи оддӣ.

    Синфи permission танҳо дар қабати DRF кор мекунад; сервис ва view-и
    функсионалӣ ҳамон дарвозаро бо як сатр мегиранд::

        @api_view(["GET"])
        @require_feature_gate("exports")
        def export_view(request): ...

    ``request`` аз аргументи аввал ё дуюм гирифта мешавад — то декоратор ҳам
    барои функсия (``request``), ҳам барои метод (``self, request``) кор кунад.
    """

    def decorator(func: Callable) -> Callable:
        @wraps(func)
        def wrapper(*args: Any, **kwargs: Any):
            request = _extract_request(args)
            company = getattr(request, "company", None) if request is not None else None
            if company is None:
                raise err.CompanyRequired()
            # Ҳамон дарвоза, ки ``RequiresFeature`` дорад: ду дарвозаи як
            # қабат бояд як хел рафтор кунанд, вагарна ҳамон endpoint вобаста
            # ба тарзи навиштанаш ду ҷавоби гуногун медод.
            entitlements.gate_feature(company, feature)
            return func(*args, **kwargs)

        return wrapper

    return decorator


def _extract_request(args: tuple) -> Any | None:
    """Аввалин аргументе, ки ба request монанд аст (``company``/``method``)."""
    for candidate in args[:2]:
        if hasattr(candidate, "method") or hasattr(candidate, "company"):
            return candidate
    return None
