"""Оғози КАНОНИИ BuildHub — маълумоти асосии система, БЕ ҳеҷ демо.

    python manage.py bootstrap_buildhub
    python manage.py bootstrap_buildhub --check      # танҳо гузориш, ҳеҷ навишт
    python manage.py bootstrap_buildhub --force-plans

*** МАСЪАЛАИ ВОҚЕӢ, КИ ИН ФАРМОН МЕБАНДАД ***

Дар стеки production-монанди воқеӣ (20.08.2026) чен карда шуд: пас аз
``migrate``-и оддӣ пойгоҳ комилан холӣ мемонад —

    permissions: 0   ·   roles: 0   ·   plans: 0   ·   companies: 0

ва ``POST /api/v1/signup/`` ҷавоби ``422 signup_plan_invalid`` медиҳад. Яъне
БЕ ягон қадами дастӣ **ҳеҷ ширкат сабти ном шуда наметавонад**, ва ҳатто агар
мешуд, ҳеҷ корбар ҳеҷ иҷозат намедошт.

Ду фармони лозимӣ (``seed_foundation`` ва ``seed_plans``) вуҷуд доштанд, вале
дар ҳеҷ ҷои роҳи насб номбар нашуда буданд — ва дар истеҳсол
``SEED_ON_START`` = ``0``, яъне entrypoint низ ҳеҷ чизро худаш намесохт.

*** ЧАРО ФАРМОНИ НАВ, НА ТАНҲО ҲУҶҶАТ ***

Насби нав набояд аз он вобаста бошад, ки оператор ду номи фармонро аз ҷое
дар ёд дошта бошад. Як нуқтаи вуруд лозим аст, ки ҳамеша ҳамон чизро иҷро
кунад ва такрори он бехатар бошад.

*** ЧАРО ``seed_plans``-РО КӮР-КӮРОНА ДАЪВАТ НАМЕКУНАД ***

``seed_plans`` қасдан аз ``seed_foundation`` ҷудост ва сабабаш дар docstring-и
худи он навишта шудааст: каталоги план маълумоти ТИҶОРАТӢ аст — нарх, тахфифи
солона, кадом модул ба кадом план. Он бо ритми маркетинг тағйир меёбад ва дар
истеҳсол метавонад аз репозиторий фарқ кунад. ``update_or_create`` ҳар қимати
дастиро ба қимати репозиторий БАРМЕГАРДОНАД.

Барои ҳамин ин ҷо қоидаи «танҳо ҳангоми холӣ будан» татбиқ мешавад:

  * каталог ХОЛӢ аст  → ``seed_plans`` иҷро мешавад (насби аввал);
  * каталог ПУР аст   → ДАСТ НАМЕХӮРАД ва сабаб гузориш дода мешавад.

``--force-plans`` барои ҳолати ошкори «каталогро ба ҳолати репозиторий баргардон»
мемонад — қарори бошуурона, на пешфарзи хомӯш.

*** BOOTSTRAP != DEMO SEED ***

Ин фармон ҲЕҶ ГОҲ маълумоти намоишӣ намесозад: ҳеҷ ширкат, ҳеҷ корбар, ҳеҷ
лоиҳа. Барои он ``seed_foundation --demo`` ва оилаи ``seed_*`` ҳастанд.

*** ИДЕМПОТЕНТӢ ***

  * иҷозатҳо — ``update_or_create`` аз рӯи код;
  * нақшҳои системавӣ — МУТОБИҚСОЗӢ: иҷозати аз шаблон хориҷшуда низ бароварда
    мешавад, на танҳо илова. Маҳз ин drift-и воқеиро мебандад, ки дар пойгоҳи
    зинда чен шуд (``hr_manager``: 41 дар код, 94 дар пойгоҳ);
  * планҳо — танҳо ҳангоми холӣ будан.

Иҷрои дуюм ҳеҷ сатри нав намесозад ва ҳеҷ дубликат намедиҳад.
"""

