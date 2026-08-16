"""Кори ОПЕРАТОРИ платформа бо пардохтҳо (Phase 17.2).

    python manage.py billing_payment --pending
    python manage.py billing_payment --confirm claim:BINV-2026-000001:1234
    python manage.py billing_payment --reject  claim:… --reason "боҷ наомад"
    python manage.py billing_payment --refund  pi_3Ab… --provider stripe --reason "…"

*** ЧАРО ФАРМОН, ВА НА ENDPOINT ***

Тасдиқи пардохт қарори ПЛАТФОРМА аст, на муштарӣ. Гузоштани он ба API-и tenant
(``billing.manage``) маънои онро дошт, ки муҳосиби ХУДИ муштарӣ ҳисобномаи
худро «пардохтшуда» эълон карда метавонад — хидмати ройгон бо ду зеркунӣ.
Сарҳади дурусти он панели платформа (``apps/platform_admin``) аст, ки таҳти
соҳибии ин фаза НЕСТ.

То он вақт ин фармон роҳи КОРИИ оператор аст ва он сӯрохи амалиро мебандад:
бе он боҷи бонкии омада умуман ҷои сабт надошт ва ҳар ҳисобномаи воқеан
пардохтшуда то абад «кушода» мемонд — то ``process_past_due`` муштарии
пардохткардаро хомӯш мекард.

Ҳамаи мантиқ дар ``services_billing`` аст ва ин файл ҳеҷ қоидаро такрор
намекунад: фармон танҳо сатрро меёбад ва сервисро даъват мекунад. Вагарна
рӯзе ду ҳақиқати гуногун дар бораи «пардохт кай тасдиқ мешавад» пайдо мешуд.
"""

from __future__ import annotations

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.common import exceptions as err
from apps.subscriptions import services_billing
from apps.subscriptions.models_billing import BillingPayment, PaymentStatus


class Command(BaseCommand):
    help = "Тасдиқ/рад/баргардонидани пардохти платформа (кори оператор)."

    def add_arguments(self, parser) -> None:
        group = parser.add_mutually_exclusive_group(required=True)
        group.add_argument(
            "--pending",
            action="store_true",
            help="Рӯйхати эъломияҳои интизори тасдиқ.",
        )
        group.add_argument("--confirm", metavar="EXTERNAL_ID", help="Пардохтро тасдиқ мекунад.")
        group.add_argument("--reject", metavar="EXTERNAL_ID", help="Эъломияро рад мекунад.")
        group.add_argument("--refund", metavar="EXTERNAL_ID", help="Пулро бармегардонад.")
        parser.add_argument(
            "--provider",
            default=BillingPayment.Provider.MANUAL,
            help="Коди provider (``external_id`` танҳо ҲАМРОҲИ ӯ ягона аст).",
        )
        parser.add_argument("--reason", default="", help="Сабаб (барои --reject/--refund ҲАТМӢ).")

    def handle(self, *args, **options) -> None:
        if options["pending"]:
            self._list_pending()
            return

        provider = str(options["provider"] or "").strip()
        reason = str(options["reason"] or "").strip()
        for flag, action in (
            ("confirm", self._confirm),
            ("reject", self._reject),
            ("refund", self._refund),
        ):
            external_id = options.get(flag)
            if external_id:
                payment = self._find(provider, external_id)
                # Транзаксия ин ҷо, на дар сервис: сервисҳо ҳар кадом атомианд,
                # вале фармон бояд ҳамчун ЯК амал дида шавад.
                with transaction.atomic():
                    action(payment, reason)
                return

    # -------------------------------------------------------------------------
    def _find(self, provider: str, external_id: str) -> BillingPayment:
        payment = BillingPayment.objects.filter(provider=provider, external_id=external_id).first()
        if payment is None:
            raise CommandError(f"Пардохт ёфт нашуд: provider={provider} external_id={external_id}")
        return payment

    def _confirm(self, payment: BillingPayment, reason: str) -> None:
        try:
            result = services_billing.confirm_payment(payment)
        except err.AppError as exc:
            raise CommandError(f"{exc.code}: {exc.message}") from exc
        self.stdout.write(
            self.style.SUCCESS(
                f"Тасдиқ шуд: {result.external_id} {result.amount} {result.currency}"
            )
        )

    def _reject(self, payment: BillingPayment, reason: str) -> None:
        if not reason:
            raise CommandError("--reason барои --reject ҲАТМИСТ.")
        try:
            result = services_billing.reject_payment(payment, reason=reason)
        except err.AppError as exc:
            raise CommandError(f"{exc.code}: {exc.message}") from exc
        self.stdout.write(self.style.WARNING(f"Рад шуд: {result.external_id}"))

    def _refund(self, payment: BillingPayment, reason: str) -> None:
        if not reason:
            raise CommandError("--reason барои --refund ҲАТМИСТ.")
        try:
            result = services_billing.refund_payment(payment, reason=reason)
        except err.AppError as exc:
            raise CommandError(f"{exc.code}: {exc.message}") from exc
        self.stdout.write(
            self.style.WARNING(
                f"Баргардонида шуд: {result.external_id} {result.amount} {result.currency}"
            )
        )

    def _list_pending(self) -> None:
        rows = (
            BillingPayment.objects.filter(status=PaymentStatus.PENDING)
            .select_related("invoice", "company")
            .order_by("created_at")
        )
        if not rows:
            self.stdout.write("Эъломияи интизори тасдиқ нест.")
            return
        for payment in rows:
            invoice_number = payment.invoice.number if payment.invoice_id else "—"
            self.stdout.write(
                f"{payment.provider}\t{payment.external_id}\t{payment.amount} "
                f"{payment.currency}\t{invoice_number}\t{payment.company.name}"
            )
