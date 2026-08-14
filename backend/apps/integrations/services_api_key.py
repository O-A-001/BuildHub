"""Давраи ҳаёти калиди API: сохтан, бекор кардан, ротатсия (Phase 12, §W0-A).

*** СИРР ЯК БОР ***

``create_api_key`` ва ``rotate_api_key`` ҷуфти ``(калид, сатри ХОМ)``
бармегардонанд — ҳамон қарордоди ``portal.services_customer.create_invitation``
(``return invitation, raw_token``). Сатри хом дар ҳеҷ ҷо нигоҳ дошта
намешавад: на дар база, на дар audit, на дар log. Агар мизоҷ онро гум кунад,
ягона роҳ ротатсия аст — маҳз ҳамин чиз калидро эътимоднома мекунад, на парол.

*** ЧАРО РОТАТСИЯ = САТРИ НАВ + БЕКОРКУНИИ КӮҲНА ***

Ҷойгузини ``secret_hash`` дар ҷои худ (in-place) содатар мебуд, вале таърихро
нест мекард: пас аз ҳодисаи бехатарӣ маълум намешуд, ки калиди кӯҳна кай ва аз
куҷо истифода мешуд. Ду сатр бо ``rotated_from`` ҳам занҷирро нигоҳ медоранд,
ҳам ба ``last_used_at``-и калиди кӯҳна имкон медиҳанд, ки нишон диҳанд оё касе
ҳанӯз бо он меояд.

*** ЧАРО СОХТАН ДАРВОЗАИ ИҶОЗАТ ДОРАД (§W2-C) ***

Пештар сохтани калид ду чизро месанҷид: имконияти плани ``api_access`` ва
дурустии номи scope. Ҳеҷ санҷише набуд, ки СОЗАНДА худаш ба он домен дастрасӣ
дорад — яъне узви бо нақши маҳдуд (коргари фурӯш бе ``finance.view``)
метавонист калиди ``finance.read`` созад ва тамоми молияи ширкатро хонад.
Калид аз соҳиби худ пурқувваттар мешуд, ва ин маҳз эскалатсияи имтиёз аст.

``guard_scope_privileges`` ин ҷо (дар сервис) меистад ва на дар view — ҳамон
далели ``guard_api_key_creation``: ҳар роҳи сохтани калид (view, ротатсия,
management command-и оянда) аз ҳамин функсия мегузарад.

**Дарвозаи сохтан кофӣ НЕСТ.** Нақши узвият метавонад ПАС аз сохтани калид
кӯтоҳ шавад ва он гоҳ калид имтиёзи кӯҳнаро абадӣ нигоҳ медошт. Аз ин рӯ
дарвозаи ДУЮМ дар ``permissions_api.HasApiKeyScope`` дар ҲАР дархост кор
мекунад — ва маҳз он муҳимтар аст.
"""

from __future__ import annotations

import datetime as dt

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.utils import generate_token, hash_token
from apps.subscriptions.services_api_access import guard_api_key_creation

from .models_api_key import ApiKey, ApiKeyStatus
from .scope_registry import API_SCOPE_CODES, missing_permissions_for, unknown_scopes

__all__ = [
    "PREFIX_BYTES",
    "SECRET_BYTES",
    "build_raw_key",
    "create_api_key",
    "environment_label",
    "guard_scope_privileges",
    "membership_permission_codes",
    "revoke_api_key",
    "rotate_api_key",
]

#: 12 байт → 16 аломати urlsafe-base64. Маҳз 16 — андозаи майдони ``prefix``.
#: Ин на сирр аст, балки идентификатор: вазифаи он ягонагӣ ва ҷустуҷӯи
#: ЯК-``SELECT``-а мебошад, бинобар ин 96 бит комилан кофист.
PREFIX_BYTES = 12
#: 32 байт → 43 аломат. Ҳамон буҷаи энтропияи ``generate_token``-и пешфарз,
#: ки барои токени даъватнома ва сессия истифода мешавад.
SECRET_BYTES = 32
#: Чанд бор кӯшиши гирифтани префикси ягона. Бархӯрд дар 96 бит амалан ғайри-
#: имкон аст; ҳалқа танҳо барои он аст, ки ҳолати «ғайриимкон» 500 надиҳад.
_PREFIX_ATTEMPTS = 5


