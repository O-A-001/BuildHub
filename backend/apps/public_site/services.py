"""Қабати хидматии вебсайти оммавӣ (Phase 4.1).

ЯГОНА манбаи ҳақиқат барои давраи ҳаёти ``PublicSiteSettings``,
``CompanyDomain`` ва ``PublicNavigationItem``. Ҳеҷ view ё serializer ин
сатрҳоро мустақиман наменависад.

Қоидаҳои асосии домен:

1. **Ҳеҷ сайт худкор publish намешавад.** ``ensure_site_settings`` сатрро lazy
   ва дар ҳолати ``draft`` месозад; танҳо ``publish_site`` бо валидатсияи
   пурраи §25 онро ``published`` мекунад — transactional ва бо audit.
2. **Медиаи махфӣ ҳеҷ гоҳ public намешавад.** Ҳар FK-и файл (logo, favicon,
   og_image, logo_dark) танҳо ба ``FileObject``-и ҲАМИН ширкат, бо
   ``is_private=False`` ва ҳолати тайёр ишора карда метавонад.
3. **``verification_token`` ба СОҲИБИ домен дода мешавад, вале ба log НЕ.**
   Токен маънои худро танҳо дар сабти DNS TXT дорад: корбар онро дар зонаи
   худ мегузорад ва ``dns_check`` онро аз БЕРУН мехонад. Пинҳон кардани он аз
   худи корбар тасдиқро номумкин мекард (маҳз ҳамон камбудии Phase 4). Audit
   ва log ҳамон тавр танҳо ном ва ҳолатро сабт мекунанд.
4. **Cache-и public аз они A2 аст.** Ин модул онро тавассути import-и танбал
   даъват мекунад (``_invalidate_public_cache``); то пайдо шудани
   ``apps/public_site/cache.py`` invalidation содакорона skip мешавад.
"""

from __future__ import annotations

import secrets
from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.files.models import FileObject
from apps.projects.models import Project
from apps.properties.models import Unit

from . import dns_check, validators
from .models import CompanyDomain, PublicNavigationItem, PublicSiteSettings

# --- Иҷозатҳо -----------------------------------------------------------------
VIEW_PERMISSION = "public_site.view"
MANAGE_PERMISSION = "public_site.manage"
PUBLISH_PERMISSION = "public_site.publish"
MANAGE_DOMAIN_PERMISSION = "public_site.manage_domain"
MANAGE_SEO_PERMISSION = "public_site.manage_seo"

# --- Slug-и entity барои audit -------------------------------------------------
SETTINGS_ENTITY = "public_site_settings"
DOMAIN_ENTITY = "public_site_domain"
NAVIGATION_ENTITY = "public_site_navigation"

# --- Майдонҳо ------------------------------------------------------------------
#: Майдонҳои SEO — корбари дорои ТАНҲО ``public_site.manage_seo`` метавонад
#: маҳз ҳаминҳоро тағйир диҳад (ниг. ``views_manage``).
SEO_FIELDS: tuple[str, ...] = (
    "seo_title",
    "seo_description",
    "seo_keywords",
    "robots_index",
    "robots_follow",
)

#: FK-ҳои файлӣ — ҳар кадом санҷиши company-худӣ ва ғайримахфӣ мегузарад.
FILE_FIELDS: tuple[str, ...] = ("logo", "logo_dark", "favicon", "og_image")

#: Рӯйхати САФЕДи майдонҳое, ки PATCH-и танзимот тағйир дода метавонад.
#: ``status``/``published_at`` дидаву дониста нестанд: онҳо танҳо тавассути
#: publish/unpublish ҳаракат мекунанд.
UPDATABLE_FIELDS: tuple[str, ...] = (
    "site_name",
    "tagline",
    "description",
    "subdomain",
    "path_slug",
    "contact_phone",
    "contact_email",
    "whatsapp",
    "telegram",
    "instagram",
    "facebook",
    "youtube",
    "address",
    "map_lat",
    "map_lng",
    "primary_color",
    "secondary_color",
    "accent_color",
    "background_color",
    "surface_color",
    "text_color",
    "heading_font",
    "body_font",
    "header_style",
    "footer_style",
    "default_locale",
    "supported_locales",
    "is_enabled",
    *(f"feature_{key}" for key in validators.FEATURE_KEYS),
    *SEO_FIELDS,
    "analytics",
    *FILE_FIELDS,
)


