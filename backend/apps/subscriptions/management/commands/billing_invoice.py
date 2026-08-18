"""Кори ОПЕРАТОРИ платформа бо ҳисобномаҳо (Phase 17.2).

    python manage.py billing_invoice --drafts
    python manage.py billing_invoice --issue BINV-2026-000001
    python manage.py billing_invoice --void  BINV-2026-000001 --reason "ҳуҷҷат хато буд"

*** ЧАРО ИН ДУ АМАЛ ДАР API-и TENANT НЕСТАНД ***

``BillingInvoiceViewSet`` қасдан танҳо-хониш аст: ҳисобнома ҳуҷҷати МОСТ.
``void``-и ба муштарӣ дастрас ба ӯ имкони пок кардани қарзи ХУДРО медод —
ҳамон сӯрохи, ки эъломияи пардохти худтасдиқшаванда медод. ``issue`` бошад аз
нигоҳи муштарӣ маъно надорад: ӯ ҳуҷҷати моро ба худаш намебарорад.

Сарҳади дурусти ҳарду панели платформа (``apps/platform_admin``) аст, ки таҳти
соҳибии ин фаза НЕСТ. То он вақт ин фармон роҳи кории оператор аст.

*** ЧАРО ИН УМУМАН МУҲИМ АСТ ***

То ин фаза ``void_invoice`` ЯГОН даъваткунанда надошт — на API, на task, на
фармон. Яъне ҳисобномаи хато бароварда шуда ҳеҷ роҳи бастан надошт: он кушода
мемонд, ``process_past_due`` онро ба ``past_due`` мебурд ва дар охир ширкати
беайбро хомӯш мекард. Функсияи бе даъваткунанда дар ин ҳолат на «захира барои
оянда», балки камбудии амалиётӣ буд.
"""

from __future__ import annotations

from django.core.management.base import BaseCommand, CommandError

from apps.common import exceptions as err
from apps.subscriptions import services_billing
from apps.subscriptions.models_billing import BillingInvoice, InvoiceStatus


class Command(BaseCommand):
    help = "Баровардан/бекор кардани ҳисобномаи платформа (кори оператор)."

    def add_arguments(self, parser) -> None:
        group = parser.add_mutually_exclusive_group(required=True)
        group.add_argument("--drafts", action="store_true", help="Рӯйхати ҳисобномаҳои лоиҳа.")
        group.add_argument("--issue", metavar="NUMBER", help="``draft`` → ``open``.")
        group.add_argument("--void", metavar="NUMBER", help="Ҳуҷҷатро бекор мекунад.")
        parser.add_argument("--reason", default="", help="Сабаб (барои --void ҲАТМӢ).")

    def handle(self, *args, **options) -> None:
        if options["drafts"]:
            self._list_drafts()
            return

        reason = str(options["reason"] or "").strip()
        if options["issue"]:
            self._issue(self._find(options["issue"]))
            return
        self._void(self._find(options["void"]), reason)

    # -------------------------------------------------------------------------
    def _find(self, number: str) -> BillingInvoice:
        invoice = BillingInvoice.objects.filter(number=number.strip()).first()
        if invoice is None:
            raise CommandError(f"Ҳисобнома ёфт нашуд: {number}")
        return invoice

    def _issue(self, invoice: BillingInvoice) -> None:
        try:
            result = services_billing.issue_invoice(invoice)
        except err.AppError as exc:
            raise CommandError(f"{exc.code}: {exc.message}") from exc
        self.stdout.write(self.style.SUCCESS(f"Бароварда шуд: {result.number} ({result.status})"))

    def _void(self, invoice: BillingInvoice, reason: str) -> None:
        if not reason:
            raise CommandError("--reason барои --void ҲАТМИСТ.")
        try:
            result = services_billing.void_invoice(invoice, reason=reason)
        except err.AppError as exc:
            raise CommandError(f"{exc.code}: {exc.message}") from exc
        self.stdout.write(self.style.WARNING(f"Бекор шуд: {result.number}"))

    def _list_drafts(self) -> None:
        rows = (
            BillingInvoice.objects.filter(status=InvoiceStatus.DRAFT)
            .select_related("company")
            .order_by("created_at")
        )
        if not rows:
            self.stdout.write("Ҳисобномаи лоиҳа нест.")
            return
        for invoice in rows:
            self.stdout.write(
                f"{invoice.number}\t{invoice.total} {invoice.currency}\t{invoice.company.name}"
            )
