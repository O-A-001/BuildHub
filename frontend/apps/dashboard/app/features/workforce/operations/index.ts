// Barrel-и бахши OPERATIONS-и модули қувваи корӣ (Phase 8 — гурӯҳи B).
//
// *** ҚАБАТИ МУВАҚҚАТИИ МАҲАЛЛӢ ***
// Қабати муштараки расмӣ (`app/features/workforce/shared/`) моли гурӯҳи A
// аст; то фуруд омадани он ҳамаи кирпичҳо ин ҷо зиндагӣ мекунанд. Пас аз
// омадан танҳо ҳамин barrel ба re-export аз `../shared` иваз мешавад —
// саҳифаҳо аз ҳамин як нуқта ворид мекунанд ва тағйир намеёбанд.

export * from "./styles";
export * from "./errors";
export * from "./hooks";
export * from "./primitives";
export * from "./chrome";
export * from "./table";
export * from "./dialogs";
export * from "./guard";
export * from "./routes";
