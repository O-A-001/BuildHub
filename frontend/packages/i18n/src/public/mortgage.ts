// Матнҳои калкулятори ипотека (Phase 4.10, namespace-и `public.mortgage.*`).
//
// ҚОИДАҲО (ҳамон қоидаҳои `./apartments.ts`):
//   1. ҲЕҶ placeholder-и интерполятсия (`{count}`) — тести parity онҳоро рад
//      мекунад. Ҳар адад дар компонент ҷудо render мешавад, матн танҳо қисми
//      луғавист.
//   2. ҲЕҶ токени техникӣ дар матни намоишӣ (`down_payment`, `zero_rate` …).
//   3. Огоҳии ҳуқуқӣ (`public.mortgage.disclaimer.text`) дар ҲАР СЕ забон
//      ҳатмист ва ҳеҷ гоҳ ихтиёрӣ намешавад: ҳисоб тахминист ва тасдиқи бонк
//      нест. Тести `messages.test.ts`-и public-site мавҷудияти онро мебандад.
//   4. Мазмуни tenant (номи бонк, барномаи қарз, меъёри воқеӣ) ин ҷо
//      сахткод НАМЕШАВАД.
//
// ЭЗОҲИ МЕЪМОРӢ: нусхаи ҳамин луғат дар
// `apps/public-site/app/features/mortgage/messages.ts` зиндагӣ мекунад, зеро
// то васл шудани ин файл ба `./index.ts` (сатри barrel — кори orchestrator)
// саҳифаи оммавӣ калиди хом нишон медод. Дурустии такрор бо тести
// `app/features/mortgage/__tests__/messages.test.ts` дар CI санҷида мешавад:
// он ҳарду луғатро БАРОБАР (===) муқоиса мекунад.

import type { PublicNamespace } from "./types";

