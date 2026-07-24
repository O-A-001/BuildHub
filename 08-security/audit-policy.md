# Audit Policy — сиёсати аудит ҳамчун security control (append-only, tamper-evidence, access, retention)

> Ин ҳуҷҷат **сиёсати амниятии** аудитро муайян мекунад: append-only-ро чӣ гуна **маҷбур** мекунем,
> кадом амалҳо **ҳатман** сабт мешаванд, tamper-evidence (несомненность) чӣ гуна кор мекунад, дастрасӣ
> (`audit.view`), retention ва review чӣ гуна аст.
>
> **Семантика ва data model-и audit → [../03-domains/audit.md](../03-domains/audit.md)** (source of truth).
> Ин файл онро такрор намекунад — танҳо **security control**-ро мустаҳкам мекунад.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳ — English. Русӣ дар қавс: (аудит), (журнал), (несомненность),
> (только добавление), (хранение).

Ҳуҷҷатҳои алоқаманд:
- **Audit domain (модел, semantics, hash-chain)** → [../03-domains/audit.md](../03-domains/audit.md)
- Data protection → [./data-protection.md](./data-protection.md) · File security → [./file-security.md](./file-security.md) · Threat model → [./threat-model.md](./threat-model.md) · Incident response → [./incident-response.md](./incident-response.md) · Checklist → [./security-checklist.md](./security-checklist.md)
- Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) (`audit.view`, `audit.export`) · Roles → [../02-product/user-roles.md](../02-product/user-roles.md)
- Multi-tenancy → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md) · Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)
- Invariants → [../05-data/invariants.md](../05-data/invariants.md) · Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) (A-013 retention) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) (Q-010) · Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Purpose (Мақсад)

Audit log ҳамчун **security control**: (1) accountability, (2) forensics ҳангоми incident, (3)
tamper-evidence барои ошкори дасткорӣ, (4) далели ҳуқуқӣ дар низоъ (нарх/тахфиф/пардохт). Ин файл кафолат
медиҳад, ки audit log **ба худ ҳамчун объекти ҳамла муҳофизат мешавад** — attacker (ҳатто дохилӣ) натавонад
изи худро пок кунад.

## 2. Scope

**In scope:** append-only enforcement (app + DB), рӯйхати амалҳои ҳатмии audit, tamper-evidence (hash-chain),
access control (`audit.view`/`audit.export`), retention, review process.

**Out of scope (дар ин файл):** схемаи ҷадвали `audit_log`, api-и query, event pipeline — онҳо дар
[../03-domains/audit.md](../03-domains/audit.md).

## 3. Actors

| Actor | Дастрасӣ |
|---|---|
| System (ҳама домейнҳо) | **INSERT** тавассути service helper — ягона роҳи навиштан |
| Auditor / Admin | **READ** тавассути `audit.view` (tenant-scoped) |
| Compliance/Legal | Export бо `audit.export` + audit-и export |
| Platform super-admin | Global audit view (`platform.audit_view_global`) cross-tenant — худаш audit мешавад |
| DBA / infra | **ҳеҷ UPDATE/DELETE grant надорад** ба `audit_log` |

## 4. Definitions

- **Append-only** — танҳо `INSERT`; `UPDATE`/`DELETE` дар сатҳи app, ORM ва DB grant манъ.
- **Tamper-evidence (несомненность)** — қобилияти **ошкор** кардани дасткорӣ (на пешгирии мутлақ) тавассути hash-chain.
- **Hash-chain** — ҳар сатр `prev_hash`-и сатри қаблиро дар бар мегирад; тағйир/нест кардани як сатр занҷирро мешиканад.
- **Mandatory audit action** — амале ки набудани сабти он худ як incident аст.

## 5. Append-only enforcement (маҷбурсозӣ)

Дифоъи чандқабата (defense-in-depth):

| Қабат | Механизм |
|---|---|
| **Application** | Танҳо `audit.record()` service helper; ягон `.save()`/`.update()`/`.delete()` рӯи модели `AuditLog`. Модел `update()`/`delete()`-ро override карда `raise` мекунад. |
| **ORM** | Manager танҳо `create`; ягон `QuerySet.update/delete` фош намешавад. |
| **Database grant** | DB user-и app ба `audit_log` танҳо `INSERT, SELECT` grant дорад — `UPDATE, DELETE, TRUNCATE` revoke. |
| **DB trigger** | `BEFORE UPDATE OR DELETE` trigger рӯи `audit_log` → `RAISE EXCEPTION` (камарбанди дуюм агар grant хато танзим шавад). |
| **Migration/DDL** | Тағйири схемаи `audit_log` танҳо тавассути migration-и review-шуда; ягон manual DDL дар prod. |

