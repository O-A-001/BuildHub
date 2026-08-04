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

        # *** ЧАРО КОРБАРИ ДУЮМ ***
        # Модули сохтмон (Phase 5) ҷудоии вазифаро ТАЛАБ мекунад: муаллиф
        # ҳисоботи худро тасдиқ намекунад, ҳалкунандаи нуқс онро худаш тасдиқ
        # намекунад. Барои санҷиши ин занҷир (ҳам E2E, ҳам smoke) дар ширкати
        # демо корбари ДУЮМи фаъол бо иҷозати `construction.approve` лозим аст.
        # Бе он ин ҷараёнҳо танҳо дар мошини корӣ (бо seed-и дастӣ) кор
        # мекарданд ва дар CI-и тоза меафтоданд — маҳз ҳамин рӯй дод.
        from django.utils import timezone

        from apps.companies.models import Branch
        from apps.memberships.models import Membership
        from apps.permissions.services import assign_role, create_default_scope

        approver, approver_created = User.objects.get_or_create(
            email="approver@demo.buildhub.local",
            defaults={"first_name": "Demo", "last_name": "Approver", "is_active": True},
        )
        if approver_created:
            approver.set_password("DemoApprover!2026")
            approver.save(update_fields=["password"])
        if not Membership.all_objects.filter(company=company, user=approver).exists():
            head_branch = Branch.objects.filter(company=company, is_head_office=True).first()
            approver_membership = Membership.objects.create(
                company=company,
                user=approver,
                branch=head_branch,
                status=Membership.Status.ACTIVE,
                job_title="Approver",
                joined_at=timezone.now(),
            )
            assign_role(approver_membership, "owner", assigned_by=owner)
            create_default_scope(approver_membership, "company")
        self.stdout.write(self.style.SUCCESS(f"Demo approver ready: {approver.email} (role=owner)"))
