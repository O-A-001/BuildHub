// Barrel-и типҳои CRM (Phase 3).
//
// `./common` аввал меояд, зеро ҳамаи файлҳои домен аз он вобастаанд; боқимонда
// бо тартиби алифбоӣ, то ҳангоми илова кардани файли нав ҷои он бешубҳа бошад
// ва ду agent дар як сатр бархӯрд накунанд.
//
// ЭЗОҲ БАРОИ AGENT-ҳои ДОМЕН: типи муштаракро дар файли домени худ такрор
// НАСОЗЕД — онро аз `./common` гиред. Ду эълони як ном дар ду файл ба хатои
// «has already exported a member» дар ҳамин barrel меорад.

export * from "./common";

export * from "./activities";
export * from "./analytics";
export * from "./attachments";
export * from "./contacts";
export * from "./dictionaries";
export * from "./exports";
export * from "./imports";
export * from "./leads";
export * from "./matching";
export * from "./opportunities";
export * from "./reservations";
export * from "./showings";
export * from "./unit-interests";