# --- Cache invalidation (қабати A2, import-и танбал) ---------------------------
def _invalidate_public_cache(company) -> None:
    """Cache-и public API-ро барои ширкат бекор мекунад (агар мавҷуд бошад).

    ``apps.public_site.cache`` аз они agent-и A2 аст; то пайдо шуданаш ин ҷо
    fallback-и бе-cache кор мекунад — ҳеҷ хато пинҳон намешавад, танҳо қабати
    ихтиёрӣ ҳанӯз васл нашудааст.
    """
    try:
        from . import cache as public_cache
    except ImportError:
        return
    invalidate = getattr(public_cache, "invalidate_for_company", None)
    if callable(invalidate):
        invalidate(company)


# --- Танзимот: lazy ensure -----------------------------------------------------
def ensure_site_settings(company) -> PublicSiteSettings:
    """Сатри танзимотро lazy месозад (draft, unpublished) ё мавҷударо медиҳад.

    Ду дархости ҳамзамон бехатаранд: ``IntegrityError``-и OneToOne ба хониши
    такрорӣ бармегардад. ҲЕҶ ГОҲ publish намекунад.
    """
    existing = PublicSiteSettings.objects.filter(company=company).first()
    if existing is not None:
        return existing
    default_locale = (
        company.default_language if company.default_language in validators.ALLOWED_LOCALES else "tg"
    )
    try:
        with transaction.atomic():
            return PublicSiteSettings.objects.create(
                company=company,
                site_name=company.name,
                path_slug=company.slug,
                default_locale=default_locale,
            )
    except IntegrityError:
        return PublicSiteSettings.objects.get(company=company)


# --- Танзимот: навсозӣ ---------------------------------------------------------
def _resolve_file(company, value: Any, *, field: str) -> FileObject | None:
    """UUID-и файлро ба ``FileObject``-и ҲАМИН ширкат ҳал мекунад.

    Файли ширкати дигар ва файли вуҷуднадошта ҚАСДАН як хато медиҳанд, то
    мавҷудияти файли бегона ошкор нашавад. Медиаи private ва файли нотайёр рад
    мешавад — саҳифаи оммавӣ набояд тасодуфан ҳуҷҷати дохилиро кушояд.
    """
    if value is None:
        return None
    if isinstance(value, FileObject):
        file_obj = FileObject.objects.for_company(company).alive().filter(pk=value.pk).first()
    else:
        file_obj = FileObject.objects.for_company(company).alive().filter(pk=value).first()
    if file_obj is None:
        raise err.ValidationError(
            "Файл ёфт нашуд.", details=[{"field": field, "code": "file_not_found"}]
        )
    if file_obj.is_private:
        raise err.ValidationError(
            "Медиаи махфӣ дар сайти оммавӣ истифода намешавад.",
            details=[{"field": field, "code": "file_not_public"}],
        )
    if file_obj.status not in (FileObject.Status.READY, FileObject.Status.UPLOADED):
        raise err.ValidationError(
            "Файл ҳанӯз тайёр нест.",
            details=[{"field": field, "code": "file_not_ready"}],
        )
    return file_obj


