// Barrel-и қабати муштараки INSIGHTS-и модули молия (Phase 7).
//
// *** ИН ПАПКА МУВАҚҚАТӢ АСТ ***
// Қабати муштараки умумии молия (`features/finance/shared/`) аз они Agent A
// аст ва ҳангоми навиштани ин workspace ҳанӯз вуҷуд надошт. Ҳамаи саҳифаҳои
// insights маҳз аз ҳамин як barrel ворид мекунанд, бинобар ин гузариш ба
// қабати умумӣ ЯК файлро тағйир медиҳад, на бисту чандтоеро:
//
//   import { FinancePageHeader, useFinanceList } from "../../../features/finance/insights";
//
// Сарҳад ҳамон сарҳади Phase 5/6 аст: ин қабат аз
// `features/procurement/shared` ВОБАСТА НЕСТ — намунаҳо такрор мешаванд, вале
// луғат (`finance.*`) ва синфҳои CSS (`bhfi-`) аз они худи домен мебошанд.

export * from "./styles";
export * from "./errors";
export * from "./hooks";
export * from "./primitives";
export * from "./chrome";
export * from "./table";
export * from "./dialogs";
export * from "./guard";