def environment_label() -> str:
    """``bh_live_`` ё ``bh_test_`` — вобаста ба ``DEBUG``.

    Тамға танҳо барои ОДАМ аст ва дар база нигоҳ дошта намешавад: калиди
    санҷишӣ бояд дар як нигоҳ (дар screenshot, дар тикети дастгирӣ) аз калиди
    воқеӣ фарқ кунад. Санҷиши аутентификатсия ҳарду тамғаро қабул мекунад —
    ниг. ``ApiKeyAuthentication._environment_labels``.
    """
    if getattr(settings, "DEBUG", False):
        return str(getattr(settings, "API_KEY_PREFIX_TEST", "bh_test_"))
    return str(getattr(settings, "API_KEY_PREFIX_LIVE", "bh_live_"))


def build_raw_key(prefix: str, secret: str) -> str:
    """``bh_live_<prefix>.<secret>`` — ягона ҷои сохтани сатри хом."""
    return f"{environment_label()}{prefix}.{secret}"


def validate_scopes(scopes) -> list[str]:
    """Scope-ҳоро месанҷад ва тартиби РЕЕСТРро мебахшад.

    Тартиби воридшуда қасдан партофта мешавад: ду калиди бо ҳамон доира бояд
    дар ҷавоби API айнан як хел бошанд, вагарна муқоисаи диффи танзимот
    (``terraform``, ``git``) ҳар дафъа фарқияти бардурӯғ нишон медод.
    """
    unknown = unknown_scopes(scopes)
    if unknown:
        raise err.ApiScopeUnknown(
            details={
                "field": "scopes",
                "unknown": list(unknown),
                "known": list(API_SCOPE_CODES),
            }
        )
    requested = {str(scope) for scope in scopes or ()}
    return [code for code in API_SCOPE_CODES if code in requested]


def membership_permission_codes(membership) -> frozenset[str]:
    """Ҳамаи кодҳои иҷозати узвият — ЯК даъвати ``authz``, на код-ба-код.

    *** ЧАРО ``permission_codes``, НА ``has_permission`` ДАР ҲАЛҚА ***

    ``authz.has_permission`` барои ҲАР код ду ``SELECT`` мезанад (нақшҳои
    системавӣ + мавҷудияти иҷозат). ``crm.write`` шаш код дорад — яъне 12
    пурсиш барои ЯК scope. ``permission_codes`` бошад маҷмӯи пурраро бо як
    (барои ``owner``) ё ду пурсиш медиҳад ва натиҷа маҳз ҳамон аст:
    зерсинфи ``owner`` дар ҳарду роҳ кӯтоҳ пайваст мешавад.

    Узвияти ``None``/ғайрифаъол маҷмӯи ХОЛӢ медиҳад — қарордоди худи
    ``authz``. Ин fail-closed аст: ҳар scope рад мешавад.
    """
    from apps.permissions.services import authz

    return frozenset(authz.permission_codes(membership))