def _guard_slug_collision(instance: PublicSiteSettings, data: dict[str, Any]) -> None:
    """Бархӯрди subdomain/path_slug-ро пеш аз навиштан бо хатои фаҳмо рад мекунад.

    Constraint-ҳои қисмии база ҳимояи охирин мемонанд (ду transaction-и
    ҳамзамон), вале роҳи муқаррарӣ бояд 409-и фаҳмо гирад, на 500.
    """
    for field in ("subdomain", "path_slug"):
        value = data.get(field)
        if not value:
            continue
        clash = PublicSiteSettings.objects.filter(**{field: value}).exclude(pk=instance.pk).exists()
        if clash:
            raise err.Conflict(
                "Ин идентификатор аллакай банд аст.",
                details={"reason": f"{field}_taken", "field": field, "value": value},
            )


def apply_settings_update(
    instance: PublicSiteSettings,
    data: dict[str, Any],
    *,
    actor=None,
    request=None,
) -> PublicSiteSettings:
    """Танзимотро навсозӣ мекунад. Сатр бояд аллакай ҚУЛФ шуда бошад.

    Даъваткунанда (view) сатрро бо ``LockedVersionMixin`` қулф ва version-ро
    санҷидааст; ин ҷо танҳо қоидаҳои домен мемонанд: allowlist-и майдонҳо,
    normalization-и subdomain, санҷиши файлҳо, бархӯрд ва ``full_clean``.
    """
    unknown = sorted(set(data) - set(UPDATABLE_FIELDS))
    if unknown:
        raise err.ValidationError(
            "Майдон(ҳо)-и номаълум ё тағйирнопазир.",
            details=[{"field": name, "code": "unknown_field"} for name in unknown],
        )

    payload = dict(data)
    if payload.get("subdomain"):
        payload["subdomain"] = validators.normalize_subdomain(str(payload["subdomain"]))
    for field in FILE_FIELDS:
        if field in payload:
            payload[field] = _resolve_file(instance.company, payload[field], field=field)

    _guard_slug_collision(instance, payload)

    old_values = {name: _auditable(getattr(instance, name)) for name in payload}
    for name, value in payload.items():
        setattr(instance, name, value)
    instance.full_clean()
    instance.bump_version()
    try:
        instance.save()
    except IntegrityError as exc:
        # Ду transaction-и ҳамзамон ҳамон subdomain-ро гирифтанд — 409, на 500.
        raise err.Conflict(
            "Ин идентификатор аллакай банд аст.",
            details={"reason": "identifier_taken"},
        ) from exc

    audit.record(
        "public_site.settings_updated",
        company=instance.company,
        actor=actor,
        entity_type=SETTINGS_ENTITY,
        entity_id=instance.pk,
        entity_label=instance.site_name,
        old_values=old_values,
        new_values={name: _auditable(getattr(instance, name)) for name in payload},
        request=request,
    )
    _invalidate_public_cache(instance.company)
    return instance


def _auditable(value: Any) -> Any:
    """Қимати майдонро ба шакли JSON-бехатар барои audit меорад."""
    if isinstance(value, FileObject):
        return str(value.pk)
    if hasattr(value, "isoformat"):
        return value.isoformat()
    if isinstance(value, (dict, list, bool, int, str)) or value is None:
        return value
    return str(value)


# --- Publish / Unpublish -------------------------------------------------------
def _publish_blockers(instance: PublicSiteSettings) -> list[str]:
    """Рӯйхати сабабҳое, ки publish-ро бозмедоранд (валидатсияи §25)."""
    missing: list[str] = []
    if not instance.site_name.strip():
        missing.append("site_name_required")
    if not instance.subdomain and not instance.path_slug:
        missing.append("identifier_required")
    supported = instance.supported_locales if isinstance(instance.supported_locales, list) else []
    if instance.default_locale not in supported:
        missing.append("default_locale_not_supported")
    # Logo: ё logo-и худи сайт, ё fallback — logo-и ширкат.
    if instance.logo_id is None and instance.company.logo_id is None:
        missing.append("logo_required")
    if not instance.contact_phone.strip() and not instance.contact_email.strip():
        missing.append("contact_required")
    if not instance.company.is_active:
        missing.append("company_not_active")
    return missing


