"""Реестри scope-ҳои API-и БЕРУНӢ (Phase 12, §W0-A).

*** ЧАРО РЕЕСТРИ ҶУДО, НА ``apps/permissions``-и мавҷуда ***

Реестри ``apps/permissions`` иҷозати ОДАМро тавсиф мекунад: он тавассути
``Membership`` ва ``Role`` ҳал мешавад ва аз UI идора карда мешавад. Scope-и
калиди API чизи ДИГАР аст — он тавсифи он аст, ки САРФИ КАЛИД чӣ карда
метавонад ва он ҳамеша ЗЕРМАҶМӮИ ҳуқуқи узвияти созанда мемонад:

* иҷозат метавонад ҳар лаҳза бо тағйири нақш иваз шавад — калид набояд бо он
  худ ба худ имтиёзи нав гирад;
* scope ба МИЗОҶИ БЕРУНӢ нишон дода мешавад (дар ҳуҷҷат, дар UI-и сохтани
  калид, дар ҷавоби хато) — яъне он қисми қарордоди ОММАВИСТ ва ҳеҷ гоҳ бо
  реестри дохилии тағйирёбанда омехта намешавад;
* доира қасдан ДАҒАЛ аст (`crm.read`, на `crm_contact.view`): мизоҷи берунӣ
  дар бораи сохтори дохилии иҷозатҳои мо чизе намедонад ва набояд донад.

Ҳамон намунаи ``apps/platform_admin/constants.py``: реестр СОБИТ дар код аст
ва ҳеҷ роҳи «илова кардани scope аз UI» вуҷуд надорад. Тағйири ин ҷадвал =
commit + review.

*** ҚОИДАИ ҶАВОБГАР ***

Ҳеҷ scope дар view ҳамчун сатри хом навишта НАМЕШАВАД. View танҳо
``required_scopes = (ApiScope.X,)`` эълон мекунад ва ``HasApiKeyScope``
онро месанҷад. Scope-и дар ``API_SCOPES`` набуда ҳангоми СОХТАНИ калид
``422 api_scope_unknown`` медиҳад — яъне хатои имло ба база намерасад.

*** ХАРИТАИ scope → ИҶОЗАТ (§W2-C) ***

Реестр ду сатҳи ҷудоро БА ҲАМ мебандад: доираи ОММАВИИ калид ва иҷозати
ДОХИЛИИ узвият. Бе ин харита калид метавонист аз соҳиби худ ПУРҚУВВАТТАР
шавад — коргари фурӯши бе ``finance.view`` калиди ``finance.read`` месохт ва
тамоми молияи ширкатро мехонд. ``required_permissions`` маҳз ҳамин сӯрохро
мебандад ва ДУ ҷо санҷида мешавад: ҳангоми сохтани калид (``422``) ва дар
ҲАР дархости берунӣ (``403``) — зеро нақши узвият метавонад ПАС аз сохтани
калид кӯтоҳ шавад.

**Қоидаи майдони ҲАССОС.** Агар payload-и як scope майдонеро дошта бошад, ки
дар сарҳади ДОХИЛӢ бе иҷозати ``*.view_sensitive`` МАСК мешавад, он гоҳ ҳамон
иҷозати ҳассос ба ``required_permissions`` дохил мешавад. Ҳар қарор дар
шарҳи ҳамон сатр бо номи МАЙДОН асоснок аст. Сахтии беасос низ хатост: он
интегратсияи қонуниро мебандад, бинобар ин иҷозати ҳассос танҳо он ҷо талаб
мешавад, ки майдони ҳассос воқеан аз serializer мебарояд.
"""

from __future__ import annotations

from collections.abc import Collection, Iterable
from dataclasses import dataclass
from typing import Final

__all__ = [
    "API_SCOPES",
    "API_SCOPE_CODES",
    "ApiScope",
    "ScopeDefinition",
    "is_write_scope",
    "missing_permissions_for",
    "required_permissions_for",
    "unknown_scopes",
]


