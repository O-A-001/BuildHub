"use client";

// Дархости банд дар саҳифаи тафсилоти квартира — васли Phase 4.9 ба Phase 4.6.
//
// *** КАМБУДИИ БАСТАШУДА ***
// Тамоми feature-и `inquiry` (форма, валидатсия, калиди идемпотентӣ, antispam)
// навишта шуда буд, вале ЯТИМ монд: ҳеҷ файли берунӣ онро ворид намекард ва
// `POST /api/public/v1/reservation-requests/` аз сайти зинда ҲЕҶ ГОҲ даъват
// намешуд. Саҳифаи тафсилот танҳо истиноди `/contact` дошт, ки ба endpoint-и
// ДИГАР (`/inquiries/`) меравад ва квартираро ҳамроҳ намебарад. Дар натиҷа
// роҳи «меҳмон -> lead-и CRM бо квартираи мушаххас» ҚАТЪ буд.
//
// ЧАРО КОМПОНЕНТИ ҶУДОГОНАИ КЛИЕНТӢ:
//   `ApartmentDetail` компоненти СЕРВЕРӢ аст ва бояд чунин монад (SSR-и пурра
//   — қарори SEO-и Phase 4.6). Функсияро аз компоненти серверӣ ба компоненти
//   клиентӣ додан мумкин НЕСТ («Functions cannot be passed directly to Client
//   Components»), бинобар ин `t` ин ҷо сохта мешавад, на дар саҳифа. Ҳамон
//   қарори `components/ApartmentActions.tsx` ва `features/contact/ContactForm.tsx`.
//
// ГЕЙТ: бахш ТАНҲО вақте пайдо мешавад, ки `features.reservations` фаъол бошад.
// Вагарна ҳар фиристодан 404-и `PUBLIC_RESERVATIONS_DISABLED` мегирифт ва
// меҳмон сабабро намефаҳмид.
//
// ҲОЛАТИ КВАРТИРА ГЕЙТ НЕСТ: backend қасдан ба квартираи аллакай банд/фурӯхта
// низ ҳамон ҷавоби муваффақият медиҳад — сарҳади оммавӣ ҳолати инвентарро
// ошкор намекунад. Пинҳон кардани форма аз рӯи `status` маҳз ҳамон маълумотро
// ошкор мекард.

import React from "react";

import { useApartmentAnalytics, type ApartmentAnalytics } from "../../../lib/analytics";
import { useTenant } from "../../components/TenantProvider";
import { InquiryForm } from "./InquiryForm";
import { inquiryTranslator } from "./i18n";
import { INQ } from "./messages";

import "./inquiry.css";

export interface ApartmentReservationProps {
  /**
   * `public_slug`-и квартира — маҳз он, ки backend ҳамчун `apartment` интизор
   * аст. ID-и дохилии Unit ин ҷо ҳеҷ гоҳ намеояд.
   */
  apartment: string;
  /**
   * Қабати рӯйдодҳо.
   *
   * Дар маҳсулот аз bootstrap сохта мешавад ва ҳеҷ даъваткунанда онро
   * намедиҳад. Тазриқ ҳамон нуқтаи васли `ApartmentAnalyticsConfig.sink` аст —
   * бе он тест исбот карда наметавонист, ки `reservation_request_submit`
   * воқеан мепарад (дар муҳити тест қабат ҳамеша хомӯш аст).
   */
  analytics?: ApartmentAnalytics;
}

export function ApartmentReservation({ apartment, analytics }: ApartmentReservationProps) {
  const { bootstrap, locale } = useTenant();

  // Танзимот аз ҲАМОН bootstrap-и Phase 4.1 (allowlist-и backend) — ҳеҷ манбаи
  // нав ва ҳеҷ ID-и сахткодшуда.
  const analyticsConfig = React.useMemo(
    () => ({ tenantId: bootstrap.tenant.public_id, analytics: bootstrap.analytics }),
    [bootstrap.tenant.public_id, bootstrap.analytics],
  );
  const built = useApartmentAnalytics(analyticsConfig);
  const events = analytics ?? built;

  const [open, setOpen] = React.useState(false);
  const shellRef = React.useRef<HTMLDivElement | null>(null);
  const slug = apartment.trim();

  const t = React.useMemo(() => inquiryTranslator(locale), [locale]);

  // Пас аз кушодан фокус ба худи форма меравад — вагарна корбари клавиатура
  // пас аз пахши тугма дар ҷои нопадидшуда мемонд.
  React.useEffect(() => {
    if (open && shellRef.current) shellRef.current.focus();
  }, [open]);

  const handleOpen = React.useCallback(() => {
    setOpen(true);
    events.track("inquiry_open", { source: "apartment_detail", apartmentId: slug });
  }, [events, slug]);

  // Ба tracker ТАНҲО «форма фиристода шуд» ва идентификатори ОММАВИИ квартира
  // мераванд — на ном, на телефон, на рақами истинод (§54).
  const handleSubmitted = React.useCallback(() => {
    events.track("reservation_request_submit", {
      source: "apartment_detail",
      apartmentId: slug,
    });
  }, [events, slug]);

  if (!bootstrap.features.reservations || slug === "") return null;

  return (
    <section className="apd-reservation" aria-labelledby="apd-reservation-title">
      <h2 id="apd-reservation-title" className="apd-section-title">
        {t(INQ.reservationTitle)}
      </h2>
      <p>{t(INQ.reservationSubtitle)}</p>
      {open ? (
        // Форма сарлавҳаи худро такрор намекунад — он аллакай сарлавҳаи бахш аст.
        <div className="apd-reservation-form" ref={shellRef} tabIndex={-1}>
          <InquiryForm
            kind="reservation"
            apartment={slug}
            locale={locale}
            t={t}
            showHeading={false}
            onSubmitted={handleSubmitted}
          />
        </div>
      ) : (
        <p className="apd-reservation-actions">
          <button
            type="button"
            className="inq-button inq-button-primary"
            data-testid="apartment-reservation-open"
            onClick={handleOpen}
          >
            {t(INQ.submitReservation)}
          </button>
        </p>
      )}
    </section>
  );
}
