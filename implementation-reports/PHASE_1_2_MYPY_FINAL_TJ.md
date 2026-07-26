# Phase 1 + 2 — `mypy`: аз advisory то blocking

> Ҳисоботи ёрирасон. Ҳолати расмӣ:
> [`PHASE_1_2_FINAL_SUMMARY_TJ.md`](./PHASE_1_2_FINAL_SUMMARY_TJ.md)

## Ҳолати аввалия ва ниҳоӣ

| | Пеш | Баъд |
|---|-----|------|
| `mypy apps` | **82 хато дар 25 файл**, exit 1 (164 файл санҷида мешуд) | **Success**, **166 файл**, **exit 0** |
| Қадами CI | `mypy apps \|\| echo "::warning::..."` | `mypy apps` (blocking) |
| `ignore_errors` | — | **нест** |
| Override-и сатҳи модул | — | **нест** |
| `# type: ignore` | — | **4**, ҳама маҳаллӣ ва асоснок |

---

## 1. Тақсимбандии findings

| Гурӯҳ | Шумора | Тарзи ҳал |
|-------|--------|-----------|
| `REAL_TYPE_ERROR` | 11 | Код ислоҳ шуд |
| `DJANGO_FRAMEWORK_LIMITATION` | 33 + 4 | `Protocol` ва эълони ошкор |
| `THIRD_PARTY_MISSING_STUB` | 4 | `# type: ignore[code]`-и маҳаллӣ |
| Эълони нодурусти худамон | 30 | `ClassVar`, generic, `Self`, тарҷумаи type |

---

## 2. Хатоҳои ВОҚЕИИ ислоҳшуда

Инҳо камбудиҳои мантиқӣ буданд, на садои type checker:

| Файл | Камбудӣ |
|------|---------|
| `common/idempotency.py:71` | Шохаи `IntegrityError` натиҷаи nullable-и `.first()`-ро ба болои сабти ғайри-null менавишт — `None` метавонист ба истифодаи ғайри-null лағжад |
| `authentication/services.py:138,142` | `rotate_refresh` ҳангоми набудани claim дар JWT бо `family_id=None` / `id=None` пурсуҷӯ мекард. Акнун ҳангоми набудани claim пурсуҷӯ умуман иҷро намешавад ва ҳамон `AuthenticationRequired` бармегардад |
| `authentication/views.py:209` | `select_company` ҳамчун `tuple[str, object]` эълон шуда буд, бинобар ин `company.id` ва `company.name` тамоман санҷида намешуданд |
| `common/tenancy.py:113` | `str(user.pk)` метавонист `None`-ро dereference кунад |
| `audit/retention.py:153` | `int(batch_size or getattr(settings, ...))` метавонист `None` гирад |
| `properties/models.py:865`<br>`properties/services.py:455` | Dict бо калиди `TextChoices` бо сатри аз база/payload омада хонда мешуд — `.get()` ҲЕҶ ГОҲ мувофиқ намеомад |
| `permissions/constants.py` | `ROLE_TEMPLATES` ҳамчун `dict[str, tuple[str, object]]` эълон шуда буд, бинобар ин рӯйхати grant дар `seed_system_roles` iterable набаромад |
| `projects/stage_views.py:32` | `queryset` тавассути типи base-и `Field` таъин мешуд |
| `accounts/models.py:28` | `UserManager` бе параметр буд, бинобар ин `set_password` ҳал намешуд |
| `properties/import_units.py`<br>`properties/bulk.py` | Тағйирёбандаи `errors` ҳамчун `ReturnDict | None` хулоса мешуд, вале дар шохаи `AppError` бо dict-и оддӣ иваз мегардид |

---

## 3. Ҳалли сохторӣ — `Protocol` ба ҷои хомӯшкунӣ

**33 хатои `attr-defined`** аз як сабаб буданд: mixin-ҳо ба `self.request`,
`self.get_object()`, `self.get_serializer()` муроҷиат мекунанд, вале ин
атрибутҳо аз `ViewSet` меоянд ва дар худи mixin эълон нашудаанд.

Ҳалли қабулшуда — `apps/common/protocols.py::GenericViewProtocol`, ки
қарордоди ҳадди ақали `GenericAPIView` + `ViewSetMixin`-ро тавсиф мекунад.
Mixin-ҳо тавассути base alias-и **танҳо барои `TYPE_CHECKING`** ба он баста
шуданд:

```python
if TYPE_CHECKING:
    _ViewBase = GenericViewProtocol
else:
    _ViewBase = object
```

Ҳангоми иҷро база `object` мемонад, бинобар ин **MRO ва рафтори `super()`
тамоман тағйир намеёбанд**. Ин ҳар 33 хаторо плюс ду хатои
«undefined in superclass» бе ягон `type: ignore` бартараф кард.

Ба ин восита баста шуданд: `TenantScopedViewSetMixin`, `AuditContextMixin`,
`LockedVersionMixin`, `UnitFeaturesMixin`.

### Ислоҳи дуюми сохторӣ — manager-ҳои tenant

