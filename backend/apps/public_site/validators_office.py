"""Қоидаҳои валидатсияи офисҳои оммавӣ (Phase 4.13).

ЧАРО ФАЙЛИ ҶУДОГОНА. ``validators.py``-и app файли МУШТАРАКИ чанд agent аст ва
дар ин фаза даст расонида намешавад. Ҳамаи қоидаҳои НАВИ офис маҳз ин ҷо
ҷамъанд ва аз ин ҷо ҳам модел, ҳам service ва ҳам serializer онҳоро мегиранд —
нусхаи дуюм вуҷуд надорад.

Ҳамаи validator-ҳо функсияҳои сатҳи МОДУЛанд (на lambda ва на closure), то
Django онҳоро дар migration серия карда тавонад — ҳамон қоидаи ``validators.py``.

Се блоки маълумот санҷида мешаванд:

* ``phones`` — рӯйхати сатрҳо; ҳар як бо шакли «телефони қобили занг».
  Шакли САХТ (``+992 44 600 61 61``) талаб карда намешавад: ширкатҳо рақами
  дохилӣ (``2-15``) ва рақами кӯтоҳи хидматӣ низ нашр мекунанд.
* ``emails`` — рӯйхати суроғаҳои почта.
* ``working_hours`` — рӯйхати рӯзҳои ҳафта бо вақти кушоду пӯшидан.

Инварианти умумии ҳар се: **рӯйхати JSON, на матни озод**. Матни озоди
«ҳар рӯз аз 9 то 18» дар се забон такрор мешуд, мошинхонда намебуд ва ба
``schema.org/OpeningHoursSpecification`` табдил намеёфт.
"""

from __future__ import annotations

import re

from django.core.exceptions import ValidationError
from django.core.validators import validate_email as django_validate_email

#: Ҳадди шумораи телефон/почтаи ЯК офис. Рӯйхати дарозтар аз ин дар корт
#: хонда намешавад ва танҳо ҷои сарҳади оммавиро васеъ мекунад.
MAX_PHONES = 6
MAX_EMAILS = 4

#: Дарозии ҳадди аксари як сатри телефон/почта.
MAX_PHONE_LENGTH = 32
MAX_EMAIL_LENGTH = 254

#: Телефони қабулшаванда: ихтиёрӣ ``+``, баъд рақам ва аломатҳои ҷудокунандаи
#: маъмулӣ. Ҳадди ақал 3 рақам — вагарна сатри «-» ҳам телефон ҳисоб мешуд.
PHONE_RE = re.compile(r"^\+?[0-9][0-9 ()\-]{2,31}$")

#: Вақт дар шакли 24-соата ``HH:MM``. ``24:00`` қасдан рад мешавад: он ду
#: маъно дорад (охири рӯз ва оғози рӯзи оянда) ва дар муқоиса хато медиҳад.
TIME_RE = re.compile(r"^([01][0-9]|2[0-3]):[0-5][0-9]$")

#: Рӯзҳои ҳафта — 0 душанбе … 6 якшанбе (ҳамон тартиби ISO-8601).
WEEKDAYS: tuple[int, ...] = (0, 1, 2, 3, 4, 5, 6)

#: Калидҳои иҷозатдодашудаи як сатри ``working_hours``.
WORKING_HOURS_KEYS: frozenset[str] = frozenset({"day", "is_closed", "opens", "closes"})


def _require_list(value: object, *, code: str) -> list:
    if value is None:
        return []
    if not isinstance(value, list):
        raise ValidationError("Қимат бояд рӯйхат бошад.", code=code)
    return value


def normalize_phone_list(value: object) -> list[str]:
    """Рӯйхати телефонро ба шакли каноникӣ меорад: trim + бе такрор.

    Тартиб НИГОҲ дошта мешавад — он маънои соҳавӣ дорад (рақами аввал рақами
    асосии офис аст ва дар корт калон нишон дода мешавад).
    """
    result: list[str] = []
    for item in _require_list(value, code="invalid_phones"):
        text = str(item or "").strip()
        if text and text not in result:
            result.append(text)
    return result


def normalize_email_list(value: object) -> list[str]:
    """Ҳамон коркард барои почта, вале иловатан ҳарфи хурд.

    Домени почта case-insensitive аст ва ``Info@X.TJ`` бо ``info@x.tj`` як
    суроға мебуд — бе normalization ҳарду дар корт пайдо мешуданд.
    """
    result: list[str] = []
    for item in _require_list(value, code="invalid_emails"):
        text = str(item or "").strip().lower()
        if text and text not in result:
            result.append(text)
    return result


def validate_office_phones(value: object) -> None:
    """``phones``: рӯйхати то ``MAX_PHONES`` сатри телефони дуруст."""
    items = _require_list(value, code="invalid_phones")
    if len(items) > MAX_PHONES:
        raise ValidationError(
            "Шумораи телефонҳо аз ҳад зиёд аст.",
            code="invalid_phones",
            params={"max": MAX_PHONES},
        )
    seen: set[str] = set()
    for item in items:
        if not isinstance(item, str):
            raise ValidationError("Телефон бояд сатр бошад.", code="invalid_phones")
        text = item.strip()
        if not text or len(text) > MAX_PHONE_LENGTH or not PHONE_RE.match(text):
            raise ValidationError(
                "Рақами телефон нодуруст аст.",
                code="invalid_phones",
                params={"value": text},
            )
        if text in seen:
            raise ValidationError(
                "Рақами телефон такрор шудааст.",
                code="invalid_phones",
                params={"value": text},
            )
        seen.add(text)


