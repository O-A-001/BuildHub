# Retention Policy — Сиёсати нигоҳдорӣ ва ҳазфи маълумот (Data retention)

> **Мақсад (Purpose).** Муайян кардани он, ки ҳар синфи маълумоти BuildHub **чанд вақт** нигоҳ дошта мешавад, **кай ва чӣ гуна** ҳазф/архив мешавад, ва кадоме аз ин арзишҳо **фарзия (Assumption)** аст ва то тасдиқи ҳуқуқии Тоҷикистон **тағйирёбанда**.
>
> **Огоҳии муҳим.** Ин ҳуҷҷат **ҳуқуқи ниҳоӣ нест**. Талаботи қонунии TJ оид ба нигоҳдории ҳуҷҷатҳои молиявӣ ва PII ҳанӯз тасдиқ нашудааст → [OPEN_QUESTIONS Q-010](../OPEN_QUESTIONS.md#q-010--retentionpii-мутобиқи-қонуни-tj-чӣ-гуна-аст). Ҳамаи мӯҳлатҳо инҷо **фарзия (`A-013`)** мебошанд ва бояд пеш аз go-live бо ҳуқуқшинос тасдиқ шаванд → [ASSUMPTIONS A-013](../ASSUMPTIONS.md), [A-017](../ASSUMPTIONS.md).
>
> Робита: [ASSUMPTIONS.md](../ASSUMPTIONS.md) · [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · [DECISIONS.md](../DECISIONS.md) · [GLOSSARY.md](../GLOSSARY.md) · инвариантҳо → [invariants.md](invariants.md) · audit → [../08-security/audit-logging.md](../03-domains/audit.md) · threat model → [../08-security/threat-model.md](../08-security/threat-model.md) · файлҳо → [../04-architecture/file-storage.md](../04-architecture/file-storage.md) · backup/DR → [ASSUMPTIONS A-012](../ASSUMPTIONS.md).

---

## 1. Scope (Доира)

**Дохил мешавад:** сиёсати нигоҳдорӣ барои — audit log, notifications, import-и Excel файлҳо, объектҳои soft-deleted, documents (S3/MinIO), PII (Lead/Client/Customer/User), backup-ҳо.

**Дохил намешавад:** механизми backup/restore ба таври техникӣ ([ASSUMPTIONS A-012](../ASSUMPTIONS.md)); тартиби ҳазфи схема ([migration-strategy.md](migration-strategy.md)); мазмуни PII-и мушаххас ([../08-security/threat-model.md](../08-security/threat-model.md)).

---

## 2. Актёрҳо ва принсипҳо

| Actor | Нақш |
|---|---|
| **Система (Celery Beat)** | Иҷрои job-ҳои даврии purge/archive (шабона) → [ASSUMPTIONS A-018](../ASSUMPTIONS.md). |
| **Company admin** | Дархости ҳазфи Client/Lead (дар доираи tenant), export пеш аз ҳазф. |
| **Super-admin / DPO** | Иҷрои дархости «фаромӯшӣ» (right to erasure) — то тасдиқи ҳуқуқӣ. |
| **Ҳуқуқшинос TJ** | Тасдиқи мӯҳлатҳои ҳатмӣ (open question). |

**Принсипҳои асосӣ:**
1. **Immutable ≠ ҳазфшаванда.** Payment ва audit **ledger-like/append-only** мебошанд → ислоҳ бо reversal (сторно), на ҳазф → [invariants.md](invariants.md), [DECISIONS.md](../DECISIONS.md).
2. **Soft-delete аввал.** Объектҳои корӣ аввал «нарм» ҳазф → баъд purge-и сахт баъди retention.
3. **Data minimization дар PII.** Он чи ҳатмӣ нест, кам нигоҳ дошта мешавад.
4. **Tenant-scoped.** Ҳар purge `company_id`-ро эҳтиром мекунад; cross-tenant манъ.
5. **Retention ≥ legal minimum.** То тасдиқи TJ мо арзиши **консервативӣ** (дарозтар) мегирем, то тасодуфан маълумоти ҳатмиро ҳазф накунем.

---

## 3. Ҷадвали марказии retention (Retention matrix)

> Ҳамаи арзишҳо **Assumption** мебошанд (манбаъ: [A-013](../ASSUMPTIONS.md)) то тасдиқи [Q-010](../OPEN_QUESTIONS.md#q-010--retentionpii-мутобиқи-қонуни-tj-чӣ-гуна-аст).

| # | Синфи маълумот | Мӯҳлати нигоҳдорӣ (фарзия) | Амали баъди мӯҳлат | Асос / эзоҳ |
|---|---|---|---|---|
| 1 | **Audit log** (`audit_log`) | **≥ 3 сол** append-only, баъд архив (cold) | Архив ба storage-и арзон, на ҳазф | Ledger-like; TJ метавонад 5–10 сол талаб кунад → консервативӣ. [A-013](../ASSUMPTIONS.md) |
| 2 | **Notifications** (in-app/лог) | **90 рӯз** «read»; **180 рӯз** ҳама | Purge-и сахт | Арзиши амалиётӣ кӯтоҳ; матни SMS/email PII дорад → зуд тоза. [../02-product/notification-matrix.md](../02-product/notification-matrix.md) |
| 3 | **Import files (Excel)** | **30 рӯз** файли хом баъди import | Ҳазфи файл; **лог/натиҷа мемонад** | Файл манбаи муваққатӣ; натиҷаи import (Unit/Lead) доимӣ. [A-019](../ASSUMPTIONS.md) |
| 4 | **Soft-deleted (объектҳои корӣ)** | **90 рӯз** «сабад» (recoverable) | Purge-и сахт (агар reference нест) | Барои барқарорсозии хатои корбар; баъд тоза. |
| 5 | **Documents (Contract PDF, receipt)** | **тамоми ҳаёти tenant + ≥ N сол** | Нигоҳдорӣ (ҳуҷҷати ҳуқуқӣ) | Ҳуҷҷати молиявӣ/ҳуқуқӣ; мӯҳлат = open (TJ). [../04-architecture/file-storage.md](../04-architecture/file-storage.md) |
| 6 | **PII (Lead/Client/Customer/User)** | Ҳаёти муносибат + анонимизатсия баъди дархост | Anonymize/erasure (то тасдиқ) | «Ҳуқуқи фаромӯшӣ» — open. [A-017](../ASSUMPTIONS.md), [Q-010](../OPEN_QUESTIONS.md) |
| 7 | **Financial records (Payment, Contract)** | **тамоми ҳаёт + ≥ 5 сол (консервативӣ)** | Нигоҳдорӣ/архив, **ҳеҷ гоҳ delete** | Immutable ledger; муддат = open (TJ). [invariants.md](invariants.md) |
| 8 | **Backups (Postgres + object storage)** | Рӯзона: **30 рӯз**; ҳафтаина: **90 рӯз** | Rotation (GFS) | RPO ≤ 24 соат. [A-012](../ASSUMPTIONS.md) |
| 9 | **Auth artefacts (refresh token, OTP, session/device)** | Refresh: то TTL/rotation; OTP: **5–10 дақ**; session log: **90 рӯз** | Purge-и сахт | Амният; token-и revoke-шуда зуд тоза. [DECISIONS.md](../DECISIONS.md) |
| 10 | **Logs (application/access)** | **30–90 рӯз** | Rotation | Debug/security; агар PII дорад → 30 рӯз. |

---

## 4. Тафсили ҳар синф (Business rules)

### 4.1. Audit log — append-only, архив на ҳазф
- **Қоида.** `audit_log` ҳеҷ гоҳ `UPDATE`/`DELETE` намешавад дар давоми retention → [../08-security/audit-logging.md](../03-domains/audit.md).
- **Баъди ≥3 сол:** партишн/архив ба storage-и cold (не purge), то дар сурати талаби ҳуқуқӣ дастрас бошад.
- **Rationale.** Аудит асоси таҳқиқи амният ва баҳсҳои молиявӣ; ҳазфи барвақт хатари compliance.
- **Trade-off.** Ҳаҷм меафзояд → партишн бо сол + storage-и арзон.
- **Risk.** Агар TJ 5–10 сол талаб кунад ва мо ба 3 сол purge гузошта бошем → нақзи қонун. **Аз ин рӯ ҳозир архив, на purge.**
- **Alternative (радшуда).** Purge-и қатъӣ баъди 3 сол — рад, чун open question.

### 4.2. Notifications — зуд тоза (PII дар матн)
- In-app notification баъди **90 рӯз** (хондашуда) / **180 рӯз** (ҳама) purge.
- Матни канали SMS/email метавонад PII дошта бошад (ном, рақам, маблағ) → нигоҳдории дароз нолозим ва хатар.
- Далели интиқол (delivery status) метавонад дар лог-и кӯтоҳтар монад.

### 4.3. Import files (Excel) — файли хом муваққатӣ
- Файли хоми Excel баъди **30 рӯз** аз object storage ҳазф.
- **Натиҷаи import** (Unit/Lead/Client-и сохташуда) ва **логи import** (чанд сатр, хатоҳо) доимӣ мемонад.
- **Rationale.** Файли хом фақат барои таҳлили баъдӣ/debug лозим; баъд аз тасдиқ нолозим ва PII дорад.

### 4.4. Soft-deleted — сабад 90 рӯз
- Объектҳои корӣ (Lead, Client, Project, Unit ...) `is_deleted=true`/`deleted_at` мегиранд, аз рӯйхат пинҳон, вале дар DB.
- Баъди **90 рӯз** job-и шабона purge-и сахт мекунад — **фақат агар** ягон reference-и ҳатмӣ (Contract/Payment) вобаста набошад.
- **Edge case.** Unit-и дорои Contract-и фаъол **ҳатто soft-delete намешавад** → [status-transitions.md](status-transitions.md).

### 4.5. Documents — ҳуҷҷати ҳуқуқӣ, нигоҳдории дароз
- Contract PDF, receipt, акти қабул — қисми сабти молиявӣ/ҳуқуқӣ → нигоҳдории тӯлонӣ.
- Дар private bucket + signed URL; authorization пеш аз signing → [../04-architecture/file-storage.md](../04-architecture/file-storage.md).
- Мӯҳлати дақиқ = open (то тасдиқи TJ; фарзияи консервативӣ ≥5 сол баъди хотимаи Contract).

### 4.6. PII — минимизатсия + анонимизатсия
- **PII-и намунавӣ:** ном, телефон, суроға, ҳуҷҷат, email → Lead/Client/Customer/User.
- **Дархости ҳазф (erasure):** то тасдиқи ҳуқуқии «ҳуқуқи фаромӯшӣ», мо **анонимизатсия** (замена бо placeholder, нигоҳ доштани сатрҳои молиявии ҳатмӣ) на ҳазфи пурраро нақша мекунем.
  - **Rationale.** Payment/Contract-и вобаста immutable аст → ҳазфи пурраи Client инвариантро вайрон мекунад. Анонимизатсия PII-ро мебарорад, вале яклухтии молиявиро нигоҳ медорад.
  - **Risk.** Агар TJ ҳазфи пурраро талаб кунад → бознигарии модели молиявӣ лозим → [Q-010](../OPEN_QUESTIONS.md).
- **Consent.** Оё ризоияти коркард (consent) сабт шавад? = open → [Q-010](../OPEN_QUESTIONS.md).

### 4.7. Financial records — ҳеҷ гоҳ ҳазф
- Payment/Contract immutable, ислоҳ = reversal (сторно) → [invariants.md](invariants.md), [DECISIONS.md](../DECISIONS.md).
- Нигоҳдории ≥5 сол (консервативӣ) баъди хотима; архив имконпазир, delete не.

### 4.8. Backups — GFS rotation
- Рӯзонаи Postgres 30 рӯз, ҳафтаина 90 рӯз (GFS — grandfather-father-son).
- **Диққат:** backup нусхаи PII/молиявиро дорад → дар purge/erasure бояд ба назар гирем, ки backup-и кӯҳна то rotation ҳанӯз PII дорад → ин маҳдудияти амалии «ҳуқуқи фаромӯшӣ» аст → сабт ҳамчун open point [Q-010](../OPEN_QUESTIONS.md).
- RPO ≤ 24 соат, RTO ≤ 4 соат → [A-012](../ASSUMPTIONS.md).

---

## 5. Механизми иҷро (Workflow)

- **Celery Beat** job-ҳои даврӣ (шабона, Asia/Dushanbe) → [ASSUMPTIONS A-018](../ASSUMPTIONS.md):
  - `purge_read_notifications` (>90 рӯз), `purge_notifications` (>180 рӯз)
  - `purge_import_files` (>30 рӯз)
  - `purge_soft_deleted` (>90 рӯз, бо санҷиши reference)
  - `purge_expired_auth` (OTP/refresh/session)
  - `archive_audit_partitions` (>3 сол → cold)
- Ҳар job **batched** ва **tenant-safe** (мисли backfill → [migration-strategy.md](migration-strategy.md) §6).
- Ҳар purge-и оммавӣ дар лог сабт (чанд сатр, кадом синф) — вале худи `audit_log` архив, на ҳазф.

```text
[soft-delete]──90d──►[hard purge if no FK]
[import raw]──30d──►[delete file, keep result+log]
[notification]──90/180d──►[hard purge]
[audit]──3y──►[archive cold, never delete during retention]
[payment/contract]──► NEVER delete (reversal only)
```

---

## 6. Failure & edge cases

- **Purge-и объект бо reference-и молиявӣ:** манъ — job бояд санҷад ва гузарад (skip), на cascade delete.
- **Erasure vs immutable ledger:** ихтилоф → анонимизатсия (§4.6), масъала то ҳуқуқ open.
- **Backup ҳанӯз PII дорад баъди erasure:** маҳдудияти воқеӣ; то rotation → [Q-010](../OPEN_QUESTIONS.md).
- **Cross-tenant purge:** ҳеҷ гоҳ; ҳар job `company_id`-scoped.
- **Timezone дар «X рӯз»:** ҳисоб бо UTC store, намоиш Asia/Dushanbe → [A-007](../ASSUMPTIONS.md).

---

## 7. Security & audit

- Purge/erasure амали ҳассос → дар `audit_log` сабт (actor=система/admin, action, entity_type, count, reason) → [../08-security/audit-logging.md](../03-domains/audit.md).
- Дастрасӣ ба cold archive-и audit маҳдуд (super-admin + сабт).
- PII дар лог/notification кам карда шавад (data minimization) → [../08-security/threat-model.md](../08-security/threat-model.md).

---

## 8. Risks

| Хатар | Таъсир | Кам кардан |
|---|---|---|
| Мӯҳлати retention аз қонуни TJ кӯтоҳтар | Нақзи қонун, ҷарима | Арзиши консервативӣ + архив на purge то тасдиқ |
| Ҳазфи пурраи PII vs ledger immutable | Нақзи инвариант ё нақзи erasure | Анонимизатсия + open question |
| PII дар backup баъди erasure | Талаби «фаромӯшӣ» пурра иҷро намешавад | Rotation-и кӯтоҳ + ҳуҷҷатнок кардани маҳдудият |
| Purge-и cross-tenant | CRITICAL | `company_id`-scoped job + тест |
| Ҳазфи файли import-и ҳанӯз лозим | Гумшавии debug | 30 рӯз + нигоҳдории натиҷа/лог |

---

## 9. Open questions & assumptions

- **[Q-010](../OPEN_QUESTIONS.md#q-010--retentionpii-мутобиқи-қонуни-tj-чӣ-гуна-аст) — Retention/PII мутобиқи қонуни TJ (BLOCKER — Core).** Мӯҳлати ҳатмии нигоҳдории ҳуҷҷатҳои молиявӣ, ҳуқуқи фаромӯшӣ, consent, data residency — **ҳамаи арзишҳои боло то ин тасдиқ фарзияанд.**
- **[A-013](../ASSUMPTIONS.md) — Нигоҳдорӣ ва audit** (корӣ: тамоми ҳаёт; audit ≥3 сол) — `open`.
- **[A-017](../ASSUMPTIONS.md) — Ҳудуди ҳуқуқӣ ва PII** — `open`.
- **[A-012](../ASSUMPTIONS.md) — RPO/RTO ва backup** — асос барои сатри backup.
- **Open point (нав):** оё «ҳуқуқи фаромӯшӣ» бояд ба backup-и кӯҳна низ паҳн шавад ё rotation кофӣ аст? → сабт барои ҳуқуқшинос дар [Q-010](../OPEN_QUESTIONS.md).

---

## 10. Acceptance criteria

- [ ] Ҳар синфи маълумот дар матритса (§3) мӯҳлат ва амали баъдӣ дорад.
- [ ] Payment/Contract/audit ҳеҷ гоҳ delete намешаванд (reversal/архив).
- [ ] Purge job-ҳо batched, tenant-scoped, дар `audit_log` сабтшаванда.
- [ ] Soft-delete → сабад 90 рӯз → purge бо санҷиши reference.
- [ ] Ҳамаи мӯҳлатҳо ҳамчун Assumption нишон дода, ба [A-013](../ASSUMPTIONS.md)/[Q-010](../OPEN_QUESTIONS.md) пайваст шудаанд.
- [ ] Пеш аз go-live: тасдиқи ҳуқуқии TJ барои мӯҳлатҳои молиявӣ/PII гирифта шудааст ([Q-010](../OPEN_QUESTIONS.md)).