def guard_scope_privileges(membership, scopes, granted_codes=None) -> None:
    """Калид набояд аз узвияти созанда пурқувваттар бошад → вагарна ``422``.

    ``http_status=422``, ҳарчанд синфи ``ApiScopeDenied`` пешфарз ``403``
    дорад: ин ҷо на «ба ту иҷозат нест ин endpoint-ро занӣ», балки «бадани
    дархост нодуруст аст — доираеро мехоҳӣ, ки дода наметавонӣ». Ҳамон
    зинаи ``api_scope_unknown`` (422) — ҳарду хатои ФОРМАи сохтани калиданд ва
    UI ҳарду ро дар як ҷо (майдони ``scopes``) нишон медиҳад. Дар лаҳзаи
    ИСТИФОДА ҳамон код ``403`` мемонад.

    ``granted_codes`` барои даъваткунандае, ки маҷмӯъро аллакай ҳисоб кардааст
    (``rotate`` → ``create``) — вагарна такрори бефоидаи ду пурсиш.
    """
    granted = membership_permission_codes(membership) if granted_codes is None else granted_codes
    missing_scopes, missing_permissions = missing_permissions_for(scopes, granted)
    if not missing_scopes:
        return
    raise err.ApiScopeDenied(
        "Барои ин доираҳо иҷозати шумо кофӣ нест.",
        http_status=422,
        details={
            "field": "scopes",
            # Калиди ``scopes`` ҳамон маънои қарордоди ``ApiScopeDenied``-ро
            # дорад: доираҳое, ки дар дархост омадаанд.
            "scopes": [str(scope) for scope in scopes or ()],
            "missing_scopes": list(missing_scopes),
            "missing_permissions": list(missing_permissions),
        },
    )


def _new_prefix() -> str:
    for _ in range(_PREFIX_ATTEMPTS):
        candidate = generate_token(PREFIX_BYTES)[:16]
        if not ApiKey.all_objects.filter(prefix=candidate).exists():
            return candidate
    raise err.Conflict(  # pragma: no cover — амалан ғайриимкон
        "Префикси ягонаи калид сохта нашуд.", code="conflict", http_status=409
    )


@transaction.atomic
def create_api_key(
    company,
    membership,
    *,
    name: str,
    scopes,
    expires_at: dt.datetime | None = None,
    actor=None,
    request=None,
    rotated_from: ApiKey | None = None,
) -> tuple[ApiKey, str]:
    """Калиди нав + сатри ХОМ (як бор).

    Дарвозаи ``guard_api_key_creation`` МАҲЗ ин ҷост ва на дар view: ҳар роҳи
    сохтани калид (view, ротатсия, management command-и оянда) аз ҳамин
    функсия мегузарад ва ҳеҷ кас онро «фаромӯш» карда наметавонад.

    Тартиби се дарвоза маънодор аст: план → дурустии ном → ИҶОЗАТ. Аввал
    ҷавоби «ин имконият умуман харида нашудааст», баъд «чунин доира вуҷуд
    надорад» ва танҳо дар охир «ту онро дода наметавонӣ» — вагарна мизоҷи бе
    плани ``api_access`` ба ҷои ``feature_not_available`` рӯйхати иҷозатҳои
    норасидаро мегирифт, ки барои ӯ ҳеҷ маъно надорад.
    """
    guard_api_key_creation(company)
    clean_scopes = validate_scopes(scopes)
    guard_scope_privileges(membership, clean_scopes)

    secret = generate_token(SECRET_BYTES)
    for _ in range(_PREFIX_ATTEMPTS):
        prefix = _new_prefix()
        try:
            with transaction.atomic():
                key = ApiKey.objects.create(
                    company=company,
                    membership=membership,
                    name=name,
                    prefix=prefix,
                    secret_hash=hash_token(secret),
                    scopes=clean_scopes,
                    status=ApiKeyStatus.ACTIVE,
                    expires_at=expires_at,
                    created_by=actor,
                    rotated_from=rotated_from,
                )
            break
        except IntegrityError:  # pragma: no cover — гонки префикс
            continue
    else:  # pragma: no cover — амалан ғайриимкон
        raise err.Conflict("Калиди API сохта нашуд.", code="conflict", http_status=409)

    audit.record(
        "integration.api_key.create",
        company=company,
        actor=actor,
        membership=membership,
        entity_type="ApiKey",
        entity_id=key.pk,
        entity_label=key.name,
        # ДИҚҚАТ: ``prefix`` қисми ОШКОРИ калид аст ва барои таҳқиқот лозим
        # (маҳз ӯ дар log-и дархост менишинад). Сирр ва сатри ХОМ ин ҷо ҳеҷ
        # гоҳ намеоянд — тести ошкор ҳаминро месанҷад.
        new_values={
            "prefix": key.prefix,
            "scopes": clean_scopes,
            "expires_at": expires_at.isoformat() if expires_at else None,
            "rotated_from": str(rotated_from.pk) if rotated_from else None,
        },
        category="integration",
        request=request,
    )
    return key, build_raw_key(prefix, secret)