from __future__ import annotations

from typing import Any

from django.core.management.base import BaseCommand
from django.db import transaction


class Command(BaseCommand):
    help = "Маълумоти асосии системаро омода мекунад (иҷозат, нақш, каталоги план). Бе демо."

    def add_arguments(self, parser: Any) -> None:
        parser.add_argument(
            "--check",
            action="store_true",
            help="Танҳо ҳолатро гузориш медиҳад ва ҳеҷ чиз наменависад.",
        )
        parser.add_argument(
            "--force-plans",
            action="store_true",
            help=(
                "Каталоги планро ҳатто ҳангоми пур будан ба ҳолати репозиторий "
                "бармегардонад. Қимати дастии нархро бознависӣ мекунад."
            ),
        )

    def handle(self, *args: Any, **options: Any) -> None:
        from apps.subscriptions.models import Plan

        check_only = bool(options["check"])
        force_plans = bool(options["force_plans"])

        before = self._snapshot()
        self.stdout.write("Ҳолати ҷорӣ: " + self._format(before))

        if check_only:
            missing = [name for name, count in before.items() if count == 0]
            if missing:
                self.stdout.write(
                    self.style.WARNING(
                        "Холӣ: " + ", ".join(missing) + " — `bootstrap_buildhub` лозим аст."
                    )
                )
            else:
                self.stdout.write(self.style.SUCCESS("Маълумоти асосӣ ҷой дорад."))
            return

        # --- иҷозатҳо ва нақшҳо -------------------------------------------------
        # Дар як транзаксия: реестри нимкора аз реестри набуда бадтар аст, зеро
        # ҳар санҷиши иҷозат хомӯшона рад мекунад ва сабаб намоён намешавад.
        with transaction.atomic():
            from apps.permissions.services import seed_permissions, seed_system_roles

            n_perms = seed_permissions()
            n_roles = seed_system_roles()
        self.stdout.write(self.style.SUCCESS(f"Иҷозатҳо: {n_perms}  ·  нақшҳои системавӣ: {n_roles}"))

        # --- каталоги план ------------------------------------------------------
        catalogue_empty = not Plan.objects.exists()
        if catalogue_empty or force_plans:
            reason = "каталог холӣ буд" if catalogue_empty else "--force-plans"
            self.stdout.write(f"Каталоги план навсозӣ мешавад ({reason})…")
            from django.core.management import call_command

            call_command("seed_plans", stdout=self.stdout, stderr=self.stderr)
        else:
            self.stdout.write(
                "Каталоги план даст нахӯрд — он аллакай пур аст. Нархи дастӣ ҳифз "
                "мешавад; барои бозгардонидан ба ҳолати репозиторий `--force-plans`."
            )

        after = self._snapshot()
        self.stdout.write("Ҳолати нав:   " + self._format(after))

        # Дарвозаи ниҳоӣ: агар ягон рукни асосӣ ҳанӯз холӣ бошад, ин нокомист ва
        # набояд ҳамчун муваффақият гузашт — вагарна деплой «сабз» менамояд ва
        # аввалин сабти ном бо `422` меафтад.
        empty = [name for name, count in after.items() if count == 0]
        if empty:
            self.stderr.write(
                self.style.ERROR("Пас аз bootstrap ҳанӯз холӣ: " + ", ".join(empty))
            )
            raise SystemExit(1)
        self.stdout.write(self.style.SUCCESS("BuildHub барои аввалин сабти ном омода аст."))

    # --- ёридиҳандаҳо -----------------------------------------------------------
    def _snapshot(self) -> dict[str, int]:
        from apps.permissions.models import Permission, Role
        from apps.subscriptions.models import Plan

        return {
            "иҷозат": Permission.objects.count(),
            "нақш": Role.objects.filter(company__isnull=True).count(),
            "план": Plan.objects.count(),
        }

    def _format(self, snap: dict[str, int]) -> str:
        return "  ".join(f"{name}={count}" for name, count in snap.items())