class ApiScope:
    """Кодҳои scope-и API-и берунӣ.

    Формат ҳамеша ``<домен>.<амал>`` аст ва амал танҳо ду қимат дорад:
    ``read`` ва ``write``. Ҳар доираи иловагӣ бояд домени НАВ бошад, на
    амали нав — вагарна реестр ба нусхаи дуюми матритсаи иҷозат табдил меёфт.
    """

    PROJECTS_READ: Final = "projects.read"
    PROPERTIES_READ: Final = "properties.read"
    CRM_READ: Final = "crm.read"
    CRM_WRITE: Final = "crm.write"
    CONSTRUCTION_READ: Final = "construction.read"
    PROCUREMENT_READ: Final = "procurement.read"
    WAREHOUSE_READ: Final = "warehouse.read"
    FINANCE_READ: Final = "finance.read"
    WORKFORCE_READ: Final = "workforce.read"
    CUSTOMERS_READ: Final = "customers.read"
    WEBHOOKS_READ: Final = "webhooks.read"
    WEBHOOKS_MANAGE: Final = "webhooks.manage"

    # ``documents.read`` дар §W1-A ҲАЗФ шуд ва ин қасдан аст.
    #
    # Дар Phase 12 ягон endpoint-и ҳуҷҷат вуҷуд надорад: файлҳо ба
    # ``files.FileObject`` мехобанд ва додани онҳо ба берун қабати алоҳидаи
    # URL-и имзошуда мехоҳад (мӯҳлат, як бор истифода, бе роҳи мустақим ба
    # анбор), ки он дар Phase 13 меояд.
    #
    # Scope-и ФУРӮХТАШУДАи холӣ бадтар аз набудани scope аст: мизоҷ онро дар
    # UI мебинад, ба калид мемонад, дар шартнома ҳисоб мекунад — ва баъд
    # мефаҳмад, ки ҳеҷ роҳе онро истифода намебарад. Ин дурӯғи ҳуҷҷат аст,
    # на «омодагӣ ба оянда». Тести «scope-и мурда нест»
    # (``tests/test_integrations_ext_api.py``) маҳз ҳаминро нигоҳ медорад.
    #
    # Ҳангоми бозгашти он дар Phase 13 сатр ба ``API_SCOPES`` бармегардад ва
    # мизоҷони мавҷуда ҳеҷ чиз намебозанд: калиди кӯҳна scope-и нав надошт.


@dataclass(frozen=True)
class ScopeDefinition:
    """Тавсифи як scope — барои UI, ҳуҷҷат ва санҷиши сохтани калид.

    ``name_key``/``description_key`` калидҳои i18n-и frontend-анд, на матни
    тайёр: ҳамон қарори ``feature_registry``-и Phase 11 — матн дар
    ``packages/i18n`` мемонад ва backend ҳеҷ гоҳ забони мизоҷро тахмин
    намекунад.

    ``write=True`` маънои «ин scope маълумотро ТАҒЙИР дода метавонад»-ро
    дорад. Он на танҳо маълумотист: throttle-и ``api_ext_write`` ва баҳогузории
    хатари UI маҳз ба ҳамин парчам такя мекунанд.

    ``required_permissions`` — кодҳои ``apps.permissions.constants``, ки
    узвияти калид бояд ҲАМАИ онҳоро дошта бошад. Мантиқи «ҳама», на «яке аз»:
    як endpoint-и берунӣ метавонад аз ду ҷадвал маълумот гирад (масалан
    ``properties.read`` = бино + квартира) ва «яке аз» дари нимкушода мемонд.
    Кортеж ҳеҷ гоҳ ХОЛӢ намемонад — scope-и бе иҷозат дарвозаи хомӯшона
    кушода аст ва тести ``test_every_scope_maps_to_real_permissions`` онро
    мебандад.
    """

    code: str
    name_key: str
    description_key: str
    module: str
    write: bool
    required_permissions: tuple[str, ...]


def _read(code: str, module: str, permissions: tuple[str, ...]) -> ScopeDefinition:
    return ScopeDefinition(
        code=code,
        name_key=f"integrations.scopes.{code}.name",
        description_key=f"integrations.scopes.{code}.description",
        module=module,
        write=False,
        required_permissions=permissions,
    )