def publish_site(instance: PublicSiteSettings, *, actor=None, request=None) -> PublicSiteSettings:
    """Сайтро publish мекунад. Сатр бояд аллакай қулф шуда бошад (transaction).

    Валидатсияи пурраи §25 мегузарад; ҳар камбудӣ дар ``details["missing"]``
    номбар мешавад, то UI маҳз қадами намерасидаро нишон диҳад.
    """
    missing = _publish_blockers(instance)
    if missing:
        raise err.BusinessRuleViolation(
            "Сайт барои publish омода нест.",
            details={"missing": missing},
        )
    instance.status = PublicSiteSettings.Status.PUBLISHED
    instance.published_at = timezone.now()
    instance.bump_version()
    instance.save(update_fields=["status", "published_at", "row_version", "updated_at"])
    audit.record(
        "public_site.published",
        company=instance.company,
        actor=actor,
        entity_type=SETTINGS_ENTITY,
        entity_id=instance.pk,
        entity_label=instance.site_name,
        severity="notice",
        request=request,
    )
    _invalidate_public_cache(instance.company)
    return instance


def unpublish_site(instance: PublicSiteSettings, *, actor=None, request=None) -> PublicSiteSettings:
    """Сайтро аз омма мегирад (unpublished). Сатр бояд аллакай қулф шуда бошад."""
    if instance.status != PublicSiteSettings.Status.PUBLISHED:
        raise err.Conflict(
            "Сайт ҳоло published нест.",
            details={"reason": "site_not_published", "status": instance.status},
        )
    instance.status = PublicSiteSettings.Status.UNPUBLISHED
    instance.bump_version()
    instance.save(update_fields=["status", "row_version", "updated_at"])
    audit.record(
        "public_site.unpublished",
        company=instance.company,
        actor=actor,
        entity_type=SETTINGS_ENTITY,
        entity_id=instance.pk,
        entity_label=instance.site_name,
        severity="notice",
        request=request,
    )
    _invalidate_public_cache(instance.company)
    return instance


# --- Доменҳо -------------------------------------------------------------------
def add_domain(
    company,
    *,
    domain: str,
    domain_type: str = CompanyDomain.DomainType.CUSTOM,
    is_primary: bool = False,
    actor=None,
    request=None,
) -> CompanyDomain:
    """Домейни нав: normalization → ягонагӣ → token-и secrets → pending.

    Токен ба ҷавоби API ҳамчун ҚИСМИ дастури DNS бармегардад (корбар бояд
    онро дар зонаи худ гузорад), вале ба audit ва log ҳеҷ гоҳ намеравад.
    """
    normalized = validators.normalize_domain(domain)
    validators.validate_domain_name(normalized)
    if CompanyDomain.objects.filter(domain=normalized).exists():
        raise err.Conflict(
            "Ин домейн аллакай сабт шудааст.",
            details={"reason": "domain_taken", "domain": normalized},
        )
    try:
        with transaction.atomic():
            if is_primary:
                _demote_primary(company)
            row = CompanyDomain.objects.create(
                company=company,
                domain=normalized,
                domain_type=domain_type,
                is_primary=is_primary,
                verification_token=secrets.token_urlsafe(32),
            )
    except IntegrityError as exc:
        raise err.Conflict(
            "Ин домейн аллакай сабт шудааст.",
            details={"reason": "domain_taken", "domain": normalized},
        ) from exc
    audit.record(
        "public_site.domain_added",
        company=company,
        actor=actor,
        entity_type=DOMAIN_ENTITY,
        entity_id=row.pk,
        entity_label=row.domain,
        new_values={"domain": row.domain, "domain_type": row.domain_type},
        request=request,
    )
    _invalidate_public_cache(company)
    return row


def _demote_primary(company) -> None:
    """Primary-и мавҷударо мегирад — дар як ширкат танҳо як primary мемонад."""
    CompanyDomain.objects.for_company(company).filter(is_primary=True).update(
        is_primary=False, updated_at=timezone.now()
    )


