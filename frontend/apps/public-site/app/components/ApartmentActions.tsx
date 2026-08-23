"use client";

// Амалҳои як квартира: «дилхоҳ», «муқоиса» ва «дар калкулятор ҳисоб кардан».
//
// ЧАРО ФАЙЛИ ҶУДОГОНА ДАР `app/components/`, НА ДАР `features/apartments/`:
//
//   * ду истеъмолкунанда дорад — корти каталог
//     (`features/apartments/ApartmentCard.tsx`) ва саҳифаи тафсилот
//     (`features/apartment-detail/ApartmentDetail.tsx`). Нусхаи дуюми ҳамон
//     мантиқ дар ду ҷой хатари фарқияти рафтор ва фарқияти дастрасӣ месохт;
//   * `ApartmentDetail` компоненти СЕРВЕРӢ аст ва бояд чунин монад (SSR-и
//     пурра — қарори SEO-и Phase 4.6). Бинобар ин ГЕЙТи feature-ҳо
//     наметавонад дар худи он бошад: `useTenant()` танҳо дар қабати клиентӣ
//     кор мекунад. Ҳамин компоненти хурди клиентӣ ягона ҷоест, ки контекстро
//     мехонад — саҳифа ва корт ҳеҷ prop-и нав намегиранд ва ҳеҷ prop-drilling
//     тавассути `CatalogGrid`/`CatalogList` лозим нест;
//   * `features/apartments` ва `features/favorites` аллакай ҳарду ба
//     `components/TenantProvider` вобастаанд, пас ҷойгиршавӣ дар
//     `app/components/` ягон вобастагии даврӣ намесозад.
//
// ГЕЙТ: ҳар амал ТАНҲО вақте пайдо мешавад, ки feature-и мувофиқи tenant
// фаъол бошад. Ин на танҳо зебоӣ аст: агар `favorites` хомӯш бошад, саҳифаи
// `/favorites` вуҷуд надорад ва корбар объекти нигоҳдоштаро ҳеҷ гоҳ намедид;
// агар `mortgage` хомӯш бошад, истиноди калкулятор 404 медод.
//
// ДАСТРАСӢ: номи дастраси ҳар тугма номи квартираро дар бар мегирад
// (`FavoriteButton`/`CompareButton` инро худашон мекунанд), ва истиноди
// калкулятор матни пинҳони « — <номи квартира>»-ро дорад, то дар рӯйхати 20
// корт ҳар истинод беназир бошад.

import Link from "next/link";

import { CompareButton } from "../features/compare";
import { FavoriteButton } from "../features/favorites";
import { mortgageHref } from "../features/mortgage";
import { IconCalculator } from "./icons";
import { useTenant } from "./TenantProvider";

// Услуби тугмаҳо дар феатураҳои худашон зиндагӣ мекунад; саҳифаҳои каталог ва
// тафсилот онҳоро ворид намекунанд, бинобар ин компонент худаш меорад.
import "../features/favorites/favorites.css";
import "../features/compare/compare.css";

export interface ApartmentActionsProps {
  /**
   * Slug-и ОММАВИИ квартира — маҳз ҳамон майдоне, ки корт/тафсилот дорад
   * (`public_slug` дар корти каталог, `slug` дар тафсилот). ID-и дохилӣ ҳеҷ
   * гоҳ ин ҷо намеояд.
   */
  slug: string | null;
  /** Номи квартира барои номи дастраси тугмаҳо. */
  title: string;
  /** Нархи оммавӣ (сатри Decimal); `null` вақте нарх пинҳон ё нест. */
  price?: string | null;
  currency?: string | null;
  className?: string;
  /** Матни тугмаҳоро дар паҳлӯи аломат нишон додан (дар тафсилот — ҳа). */
  showLabels?: boolean;
}

export function ApartmentActions({
  slug,
  title,
  price = null,
  currency = null,
  className,
  showLabels = false,
}: ApartmentActionsProps) {
  const { bootstrap, locale, prefix, t } = useTenant();
  const features = bootstrap.features;

  const apartmentId = (slug ?? "").trim();
  const hasId = apartmentId !== "";
  // Тугмаҳо бе идентификатор маъно надоранд — интихоб маҳз бо slug нигоҳ
  // дошта мешавад.
  const showFavorite = features.favorites && hasId;
  const showCompare = features.compare && hasId;
  const showMortgage = features.mortgage;

  if (!showFavorite && !showCompare && !showMortgage) return null;

  // `mortgageHref` нархи `null`-ро ба URL НАМЕБАРОРАД (ва бе нарх асъорро ҳам
  // намегузорад) — квартираи бе нархи оммавӣ калкуляторро бо майдони холӣ
  // мекушояд, на бо қимати бегона.
  const calcHref = mortgageHref({
    prefix,
    locale,
    slug: hasId ? apartmentId : null,
    price,
    currency,
  });

  return (
    // `role="group"` бо ном, на `<p aria-label=…>`: `aria-label` дар нақши
    // `paragraph` манъ аст (ARIA 1.2) ва axe онро вайронӣ мешуморад.
    <div
      role="group"
      className={`pub-apartment-actions${className ? ` ${className}` : ""}`}
      aria-label={t("public.navigation.apartmentActions")}
    >
      {showFavorite ? (
        <FavoriteButton
          apartmentId={apartmentId}
          title={title}
          t={t}
          showLabel={showLabels}
        />
      ) : null}
      {showCompare ? (
        <CompareButton
          apartmentId={apartmentId}
          title={title}
          t={t}
          showLabel={showLabels}
        />
      ) : null}
      {showMortgage ? (
        // Ном АШКОРО дода мешавад, на бо матни пинҳон: ҳангоми ҳисоби номи
        // дастрас фосилаи оғози матни ҷудогона бурида мешавад ва
        // «…кардан— Хонаи 101»-и часпида ҳосил мешуд.
        <Link
          className="pub-apartment-mortgage"
          href={calcHref}
          aria-label={`${t("public.navigation.mortgageCalc")} — ${title}`}
          data-analytics-event="apartment_mortgage_click"
        >
          <span aria-hidden="true" className="pub-apartment-mortgage-glyph">
            <IconCalculator size={16} />
          </span>
          <span>{t("public.navigation.mortgageCalc")}</span>
        </Link>
      ) : null}
    </div>
  );
}