def _write(code: str, module: str, permissions: tuple[str, ...]) -> ScopeDefinition:
    return ScopeDefinition(
        code=code,
        name_key=f"integrations.scopes.{code}.name",
        description_key=f"integrations.scopes.{code}.description",
        module=module,
        write=True,
        required_permissions=permissions,
    )


#: Иҷозатҳои ``crm.read``. Ҷудо эълон мешавад, зеро ``crm.write`` онро ПУРРА
#: дар бар мегирад: калиди навишт ҳамон маълумотро низ мехонад
#: (``ExtLeadViewSet`` пас аз ``POST``/``PATCH`` ҳамон ``ExtLeadSerializer``-ро
#: бармегардонад), бинобар ин такрори дастӣ рӯзе аз асл ҷудо мешуд.
_CRM_READ_PERMISSIONS: Final[tuple[str, ...]] = (
    "crm_contact.view",
    "crm_lead.view",
    "crm_opportunity.view",
    # МАЙДОНИ ҲАССОС: ``ExtContactSerializer`` ``primary_phone`` ва ``email``-и
    # контактро ПУРРА (бе ниқоб) мебарорад. Дар сарҳади дохилӣ ҳамон ду майдон
    # бе ``crm_contact.view_sensitive`` ҳамчун «+992•••••6161» мераванд
    # (``crm/serializers_contacts._SensitiveContactMixin``). Бе ин сатр агенти
    # бе иҷозати ҳассос метавонист бо як калид тамоми дафтари телефони
    # ширкатро содир кунад — яъне ниқоби сарҳади дохилиро як қадам паҳлӯ кунад.
    "crm_contact.view_sensitive",
)


