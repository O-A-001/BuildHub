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

    def _ensure_demo_subscription(self, company) -> str:
        """Ширкати демо обунаи ФАЪОЛ мегирад, на trial-и 14-рӯза.

        *** МАСЪАЛАИ ВОҚЕӢ ***

        ``provision_company`` ба ҳар ширкати нав trial месозад — барои
        бақайдгирии ҲАҚИҚӢ ин дуруст аст. Вале ширкати ``demo`` тамоми
        маҳсулотро намоиш медиҳад ва тамоми маълумоти dev дар он аст: 66
        лоиҳа, 629 хона, 743 lead. Пас аз 14 рӯз trial бо гузашти ТАҚВИМ
        тамом мешуд ва ҳамон лаҳза ҳар модули планӣ хомӯш мегардид —
        ``has_feature`` обунаи ғайрифаъолро бешарт рад мекунад. Ин дар
        Phase 12 ошкор шуд: сиди интегратсия ба ширкати ягонаи маълумотдор
        калид сохта наметавонист.

        Ҳолатҳои давраи SaaS (trial, past_due, suspended, grace) аллакай аз
        ҷониби ширкатҳои ҶУДОГОНАи ``saas-demo-*`` намоиш дода мешаванд —
        маҳз барои ҳамин сохта шудаанд. Аз ин рӯ ``demo`` ҳеҷ чизро аз даст
        намедиҳад ва муштарии пардохткунандаро ифода мекунад.

        Агар каталоги план ҳанӯз seed нашуда бошад (``seed_plans`` фармони
        ҶУДОСТ), обуна бе план фаъол мешавад ва дарвозаи entitlement ба
        роҳи fail-open-и худ меафтад — ҳамон рафторе, ки то ин ислоҳ буд.
        """
        from apps.subscriptions.models import Plan, Subscription

        subscription = Subscription.objects.filter(company=company).first()
        if subscription is None:
            return self.style.WARNING(f"'{company.slug}': обуна нест — ҳамоҳанг нашуд.")
        if subscription.status == Subscription.Status.ACTIVE:
            return f"'{company.slug}': обуна аллакай фаъол ({subscription.plan_code})."

        plan = Plan.objects.filter(code="professional", is_active=True).first()
        fields = ["status", "ends_at", "updated_at"]
        subscription.status = Subscription.Status.ACTIVE
        # ``ends_at=None`` = бе мӯҳлат. Санаи мушаххас ҳамон доми тақвимро
        # бармегардонд, танҳо дуртар.
        subscription.ends_at = None
        if plan is not None:
            subscription.plan = plan
            subscription.plan_code = plan.code
            fields += ["plan", "plan_code"]
        subscription.save(update_fields=fields)
        return self.style.SUCCESS(
            f"'{company.slug}': обуна ба ACTIVE/{subscription.plan_code} ҳамоҳанг шуд."
        )

    def _seed_demo(self, options) -> None:
        from apps.accounts.models import User
        from apps.companies.models import Company
        from apps.companies.services import provision_company

        existing = Company.all_objects.filter(slug=options["demo_slug"]).first()
        if existing is not None:
            # Обуна ҳатто барои ширкати МАВҶУД аз нав ҳамоҳанг мешавад — ниг.
            # `_ensure_demo_subscription`. Бе ин, базаи dev-и кӯҳна ҳеҷ гоҳ
            # худ ба худ сиҳат намешуд.
            self.stdout.write(self._ensure_demo_subscription(existing))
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
        self.stdout.write(self._ensure_demo_subscription(company))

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
