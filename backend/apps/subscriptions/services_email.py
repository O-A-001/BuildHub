"""Қабати email-и платформа (Phase 11.21).

*** ЧАРО УМУМАН ҚАБАТИ ҶУДО, АГАР ``send_mail`` ЯК САТР АСТ ***

``django.core.mail.send_mail`` дар се ҷои система аллакай мустақим даъват
мешавад (``authentication``, ``notifications``). Ҳар кадоми онҳо матни худро
дар ҷои даъват месозад. Барои се мактуб ин қобили таҳаммул буд; барои ҳашт
мактуби биллинг не: матн ба сервисҳо пош мехӯрд, ҳеҷ ҷои ягона барои
тарҷума/бренд намемонд ва ҳар тағйири матн ба таҳрири сервиси молиявӣ
табдил меёфт.

Ин модул ду чизро ҶУДО мекунад:

    render_email(template_code, context) -> (subject, body)   ← ЧӢ навишта шавад
    send_email(...)                                           ← ЧӢ ГУНА равад

*** ЧАРО ҚОЛАБҲО ДАР КОД, НА ДАР БАЗА ***

Ҳамон далели ``feature_registry``/``kpi_registry``: қолаби мактуб қисми КОД
аст ва бо код версия мешавад. Қолаби дар база маънои онро дошт, ки муҳити нав
(тест, CI, dev) мактубҳои ХОЛӢ мефиристад, то касе seed накунад — ва ин хатогӣ
танҳо аз шикояти муштарӣ маълум мешуд.

*** ЧАРО ``django.templates`` ИСТИФОДА НАМЕШАВАД ***

Мактубҳо матни оддии кӯтоҳанд ва ``str.format``-и бо луғати ошкор кофист.
``APP_DIRS`` ҷустуҷӯи файлро дар вақти иҷро меорад ва ҳар қолаби фаромӯшшуда
``TemplateDoesNotExist``-и вақти иҷро медод — дар ҳоле ки ин ҷо калиди набуда
дар ``KNOWN_TEMPLATES`` фавран дар тест ошкор мешавад.

*** БЕХАТАРӢ ***

* ҳеҷ секрет, токен ё калиди API дар контекст ва дар лог нест — ``send_email``
  танҳо ``template_code`` ва ҳолати натиҷаро сабт мекунад, на гирандаро ва на
  матнро (email суроғаи шахсист, §PII);
* provider ҳамон ``django.core.mail`` аст (dev: Mailpit/console, тест: locmem).
  Ҳеҷ provider-и қалбакии «истеҳсолӣ» сохта намешавад;
* нокомии фиристодан ҲЕҶ ГОҲ амали кориро намепартояд: сервиси биллинг набояд
  аз сабаби SMTP-и хомӯш rollback шавад.
"""

from __future__ import annotations

import logging
from collections.abc import Mapping
from typing import Any, Final

from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction

log = logging.getLogger("buildhub.subscriptions")

__all__ = [
    "KNOWN_TEMPLATES",
    "EmailTemplate",
    "render_email",
    "send_email",
    "send_email_after_commit",
]


class EmailTemplate:
    """Кодҳои устувори қолаб — ҳамон рӯйхати §11.21."""

    WELCOME: Final = "welcome"
    VERIFY_EMAIL: Final = "verify_email"
    INVOICE_ISSUED: Final = "invoice_issued"
    PAYMENT_RECEIVED: Final = "payment_received"
    PAYMENT_FAILED: Final = "payment_failed"
    TRIAL_ENDING: Final = "trial_ending"
    SUBSCRIPTION_CANCELLED: Final = "subscription_cancelled"
    COMPANY_SUSPENDED: Final = "company_suspended"


