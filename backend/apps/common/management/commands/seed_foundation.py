"""Idempotent foundation seed: permissions, system role templates, optional demo.

Usage:
    python manage.py seed_foundation
    python manage.py seed_foundation --demo            # + demo company/owner
    python manage.py seed_foundation --demo --demo-password 'Str0ng!pass'
"""

from __future__ import annotations

from django.core.management.base import BaseCommand
from django.db import transaction


class Command(BaseCommand):
    help = "Seed permissions, system roles, and (optionally) a demo tenant."

    def add_arguments(self, parser):
        parser.add_argument("--demo", action="store_true", help="Create a demo company + owner")
        parser.add_argument("--demo-email", default="owner@demo.buildhub.local")
        parser.add_argument("--demo-password", default="DemoOwner!2026")
        parser.add_argument("--demo-slug", default="demo")

    @transaction.atomic
    def handle(self, *args, **options):
        from apps.permissions.services import seed_permissions, seed_system_roles

        n_perms = seed_permissions()
        n_roles = seed_system_roles()
        self.stdout.write(self.style.SUCCESS(f"Permissions ensured: {n_perms}"))
        self.stdout.write(self.style.SUCCESS(f"System roles ensured: {n_roles}"))

        if options["demo"]:
            self._seed_demo(options)

    def _seed_demo(self, options) -> None:
        from apps.accounts.models import User
        from apps.companies.models import Company
        from apps.companies.services import provision_company

        if Company.all_objects.filter(slug=options["demo_slug"]).exists():
            self.stdout.write(self.style.WARNING("Demo company already exists — skipping."))
            return

        owner, created = User.objects.get_or_create(
            email=options["demo_email"],
            defaults={"first_name": "Demo", "last_name": "Owner", "is_active": True},
        )
        if created:
            owner.set_password(options["demo_password"])
            owner.save(update_fields=["password"])

        company, membership, was_created = provision_company(
            name="Demo Construction LLC",
            owner_user=owner,
            slug=options["demo_slug"],
            legal_name="Demo Construction LLC",
        )
        self.stdout.write(
            self.style.SUCCESS(
                f"Demo company '{company.slug}' ready (created={was_created}); "
                f"owner={owner.email} / password={options['demo_password']}"
            )
        )