```
-- намунавӣ (иллюстративӣ):
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM buildhub_app;
GRANT  INSERT, SELECT           ON audit_log TO   buildhub_app;
```

**Rationale:** якчанд қабат → як хатои конфигуратсия целостностиро вайрон намекунад.
**Trade-off:** тарҳи хатои audit (масалан schema migration) душвортар — қобили қабул.
**Risk:** DBA-и superuser метавонад grant/trigger-ро bypass кунад — бо hash-chain (§7) + backup + минимизатсияи дастрасии superuser маҳдуд.
**Alternative (рад):** WORM storage-и берунӣ дар MVP — гарон, ба таъхир.

## 6. Mandatory audit actions (амалҳои ҳатмӣ)

Ҳадди ақали амалҳое ки **ҳатман** сабт мешаванд (набудан = incident). Пурраи рӯйхат дар
[../03-domains/audit.md](../03-domains/audit.md) §5.2; ин ҷо гурӯҳбандии амниятӣ:

| Гурӯҳ | Амалҳо |
|---|---|
| **AuthN/AuthZ** | login (success/fail), logout, token refresh/rotate, password change/reset, TOTP enable/disable, OTP request, role/permission grant/revoke, membership add/remove |
| **Tenant/company** | company create/suspend, branch change, cross-tenant платформенный доступ |
| **Money** | payment create, receipt issue, reversal (сторно), discount approve/reject, price override |
| **Contract/Booking** | booking create/cancel, contract sign/void, status override |
| **Data-sensitive** | скани паспорт/PII view, export (report/PII/audit), bulk delete/anonymize |
| **Config/Security** | webhook/secret change, permission-matrix change, audit access |
| **File** | upload/download-url-issue-и файли ҳассос, delete (→ [./file-security.md](./file-security.md)) |

Ҳар сабт: `actor, company, branch, role, action, entity_type, entity_id, old, new, reason, request_id, ip,
user_agent, ts, source` (→ audit domain).

## 7. Tamper-evidence (hash-chain)

- Ҳар сатр майдони `entry_hash = H(prev_hash ‖ canonical(row))` дорад; `prev_hash` = `entry_hash`-и сатри пешин **дар доираи ҳамон company** (per-tenant chain).
- Тағйир/нест/иловаи миёнаравии як сатр → занҷир меканда; verification job номувофиқатиро ошкор мекунад.
- **Verification:** job-и даврӣ (Celery Beat) занҷири ҳар company-ро тафтиш мекунад; шикаст → alert-и P1/P2 (→ [incident-response.md](./incident-response.md)).
- **Anchoring (future):** даврӣ `head hash`-и ҳар company ба нигоҳдории берунӣ/WORM ё лог-и алоҳида навишта мешавад — то attacker натавонад тамоми занҷирро аз нав созад.

**Rationale:** hash-chain дасткориро **ошкор** мекунад ҳатто агар attacker DB-ро тағйир диҳад.
**Trade-off:** insert бояд serialize/оخذ prev_hash кунад (per-company) — сарбории ками навиштан.
**Risk:** attacker-и full-DB метавонад тамоми занҷирро аз нав ҳисоб кунад — бо external anchoring (future) + backup маҳдуд; дар MVP tamper-**evident**, на tamper-**proof**.
**Alternative (рад):** имзои криптографии ҳар сатр бо HSM — гарон/мураккаб барои MVP.

## 8. Access control (дастрасӣ)

- **Read:** танҳо `audit.view` — tenant-scoped (танҳо audit-и company-и худ). Ниг. [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).
- **Export:** `audit.export` — ҷудо аз view; export худаш audit мешавад.
- **Global (platform):** `platform.audit_view_global` барои super-admin — cross-tenant, худаш ба platform audit сабт мешавад.
- **Write permission вуҷуд надорад** — ягон `audit.create/edit/delete` дар матритса нест; навиштан танҳо системавӣ.
- Audit **PII/маълумоти ҳассос** нигоҳ дошта метавонад (old/new-и field-и ҳассос) — бинобар ин view/export худ Restricted-ҳисоб ва masked дар UI ҷое ки лозим (→ [./data-protection.md](./data-protection.md)).

