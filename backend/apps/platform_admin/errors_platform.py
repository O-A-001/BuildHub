"""Хатоҳои платформа — ЯГОНА нуқтаи номгузорӣ дар доираи ин апп.

*** ЧАРО ИН ФАЙЛ ФАҚАТ ALIAS АСТ ***

Синфҳои воқеӣ дар ``apps/common/exceptions.py`` зиндагӣ мекунанд ва кодҳо дар
``apps/common/api/errors.py``. Ин ҷудоӣ қасдан аст: ``DEFAULT_HTTP_STATUS``
манбаи ЯГОНАИ статуси HTTP мебошад ва ``exception_handler`` маҳз аз он
мехонад. Нусхаи дуюми синф дар апп маънои ду ҷои эълони як код мебуд — ва
рӯзе яке аз онҳо статуси дигар мегирифт.

Пас чаро умуман ин модул ҳаст? Ду сабаб:

1. **Ном.** Дар коди апп ``perr.CompanyAlreadySuspended`` хондан осонтар аз
   ``err.CompanyAlreadySuspended`` дар байни сад синфи домени дигар аст, ва
   рӯйхати import-ҳо нишон медиҳад, ки ин апп маҳз кадом хатоҳоро мепартояд.
2. **Қарордоди санҷидашаванда.** ``PLATFORM_ERROR_STATUS`` рӯйхати ПУРРАИ
   даҳ коди ин мавҷ бо статуси интизорист. Тест онро бо реестри марказӣ
   муқоиса мекунад, яъне ҳар тағйири якҷониба дар ҳар ду тараф намоён
   мешавад.

``PlatformMfaRequired`` ягона alias-и номаш фарқкунанда аст
(``PlatformMFARequired`` дар реестри марказӣ) — сабки номгузории ин апп
ихтисорро ҳамчун калима менависад.
"""

from __future__ import annotations

from apps.common.api.errors import DEFAULT_HTTP_STATUS
from apps.common.exceptions import (
    AppError,
    CompanyAlreadySuspended,
    CompanyNotSuspended,
    CompanySuspensionReasonRequired,
    ImpersonationNotAllowed,
    ImpersonationReadOnly,
    ImpersonationSessionExpired,
    PlatformAccessDenied,
    PlatformMFARequired,
    PlatformRoleInvalid,
    SupportSessionReasonRequired,
    SupportSessionRestricted,
    SupportSessionTtlInvalid,
)

#: Alias-и сабки ин апп (``Mfa``, на ``MFA``).
PlatformMfaRequired = PlatformMFARequired

__all__ = [
    "PLATFORM_ERROR_CLASSES",
    "PLATFORM_ERROR_STATUS",
    "AppError",
    "CompanyAlreadySuspended",
    "CompanyNotSuspended",
    "CompanySuspensionReasonRequired",
    "ImpersonationNotAllowed",
    "ImpersonationReadOnly",
    "ImpersonationSessionExpired",
    "PlatformAccessDenied",
    "PlatformMFARequired",
    "PlatformMfaRequired",
    "PlatformRoleInvalid",
    "SupportSessionReasonRequired",
    "SupportSessionRestricted",
    "SupportSessionTtlInvalid",
]

#: Кодҳои мавҷи 11.14/11.16/11.17 (+ 11.9) бо статуси интизорӣ.
#:
#: Статус аз реестри МАРКАЗӢ гирифта мешавад, на дастӣ навишта — вагарна ин
#: ҷадвал ба нусхаи сеюми ҳақиқат табдил меёфт. Тест месанҷад, ки ҳар код дар
#: ``DEFAULT_HTTP_STATUS`` бошад ва синфи мувофиқ ҳамон статусро диҳад.
PLATFORM_ERROR_CLASSES: tuple[type[AppError], ...] = (
    PlatformAccessDenied,
    PlatformRoleInvalid,
    PlatformMFARequired,
    CompanySuspensionReasonRequired,
    CompanyAlreadySuspended,
    CompanyNotSuspended,
    ImpersonationNotAllowed,
    ImpersonationSessionExpired,
    ImpersonationReadOnly,
    SupportSessionRestricted,
    # 【ЧАРО ИН ДУ ДЕРТАР ОМАДАНД】То Phase 11.9 сабаби ҳатмӣ ва TTL-и нораво
    # ``business_rule_violation``-и УМУМӢ мепартофтанд: статус (422) дуруст
    # буд, вале коди устувор набуд ва мизоҷ ду ҳолати комилан гуногунро аз
    # ҳам ҷудо карда наметавонист. Ҳоло ҳар кадом коди худро дорад ва ҳамин
    # ҷадвал онҳоро низ мепӯшонад.
    SupportSessionReasonRequired,
    SupportSessionTtlInvalid,
)

PLATFORM_ERROR_STATUS: dict[str, int] = {
    cls.code: DEFAULT_HTTP_STATUS[cls.code] for cls in PLATFORM_ERROR_CLASSES
}