export const mortgage: PublicNamespace = {
  tg: {
    // --- саҳифа ---
    "public.mortgage.title": "Калкулятори ипотека",
    "public.mortgage.subtitle":
      "Пардохти моҳона, маблағи қарз ва фоизи умумиро пешакӣ ҳисоб кунед.",
    "public.mortgage.breadcrumb": "Ипотека",
    "public.mortgage.metaDescription":
      "Ҳисоби тахминии ипотека: пардохти моҳона, маблағи қарз, фоизи умумӣ ва ҷадвали пардохт.",

    // --- форма ---
    "public.mortgage.form.title": "Шартҳои ҳисоб",
    "public.mortgage.form.legend": "Маълумоти қарз",
    "public.mortgage.form.price": "Нархи квартира",
    "public.mortgage.form.priceHint": "Маблағи пурраи хариди объект.",
    "public.mortgage.form.downPayment": "Пешпардохт",
    "public.mortgage.form.downPaymentMode": "Тарзи ҳисоби пешпардохт",
    "public.mortgage.form.downPaymentAmount": "Маблағ",
    "public.mortgage.form.downPaymentPercent": "Фоиз",
    "public.mortgage.form.rate": "Фоизи солона",
    "public.mortgage.form.rateHint": "Меъёри солонаи бонк барои ҳамин барнома.",
    "public.mortgage.form.term": "Мӯҳлат",
    "public.mortgage.form.termUnit": "Воҳиди мӯҳлат",
    "public.mortgage.form.termYears": "Сол",
    "public.mortgage.form.termMonths": "Моҳ",
    "public.mortgage.form.monthlyFee": "Пардохтҳои иловагии ҳармоҳа",
    "public.mortgage.form.monthlyFeeHint":
      "Суғурта, хизматрасонии ҳисоб ва дигар хароҷоти ҳармоҳа.",
    "public.mortgage.form.oneTimeFee": "Хароҷоти яквақта",
    "public.mortgage.form.oneTimeFeeHint": "Комиссия, баҳодиҳӣ, бақайдгирӣ ва монанди инҳо.",
    "public.mortgage.form.currency": "Асъор",
    "public.mortgage.form.submit": "Ҳисоб кардан",
    "public.mortgage.form.reset": "Аз нав оғоз кардан",

    // --- натиҷа ---
    "public.mortgage.result.title": "Натиҷаи ҳисоб",
    "public.mortgage.result.loanAmount": "Маблағи қарз",
    "public.mortgage.result.downPayment": "Пешпардохт",
    "public.mortgage.result.monthlyPayment": "Пардохти моҳонаи қарз",
    "public.mortgage.result.monthlyTotal": "Ҳамагӣ дар як моҳ",
    "public.mortgage.result.totalInterest": "Фоизи умумӣ",
    "public.mortgage.result.totalPayment": "Пардохти умумии қарз",
    "public.mortgage.result.totalCost": "Хароҷоти умумӣ",
    "public.mortgage.result.term": "Мӯҳлат",
    "public.mortgage.result.rate": "Фоизи солона",
    "public.mortgage.result.months": "моҳ",
    "public.mortgage.result.noLoan": "Қарз лозим нест",
    "public.mortgage.result.noLoanText":
      "Пешпардохт тамоми нархро мепӯшонад, бинобар ин фоиз ҳисоб намешавад.",
    "public.mortgage.result.zeroRate":
      "Қарзи бефоиз: маблағ ба мӯҳлат баробар тақсим мешавад.",
    "public.mortgage.result.invalid": "Ҳисоб иҷро нашуд — қиматҳои воридшударо санҷед.",
    "public.mortgage.result.empty":
      "Нархи квартираро ворид кунед — натиҷа фавран пайдо мешавад.",

    // --- ҷадвали амортизатсия ---
    "public.mortgage.schedule.title": "Ҷадвали пардохт",
    "public.mortgage.schedule.hint": "Дувоздаҳ моҳи аввал нишон дода мешавад.",
    "public.mortgage.schedule.month": "Моҳ",
    "public.mortgage.schedule.payment": "Пардохт",
    "public.mortgage.schedule.interest": "Фоиз",
    "public.mortgage.schedule.principal": "Қарзи асосӣ",
    "public.mortgage.schedule.balance": "Бақияи қарз",
    "public.mortgage.schedule.showMore": "Ҳамаи моҳҳоро нишон додан",
    "public.mortgage.schedule.showLess": "Кӯтоҳ кардан",
    "public.mortgage.schedule.empty": "Барои ин шартҳо ҷадвали пардохт нест.",
    "public.mortgage.schedule.final": "Пардохти охирин",

    // --- огоҳии ҳатмӣ ---
    "public.mortgage.disclaimer.title": "Огоҳии муҳим",
    "public.mortgage.disclaimer.text":
      "Ин ҳисоби тахминӣ аст ва тасдиқи бонк намебошад. Меъёр, мӯҳлат ва маблағи ниҳоиро танҳо бонк пас аз баррасии ариза муайян мекунад.",

    // --- дархост ---
    "public.mortgage.request.title": "Дархости ипотека",
    "public.mortgage.request.text":
      "Барои шартҳои дақиқ бо мо дар тамос шавед — мутахассис ҳисоби фардиро омода мекунад.",
    "public.mortgage.request.cta": "Ба мо муроҷиат кардан",

    // --- пуркунии пешакӣ аз квартира ---
    "public.mortgage.prefill.title": "Ҳисоб барои квартираи интихобшуда",
    "public.mortgage.prefill.text":
      "Нарх аз корти квартира гирифта шуд; шумо метавонед ҳар қиматро тағйир диҳед.",
    "public.mortgage.prefill.back": "Бозгашт ба каталоги квартираҳо",

    // --- воҳидҳо ---
    "public.mortgage.units.perMonth": "дар як моҳ",
    "public.mortgage.units.months": "моҳ",
    "public.mortgage.units.years": "сол",
    "public.mortgage.units.percentPerYear": "% дар як сол",

    // --- хатоҳои воридкунӣ ---
    "public.mortgage.error.title": "Қиматҳои воридшуда санҷиш металабанд",
    "public.mortgage.error.priceRequired": "Нархи квартираро ворид кунед.",
    "public.mortgage.error.priceInvalid": "Нарх бояд адади дуруст бошад.",
    "public.mortgage.error.priceNotPositive": "Нарх бояд аз сифр зиёд бошад.",
    "public.mortgage.error.downPaymentInvalid": "Пешпардохт бояд адади дуруст бошад.",
    "public.mortgage.error.downPaymentNegative": "Пешпардохт манфӣ шуда наметавонад.",
    "public.mortgage.error.downPaymentExceedsPrice":
      "Пешпардохт аз нархи квартира зиёд шуда наметавонад.",
    "public.mortgage.error.downPaymentPercentRange":
      "Фоизи пешпардохт бояд аз 0 то 100 бошад.",
    "public.mortgage.error.rateInvalid": "Фоизи солона бояд адади дуруст бошад.",
    "public.mortgage.error.rateNegative": "Фоизи солона манфӣ шуда наметавонад.",
    "public.mortgage.error.rateTooHigh": "Фоизи солона аз 100 зиёд шуда наметавонад.",
    "public.mortgage.error.termInvalid": "Мӯҳлат бояд адади бутуни дуруст бошад.",
    "public.mortgage.error.termZero": "Мӯҳлат бояд аз як моҳ кам набошад.",
    "public.mortgage.error.termTooLong": "Мӯҳлат аз панҷоҳ сол зиёд шуда наметавонад.",
    "public.mortgage.error.feeInvalid": "Пардохти иловагӣ бояд адади дуруст бошад.",
    "public.mortgage.error.feeNegative": "Пардохти иловагӣ манфӣ шуда наметавонад.",

    // --- дастрасӣ ---
    "public.mortgage.a11y.form": "Формаи ҳисоби ипотека",
    "public.mortgage.a11y.result": "Натиҷаи ҳисоби ипотека",
    "public.mortgage.a11y.schedule": "Ҷадвали амортизатсия",
    "public.mortgage.a11y.errors": "Хатоҳои форма",
  },

  ru: {
    // --- саҳифа ---
    "public.mortgage.title": "Ипотечный калькулятор",
    "public.mortgage.subtitle":
      "Предварительно рассчитайте ежемесячный платёж, сумму кредита и переплату.",
    "public.mortgage.breadcrumb": "Ипотека",
    "public.mortgage.metaDescription":
      "Предварительный расчёт ипотеки: ежемесячный платёж, сумма кредита, переплата и график платежей.",

    // --- форма ---
    "public.mortgage.form.title": "Условия расчёта",
    "public.mortgage.form.legend": "Данные кредита",
    "public.mortgage.form.price": "Стоимость квартиры",
    "public.mortgage.form.priceHint": "Полная стоимость покупки объекта.",
    "public.mortgage.form.downPayment": "Первоначальный взнос",
    "public.mortgage.form.downPaymentMode": "Способ расчёта взноса",
    "public.mortgage.form.downPaymentAmount": "Сумма",
    "public.mortgage.form.downPaymentPercent": "Процент",
    "public.mortgage.form.rate": "Годовая ставка",
    "public.mortgage.form.rateHint": "Годовая ставка банка по выбранной программе.",
    "public.mortgage.form.term": "Срок",
    "public.mortgage.form.termUnit": "Единица срока",
    "public.mortgage.form.termYears": "Лет",
    "public.mortgage.form.termMonths": "Месяцев",
    "public.mortgage.form.monthlyFee": "Дополнительные ежемесячные платежи",
    "public.mortgage.form.monthlyFeeHint":
      "Страхование, обслуживание счёта и прочие ежемесячные расходы.",
    "public.mortgage.form.oneTimeFee": "Единовременные расходы",
    "public.mortgage.form.oneTimeFeeHint": "Комиссия, оценка, регистрация и подобное.",
    "public.mortgage.form.currency": "Валюта",
    "public.mortgage.form.submit": "Рассчитать",
    "public.mortgage.form.reset": "Начать заново",

    // --- натиҷа ---
    "public.mortgage.result.title": "Результат расчёта",
    "public.mortgage.result.loanAmount": "Сумма кредита",
    "public.mortgage.result.downPayment": "Первоначальный взнос",
    "public.mortgage.result.monthlyPayment": "Ежемесячный платёж по кредиту",
    "public.mortgage.result.monthlyTotal": "Итого в месяц",
    "public.mortgage.result.totalInterest": "Переплата по процентам",
    "public.mortgage.result.totalPayment": "Всего выплат по кредиту",
    "public.mortgage.result.totalCost": "Общие расходы",
    "public.mortgage.result.term": "Срок",
    "public.mortgage.result.rate": "Годовая ставка",
    "public.mortgage.result.months": "мес.",
    "public.mortgage.result.noLoan": "Кредит не требуется",
    "public.mortgage.result.noLoanText":
      "Первоначальный взнос покрывает всю стоимость, поэтому проценты не начисляются.",
    "public.mortgage.result.zeroRate":
      "Беспроцентная рассрочка: сумма делится на срок равными частями.",
    "public.mortgage.result.invalid": "Расчёт не выполнен — проверьте введённые значения.",
    "public.mortgage.result.empty":
      "Укажите стоимость квартиры — результат появится сразу.",

    // --- ҷадвали амортизатсия ---
    "public.mortgage.schedule.title": "График платежей",
    "public.mortgage.schedule.hint": "Показаны первые двенадцать месяцев.",
    "public.mortgage.schedule.month": "Месяц",
    "public.mortgage.schedule.payment": "Платёж",
    "public.mortgage.schedule.interest": "Проценты",
    "public.mortgage.schedule.principal": "Основной долг",
    "public.mortgage.schedule.balance": "Остаток долга",
    "public.mortgage.schedule.showMore": "Показать все месяцы",
    "public.mortgage.schedule.showLess": "Свернуть",
    "public.mortgage.schedule.empty": "Для этих условий графика платежей нет.",
    "public.mortgage.schedule.final": "Последний платёж",

    // --- огоҳии ҳатмӣ ---
    "public.mortgage.disclaimer.title": "Важное предупреждение",
    "public.mortgage.disclaimer.text":
      "Это предварительный расчёт, а не одобрение банка. Ставку, срок и итоговую сумму определяет только банк после рассмотрения заявки.",

    // --- дархост ---
    "public.mortgage.request.title": "Заявка на ипотеку",
    "public.mortgage.request.text":
      "Свяжитесь с нами для точных условий — специалист подготовит индивидуальный расчёт.",
    "public.mortgage.request.cta": "Связаться с нами",

    // --- пуркунии пешакӣ аз квартира ---
    "public.mortgage.prefill.title": "Расчёт по выбранной квартире",
    "public.mortgage.prefill.text":
      "Стоимость подставлена из карточки квартиры; любое значение можно изменить.",
    "public.mortgage.prefill.back": "Вернуться в каталог квартир",

    // --- воҳидҳо ---
    "public.mortgage.units.perMonth": "в месяц",
    "public.mortgage.units.months": "мес.",
    "public.mortgage.units.years": "лет",
    "public.mortgage.units.percentPerYear": "% годовых",

    // --- хатоҳои воридкунӣ ---
    "public.mortgage.error.title": "Введённые значения требуют проверки",
    "public.mortgage.error.priceRequired": "Укажите стоимость квартиры.",
    "public.mortgage.error.priceInvalid": "Стоимость должна быть корректным числом.",
    "public.mortgage.error.priceNotPositive": "Стоимость должна быть больше нуля.",
    "public.mortgage.error.downPaymentInvalid": "Взнос должен быть корректным числом.",
    "public.mortgage.error.downPaymentNegative": "Взнос не может быть отрицательным.",
    "public.mortgage.error.downPaymentExceedsPrice":
      "Взнос не может превышать стоимость квартиры.",
    "public.mortgage.error.downPaymentPercentRange":
      "Процент взноса должен быть от 0 до 100.",
    "public.mortgage.error.rateInvalid": "Ставка должна быть корректным числом.",
    "public.mortgage.error.rateNegative": "Ставка не может быть отрицательной.",
    "public.mortgage.error.rateTooHigh": "Ставка не может превышать 100.",
    "public.mortgage.error.termInvalid": "Срок должен быть корректным целым числом.",
    "public.mortgage.error.termZero": "Срок не может быть меньше одного месяца.",
    "public.mortgage.error.termTooLong": "Срок не может превышать пятьдесят лет.",
    "public.mortgage.error.feeInvalid": "Дополнительный платёж должен быть корректным числом.",
    "public.mortgage.error.feeNegative": "Дополнительный платёж не может быть отрицательным.",

    // --- дастрасӣ ---
    "public.mortgage.a11y.form": "Форма расчёта ипотеки",
    "public.mortgage.a11y.result": "Результат расчёта ипотеки",
    "public.mortgage.a11y.schedule": "График амортизации",
    "public.mortgage.a11y.errors": "Ошибки формы",
  },

  en: {
    // --- саҳифа ---
    "public.mortgage.title": "Mortgage calculator",
    "public.mortgage.subtitle":
      "Estimate the monthly payment, the loan amount and the total interest.",
    "public.mortgage.breadcrumb": "Mortgage",
    "public.mortgage.metaDescription":
      "Estimated mortgage figures: monthly payment, loan amount, total interest and payment schedule.",

    // --- форма ---
    "public.mortgage.form.title": "Calculation terms",
    "public.mortgage.form.legend": "Loan details",
    "public.mortgage.form.price": "Apartment price",
    "public.mortgage.form.priceHint": "The full purchase price of the property.",
    "public.mortgage.form.downPayment": "Down payment",
    "public.mortgage.form.downPaymentMode": "Down payment mode",
    "public.mortgage.form.downPaymentAmount": "Amount",
    "public.mortgage.form.downPaymentPercent": "Percent",
    "public.mortgage.form.rate": "Annual rate",
    "public.mortgage.form.rateHint": "The annual bank rate for the chosen programme.",
    "public.mortgage.form.term": "Term",
    "public.mortgage.form.termUnit": "Term unit",
    "public.mortgage.form.termYears": "Years",
    "public.mortgage.form.termMonths": "Months",
    "public.mortgage.form.monthlyFee": "Additional monthly payments",
    "public.mortgage.form.monthlyFeeHint":
      "Insurance, account servicing and other recurring costs.",
    "public.mortgage.form.oneTimeFee": "One-time costs",
    "public.mortgage.form.oneTimeFeeHint": "Commission, valuation, registration and similar.",
    "public.mortgage.form.currency": "Currency",
    "public.mortgage.form.submit": "Calculate",
    "public.mortgage.form.reset": "Start over",

    // --- натиҷа ---
    "public.mortgage.result.title": "Calculation result",
    "public.mortgage.result.loanAmount": "Loan amount",
    "public.mortgage.result.downPayment": "Down payment",
    "public.mortgage.result.monthlyPayment": "Monthly loan payment",
    "public.mortgage.result.monthlyTotal": "Total per month",
    "public.mortgage.result.totalInterest": "Total interest",
    "public.mortgage.result.totalPayment": "Total loan repayment",
    "public.mortgage.result.totalCost": "Overall cost",
    "public.mortgage.result.term": "Term",
    "public.mortgage.result.rate": "Annual rate",
    "public.mortgage.result.months": "mo.",
    "public.mortgage.result.noLoan": "No loan needed",
    "public.mortgage.result.noLoanText":
      "The down payment covers the whole price, so no interest is charged.",
    "public.mortgage.result.zeroRate":
      "Interest-free instalments: the amount is split evenly across the term.",
    "public.mortgage.result.invalid": "Nothing was calculated — please check the values entered.",
    "public.mortgage.result.empty":
      "Enter the apartment price and the result appears straight away.",

    // --- ҷадвали амортизатсия ---
    "public.mortgage.schedule.title": "Payment schedule",
    "public.mortgage.schedule.hint": "The first twelve months are shown.",
    "public.mortgage.schedule.month": "Month",
    "public.mortgage.schedule.payment": "Payment",
    "public.mortgage.schedule.interest": "Interest",
    "public.mortgage.schedule.principal": "Principal",
    "public.mortgage.schedule.balance": "Remaining balance",
    "public.mortgage.schedule.showMore": "Show every month",
    "public.mortgage.schedule.showLess": "Collapse",
    "public.mortgage.schedule.empty": "There is no schedule for these terms.",
    "public.mortgage.schedule.final": "Final payment",

    // --- огоҳии ҳатмӣ ---
    "public.mortgage.disclaimer.title": "Important notice",
    "public.mortgage.disclaimer.text":
      "This is an estimate, not a bank approval. The rate, the term and the final amount are set by the bank only after it reviews an application.",

    // --- дархост ---
    "public.mortgage.request.title": "Mortgage enquiry",
    "public.mortgage.request.text":
      "Contact us for exact terms — an adviser will prepare an individual calculation.",
    "public.mortgage.request.cta": "Get in touch",

    // --- пуркунии пешакӣ аз квартира ---
    "public.mortgage.prefill.title": "Calculation for the selected apartment",
    "public.mortgage.prefill.text":
      "The price comes from the apartment card; every value can still be changed.",
    "public.mortgage.prefill.back": "Back to the apartment catalogue",

    // --- воҳидҳо ---
    "public.mortgage.units.perMonth": "per month",
    "public.mortgage.units.months": "mo.",
    "public.mortgage.units.years": "years",
    "public.mortgage.units.percentPerYear": "% per year",

    // --- хатоҳои воридкунӣ ---
    "public.mortgage.error.title": "The values entered need a second look",
    "public.mortgage.error.priceRequired": "Enter the apartment price.",
    "public.mortgage.error.priceInvalid": "The price must be a valid number.",
    "public.mortgage.error.priceNotPositive": "The price must be greater than zero.",
    "public.mortgage.error.downPaymentInvalid": "The down payment must be a valid number.",
    "public.mortgage.error.downPaymentNegative": "The down payment cannot be negative.",
    "public.mortgage.error.downPaymentExceedsPrice":
      "The down payment cannot exceed the apartment price.",
    "public.mortgage.error.downPaymentPercentRange":
      "The down payment percentage must be between 0 and 100.",
    "public.mortgage.error.rateInvalid": "The annual rate must be a valid number.",
    "public.mortgage.error.rateNegative": "The annual rate cannot be negative.",
    "public.mortgage.error.rateTooHigh": "The annual rate cannot exceed 100.",
    "public.mortgage.error.termInvalid": "The term must be a valid whole number.",
    "public.mortgage.error.termZero": "The term cannot be shorter than one month.",
    "public.mortgage.error.termTooLong": "The term cannot exceed fifty years.",
    "public.mortgage.error.feeInvalid": "The additional payment must be a valid number.",
    "public.mortgage.error.feeNegative": "The additional payment cannot be negative.",

    // --- дастрасӣ ---
    "public.mortgage.a11y.form": "Mortgage calculation form",
    "public.mortgage.a11y.result": "Mortgage calculation result",
    "public.mortgage.a11y.schedule": "Amortisation schedule",
    "public.mortgage.a11y.errors": "Form errors",
  },
};