#: ``{code: (subject, body)}``. Ҳарду сатр ``str.format``-и оддианд.
#:
#: 【ЧАРО МАТН КӮТОҲ АСТ】Мактуб ҳеҷ маълумоти ҳассосро такрор намекунад:
#: рақами ҳисобнома ва маблағ ҳатмианд (бе онҳо мактуб бефоида аст), вале
#: рӯйхати сатрҳо, реквизит ва ҳолати дохилии ширкат — не. Тафсилот дар
#: кабинет аст ва он дарвозаи ``billing.view`` дорад.
_TEMPLATES: Final[dict[str, tuple[str, str]]] = {
    EmailTemplate.WELCOME: (
        "BuildHub — хуш омадед, {company_name}",
        "Салом, {recipient_name}!\n\n"
        "Корфазои «{company_name}» омода аст.\n"
        "Плани ҷорӣ: {plan_name}.\n\n"
        "Ҳамкорон: BuildHub",
    ),
    EmailTemplate.VERIFY_EMAIL: (
        "BuildHub — тасдиқи почтаи электронӣ",
        "Салом, {recipient_name}!\n\n"
        "Рамзи тасдиқ: {code}\n"
        "Мӯҳлат: {expires_in_minutes} дақиқа.\n\n"
        "Агар шумо ин дархостро надода бошед, ин мактубро нодида гиред.",
    ),
    EmailTemplate.INVOICE_ISSUED: (
        "BuildHub — ҳисобномаи {invoice_number}",
        "Салом!\n\n"
        "Барои «{company_name}» ҳисобномаи {invoice_number} бароварда шуд.\n"
        "Маблағ: {amount} {currency}\n"
        "Мӯҳлати пардохт: {due_date}\n\n"
        "Ҳисобномаро дар бахши «Ҳисобу китоб»-и кабинет дида метавонед.",
    ),
    EmailTemplate.PAYMENT_RECEIVED: (
        "BuildHub — пардохт қабул шуд",
        "Салом!\n\n"
        "Пардохти {amount} {currency} барои ҳисобномаи {invoice_number} қабул шуд.\n"
        "Ташаккур!",
    ),
    EmailTemplate.PAYMENT_FAILED: (
        "BuildHub — пардохт анҷом наёфт",
        "Салом!\n\n"
        "Пардохт барои ҳисобномаи {invoice_number} анҷом наёфт.\n"
        "Лутфан амалро такрор кунед ё ба дастгирӣ муроҷиат намоед.",
    ),
    EmailTemplate.TRIAL_ENDING: (
        "BuildHub — мӯҳлати санҷишӣ ба охир мерасад",
        "Салом!\n\n"
        "Мӯҳлати санҷишии «{company_name}» пас аз {days_left} рӯз ба охир мерасад.\n"
        "Барои идома планро интихоб кунед.",
    ),
    EmailTemplate.SUBSCRIPTION_CANCELLED: (
        "BuildHub — обуна бекор шуд",
        "Салом!\n\n"
        "Обунаи «{company_name}» бекор карда шуд.\n"
        "Дастрасӣ то {access_until} нигоҳ дошта мешавад.\n"
        "Маълумоти шумо нест карда намешавад.",
    ),
    EmailTemplate.COMPANY_SUSPENDED: (
        "BuildHub — дастрасии ширкат боздошта шуд",
        "Салом!\n\n"
        "Дастрасии «{company_name}» муваққатан боздошта шуд.\n"
        "Маълумоти шумо нест карда намешавад.\n"
        "Барои барқарорсозӣ ба дастгирӣ муроҷиат кунед.",
    ),
}

#: Рӯйхати оммавии кодҳо — тест мавҷудияти ҳар ҳаштро талаб мекунад.
KNOWN_TEMPLATES: Final[tuple[str, ...]] = tuple(_TEMPLATES)


class _SafeContext(dict):
    """Луғате, ки калиди набударо ба ҷои ``KeyError`` ба «—» табдил медиҳад.

    Мактуб набояд аз сабаби як калиди фаромӯшшуда ФИРИСТОДА НАШАВАД. Хатои
    қолаб дар тест ошкор мешавад (``test_saas_billing`` ҳар қолабро render
    мекунад), вале дар истеҳсол беҳтараш мактуби нопурра равад, назар ба он ки
    муштарӣ дар бораи ҳисобномаи худ умуман нашунавад.
    """

    def __missing__(self, key: str) -> str:
        return "—"


def render_email(template_code: str, context: Mapping[str, Any] | None = None) -> tuple[str, str]:
    """``(subject, body)``-и қолаб.

    Коди ношинос ``KeyError`` НАМЕДИҲАД, балки қолаби эҳтиётии ошкорро
    бармегардонад: даъваткунандаи он ҳамеша коди мо аст ва хатои имло бояд
    дар тест ошкор шавад, на дар вақти иҷро ба 500 табдил ёбад.
    """
    subject, body = _TEMPLATES.get(
        template_code,
        ("BuildHub — огоҳинома", "Салом!\n\nДар кабинети худ маълумоти навро бинед."),
    )
    safe = _SafeContext({str(key): value for key, value in (context or {}).items()})
    return subject.format_map(safe), body.format_map(safe)


def send_email(
    *,
    template_code: str,
    to: str | list[str],
    context: Mapping[str, Any] | None = None,
) -> bool:
    """Мактубро мефиристад; ``False`` — нарафт (вале истисно намепартояд).

    Гиранда, мавзӯъ ва матн ба ЛОГ намераванд — танҳо коди қолаб ва натиҷа.
    """
    recipients = [to] if isinstance(to, str) else [item for item in (to or []) if item]
    recipients = [item for item in recipients if item]
    if not recipients:
        return False
    subject, body = render_email(template_code, context)
    try:
        send_mail(
            subject,
            body,
            settings.DEFAULT_FROM_EMAIL,
            recipients,
            fail_silently=False,
        )
    except Exception:
        log.warning(
            "saas_email_failed",
            extra={"template_code": template_code, "recipient_count": len(recipients)},
        )
        return False
    return True


def send_email_after_commit(
    *,
    template_code: str,
    to: str | list[str],
    context: Mapping[str, Any] | None = None,
) -> None:
    """``send_email`` пас аз commit — ҳамон далели ``notifications.notify_company``.

    Мактуб ФАКТи анҷомёфтаро эълон мекунад ва баргардонида намешавад: агар он
    дар дохили транзаксия мерафт, rollback-и баъдӣ ҳисобномаро нест мекард,
    вале муштарӣ мактуби «ҳисобномаи шумо тайёр аст»-ро аллакай гирифта буд.
    """
    frozen = dict(context or {})
    transaction.on_commit(lambda: send_email(template_code=template_code, to=to, context=frozen))