## 9. Retention (нигоҳдорӣ)

- Audit log retention **дароз** — baseline минималии **≥ 5 сол** барои амалҳои молиявӣ/ҳуқуқӣ (Assumption, A-013; вобаста ба Q-010 қонуни TJ).
- **Ҳатто баъд аз delete/anonymize-и entity**, сатрҳои audit-и марбут **боқӣ мемонанд** (accountability). Танҳо old/new-и PII метавонад pseudonymize шавад агар қонун талаб кунад — вале факти амал боқӣ мемонад.
- Archival: сатрҳои кӯҳна метавонанд ба cold storage (encrypted, WORM-like) кӯчонида шаванд, вале ҳаргиз hard-delete дар давраи retention.
- Backup-и audit ҷудо ва encrypted (→ [./incident-response.md](./incident-response.md)).

## 10. Review process (баррасӣ)

- **Automated:** daily hash-chain verification; alert рӯи login-fail spikes, cross-tenant access, mass export, reversal-и ғайриоддӣ.
- **Manual periodic:** баррасии даврии (масалан ҳармоҳа) амалҳои ҳассос — discount override, price override, PII export, platform cross-tenant access.
- **On-incident:** audit query аввалин манбаи forensics (→ [./incident-response.md](./incident-response.md)).
- Натиҷаи review ҳуҷҷат ва (агар лозим) ба incident табдил дода мешавад.

## 11. Failure scenarios

| Сенария | Рафтор |
|---|---|
| Навиштани audit ноком (DB down) | Амали бизнесӣ ки бояд audit шавад **бекор** мешавад (fail-closed барои амалҳои муҳим) ё ба outbox навишта, кафолати eventual — ниг. audit domain |
| Hash-chain шикаст | Verification job → alert P1/P2, тафтиши forensics |
| UPDATE/DELETE кӯшиш ба audit_log | Trigger/grant → exception + худи ин кӯшиш alert мешавад |
| Cross-tenant audit read | 404/403 + сабт дар platform audit |

## 12. Security (хулоса)

| Таҳдид | Control |
|---|---|
| Attacker изашро пок мекунад | append-only (app+ORM+grant+trigger) + hash-chain |
| Insider дастрасии audit-ро сӯистифода | `audit.view/export` scoped + audit-и худи дастрасӣ |
| Full-DB tamper | hash-chain + external anchoring (future) + backup |
| PII leak тавассути audit view/export | scoped + masked + export audit |

## 13. Testing

- `AuditLog.update()/delete()` → raise (unit).
- DB grant тест: `UPDATE/DELETE` рӯи `audit_log` → permission denied.
- Trigger тест: manual UPDATE (superuser) → exception.
- Hash-chain: тағйири як сатр → verification fail.
- Cross-tenant audit read → 404/403.
- Mandatory action coverage: ҳар амали ҳатмӣ (§6) сатри audit тавлид мекунад (integration).

## 14. Risks

- **Tamper-evident, на tamper-proof дар MVP** — superuser метавонад занҷирро аз нав созад; external anchoring future.
- **Retention-и дақиқ вобаста ба Q-010** — baseline Assumption.
- **PII дар old/new** — audit худаш объекти ҳассос; дастрасӣ бояд танг бошад.

## 15. Open questions

- Q-010 — Retention-и қонунии TJ барои audit? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- Кай external hash anchoring / WORM фаъол шавад?
- Оoে PII дар old/new бояд аз аввал pseudonymize шавад?

## 16. Acceptance criteria

- [ ] `audit_log` append-only дар ҳама 4 қабат (app, ORM, grant, trigger).
- [ ] Ягон `audit.create/edit/delete` permission вуҷуд надорад.
- [ ] Ҳама амалҳои ҳатмӣ (§6) сабт мешаванд (тест-covered).
- [ ] Hash-chain фаъол + verification job даврӣ + alert.
- [ ] `audit.view` tenant-scoped; `audit.export` ҷудо + худаш audit.
- [ ] Retention ≥ baseline; ягон hard-delete дар давраи retention.
- [ ] Review process (automated + periodic) муайян ва иҷро.