#: ЯГОНА манбаи ҳақиқат: код → тавсиф. Тартиб маънодор аст (UI ҳамин тартибро
#: нишон медиҳад): аввал доменҳои кории мизоҷ, дар охир идораи худи webhook.
API_SCOPES: Final[dict[str, ScopeDefinition]] = {
    # ``ExtProjectSerializer``: танҳо корти лоиҳа (ном, суроға, сана, нархи
    # пешфарзи м²). Ҳеҷ майдони ҳассос нест — ``created_by``/``updated_by``
    # аллакай аз рӯйхати сафед берун монданд.
    ApiScope.PROJECTS_READ: _read(ApiScope.PROJECTS_READ, "projects", ("project.view",)),
    # ДУ иҷозат, зеро scope ДУ ресурсро мекушояд: ``/buildings/`` ва
    # ``/units/``. «Яке аз» ин ҷо хато мебуд — корбари танҳо-бино метавонист
    # тамоми феҳристи квартираҳоро бо нархаш кашад. Майдони тамос дар ин
    # scope УМУМАН нест (қарори ҳуҷҷатии ``serializers_ext``), бинобар ин
    # ҳеҷ иҷозати ҳассос талаб намешавад.
    ApiScope.PROPERTIES_READ: _read(
        ApiScope.PROPERTIES_READ, "properties", ("building.view", "unit.view")
    ),
    ApiScope.CRM_READ: _read(ApiScope.CRM_READ, "crm", _CRM_READ_PERMISSIONS),
    # НАВИШТ = ХОНИШ + сохтан/таҳрири lead + сохтани контакт.
    #
    # ``crm_lead.create``/``crm_lead.update`` — ``POST /crm/leads/`` ва
    # ``PATCH /crm/leads/{id}/`` маҳз ҳамин ду амаланд.
    # ``crm_contact.create`` — ``ExtLeadViewSet._resolve_contact`` ҳангоми
    # набудани мутобиқат ``services_contacts.create_contact`` даъват мекунад,
    # яъне калид сатри НАВи ``CRMContact`` месозад. Бе ин код узви бе ҳуқуқи
    # сохтани контакт метавонист онро аз роҳи берунӣ созад.
    # Хониш дохил аст, зеро ҳарду action ҳамон ``ExtLeadSerializer``-ро
    # бармегардонанд — яъне навишт ҳамеша хонишро низ ошкор мекунад.
    ApiScope.CRM_WRITE: _write(
        ApiScope.CRM_WRITE,
        "crm",
        (*_CRM_READ_PERMISSIONS, "crm_contact.create", "crm_lead.create", "crm_lead.update"),
    ),
    # ``ExtConstructionTaskSerializer``/``ExtProgressSerializer``: вазифа,
    # ҷадвал ва фоизи пешрафт. ``responsible_user``/``completed_by`` берун
    # монданд ва ягон майдони PII вуҷуд надорад → танҳо ``construction.view``.
    ApiScope.CONSTRUCTION_READ: _read(
        ApiScope.CONSTRUCTION_READ, "construction", ("construction.view",)
    ),
    # ``ExtSupplierSerializer`` ``tax_id``/``registration_number`` мебарорад,
    # вале онҳо реквизити РАСМИИ тарафи сеюманд (дар ҳар ҳуҷҷат ҳастанд), на
    # PII-и мо; ``rating``/``risk_status``/``notes``-и баҳогузории дохилӣ
    # берун монданд. Дар домени ``procurement`` умуман иҷозати ``*_sensitive``
    # вуҷуд надорад → танҳо ``procurement.view``.
    ApiScope.PROCUREMENT_READ: _read(
        ApiScope.PROCUREMENT_READ, "procurement", ("procurement.view",)
    ),
    # ``average_cost`` (нархи хариди мо) аз ``ExtStockItemSerializer`` берун
    # монд — маҳз ӯ майдони ҳассоси ин домен буд. Боқимонда миқдор ва рақами
    # ҳуҷҷат аст → танҳо ``warehouse.view``.
    ApiScope.WAREHOUSE_READ: _read(ApiScope.WAREHOUSE_READ, "warehouse", ("warehouse.view",)),
    # ``finance.view_sensitive`` ТАЛАБ НАМЕШАВАД ва ин қарори ошкор аст.
    # Ягона майдони ҳассоси домен ``PaymentRecord.payment_reference`` аст ва
    # ``ExtPaymentSerializer`` онро ХОМ намебарорад: ба ҷои он
    # ``payment_reference_masked`` (``mask_reference`` — танҳо 4 аломати охир)
    # меравад, яъне маҳз ҳамон шакле, ки сарҳади дохилӣ БЕ ин иҷозат медиҳад.
    # ``notes``/``match_flags`` низ дар рӯйхати сафед нестанд. Талаб кардани
    # иҷозати ҳассос ин ҷо интегратсияи қонунии 1С-ро мебаст, бе он ки ягон
    # маълумоти иловагиро муҳофизат кунад.
    ApiScope.FINANCE_READ: _read(ApiScope.FINANCE_READ, "finance", ("finance.view",)),
    # ДУ иҷозат: ``/workforce/employees/`` (феҳрист) ва
    # ``/workforce/attendance/`` (ҳозирӣ) ду дарвозаи ҷудои дохилӣ доранд.
    #
    # ``workforce.view_sensitive`` ТАЛАБ НАМЕШАВАД: ``ExtEmployeeSerializer``
    # қасдан кӯтоҳтарин рӯйхати файл аст — шиноса, ном, вазифа, ҳолат ва
    # санаҳои шуғл. Маҳз майдонҳое, ки дар сарҳади дохилӣ ниқоб мехӯранд
    # (``personal_phone``, ``personal_email``, ``date_of_birth``, суроға,
    # тамоси фавқулодда, ``document_number``), дар қарордоди берунӣ УМУМАН
    # вуҷуд надоранд; ном ва фамилия дар сарҳади дохилӣ низ бе иҷозати
    # ҳассос дида мешаванд. ``ExtAttendanceSerializer`` танҳо соат ва ҳолат
    # дорад, ҳеҷ тариф ва ҳеҷ маблағ.
    ApiScope.WORKFORCE_READ: _read(
        ApiScope.WORKFORCE_READ, "workforce", ("workforce.view", "workforce.view_attendance")
    ),
    # МАЙДОНИ ҲАССОС: ``ExtCustomerSerializer`` ``primary_phone`` ва ``email``-и
    # харидорро ПУРРА мебарорад, дар ҳоле ки мизи кории корманд
    # (``portal/serializers_staff.py``) онҳоро бе ``customers.view_sensitive``
    # ниқоб мекунад. Аз ин рӯ иҷозати ҳассос ҲАТМИСТ.
    ApiScope.CUSTOMERS_READ: _read(
        ApiScope.CUSTOMERS_READ, "customers", ("customers.view", "customers.view_sensitive")
    ),
    # ``documents.read`` ин ҷо НЕСТ — ниг. шарҳи дарозро дар ``ApiScope``.
    #
    # Ду доираи webhook ҳоло endpoint-и берунӣ надоранд (ниг.
    # ``SCOPES_WITHOUT_EXT_ENDPOINT`` дар ``tests/test_integrations_ext_api.py``),
    # вале харитаи иҷозат ҳозир навишта мешавад: сатри дертар иловашаванда
    # маҳз ҳамон сатрест, ки фаромӯш мешавад.
    ApiScope.WEBHOOKS_READ: _read(
        ApiScope.WEBHOOKS_READ, "webhooks", ("integration.view_deliveries",)
    ),
    ApiScope.WEBHOOKS_MANAGE: _write(
        ApiScope.WEBHOOKS_MANAGE, "webhooks", ("integration.manage_webhooks",)
    ),
}