def verify_domain(
    row: CompanyDomain, *, actor=None, request=None, with_tls: bool = True
) -> CompanyDomain:
    """Санҷиши ВОҚЕИИ DNS: сабти TXT хонда мешавад → ``verified`` ё ``failed``.

    【ЧАРО бе ``token``-и вуруд】Пеш ин функсия токенеро мегирифт, ки корбар
    дар бадани дархост мефиристод. Он ҳеҷ чизро исбот намекард — корбар
    маълумоти худро ба худаш бармегардонд — ва илова бар ин токен дар ҳеҷ
    ҷавоби API набуд, пас тугмаи «Тасдиқ» ҲАМЕША 400 мегирифт. Ҳоло исбот
    аз БЕРУН меояд: сабти TXT дар зонаи домен танҳо аз ҷониби соҳиби зона
    гузошта шуда метавонад.

    【ЧАРО натиҷаи манфӣ 200 аст, на 400】Нокомии санҷиш хатои дархост нест —
    дархост комилан дуруст иҷро шуд ва натиҷаи он маълумот аст («сабт ҳанӯз
    нест»). Корбар бояд ҳолати нав ва ``failure_reason``-ро бинад, на танҳо
    хатоеро, ки frontend ба banner табдил медиҳад.

    【ЧАРО ``verified``, на ``active``】``active`` маънои «домен онлайн хизмат
    мерасонад»-ро дорад ва инро танҳо танзими nginx/TLS таъмин мекунад, ки
    платформа онро ХУДКОР насб намекунад. Гузоштани ``active`` пас аз як
    санҷиши DNS ваъдаи дурӯғ мебуд.
    """
    if row.status == CompanyDomain.Status.ACTIVE:
        # Домени аллакай онлайн: тугмаи тасдиқ дар UI нест ва такрори санҷиш
        # кори task-и даврист. Идемпотент бармегардад.
        return row
    if row.status == CompanyDomain.Status.DISABLED:
        raise err.Conflict(
            "Домейн хомӯш аст; аввал онро фаъол кунед.",
            details={"reason": "domain_disabled"},
        )
    outcome = dns_check.run_check(row, with_tls=with_tls)
    _apply_check_outcome(row, outcome, promote=True, actor=actor, request=request)
    return row


def _apply_check_outcome(
    row: CompanyDomain,
    outcome: dns_check.CheckOutcome,
    *,
    promote: bool,
    actor=None,
    request=None,
) -> CompanyDomain:
    """Натиҷаи санҷишро ба сатр менависад — ЯГОНА ҷои навиштани ин майдонҳо.

    ``promote=False`` барои домени аллакай ``verified``/``active`` истифода
    мешавад: он ҷо мо танҳо мушоҳидаро (TLS, вақт, сабаб) нав мекунем ва
    ҳолатро ДАСТ НАМЕРАСОНЕМ. Як нокомии гузарои DNS набояд сайти зиндаро
    хомӯш кунад; хомӯш кардан қарори огоҳонаи инсон аст.
    """
    now = timezone.now()
    fields = ["failure_reason", "last_checked_at", "check_attempts", "updated_at"]
    row.last_checked_at = now
    row.failure_reason = outcome.reason
    if outcome.tls_status != dns_check.TlsStatus.UNKNOWN:
        row.tls_status = outcome.tls_status
        row.tls_checked_at = now
        fields += ["tls_status", "tls_checked_at"]

    if outcome.ok:
        row.check_attempts = 0
        if promote and row.status != CompanyDomain.Status.ACTIVE:
            row.status = CompanyDomain.Status.VERIFIED
            row.verified_at = row.verified_at or now
            fields += ["status", "verified_at"]
    else:
        row.check_attempts = row.check_attempts + 1
        if promote and row.status not in (
            CompanyDomain.Status.ACTIVE,
            CompanyDomain.Status.DISABLED,
        ):
            row.status = CompanyDomain.Status.FAILED
            fields.append("status")

    with transaction.atomic():
        row.save(update_fields=sorted(set(fields)))

    if not promote:
        # Такрорсанҷии фонӣ ҳолатро тағйир намедиҳад — сабти audit барои ҳар
        # 15 дақиқа танҳо ғавғо мебуд.
        return row
    audit.record(
        "public_site.domain_verified" if outcome.ok else "public_site.domain_verify_failed",
        company=row.company,
        actor=actor,
        entity_type=DOMAIN_ENTITY,
        entity_id=row.pk,
        entity_label=row.domain,
        new_values={"status": row.status, "failure_reason": row.failure_reason},
        severity="notice" if outcome.ok else "warning",
        request=request,
    )
    _invalidate_public_cache(row.company)
    return row


