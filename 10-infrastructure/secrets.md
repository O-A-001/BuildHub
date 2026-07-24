# Secrets Management — идораи секретҳо (управление секретами)

> Домен: `10-infrastructure` · Ҳолат: MVP baseline · Забон: тоҷикӣ (истилоҳ English, RU дар қавс)
> Ин ҳуҷҷат идораи **секрет**-и BuildHub-ро муайян мекунад: manager (Vault/Secrets Manager — Assumption), **rotation**, қоидаи **no secrets in repo**, роли `.env`, ва **encryption** (at-rest / in-transit).
>
> Пайвандҳо: [configuration](./configuration.md) · [ci-cd](./ci-cd.md) · [backup-restore](./backup-restore.md) · [data-protection](../08-security/data-protection.md) · [threat-model](../08-security/threat-model.md) · [audit-policy](../08-security/audit-policy.md) · [file-security](../08-security/file-security.md) · [incident-response](../08-security/incident-response.md) · [authentication](../06-api/authentication.md) · [container-architecture](../04-architecture/container-architecture.md)
> Root: [README](../README.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) · [GLOSSARY](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

BuildHub секретҳое дорад, ки фош шудани онҳо = вайроншавии **ҳамаи tenant**-ҳо якбора: `DJANGO_SECRET_KEY`, DB parol, JWT signing key, S3 credential, SMS/Telegram token. Ҳадафҳо:

- **Confidentiality** — секрет танҳо ба процесс/шахси ваколатдор дастрас.
- **No secrets in repo** — ягон секрет дар git history, config-и commit-шуда, ё image layer нест.
- **Rotation** — секрет давра ба давра ва ҳангоми compromise **бидуни downtime** иваз шавад.
- **Auditability** — кӣ кай кадом секретро хонд/ротатсия кард, сабт шавад.
- **Blast-radius reduction** — секрети хурд-scope, per-env, per-role; фош шудани яке ба ҳама сироят накунад.

## 2. Scope (Доира)

**Дар доира:** таснифи секрет; secret manager (интихоб + ноил); интеграция бо app/CI/CD; rotation policy per навъ; `.env` дар dev; encryption at-rest/in-transit; leak detection; revocation.

**Берун аз доира:**
- Феҳристи **номи** env var → [configuration §6](./configuration.md#6-data-model--env-var-феҳрист-каталог).
- Backup encryption → [backup-restore](./backup-restore.md).
- Field-level encryption-и додаҳои муштарӣ (PII дар DB) → [data-protection](../08-security/data-protection.md).
- Incident runbook-и умумӣ → [incident-response](../08-security/incident-response.md).

## 3. Actors (Иштирокчиён)

| Actor | Робита бо секрет |
|---|---|
| **DevOps / SRE** | Соҳиби secret manager; rotation, access policy. |
| **App (service account)** | Дар runtime секретро мехонад (аз manager/env), дар хотира нигоҳ, дар log не. |
| **CD deployer** | Секретро аз manager ба контейнер месупорад (inject), не commit → [ci-cd](./ci-cd.md). |
| **Developer** | Танҳо секрети dev/local (`.env`), ҳеҷ гоҳ prod. |
| **Security** | Баррасии leak alert, revocation, incident. |
| **Secret manager** (Vault/SM) | Нигоҳдорӣ, encryption, versioning, dynamic/lease. |

## 4. Definitions (истилоҳҳо)

- **Secret:** ҳар маълумоте, ки фош шуданаш ба амният зарар мезанад — parol, private key, API token, signing key.
- **Secret manager:** системаи махсуси нигоҳдории секрет бо encryption, access control, audit, versioning (HashiCorp **Vault**, AWS/GCP **Secrets Manager**, Doppler, Infisical).
- **Rotation:** ивази арзиши секрет бо нав; **graceful** = кӯҳна ва нав муддате ҳам эътибор доранд (overlap).
- **Lease / dynamic secret:** секрети кӯтоҳумр, ки manager ба талаб месозад (мас. DB credential-и муваққатӣ дар Vault).
- **Envelope encryption:** секрет бо data key рамзгузорӣ, data key бо master key (KMS) рамзгузорӣ.
- **KMS — Key Management Service:** идораи master/encryption key (AWS KMS, GCP KMS, Vault transit).
- **At-rest / In-transit:** рамзгузорӣ дар нигоҳдорӣ / дар интиқол (TLS).
- **Leak / exposure:** фош шудани секрет (git commit, log, screenshot, error response).
- **OIDC federation:** CI ба cloud бо token-и кӯтоҳумри имзошуда ворид мешавад, на бо long-lived key.

## 5. Business rules (Қоидаҳо)

- **S1 — No secrets in repo.** Ягон секрет дар git (history ҳам), config-и commit-шуда, Dockerfile, ё image layer нест. `.env` дар `.gitignore`; `gitleaks` дар pre-commit + CI (fail = блок) → [ci-cd](./ci-cd.md).
- **S2 — Manager = source of truth.** Секрети staging/prod **танҳо** дар secret manager. App/CD онро дар runtime мегирад, на build-time.
- **S3 — Encryption ҳамеша.** Секрет at-rest (manager/KMS) ва in-transit (TLS) рамзгузорӣ. Ягон plaintext секрет дар диск (ба ҷуз `.env`-и dev-и локалӣ).
- **S4 — Least privilege + scope.** Ҳар секрет минималӣ-scope: per-env (staging≠prod), per-role (DB read vs migrate), per-service. Policy: кӣ кадом path-ро хонда метавонад.
- **S5 — Rotation ҳатмӣ.** Ҳар навъ давраи rotation дорад (§7); compromise = rotation-и фаврӣ + revocation-и кӯҳна.
- **S6 — Никогда дар log/response/URL.** Секрет дар log, error envelope, `meta` endpoint, query string нест → [errors](../06-api/errors.md), [data-protection](../08-security/data-protection.md). `SecretStr` mask.
- **S7 — Audit.** Хондан/навиштан/ротатсияи секрет сабт → [audit-policy](../08-security/audit-policy.md).
- **S8 — Break-glass.** Дастрасии фаврии эмердженсӣ бо тасдиқ + сабти пурра (dual-control тавсия).
- **S9 — Separation of duties.** Developer prod секретро дида наметавонад; танҳо app-и prod (service account) мехонад.

## 6. Data model — таснифи секрет (каталог)

| Секрет | Навъ | Blast radius | Rotation (Assumption) | Ҷой |
|---|---|---|---|---|
| `DJANGO_SECRET_KEY` | signing | Ҳама session/token дар instance | 90 рӯз / фавран агар leak | manager |
| DB parol (`DB_PASSWORD`) | credential | Ҳама tenant data | 90 рӯз / dynamic (Vault) беҳтар | manager/KMS |
| `JWT_SIGNING_KEY` (RS256 private) | private key | Ҳама auth token | 90 рӯз бо **key overlap** (kid) | manager/KMS |
| `S3_SECRET_ACCESS_KEY` | credential | Ҳама файл/ҳуҷҷат | 90 рӯз | manager |
| `SMS_API_KEY` | API token | Канали SMS/OTP | 180 рӯз / фавран агар leak | manager |
| `EMAIL_HOST_PASSWORD` | credential | Канали email | 180 рӯз | manager |
| `TELEGRAM_BOT_TOKEN` | API token | Канали alert | 180 рӯз / фавран агар leak | manager |
| `REDIS` parol | credential | Cache/broker/channels | 90 рӯз | manager |
| CI/CD deploy credential | token | Deploy ба cloud/registry | **OIDC short-lived** (беҳтарин) | OIDC/CI |

> Феҳристи env-и номӣ ва навъ (public/secret) → [configuration §6](./configuration.md#6-data-model--env-var-феҳрист-каталог). Ин ҷадвал **rotation ва blast radius**-ро илова мекунад.

### 6.1 JWT key overlap (муҳим)

RS256 бо `kid` (key id): ҳангоми rotation калиди нав илова мешавад, вале калиди кӯҳна то анқои ҳамаи token-и фаъол (TTL) verify мемонад. Ин rotation-ро бе logout-и оммавӣ таъмин мекунад → [authentication](../06-api/authentication.md).

## 7. Workflow — rotation

```
 rotation (планӣ ё аварийӣ)
   ├─ 1. сохтани версияи нав дар manager (кӯҳна ҳанӯз фаъол)
   ├─ 2. app версияи нав + кӯҳнаро ҳам қабул (overlap window)
   ├─ 3. deploy/reload — сервисҳо версияи навро мегиранд
   ├─ 4. тасдиқ (health, auth, файл кор мекунад)
   ├─ 5. revoke/disable версияи кӯҳна баъди overlap
   └─ 6. audit сабт (кӣ, кай, кадом секрет, сабаб)
```

| Навъ | Роҳи rotation | Overlap лозим? |
|---|---|---|
| DB parol | Dynamic (Vault lease) ё dual-user (иваз ба user-и нав) | Ҳа (connection-и фаъол) |
| JWT key | `kid` — калиди нав фаъол, кӯҳна verify-only то TTL | Ҳа (то refresh TTL) |
| `DJANGO_SECRET_KEY` | `SECRET_KEY_FALLBACKS` (Django) | Ҳа (session/token-и кӯҳна) |
| S3/API token | Калиди нав созед → deploy → калиди кӯҳна revoke | Ҳа (кӯтоҳ) |
| SMS/Telegram/email | Token-и нав аз provider → env → revoke кӯҳна | Кӯтоҳ |

- **Планӣ:** тавассути [ci-cd](./ci-cd.md) job ё secret manager auto-rotation.
- **Аварийӣ (compromise):** rotation-и фаврӣ + revoke-и дарҳол + [incident-response](../08-security/incident-response.md); агар JWT key → эҳтимол logout-и оммавӣ (bump `kid`, revoke кӯҳна).

## 8. Secret manager — интихоб (Assumption)

**Assumption (MVP):** HashiCorp **Vault** (self-host бо MinIO/on-prem stack) **ё** managed **cloud Secrets Manager** (AWS/GCP) — вобаста ба ҷои hosting. Интихоби ниҳоӣ → **Open Question** §19 ва ADR дар [14-decisions](../14-decisions/).

Meъёрҳо:
- Encryption at-rest (KMS/transit), TLS, versioning, audit log, fine-grained policy, dynamic secret (Vault бартарӣ), CI/CD integration (OIDC).

**MVP fallback (агар manager дер):** секрет дар orchestrator secret (Docker/K8s secret) бо encryption at-rest фаъол — вале ин камтар аз manager (бе rotation/audit-и бой), фақат муваққатӣ → Open Question.

## 9. Interface — app секретро чӣ гуна мегирад

Ду намуна:

1. **Env injection (соддатар, MVP):** CD секретро аз manager мегирад ва ҳамчун env var ба контейнер месупорад → app онро тавассути ҳамон interface-и [configuration](./configuration.md) мехонад. Секрет дар env-и процесс, на дар диск.
2. **Direct fetch (пешрафта):** app дар boot ба manager (Vault) бо service identity ворид → секретро мехонад/lease мегирад. Rotation-и dynamic беҳтар, вале мураккабтар.

MVP = №1 (env injection); №2 барои dynamic DB credential дар оянда.

## 10. Events

- `secret.rotated` (навъ, actor, сабаб, ts) → [audit-policy](../08-security/audit-policy.md).
- `secret.leak.detected` (аз gitleaks/scanner) → alert фаврӣ (Telegram) → [incident-response](../08-security/incident-response.md), [notification-matrix](../02-product/notification-matrix.md).
- `secret.access.denied` (policy violation).

## 11. Validation

- **CI:** `gitleaks` дар diff (pre-commit) + full-history scan давра ба давра; secret-like дар `NEXT_PUBLIC_*` = fail → [ci-cd](./ci-cd.md), [configuration](./configuration.md).
- **Boot:** required секрет набуд → fail-fast (не default-и заиф) → [configuration §11](./configuration.md#11-validation-санҷиши-boot-time--fail-fast).
- **Manager policy:** dry-run policy check (кӣ ба чӣ дастрас).

## 12. Edge cases

| Ҳолат | Рафтор |
|---|---|
| Секрет тасодуфан commit шуд | Дарҳол rotate/revoke (commit-ро пок кардан кофӣ НЕСТ — history мемонад ва эҳтимолан аллакай хонда шуд); [incident-response](../08-security/incident-response.md). |
| Manager outage дар boot | App fail-fast (readyz fail) → CD роутинг намекунад; caching-и кӯтоҳи секрет-и охирин (Open Question: TTL). |
| Rotation кӯҳнаро зуд revoke кард | Overlap window вайрон → downtime; барои ҳамин ҳамеша overlap (S7). |
| Секрет дар error stacktrace | Error handler секретро filter/mask мекунад → [errors](../06-api/errors.md). |
| Dev prod секретро мехоҳад | Рад — separation of duties (S9); dev танҳо `.env`-и худ. |
| Multiline PEM key | Base64 ё file mount аз manager, на inline env нороҳат. |

## 13. Failure scenarios

- **Long-lived CI key дуздида шуд:** барои ҳамин OIDC short-lived (§4, §6) — key нест, ки дузданд.
- **Master/KMS key фош:** ҳама секрет дар хатар → KMS key rotation + re-encrypt; blast radius = ҳама. Барои ҳамин KMS access ниҳоят маҳдуд + audit.
- **Backup-и секрет фош:** backup худаш encrypted (envelope) → [backup-restore](./backup-restore.md).
- **JWT private key leak:** token-и ҷаъл имконпазир → rotate `kid` + revoke кӯҳна + эҳтимол logout-и оммавӣ; monitoring-и anomaly → [threat-model](../08-security/threat-model.md).

## 14. Security

- **Encryption at-rest:** manager + KMS/envelope; диски prod encrypted (Assumption).
- **In-transit:** TLS ба manager, DB, Redis, S3 (prod guard дар [configuration](./configuration.md)).
- **Least privilege:** policy per path; app танҳо секрети худро; DB user scope-и минималӣ.
- **No plaintext at rest** (ба ҷуз `.env`-и dev-и локалӣ, ки берун аз repo ва зери масъулияти developer).
- **Break-glass** бо dual-control + audit (S8).
- **Threat mapping** → [threat-model](../08-security/threat-model.md) (secret exfiltration, supply-chain, insider).

## 15. Audit

Ҳар амали секрет (read/write/rotate/revoke/access-denied) ба audit сабт: `actor`, `action`, `secret_ref` (**на арзиш**), `env`, `reason`, `ts`, `source` → [audit-policy](../08-security/audit-policy.md). Rationale: пас аз compromise бояд донем кӣ ба чӣ дастрасӣ дошт ва кай.

## 16. Performance

- Секрет дар boot як бор хонда, дар хотира (не per-request fetch) → латентӣ кам.
- Dynamic lease renewal дар background (агар Vault), не дар hot path.
- Trade-off: caching-и секрет латентиро кам мекунад, вале rotation-ро суст (TTL-и кэш) — тавозун.

## 17. Testing

- **Leak scan drill:** секрети сохта (fake) commit кунед → gitleaks бояд блок кунад.
- **Rotation drill:** дар staging секретро rotate кунед, тасдиқ кунед overlap кор мекунад (auth/файл давоми rotation вайрон нашавад).
- **Boot without secret:** тест fail-fast.
- **No-secret-in-log test:** санҷиши log-и boot/error, ки секрет mask шуда.

## 18. Risks & Decisions

| Қарор | Rationale | Trade-off | Risk | Alternative |
|---|---|---|---|---|
| **Secret manager (Vault/SM)** (Assumption) | Encryption+audit+rotation+versioning марказонида | Мураккабӣ, вобастагии оператсионӣ | Manager outage → boot fail | Orchestrator secret танҳо (бе rotation/audit-и бой) |
| **Env injection (MVP)** vs direct fetch | Соддатар, ҳамон config interface | Секрет дар env-и процесс | Env exposure (proc, dump) | Direct Vault fetch (dynamic, мураккаб) |
| **RS256 + kid overlap** | Rotation бе logout, public verify | Управление key set | Misconfig kid | HS256 shared (rotation оммавӣ logout) |
| **OIDC short-lived барои CI** | Long-lived key нест дуздид | Setup-и OIDC | Trust misconfig | Long-lived key дар CI secret (хатари дуздӣ) |
| **90/180-рӯз rotation** (Assumption) | Тавозуни амният/оператсия | Кори rotation | Rotation фаромӯш → automate | Rotate танҳо ҳангоми compromise (заифтар) |
| **Dynamic DB credential (оянда)** | Кӯтоҳумр, blast kam | Vault-и мураккабтар | – | Static parol + rotation дастӣ |

## 19. Open questions

- Secret manager ниҳоӣ: Vault (self-host) vs cloud SM vs Doppler/Infisical? → ADR дар [14-decisions](../14-decisions/), [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)
- Hosting: on-prem (ТҶ) vs cloud — ба интихоби manager ва KMS таъсир мекунад.
- Rotation-и дақиқ per навъ (давра) ва auto vs manual?
- Dynamic DB credential (Vault lease) — MVP ё оянда?
- Secret caching TTL ҳангоми manager outage?
- Disk encryption at-rest дар муҳити hosting таъмин аст? (тасдиқ) → [ASSUMPTIONS](../ASSUMPTIONS.md)

## 20. Acceptance criteria

- [ ] Ягон секрет дар git (history ҳам), image layer, ё config-и commit-шуда нест; gitleaks дар pre-commit + CI фаъол.
- [ ] Секрети staging/prod танҳо дар secret manager; app онро дар runtime мегирад.
- [ ] Ҳар навъи секрет rotation policy дорад; JWT key бо `kid` overlap ротатсия мешавад бе logout-и оммавӣ.
- [ ] Compromise → rotation + revoke-и фаврӣ, ҳуҷҷатнок дар [incident-response](../08-security/incident-response.md).
- [ ] Секрет at-rest (KMS/envelope) ва in-transit (TLS) рамзгузорӣ.
- [ ] Секрет ҳеҷ гоҳ дар log, error response, `meta` endpoint, ё URL пайдо намешавад.
- [ ] `.env` танҳо dev; дар `.gitignore`; `.env.example` бе арзиши воқеӣ.
- [ ] Ҳар амали секрет ба audit_log бо `secret_ref` (на арзиш) меафтад.
- [ ] Rotation drill ва leak-scan drill дар staging ҳадди ақал як бор муваффақ.

---

> Марбут: [configuration](./configuration.md) · [ci-cd](./ci-cd.md) · [backup-restore](./backup-restore.md) · [data-protection](../08-security/data-protection.md) · [threat-model](../08-security/threat-model.md) · [incident-response](../08-security/incident-response.md) · [audit-policy](../08-security/audit-policy.md)