def revoke_api_key(key: ApiKey, *, actor=None, reason: str = "", request=None) -> ApiKey:
    """Калидро мекушад. Идемпотент: бекоркунии такрорӣ ҳамон сатрро медиҳад.

    Идемпотентӣ қасдан аст ва ҳамон қарори ``confirm_reservation``-и Phase 3:
    ҳангоми ҳодисаи бехатарӣ як нафар тугмаро чанд бор мезанад ва ҷавоби
    ``409`` танҳо ба ваҳм илова мекард. Ҳолати ниҳоӣ дар ҳарду ҳолат як хел
    аст — калид мурда.
    """
    if key.status == ApiKeyStatus.REVOKED:
        return key
    key.status = ApiKeyStatus.REVOKED
    key.revoked_at = timezone.now()
    key.revoked_by = actor
    key.revoke_reason = (reason or "")[:255]
    key.save(update_fields=["status", "revoked_at", "revoked_by", "revoke_reason", "updated_at"])
    audit.record(
        "integration.api_key.revoke",
        company=key.company,
        actor=actor,
        entity_type="ApiKey",
        entity_id=key.pk,
        entity_label=key.name,
        new_values={"status": key.status, "reason": key.revoke_reason},
        category="integration",
        severity="warning",
        request=request,
    )
    return key


@transaction.atomic
def rotate_api_key(key: ApiKey, *, actor=None, request=None) -> tuple[ApiKey, str]:
    """Калиди навро бо ҲАМОН доира месозад ва кӯҳнаро фавран мекушад.

    *** ЧАРО БЕ «ДАВРАИ ИМТИЁЗӢ» ***

    Дар назари аввал доданӣ ба калиди кӯҳна чанд соати иловагӣ қулай менамояд
    (мизоҷ вақт мегирад, ки танзимотро иваз кунад). Вале ротатсия дар амал
    маҳз пас аз ФОШШАВИИ сирр иҷро мешавад — ва он гоҳ ҳар дақиқаи иловагӣ
    дари кушода аст. Мизоҷе, ки танзимоти нармтар мехоҳад, метавонад калиди
    ДУЮМ созад, онро васл кунад ва баъд якумро бекор кунад: ҳамон натиҷа, вале
    бо қарори ОШКОРИ худаш.

    *** ЧАРО РОТАТСИЯ ИҶОЗАТРО АЗ НАВ МЕСАНҶАД (§W2-C) ***

    Калиди нав аз узвияти ҲОЗИРА мерос мегирад, на аз узвияти лаҳзаи сохтани
    калиди кӯҳна. Агар нақши узв дар байн кӯтоҳ шуда бошад, ротатсия ``422``
    медиҳад — вагарна вай ба роҳи оддии «дароз кардани умри» имтиёзи аллакай
    гирифташуда табдил меёфт. Санҷиш худ ба худ кор мекунад: ``create_api_key``
    ҳамон ``guard_scope_privileges``-ро бо ``key.membership`` даъват мекунад.
    """
    new_key, raw = create_api_key(
        key.company,
        key.membership,
        name=key.name,
        scopes=key.scopes,
        expires_at=key.expires_at,
        actor=actor,
        request=request,
        rotated_from=key,
    )
    revoke_api_key(key, actor=actor, reason="rotated", request=request)
    audit.record(
        "integration.api_key.rotate",
        company=key.company,
        actor=actor,
        entity_type="ApiKey",
        entity_id=new_key.pk,
        entity_label=new_key.name,
        new_values={"rotated_from": str(key.pk), "prefix": new_key.prefix},
        category="integration",
        severity="warning",
        request=request,
    )
    return new_key, raw
