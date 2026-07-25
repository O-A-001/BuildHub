"""Idempotent demo seed for the property inventory.

Usage:
    python manage.py seed_property_inventory --demo
    python manage.py seed_property_inventory --demo --company-slug demo \
        --buildings 3 --floors 6 --units-per-floor 4

Reuses the demo company created by ``seed_foundation --demo``. Safe to re-run:
existing projects/buildings/units (matched by code/number) are left untouched.
"""

from __future__ import annotations

from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction


class Command(BaseCommand):
    help = "Seed a demo project with buildings, floors and units for one company."

    def add_arguments(self, parser):
        parser.add_argument("--demo", action="store_true", help="Create demo inventory")
        parser.add_argument("--company-slug", default="demo")
        parser.add_argument("--buildings", type=int, default=2)
        parser.add_argument("--floors", type=int, default=5)
        parser.add_argument("--units-per-floor", type=int, default=4)

    @transaction.atomic
    def handle(self, *args, **options):
        if not options["demo"]:
            self.stdout.write("Pass --demo to create demo inventory. Nothing to do.")
            return

        from apps.companies.models import Company

        company = Company.objects.filter(slug=options["company_slug"]).first()
        if company is None:
            self.stderr.write(
                self.style.ERROR(
                    f"No company with slug '{options['company_slug']}'. "
                    "Run: python manage.py seed_foundation --demo"
                )
            )
            return

        self._seed(company, options)

    def _seed(self, company, options) -> None:
        from apps.projects.models import Project
        from apps.properties import services
        from apps.properties.models import Building, Floor, Unit

        project, _ = Project.objects.get_or_create(
            company=company,
            code="PRJ-DEMO",
            defaults={
                "name": "Demo Residence",
                "status": Project.Status.ACTIVE,
                "project_type": Project.Type.RESIDENTIAL,
                "city": "Dushanbe",
                "currency": "TJS",
                "default_price_per_m2": Decimal("6000.00"),
            },
        )

        # A repeatable status spread so the chessboard/stats look realistic.
        status_cycle = [
            Unit.Status.AVAILABLE,
            Unit.Status.AVAILABLE,
            Unit.Status.RESERVED,
            Unit.Status.SOLD,
        ]
        created_units = 0

        for b in range(1, options["buildings"] + 1):
            building, _ = Building.objects.get_or_create(
                company=company,
                project=project,
                code=f"B{b}",
                defaults={
                    "name": f"Building {b}",
                    "building_number": str(b),
                    "status": Building.Status.UNDER_CONSTRUCTION,
                    "floors_above_ground": options["floors"],
                },
            )
            for f in range(1, options["floors"] + 1):
                Floor.objects.get_or_create(
                    company=company,
                    building=building,
                    entrance=None,
                    number=f,
                    defaults={"floor_type": Floor.FloorType.RESIDENTIAL},
                )
                for u in range(1, options["units_per_floor"] + 1):
                    number = f"{f}{u:02d}"
                    if (
                        Unit.objects.for_company(company)
                        .filter(building=building, number=number)
                        .exists()
                    ):
                        continue
                    area = Decimal("45.00") + Decimal(u) * Decimal("7.5")
                    base_price = (area * project.default_price_per_m2).quantize(Decimal("0.01"))
                    status = status_cycle[(f + u) % len(status_cycle)]
                    Unit.objects.create(
                        company=company,
                        project=project,
                        building=building,
                        number=number,
                        floor_number=f,
                        position=u,
                        rooms=min(u, 4),
                        status=status,
                        total_area=area,
                        currency="TJS",
                        price_per_m2=project.default_price_per_m2,
                        base_price=base_price,
                        current_price=services.effective_price(base_price, Decimal("0")),
                    )
                    created_units += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Demo inventory ready for '{company.slug}': project {project.code}, "
                f"{options['buildings']} building(s), {created_units} new unit(s)."
            )
        )
