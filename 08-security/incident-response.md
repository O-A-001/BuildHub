# Incident Response — вокуниш ба ҳодисаҳои амниятӣ (severity, roles, lifecycle, runbook)

> Ин ҳуҷҷат **сиёсат ва runbook**-и вокуниш ба ҳодисаҳои амниятӣ дар BuildHub аст: severity, нақшҳо,
> давраи ҳаёт (detect → contain → eradicate → recover → postmortem), сенарияҳои махсуси critical
> (tenant breach, backup leakage) ва notification.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳ — English. Русӣ дар қавс: (инцидент), (сдерживание),
> (устранение), (восстановление), (разбор/постмортем), (утечка).

Ҳуҷҷатҳои алоқаманд:
- Threat model → [./threat-model.md](./threat-model.md) · Data protection → [./data-protection.md](./data-protection.md) · File security → [./file-security.md](./file-security.md) · Audit policy → [./audit-policy.md](./audit-policy.md) · Checklist → [./security-checklist.md](./security-checklist.md)
- Multi-tenancy → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md) · Data isolation → [../04-architecture/data-isolation.md](../04-architecture/data-isolation.md)
- Audit domain → [../03-domains/audit.md](../03-domains/audit.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) (A-012 RPO/RTO, A-017 ҳудуди ҳуқуқӣ) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) (Q-010 TJ law) · Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Purpose (Мақсад)

Ҳангоми ҳодисаи амниятӣ (дарзи маълумот, дастрасии беиҷозат, cross-tenant leak, компромисси credential,
ransomware/backup) ширкат бояд **зуд, муташаккил ва ҳуҷҷатнок** вокуниш нишон диҳад. Ҳадаф: коҳиши зарар,
барқарорсозии хидмат, нигоҳдории далел (audit/лог) ва огоҳонидани тарафҳои зарардида мутобиқи қонун.

## 2. Scope

**In scope:** классификатсияи severity, нақшҳо ва масъулиятҳо, давраи ҳаёти вокуниш, runbook барои
сенарияҳои асосӣ (tenant breach, backup leakage, credential compromise, DoS), notification/эскалатсия,
postmortem.

**Out of scope:** тарҳи детали DR/backup (→ 10-infrastructure, оянда), формулаи ҳуқуқии огоҳии қонунӣ (→ Q-010).

## 3. Severity levels (дараҷаи вазнинӣ)

| Sev | Таъриф | Мисол | Target response |
|---|---|---|---|
| **SEV-1 (Critical)** | Дарзи фаъоли маълумот, cross-tenant leak, компромисси prod, ransomware | Company A маълумоти Company B-ро мебинад; DB exfiltration; backup дарз | Фавран (< 15 дақ) engage, 24/7 |
| **SEV-2 (High)** | Компромисси эҳтимолӣ ё vector-и ҷиддӣ бе дарзи тасдиқшуда | Credential-и admin дуздида шуд; auth bypass дар staging; hash-chain шикаст | < 1 соат |
| **SEV-3 (Medium)** | Vector-и маҳдуд, зарари паст | DoS-и қисман, IDOR-и ислоҳшуда бе истифода | < 1 рӯзи корӣ |
| **SEV-4 (Low)** | Масъалаи хурд, бе зарари фаврӣ | Misconfig-и минор, dependency CVE-и паст | Дар backlog-и муқаррарӣ |

**Auto-escalation:** cross-tenant access, mass export, hash-chain break, ё access-и берун аз soati корӣ ба
маълумоти Restricted → худкор ҳадди ақал SEV-2 ва alert.

## 4. Roles (нақшҳо)

| Нақш | Масъулият |
|---|---|
| **Incident Commander (IC)** | Роҳбарии умумӣ, қарор, ҳамоҳангсозӣ; ягона «маркази ҳақиқат» ҳангоми incident |
| **Technical Lead** | Тафтиши техникӣ, contain/eradicate/recover |
| **Communications Lead** | Огоҳии дохилӣ/берунӣ, ба tenant/қонун |
| **Scribe** | Хронологияи амалҳо, қарорҳо, вақтҳо (барои postmortem + далел) |
| **Legal/Compliance** | Ӯҳдадории қонунии огоҳӣ (TJ law → Q-010) |

