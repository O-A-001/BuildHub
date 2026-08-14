"""Backfill-и дастии индекси ҳуҷҷат (Phase 13).

Ҳамон вазифаи ``apps.documents.tasks.rebuild_document_index``, вале аз shell:
пас аз deploy-и аввалин ва пас аз ҳар илова ба ``DOCUMENT_KINDS`` индекс бояд
як бор пур карда шавад, ва интизори кори шабона дар лаҳзаи deploy маънӣ надорад.

Мисолҳо::

    python manage.py rebuild_document_index
    python manage.py rebuild_document_index --company <uuid>
    python manage.py rebuild_document_index --kind unit_document --kind crm_attachment
"""

from __future__ import annotations

from typing import Any

from django.core.management.base import BaseCommand, CommandError

from apps.documents.registry import DOCUMENT_KINDS
from apps.documents.services_index import reindex_kind


class Command(BaseCommand):
    help = "Индекси ҷустуҷӯи маркази ҳуҷҷатро аз нав месозад."

    def add_arguments(self, parser: Any) -> None:
        parser.add_argument("--company", dest="company", default=None, help="UUID-и ширкат")
        parser.add_argument(
            "--kind",
            dest="kinds",
            action="append",
            default=None,
            help="Танҳо ин навъ(ҳо); бе он — ҳамаи навъҳои реестр.",
        )

    def handle(self, *args: Any, **options: Any) -> None:
        from apps.companies.models import Company

        kinds = options.get("kinds") or list(DOCUMENT_KINDS)
        unknown = sorted(set(kinds) - set(DOCUMENT_KINDS))
        if unknown:
            # Хатои имло дар ``--kind`` бе ин санҷиш ба «0 сатр индекс шуд»-и
            # хомӯш табдил меёфт ва касе онро пай намебурд.
            raise CommandError(f"Навъи ношинос: {', '.join(unknown)}")

        companies = Company.objects.all()
        if options.get("company"):
            companies = companies.filter(pk=options["company"])
            if not companies.exists():
                raise CommandError(f"Ширкат ёфт нашуд: {options['company']}")

        total = 0
        for company in companies.iterator():
            for code in kinds:
                count = reindex_kind(company, code)
                total += count
                if count:
                    self.stdout.write(f"  {company.slug or company.pk} · {code}: {count}")
        self.stdout.write(self.style.SUCCESS(f"Ҳамагӣ индекс шуд: {total}"))
