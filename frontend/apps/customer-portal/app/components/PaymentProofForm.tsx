"use client";

// Формаи «Далели пардохтро бор кунед» — ЯГОНА амали НАВИШТАНи харидор.
//
// *** СЕ ҚАДАМ, ЯК ТУГМА ***
//   1. `presign-upload` — иҷозати боркунӣ ва URL-и имзошуда;
//   2. `PUT` мустақим ба анбор (бе `Authorization` — имзо дар худи URL аст);
//   3. `complete-upload` — файл `ready` мешавад;
// ва танҳо баъд `POST /portal/payment-proofs/` бо `id`-и ҳамон файл.
// Ҳамин тартиб дар `apps/dashboard` низ истифода мешавад
// (`features/unit-public/UnitPublicEditor.tsx`) — қадами нав ин ҷо сохта
// нашудааст.
//
// *** ЧАРО ФАЙЛ ХУСУСӢ БОР МЕШАВАД ***
// Расиди бонкӣ маълумоти молиявии харидор аст. `isPrivate: true` маънои онро
// дорад, ки он ТАНҲО бо URL-и имзошуда хонда мешавад — ҳеҷ линки доимии
// оммавӣ пайдо намешавад.
//
// *** ҲОЛАТИ БАРРАСӢ ДАР ФОРМА НЕСТ ***
// `status`/`review_note`-ро танҳо корманд мегузорад (backend онҳоро дар
// serializer-и вуруд надорад). Форма фақат се майдон дорад: файл, маблағ ва
// сана.

import React, { useState } from "react";
import { useCustomerAuth } from "../auth";
import { portalErrorKey } from "../errors";
import { useLocale } from "../locale";

export function PaymentProofForm({
  onSubmitted,
}: {
  /** Пас аз муваффақият — рӯйхати далелҳо аз нав хонда мешавад. */
  onSubmitted: () => void;
}): React.ReactElement {
  const { locale, t } = useLocale();
  const { client, files } = useCustomerAuth();

  const [file, setFile] = useState<File | null>(null);
  const [amount, setAmount] = useState("");
  const [paidAt, setPaidAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setErrorKey(null);
    setDone(false);

    if (file === null || amount.trim() === "" || paidAt.trim() === "") {
      setErrorKey("customerPortal.proofs.error.required");
      return;
    }

    setBusy(true);
    try {
      let uploadedId: string;
      try {
        const uploaded = await files.uploadFile(file, {
          category: "payment-proof",
          isPrivate: true,
        });
        uploadedId = uploaded.id;
      } catch (error) {
        // Хатои АНБОР аз хатои домен фарқ мекунад: харидор бояд бидонад, ки
        // худи файл нарасид, на маблағ нодуруст аст.
        setErrorKey(portalErrorKey(locale, error, "customerPortal.proofs.error.upload"));
        return;
      }

      await client.customerPortal.paymentProofs.create({
        file: uploadedId,
        // Маблағ ҳамчун САТР меравад — DRF `DecimalField` онро бе `Number`
        // қабул мекунад ва дақиқии касрӣ гум намешавад.
        amount_claimed: amount.trim(),
        paid_at_claimed: paidAt,
      });

      setFile(null);
      setAmount("");
      setPaidAt("");
      setDone(true);
      onSubmitted();
    } catch (error) {
      setErrorKey(portalErrorKey(locale, error, "customerPortal.proofs.error.failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form-block" onSubmit={(event) => void submit(event)}>
      <p className="k">{t("customerPortal.proofs.hint")}</p>

      <div className="field">
        <label htmlFor="proof-file">{t("customerPortal.proofs.field.file")}</label>
        <input
          id="proof-file"
          type="file"
          accept="image/*,application/pdf"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
      </div>

      <div className="field">
        <label htmlFor="proof-amount">{t("customerPortal.proofs.field.amount")}</label>
        <input
          id="proof-amount"
          // `inputMode="decimal"` клавиатураи рақамии мобилро мекушояд, вале
          // қимат САТР мемонад — ҳеҷ `valueAsNumber` истифода намешавад.
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
      </div>

      <div className="field">
        <label htmlFor="proof-paid-at">{t("customerPortal.proofs.field.paidAt")}</label>
        <input
          id="proof-paid-at"
          type="date"
          value={paidAt}
          onChange={(event) => setPaidAt(event.target.value)}
        />
      </div>

      {errorKey !== null ? (
        <p className="error" role="alert">
          {t(errorKey)}
        </p>
      ) : null}

      {done ? (
        <p className="k" role="status">
          {t("customerPortal.proofs.success")}
        </p>
      ) : null}

      <button type="submit" className="primary" disabled={busy}>
        {busy ? t("customerPortal.proofs.submitting") : t("customerPortal.proofs.submit")}
      </button>
    </form>
  );
}