> Дар даста хурд як нафар метавонад якчанд нақшро дошта бошад; вале IC ва Scribe бояд ҷудо бошанд.

## 5. Lifecycle: detect → contain → eradicate → recover → postmortem

### 5.1 Detect (ошкор)
Манбаъҳо: alert-и худкор (login-fail spike, cross-tenant query, hash-chain break, mass export, error rate),
audit log (→ [../03-domains/audit.md](../03-domains/audit.md)), мониторинг/APM, гузориши корбар/корманд.
→ Триаж: severity таъин, IC engage, incident channel/ticket кушода, Scribe хронологияро оғоз.

### 5.2 Contain (сдерживание)
Ҳадаф: **қатъи паҳншавӣ** бе нобуд кардани далел.
- Compromised credential → revoke/rotate (JWT signing key rotate → ҳама session бекор; user token revoke).
- Cross-tenant bug → feature/endpoint-и зарардидаро ғайрифаъол (feature flag / kill-switch).
- Compromised host → аз шабака ҷудо (isolate), snapshot барои forensics.
- **Далелро нигоҳ дор:** audit append-only + snapshot; ҳеҷ log-ро пок накун.

### 5.3 Eradicate (устранение)
Решаи мушкилро бартараф: patch-и осебпазирӣ, тоза кардани дастрасии беиҷозат/backdoor, гардиши ҳама
secret-и эҳтимолан дарзшуда, баста шудани vector.

### 5.4 Recover (восстановление)
Барқарорсозии хидмат аз ҳолати тоза: restore аз backup-и боэътимод (пеш аз компромисс) агар integrity зери шубҳа;
тафтиши RPO/RTO (A-012); мониторинги баландшуда баъд аз бозгашт; тасдиқи набудани такрор.

### 5.5 Postmortem (постмортем — blameless)
Дар давоми ~5 рӯзи корӣ: хронология, root cause (5 whys), таъсир (кадом tenant/маълумот), чӣ хуб/бад рафт,
action item-ҳо бо соҳиб ва мӯҳлат. Blameless — тамаркуз ба система, на шахс. Натиҷа → навсозии control/checklist.

## 6. Runbook — сенарияҳои калидӣ

### 6.1 Tenant data breach / cross-tenant leak (SEV-1)
```
1. Contain: endpoint/feature-и зарардида → kill-switch фавран
2. Ҳудуд: аз audit log муайян кун — кадом company, кадом маълумот, кай, чанд сатр,
   кӣ дастрасӣ дошт (actor, request_id)
3. Eradicate: patch-и tenant-scoping (TenantScopedManager / middleware); тест-и regression
4. Notify: tenant(ҳо)-и зарардида + Legal (мӯҳлати қонунӣ → Q-010)
5. Recover: тасдиқи набудани дарзи иловагӣ; мониторинг
6. Postmortem: чаро scoping гузашт; илова кардани invariant test (→ ../04-architecture/multi-tenancy.md)
```
> Cross-tenant = дар DECISIONS **critical, манъи қатъӣ**; ҳар ҳодиса ҳатман SEV-1.

### 6.2 Backup leakage / ransomware (SEV-1)
```
1. Contain: дастрасии backup-ро бозбин/revoke; калиди encryption-и backup-ро rotate агар дарзи калид
2. Ҳудуд: кадом backup, encrypted буд ё не, кадом tenant/PII дарбар мегирад
3. Eradicate: сӯрохи дастрасӣ (misconfig bucket/credential) баста; grant-и least-privilege барқарор
4. Recover: агар ransomware — restore аз backup-и offline/immutable (encrypted, key ҷудо → ../08-security/data-protection.md §5)
5. Notify: tenant + Legal агар PII дарбар гирад
6. Postmortem: backup encryption + key separation + immutability тафтиш
```
> Пешгирӣ: backup encrypted at rest + TLS transfer + калид ҷудо аз backup + immutable/offline copy.

