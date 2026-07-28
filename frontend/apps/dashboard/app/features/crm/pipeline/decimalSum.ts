// Ҷамъи БЕХАТАРи маблағҳои `Decimal`.
//
// *** ЧАРО `Number` ИН ҶО МАМНӮЪ АСТ ***
// Ҷамъбасти сутуни қубур аз даҳҳо deal ҷамъ мешавад. `Number("...")` барои
// маблағҳои калон дақиқиро гум мекунад (IEEE-754 ~15 рақами даҳӣ дорад) ва
// хатои ҳар ҷамъ ҷамъ мешавад: 0.1 + 0.2 !== 0.3. Дар ҳисоботи фурӯш ин
// ғайриқобили қабул аст.
//
// ҲАЛ: ҳама чиз дар ТИН (садяки воҳид) ҳамчун `BigInt` ҳисоб мешавад. Backend
// кафолат медиҳад, ки `Decimal` на бештар аз ду рақами касрӣ дорад
// (`^-?\d{0,14}(?:\.\d{0,2})?$`), бинобар ин табдил бе гум кардани маълумот аст.
//
// Қимати ВАЙРОН ҷамъ намешавад ва тамоми натиҷа `null` мегардад: рақами
// нодуруст аз набудани рақам БАДТАР аст — корбар ба он бовар мекунад.

const DECIMAL_RE = /^(-?)(\d+)(?:\.(\d{1,2}))?$/;

/** `"12.5"` -> `1250n` (тин). `null` барои шакли нодуруст. */
function toCents(value: string): bigint | null {
  const match = DECIMAL_RE.exec(value.trim());
  if (match === null) return null;
  const sign = match[1] === "-" ? -1n : 1n;
  const whole = BigInt(match[2] ?? "0");
  const fraction = (match[3] ?? "").padEnd(2, "0");
  return sign * (whole * 100n + BigInt(fraction));
}

/** `1250n` -> `"12.50"`. */
function fromCents(total: bigint): string {
  const negative = total < 0n;
  const absolute = negative ? -total : total;
  const whole = absolute / 100n;
  const fraction = (absolute % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

/**
 * Ҷамъи маблағҳо ҳамчун `DecimalString`.
 *
 * `null`/`undefined`/сатри холӣ ҳамчун «набудани қимат» гузаронида мешавад (на
 * ҳамчун сифр — фарқ надорад, вале хониш возеҳтар аст). Агар ҳадди ақал як
 * қимати ВАЙРОН вохӯрад, натиҷа `null` аст.
 */
export function sumDecimalStrings(
  values: ReadonlyArray<string | null | undefined>
): string | null {
  let total = 0n;
  for (const value of values) {
    if (value === null || value === undefined || value.trim() === "") continue;
    const cents = toCents(value);
    if (cents === null) return null;
    total += cents;
  }
  return fromCents(total);
}

/**
 * Асъори ЯГОНАи маҷмӯа.
 *
 * `null`, агар сатрҳо асъори гуногун дошта бошанд — он гоҳ ҷамъбаст маъно
 * надорад ва умуман нишон дода намешавад. Ҷамъи «5000 TJS + 200 USD» рақами
 * бемаънист ва хатои ҳисоботӣ месозад.
 */
export function singleCurrency(values: ReadonlyArray<string>): string | null {
  let found: string | null = null;
  for (const value of values) {
    if (value === "") continue;
    if (found === null) found = value;
    else if (found !== value) return null;
  }
  return found;
}