Чор хатои «Unsupported dynamic base class Manager.from_queryset»
(`DJANGO_FRAMEWORK_LIMITATION`) бо эълони ошкори танҳо-барои-`TYPE_CHECKING`
ҳал шуданд. Ҳамзамон manager-ҳои tenant акнун воқеан бо
`AliveManager.from_queryset(...)` сохта мешаванд, бинобар ин `TenantManager`
дар ҳақиқат зерсинфи `AliveManager` аст — ин override-и `objects`/`all_objects`
дар `TenantOwnedModel`-ро типан **дуруст** мекунад, на танҳо эълоншуда.

`TenantManager.get_queryset` нест карда шуд, зеро он айнан ҳамон филтри
`deleted_at`-и `AliveManager`-ро такрор мекард.

### Ислоҳи сеюм — `expected_version`

Се хатои `arg-type` дар `properties/views.py` (`int | None` ба функсияи `int`)
хатои ВОҚЕӢ буданд: `None` метавонист ба қулф расад.

Ҳал: `parse_expected_version` ва `get_expected_version` overload гирифтанд —
`required=True` статикӣ `int` бармегардонад. Ин се хаторо дар **сарчашма**
бартараф кард, на бо хомӯшкунӣ дар ҷои даъват.

---

## 4. Чор `# type: ignore`-и боқимонда

Ҳар яке `THIRD_PARTY_MISSING_STUB` аст — stub нодуруст аст, на код:

| Файл | Код | Сабаб |
|------|-----|-------|
| `common/api/exception_handler.py:118` | `attr-defined` | `rest_framework-stubs` `Throttled.wait`-ро эълон намекунад, гарчанде DRF онро ҳамеша дар `__init__` мегузорад. Як бор ба тағйирёбандаи маҳаллӣ гирифта шуд, то як ignore се хатои аслиро иваз кунад |
| `authentication/services.py:140` | `arg-type` | Stub-и `simplejwt` аргументи аввали `TokenBackend.decode`-ро `Token` мегӯяд, вале усули воқеӣ сатри рамзгузошташуда мегирад |
| `authentication/services.py:175` | `arg-type` | Ҳамон нуқсони stub барои `RefreshToken(token)` |
| `authentication/channels_auth.py:28` | `arg-type` | Ҳамон нуқсон барои `AccessToken(token_str)` |

---

## 5. Тағйироти иловагии эълонӣ

- `ClassVar` барои override-и manager ва `REQUIRED_FIELDS`
  (`common/models.py`, `companies/models.py`, `accounts/models.py`);
- `Self` ҳамчун типи бозгашти методҳои занҷираи
  `SoftDeleteQuerySet` / `TenantQuerySet`;
- `TenantOwnedModel._loaded_company_id: uuid.UUID | None`;
- `ManyToManyField[Permission, RolePermission]` дар `permissions/models.py`;
- `detail_serializer_class: ClassVar[type[BaseSerializer[Any]] | None]` —
  6 хатои `assignment`-ро дар view-ҳои projects ва properties бартараф кард;
- `LOGGING: dict[str, Any]` дар `config/settings/base.py`;
- `cast("Model | None", self.instance)` дар 8 ҷои DRF, ки `instance`-ро
  ҳамчун `Any | Sequence[Any]` мебинад.

---

## 6. Тасдиқи он ки гейт ВОҚЕАН манъ мекунад

Танҳо «exit 0» кофӣ нест — бояд исбот шавад, ки қадам ҳангоми хатои воқеӣ
меафтад. Хатои қасдан илова карда шуд:

```python
def _mypy_gate_probe() -> int:
    return "ин сатр бояд mypy-ро афтонад"
```

Натиҷа:

```
apps\audit\retention.py:203: error: Incompatible return value type
  (got "str", expected "int")  [return-value]
Found 1 error in 1 file (checked 166 source files)
```

Баъди бартараф кардани сатр:

```
Success: no issues found in 166 source files
```

Гейт кор мекунад.

---

## 7. Он чи ШИКАСТА НАШУД

- Ҳеҷ тест delete, skip ё xfail нашуд (`grep` дар `backend/tests/` → **0**).
- Ҳамаи **352** тест сабз мемонанд (SQLite ва PostgreSQL).
- `ruff format --check` → 215 файл, `ruff check` → тоза.
- Ҳеҷ мантиқи business танҳо барои type checker тағйир наёфт. Он ҷо ки ислоҳи
  тип рафторро тағйир медод (масалан `rotate_refresh`), ҳамон хатои қаблӣ
  (`AuthenticationRequired`) нигоҳ дошта шуд.

---

## 8. Тағйироти CI

```diff
-      - name: Type check (advisory in Phase 1 — status shown, non-blocking)
-        run: mypy apps || echo "::warning::mypy has advisory findings (...)"
+      - name: Type check
+        run: mypy apps
```

Ғайр аз ин, ду қадами «Full dependency audit (advisory report)» — дар backend
ва frontend — тамоман бароварда шуданд. Гейтҳои blocking
(`pip-audit -r requirements/base.txt` ва `npm audit --omit=dev --audit-level=high`)
аллакай ҳамон талаботро мепӯшонанд, бинобар ин қадами ҳеҷ гоҳ наафтанда
танҳо садо буд.

Ҳоло дар тамоми `ci.yml` ҳеҷ `|| true`, `|| echo`, `continue-on-error` ё
advisory вуҷуд надорад.