def recheck_domain(row: CompanyDomain) -> CompanyDomain:
    """Такрорсанҷии фонӣ (task-и даврӣ) — ниг. ``_apply_check_outcome``.

    Барои ``pending``/``failed`` ҳолат боло бурда мешавад (корбар DNS-ро
    танзим кард — набояд маҷбур шавад тугмаро зер кунад), барои
    ``verified``/``active`` танҳо мушоҳида нав мешавад.
    """
    promote = row.status in (CompanyDomain.Status.PENDING, CompanyDomain.Status.FAILED)
    outcome = dns_check.run_check(row)
    return _apply_check_outcome(row, outcome, promote=promote)


def update_domain(
    row: CompanyDomain, data: dict[str, Any], *, actor=None, request=None
) -> CompanyDomain:
    """Навсозии маҳдуди домейн: ``is_primary`` ва хомӯш/фаъол кардан.

    Худи ``domain`` ҚАСДАН тағйирнопазир аст: домейни нав = сабти нав бо
    verification-и нав; вагарна домейни тасдиқшуда «бе тасдиқ» иваз мешуд.

    Гузариш ба ``active`` танҳо пас аз ``verified_at`` иҷозат аст ва ин
    ЭЪЛОНИ ИНСОН аст: «ман ``server_name`` ва сертификатро насб кардам».
    Платформа TLS-ро худкор насб НАМЕКУНАД (ҳеҷ ACME/certbot вуҷуд надорад),
    бинобар ин ягон код ҳақ надорад ин гузаришро худаш иҷро кунад.
    """
    allowed = {"is_primary", "status"}
    unknown = sorted(set(data) - allowed)
    if unknown:
        raise err.ValidationError(
            "Майдон(ҳо)-и тағйирнопазир.",
            details=[{"field": name, "code": "unknown_field"} for name in unknown],
        )
    old_values = {"is_primary": row.is_primary, "status": row.status}
    update_fields = ["updated_at"]
    with transaction.atomic():
        if "status" in data:
            target = data["status"]
            if target == CompanyDomain.Status.DISABLED:
                row.status = CompanyDomain.Status.DISABLED
            elif target == CompanyDomain.Status.ACTIVE and row.verified_at is not None:
                row.status = CompanyDomain.Status.ACTIVE
            else:
                raise err.Conflict(
                    "Гузариши ҳолати домейн иҷозат нест.",
                    details={"reason": "invalid_domain_transition", "target": str(target)},
                )
            update_fields.append("status")
        if "is_primary" in data:
            value = bool(data["is_primary"])
            if value and not row.is_primary:
                _demote_primary(row.company)
            row.is_primary = value
            update_fields.append("is_primary")
        row.save(update_fields=update_fields)
    audit.record(
        "public_site.domain_updated",
        company=row.company,
        actor=actor,
        entity_type=DOMAIN_ENTITY,
        entity_id=row.pk,
        entity_label=row.domain,
        old_values=old_values,
        new_values={"is_primary": row.is_primary, "status": row.status},
        request=request,
    )
    _invalidate_public_cache(row.company)
    return row