#: Кортежи танҳо-хониш барои валидатсия ва тестҳо.
API_SCOPE_CODES: Final[tuple[str, ...]] = tuple(API_SCOPES)


def unknown_scopes(scopes) -> tuple[str, ...]:
    """Аз рӯйхати додашуда онҳоеро медиҳад, ки дар реестр НЕСТАНД.

    Тартиби воридот нигоҳ дошта мешавад ва такрор хориҷ карда мешавад — то
    ``details.unknown_scopes``-и ҷавоби ``422`` устувор ва хондашаванда бошад.
    """
    seen: dict[str, None] = {}
    for scope in scopes or ():
        code = str(scope)
        if code not in API_SCOPES:
            seen.setdefault(code, None)
    return tuple(seen)


def is_write_scope(scope: str) -> bool:
    """Оё ин scope навиштанро иҷозат медиҳад (барои интихоби throttle)."""
    definition = API_SCOPES.get(str(scope))
    return bool(definition and definition.write)


def required_permissions_for(scopes: Iterable[str]) -> tuple[str, ...]:
    """Иҷозатҳои ЯКҶОЯи рӯйхати scope, бе такрор ва бо тартиби устувор.

    Scope-и ношинос хомӯшона партофта мешавад: дурустии код кори
    ``validate_scopes`` аст ва ду ҷои партофтани ``api_scope_unknown`` ду
    паёми гуногун медод.
    """
    collected: dict[str, None] = {}
    for scope in scopes or ():
        definition = API_SCOPES.get(str(scope))
        if definition is None:
            continue
        for code in definition.required_permissions:
            collected.setdefault(code, None)
    return tuple(collected)


def missing_permissions_for(
    scopes: Iterable[str], granted: Collection[str]
) -> tuple[tuple[str, ...], tuple[str, ...]]:
    """``(scope-ҳои рад, иҷозатҳои норасида)`` барои ``details``-и хато.

    *** ЧАРО ЯК ФУНКСИЯ БАРОИ ДУ ДАРВОЗА ***

    Дарвозаи СОХТАН (``services_api_key.create_api_key`` → ``422``) ва дарвозаи
    ИСТИФОДА (``permissions_api.HasApiKeyScope`` → ``403``) бояд АЙНАН як
    ҳисоб кунанд. Ду нусхаи мантиқ рӯзе аз ҳам ҷудо мешуданд ва он гоҳ калиде
    пайдо мешуд, ки сохта мешавад, вале кор намекунад (ё бадтараш: баръакс).

    ``granted`` маҷмӯи кодҳои узвият аст ва ЯК БОР ҳисоб мешавад
    (``authz.permission_codes``) — ин ҷо ҳеҷ пурсиши база нест.
    """
    missing_scopes: dict[str, None] = {}
    missing_permissions: dict[str, None] = {}
    for scope in scopes or ():
        definition = API_SCOPES.get(str(scope))
        if definition is None:
            continue
        lacking = [code for code in definition.required_permissions if code not in granted]
        if lacking:
            missing_scopes.setdefault(definition.code, None)
            for code in lacking:
                missing_permissions.setdefault(code, None)
    return tuple(missing_scopes), tuple(missing_permissions)
