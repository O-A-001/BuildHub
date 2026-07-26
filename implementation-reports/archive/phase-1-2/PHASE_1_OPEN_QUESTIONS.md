# PHASE 1 — OPEN QUESTIONS (implementation-level)

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

> Ин рӯйхати саволҳои кушоди **сатҳи implementation**-и Phase 1 аст. Саволҳои архитектурӣ → [../OPEN_QUESTIONS.md](../../../archi/OPEN_QUESTIONS.md).

| ID | Савол | Таъсир | Тасмими муваққатӣ дар Phase 1 | Кӣ ҳал мекунад |
|---|---|---|---|---|
| Q-001 | Tenant provisioning: super-admin ё self-service? | super-admin app | `provision_company` service + `seed_foundation --demo`; self-service Deferred | Product |
| Q-003 | Кадом SMS gateway (TJ)? | OTP delivery | `SmsAdapter` interface + `ConsoleSmsAdapter`; провайдер Deferred | Tech + Business |
| Q-004 | Тафсили OTP (дарозӣ/TTL/attempts) | OTP UX/security | 6 рақам, 300s, 5 кӯшиш, 60s cooldown (config) | Security + Product |
| Q-007 | Стеки PDF (Receipt/Contract) | Phase 5 | Phase 1-ро faro намегирад | Tech |
| Q-010 | Retention/PII мутобиқи қонуни TJ | audit/PII retention | Masking + append-only ҳаст; retention policy иҷро нашуд | Legal + Security |
| Q-011 | Модели нарх ва таърихи нарх | Phase 2 (properties) | `VersionedModel` тайёр; модели нарх дар Phase 2 | Product |
| Q-012 | Ҳадди тасдиқи тахфиф | Phase 4 (approvals) | Phase 1-ро faro намегирад | Product |
| Q-013 | Custom roles ё танҳо system? | RBAC UI | Ҳарду дастгирӣ мешаванд (`Role.is_custom`); API-и custom role оддӣ ҳаст | Product + Architect |
| Q-017 | Virus scan-и файл | Security | `FileObject.status=quarantined` тайёр; сканкунӣ Deferred | Security |
| Q-IMPL-01 | PK strategy: UUID (интихобшуда) — оё bigint барои баъзе jadval-ҳои калон беҳтар? | performance | UUID PK ҳамаҷо (public-safe); бознигарӣ агар ҳаҷм калон шавад | Architect |
| Q-IMPL-02 | mypy strictness: кай blocking шавад? | CI | Phase 1 advisory; Phase 2 stub cleanup + `type: ignore`-и мақсаднок | Tech |
| Q-IMPL-03 | Frontend: кай ба npm workspaces + 4 app-и пурра гузарем? | frontend scope | dashboard коркунанда; 3 shell минималӣ; пурра дар Phase 2+ | Frontend |
| Q-IMPL-04 | Refresh token дар localStorage vs httpOnly cookie? | XSS surface | Phase 1: localStorage (SPA); cookie-based бознигарӣ агар лозим | Security + Frontend |

Ҳангоми ҳал: ба [../DECISIONS.md](../../../archi/DECISIONS.md)/ADR кӯчонда, ин ҷо `answered` гузошта мешавад.
