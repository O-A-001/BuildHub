# BuildHub — шарҳи умумии маҳсулот

## Чист

**BuildHub** — SaaS-и multi-tenant барои ширкатҳои сохтмонӣ ва девелоперон.
Як система тамоми занҷирро мебандад: аз ҷалби мизоҷ то супоридани калид ва аз
дархости мавод то ҳисоби анбор.

Як насби система ба **бисёр ширкат** хизмат мекунад. Ҳар ширкат
(`Company` = tenant) маълумоти худро мебинад ва танҳо онро; ҷудоӣ дар сатҳи
ҳар дархост, ҳар запрос ва ҳар файл риоя мешавад.

## Модулҳо

| Модул | Мазмуни асосӣ |
|---|---|
| **Foundation** | ширкатҳо, корбарон, узвият, филиалҳо, даъватнома, JWT+OTP, иҷозатҳо, аудит, файлҳо (MinIO), обуна |
| **Property Inventory** | Лоиҳа → Бино → Блок → Даромадгоҳ → Ошёна → Воҳид; нархгузорӣ, ҳолат, филтрҳо |
| **Sales CRM** | тамос, lead, opportunity, мувофиқати воҳид, фаъолият, намоиш, банди воҳид |
| **Public Website** | сайти оммавии ҳар ширкат (`/c/<slug>`), каталоги хонаҳо, CMS, SEO, дархости тамос |
| **Construction** | WBS, ҷадвал, марҳилаҳо, вазифаҳо, ҳисоботи рӯзона, пешрафт, санҷиши сифат, нуқсонҳо, ҳуҷҷатҳо |
| **Procurement** | таъминкунандагон, шартномаҳо, дархости харид, RFQ, нархнома, муқоиса, фармоиши харид, расонидан |
| **Warehouse** | феҳристи мавод, воҳидҳо, анборҳо, ledger-и захира, қабул, додан, истеъмол, интиқол, барӯйхатгирӣ |
| **Equipment** | реестри техника, таъинот, ҳисобкунак, хизматрасонӣ, бекористӣ |

## Ҳолати ҳозира

Ҳамаи шаш фазаи нақшавӣ (Foundation → Procurement/Warehouse) сохта шудаанд ва
дар муҳити маҳаллӣ кор мекунанд. Тафсилот ва маҳдудиятҳо:
[PROJECT_HISTORY_TJ.md](./PROJECT_HISTORY_TJ.md).

Рақамҳои лоиҳа:

| Ченак | Қимат |
|---|---|
| Django app | 20 |
| Модел | ~175 |
| Migration | 55 |
| Файли тести backend | 133 (+ 3 performance дар `tests/manual`) |
| Next.js app | 4 (dashboard, public-site, customer-portal, super-admin) |
| Пакети муштарак | 6 (types, api-client, i18n, auth, permissions, ui) |
| E2E | 4 тести core + 287 тести регрессия дар `e2e/manual` |
| Забонҳо | тоҷикӣ, русӣ, англисӣ |

## URL-ҳои маҳаллӣ

Ҳама чиз аз паси nginx кор мекунад — **нуқтаи асосии вуруд порти 8081** аст.
Портҳо дар `.env` (`BUILDHUB_*_PORT`) танзим мешаванд.

| Хизматрасонӣ | Суроға |
|---|---|
| **Dashboard** (барномаи асосӣ) | http://localhost:8081 |
| **Сайти оммавӣ** | http://localhost:8081/c/&lt;slug-и-ширкат&gt; |
| **API** | http://localhost:8081/api/v1/ |
| **Ҳуҷҷатҳои API (Swagger)** | http://localhost:8081/api/docs/ |
| **ReDoc** | http://localhost:8081/api/redoc/ |
| **Django admin** | http://localhost:8081/admin/ |
| **Тандурустӣ** | http://localhost:8081/api/v1/health/ready/ |
| Backend бевосита | http://localhost:8001 |
| Dashboard бевосита (Docker) | http://localhost:3001 |
| Dashboard дар реҷаи dev (`npm run dev`) | http://localhost:3000 |
| MinIO API / консол | http://localhost:9002 · http://localhost:9003 |
| Mailpit (почтаи санҷишӣ) | http://localhost:8026 |
| PostgreSQL / Redis (бо overlay-и `tools`) | 127.0.0.1:5433 · 127.0.0.1:6380 |

## Корбари намоишӣ

Пас аз `seed-local.ps1`:

* `owner@demo.buildhub.local` — соҳиби ширкати намоишӣ
* `approver@demo.buildhub.local` — тасдиқкунандаи дуюм (барои ҷудоии вазифа)

Паролҳо дар худи скрипти seed ҳастанд; онҳо танҳо барои муҳити маҳаллианд.