def validate_office_emails(value: object) -> None:
    """``emails``: рӯйхати то ``MAX_EMAILS`` суроғаи почтаи дуруст."""
    items = _require_list(value, code="invalid_emails")
    if len(items) > MAX_EMAILS:
        raise ValidationError(
            "Шумораи суроғаҳои почта аз ҳад зиёд аст.",
            code="invalid_emails",
            params={"max": MAX_EMAILS},
        )
    seen: set[str] = set()
    for item in items:
        if not isinstance(item, str):
            raise ValidationError("Почта бояд сатр бошад.", code="invalid_emails")
        text = item.strip().lower()
        if not text or len(text) > MAX_EMAIL_LENGTH:
            raise ValidationError("Суроғаи почта нодуруст аст.", code="invalid_emails")
        try:
            django_validate_email(text)
        except ValidationError as exc:
            raise ValidationError(
                "Суроғаи почта нодуруст аст.",
                code="invalid_emails",
                params={"value": text},
            ) from exc
        if text in seen:
            raise ValidationError(
                "Суроғаи почта такрор шудааст.",
                code="invalid_emails",
                params={"value": text},
            )
        seen.add(text)


def validate_working_hours(value: object) -> None:
    """``working_hours``: то як сатр барои ҳар рӯзи ҳафта.

    Қоидаҳо:

    1. Ҳар сатр объект бо калидҳои ``day`` (0..6), ``is_closed``, ``opens``,
       ``closes``; калиди дигар рад мешавад — вагарна майдони худсохта ба
       сарҳади оммавӣ мебаромад.
    2. Рӯз такрор намешавад: ду сатри «душанбе» маънои муайян надорад.
    3. Рӯзи корӣ ҳарду вақтро талаб мекунад ва ``opens < closes`` бошад.
       Фосилаи «аз 18:00 то 09:00» дар ин модели содда маънои шаб надорад ва
       беш аз ҳама хатои воридкунист.
    4. Рӯзи ``is_closed=True`` вақт НАМЕГИРАД — сатри «пӯшида, аз 9 то 18» ба
       муштарӣ ду чизи муқобил мегӯяд.
    """
    items = _require_list(value, code="invalid_working_hours")
    if len(items) > len(WEEKDAYS):
        raise ValidationError(
            "Ҷадвали корӣ аз ҳафт рӯз зиёд буда наметавонад.",
            code="invalid_working_hours",
        )
    seen_days: set[int] = set()
    for row in items:
        if not isinstance(row, dict):
            raise ValidationError(
                "Сатри ҷадвали корӣ бояд объект бошад.", code="invalid_working_hours"
            )
        unknown = sorted(set(row) - WORKING_HOURS_KEYS)
        if unknown:
            raise ValidationError(
                "Калиди номаълум дар ҷадвали корӣ: %(keys)s",
                code="invalid_working_hours",
                params={"keys": ", ".join(unknown)},
            )
        day = row.get("day")
        # ``bool`` зерсинфи ``int`` аст — ``True`` набояд ҳамчун рӯзи 1 гузарад.
        if isinstance(day, bool) or not isinstance(day, int) or day not in WEEKDAYS:
            raise ValidationError("Рӯзи ҳафта бояд адади 0..6 бошад.", code="invalid_working_hours")
        if day in seen_days:
            raise ValidationError(
                "Рӯзи ҳафта такрор шудааст.",
                code="invalid_working_hours",
                params={"day": day},
            )
        seen_days.add(day)

        is_closed = row.get("is_closed", False)
        if not isinstance(is_closed, bool):
            raise ValidationError(
                "Майдони is_closed бояд bool бошад.", code="invalid_working_hours"
            )
        opens = row.get("opens") or ""
        closes = row.get("closes") or ""
        if is_closed:
            if opens or closes:
                raise ValidationError(
                    "Рӯзи истироҳат вақти корӣ надорад.", code="invalid_working_hours"
                )
            continue
        if not isinstance(opens, str) or not isinstance(closes, str):
            raise ValidationError("Вақт бояд сатр бошад.", code="invalid_working_hours")
        if not TIME_RE.match(opens) or not TIME_RE.match(closes):
            raise ValidationError(
                "Вақт бояд дар формати HH:MM бошад.", code="invalid_working_hours"
            )
        if opens >= closes:
            # Муқоисаи сатрӣ барои ``HH:MM``-и сифрпуршуда дуруст аст.
            raise ValidationError(
                "Вақти кушодан бояд пеш аз вақти пӯшидан бошад.",
                code="invalid_working_hours",
            )


def normalize_working_hours(value: object) -> list[dict]:
    """Ҷадвалро ба шакли каноникӣ меорад: мураттаб бо рӯз, калидҳои пурра.

    Тартиби устувор ҳатмист: бе он ду ҷадвали якхела ду ``published_snapshot``-и
    гуногун медоданд ва ҳар save-и бесамар cache-ро бекор мекард.
    """
    rows: list[dict] = []
    for row in _require_list(value, code="invalid_working_hours"):
        if not isinstance(row, dict):
            continue
        is_closed = bool(row.get("is_closed", False))
        rows.append(
            {
                "day": int(row.get("day", 0)),
                "is_closed": is_closed,
                "opens": "" if is_closed else str(row.get("opens") or ""),
                "closes": "" if is_closed else str(row.get("closes") or ""),
            }
        )
    rows.sort(key=lambda item: item["day"])
    return rows