def remove_domain(row: CompanyDomain, *, actor=None, request=None) -> None:
    """Домейнро soft-delete мекунад (барқароршаванда аз қабати дохилӣ)."""
    row.soft_delete(by=actor)
    audit.record(
        "public_site.domain_removed",
        company=row.company,
        actor=actor,
        entity_type=DOMAIN_ENTITY,
        entity_id=row.pk,
        entity_label=row.domain,
        severity="notice",
        request=request,
    )
    _invalidate_public_cache(row.company)


# --- Навигатсия ----------------------------------------------------------------
def _resolve_parent(settings_obj: PublicSiteSettings, value: Any) -> PublicNavigationItem | None:
    """Волидро дар доираи ҲАМОН сайт ҳал мекунад; бегона = ёфт нашуд."""
    if value is None:
        return None
    pk = value.pk if isinstance(value, PublicNavigationItem) else value
    parent = PublicNavigationItem.objects.filter(settings=settings_obj, pk=pk).first()
    if parent is None:
        raise err.ValidationError(
            "Волид ёфт нашуд.", details=[{"field": "parent", "code": "parent_not_found"}]
        )
    return parent


def create_navigation_item(
    settings_obj: PublicSiteSettings,
    data: dict[str, Any],
    *,
    actor=None,
    request=None,
) -> PublicNavigationItem:
    """Банди нави меню — ҳамаи қоидаҳо дар ``PublicNavigationItem.clean``."""
    payload = dict(data)
    payload["parent"] = _resolve_parent(settings_obj, payload.get("parent"))
    item = PublicNavigationItem(company=settings_obj.company, settings=settings_obj, **payload)
    item.full_clean()
    item.save()
    _invalidate_public_cache(settings_obj.company)
    return item


def update_navigation_item(
    item: PublicNavigationItem, data: dict[str, Any], *, actor=None, request=None
) -> PublicNavigationItem:
    """Таҳрири банди меню; волид низ дар доираи ҳамон сайт мемонад."""
    payload = dict(data)
    if "parent" in payload:
        payload["parent"] = _resolve_parent(item.settings, payload["parent"])
    for name, value in payload.items():
        setattr(item, name, value)
    item.full_clean()
    item.save()
    _invalidate_public_cache(item.company)
    return item


def delete_navigation_item(item: PublicNavigationItem, *, actor=None, request=None) -> None:
    """Банди менюро (ва зербандҳояшро) аз меню мегирад — soft delete."""
    with transaction.atomic():
        for child in item.children.all():
            child.soft_delete(by=actor)
        item.soft_delete(by=actor)
    _invalidate_public_cache(item.company)


# --- Омори public --------------------------------------------------------------
def public_stats(company) -> dict[str, int]:
    """Ҳисобкунакҳои сайти оммавӣ аз маълумоти ҶОРИИ tenant (функсияи соф).

    Танҳо лоиҳаҳои зинда, фаъол ва бойгонинашуда ҳисоб мешаванд; unit-ҳои
    «супурдашуда» — фурӯхташудаи ҳамон лоиҳаҳо. Cache-кунӣ вазифаи қабати
    public API (A2) аст — ин ҷо танҳо ҳисоб.
    """
    projects = (
        Project.objects.for_company(company)
        .alive()
        .filter(is_active=True, archived_at__isnull=True)
    )
    completed_projects = projects.filter(status=Project.Status.COMPLETED).count()
    active_projects = projects.filter(status=Project.Status.ACTIVE).count()
    delivered_units = (
        Unit.objects.for_company(company)
        .alive()
        .filter(
            status=Unit.Status.SOLD,
            project__deleted_at__isnull=True,
            project__is_active=True,
        )
        .count()
    )
    return {
        "completed_projects": completed_projects,
        "active_projects": active_projects,
        "delivered_units": delivered_units,
    }