### 6.3 Credential / token compromise (SEV-2)
```
1. Revoke session-и корбар; агар signing key → rotate (ҳама refresh бекор)
2. Force password reset + TOTP re-enroll барои account-и зарардида
3. Audit: чӣ бо ин credential иҷро шуд (request_id trace)
4. Secret scanning + rotate-и ҳама secret-и эҳтимолан дарзшуда
```

### 6.4 DoS / abuse (SEV-2/3)
```
1. Rate-limit/WAF сахттар; IP/tenant-и сӯистифодакунандаро маҳдуд
2. Auto-scale ё маҳдудкунии endpoint-и гарон
3. Root cause: bug ё ҳамлаи мақсаднок
```

## 7. Notification / escalation

- **Дохилӣ:** incident channel фавран; IC → менеҷмент вобаста ба severity.
- **Ба tenant (Company зарардида):** ҳангоми дарзи тасдиқшудаи маълумоти онҳо — чӣ, кай, кадом маълумот, чӣ кардем, чӣ бояд кунанд. Мӯҳлат/шакл вобаста ба қонуни TJ → **Open Question Q-010**; то равшан шудан — Assumption: огоҳии бармаҳал ва шаффоф.
- **Ба корбарони ниҳоӣ:** агар credential/PII-и онҳо зарар дид.
- **Ба мақомот:** агар қонуни TJ талаб кунад (Q-010, A-017).
- Каналҳо → [../02-product/notification-matrix.md](../02-product/notification-matrix.md).

## 8. Evidence & audit

- Audit log (append-only, hash-chain → [./audit-policy.md](./audit-policy.md)) манбаи асосии forensics.
- Scribe хронологияи ҳама амали вокунишро нигоҳ медорад.
- Snapshot-и host/DB пеш аз тоза кардан барои далел.
- Ягон log/audit пок карда намешавад ҳангоми incident.

## 9. Security / хусусиятҳо

- Fail-closed барои амалҳои муҳим: агар шубҳа ба integrity → хидматро маҳдуд кун, на давом де.
- Kill-switch (feature flag) барои endpoint-ҳои ҳассос бояд аз пеш мавҷуд бошад.
- Runbook даврӣ машқ (tabletop exercise) карда мешавад.

## 10. Testing / readiness

- Tabletop exercise ҳадди ақал якмаротиба пеш аз prod (сенарияи cross-tenant + backup).
- Тест: kill-switch endpoint-ро дар < X дақ ғайрифаъол мекунад.
- Тест: JWT signing key rotation ҳама session-ро бекор мекунад.
- Restore-drill: backup restore дар доираи RTO (A-012).
- Alert-ҳо (cross-tenant, hash-chain, mass export) воқеан trigger мешаванд.

## 11. Risks

- **TJ notification law номаълум (Q-010)** — мӯҳлат/шакли огоҳии қонунӣ то равшан шудан Assumption.
- **Даста хурд** — нақшҳо метавонанд якҷоя шаванд; IC/Scribe бояд ҷудо монанд.
- **Backup immutability** агар нест — ransomware метавонад backup-ро ҳам вайрон кунад; immutable copy лозим.

## 12. Open questions

- Q-010 — Мӯҳлат/шакли огоҳии қонунии дарзи маълумот дар TJ? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- RPO/RTO-и ниҳоӣ ва стратегияи backup immutable (A-012, 10-infrastructure).
- On-call rotation ва ابзарҳои alerting-и мушаххас.

## 13. Acceptance criteria

- [ ] Severity matrix ва auto-escalation муайян (cross-tenant/hash-chain/mass-export → SEV-2+).
- [ ] Нақшҳо (IC, Tech, Comms, Scribe, Legal) таъин ва ҳуҷҷатшуда.
- [ ] Runbook барои tenant breach, backup leakage, credential compromise, DoS мавҷуд.
- [ ] Kill-switch/feature-flag барои endpoint-ҳои ҳассос омода.
- [ ] JWT signing key rotation ҳама session-ро бекор мекунад (тест).
- [ ] Restore-drill дар доираи RTO гузаронида шуд.
- [ ] Postmortem-и blameless бо action item-ҳо талаб карда мешавад.
- [ ] Notification flow (tenant/Legal) муайян, вобаста ба Q-010 нав мешавад.
