// Barrel-и умумии workspace-и ОДАМОН (Phase 8.1–8.3, 8.8).
//
// Саҳифаҳои `(protected)/workforce/{workers,contractors,teams,trades,skills,
// certifications,documents}/**` ТАНҲО аз ҳамин ҷо ворид мекунанд: қабати
// муштараки модул (`features/workforce/shared`), доимиҳои домен
// (роҳ/иҷозат/матритсаи амал) ва hook-ҳои маълумот.

export * from "../shared";
export * from "./constants";
export * from "./hooks";
export * from "./worker-list-view";
export * from "./worker-form-view";
export * from "./worker-detail-view";
export * from "./contractor-views";
export * from "./team-views";
export * from "./dictionary-views";
export * from "./certification-views";
export * from "./document-views";

// ЭЗОҲ: `./safety-views` қасдан ин ҷо НЕСТ. Он аз `../insights` ворид мекунад,
// ва агар аз ҳамин barrel мебаромад, ҲАР саҳифаи workspace-и ОДАМОН қабати
// insights-ро низ мекашид. Ду саҳифаи он (`/workforce/safety`,
// `/workforce/settings`) файлро мустақиман ворид мекунанд.
