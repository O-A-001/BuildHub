# Phase 1 + 2 — Backup ва санҷиши барқарорсозӣ

Restart-и сервис санҷиши backup НЕСТ. Ин ҷо backup воқеан гирифта ва воқеан
барқарор карда мешавад.

## Скриптҳо

| Файл | Вазифа |
|------|--------|
| `infrastructure/scripts/backup.ps1` | `pg_dump` + SHA256 + шумориши сатрҳо + manifest-и MinIO |
| `infrastructure/scripts/restore-test.ps1` | Барқарорсозӣ дар PostgreSQL-и ЗУДГУЗАР + муқоиса бо manifest |

## Ду мушкили техникӣ, ки ҳал шуданд

1. **Dump-и binary тавассути pipe-и PowerShell вайрон мешавад.**
   `Set-Content -Encoding Byte` бо натиҷаи native command кор намекунад.
   Ҳал: dump дар дохили контейнер сохта, бо `docker compose cp` гирифта
   мешавад — ин комилан binary-safe аст.

2. **PowerShell 5.1 файли UTF-8-и бе BOM-ро бо матни кириллӣ нодуруст мехонад**
   ва script-ро parse карда наметавонад (`Missing closing '}'`).
   Ҳал: ҳамаи `.ps1` бо **UTF-8 BOM** нигоҳ дошта мешаванд.

## Натиҷаи воқеӣ

### Backup

```
PASS  postgres дастрас аст
PASS  dump сохта шуд: buildhub-post-migration-*.dump (270.1 KB)
PASS  checksum SHA256: 0BAC35339FF0BBF5...
PASS  маълумот: {"companies":1,"users":1,"projects":4,"buildings":5,
                 "units":51,"status_history":6,"audit_events":37}
PASS  manifest: buildhub-post-migration-*.manifest.json
BACKUP: PASS
```

### Restore drill

```
PASS  dump: buildhub-post-migration-*.dump (270.1 KB)
PASS  manifest хонда шуд
PASS  checksum тасдиқ шуд
PASS  PostgreSQL-и зудгузар омода аст
PASS  барқарорсозӣ анҷом ёфт (0.5 сония)
PASS  ҳамаи шумораҳо бо manifest баробаранд
PASS  сохтор: 47 ҷадвал
PASS  constraint-ҳои Phase 2: 12
RESTORE DRILL: PASS
  volume-и dev  : ламс НАШУД
```

Муҳим: пеш аз татбиқи migration-ҳои нав ҳамин санҷиш «constraint-ҳои Phase 2: 1»
нишон дод — яъне он воқеан схемаро месанҷад, на танҳо мавҷудияти файлро.

## Бехатарӣ

- Контейнери санҷишӣ `tmpfs` истифода мебарад ва баъд нест карда мешавад;
- volume-и dev/prod ҳеҷ гоҳ ламс намешавад;
- `docker compose down -v` дар тамоми ҷаласа **истифода нашуд**;
- `backups/*` дар `.gitignore` аст — ягон dump commit намешавад.

## Тавсия

`backup.ps1`-ро ба ҷадвали рӯзона гузоред ва `restore-test.ps1`-ро ҳадди ақал
ҳафтае як бор давонед — **backup-и санҷиданашуда backup нест**.
