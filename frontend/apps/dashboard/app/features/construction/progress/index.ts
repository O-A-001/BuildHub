// Barrel-и бахши «пешрафти лоиҳа» (Phase 5.5, UI-и rollup).
//
// Саҳифа ЯК роҳи ворид дорад:
//
//   import { ProjectProgressView } from "@/app/features/construction/progress";
//
// Қабати МУШТАРАК (`../shared`) ва бахши сифат (`../quality`) ин ҷо аз нав
// экспорт НАМЕШАВАНД — ҳамон қоидаи barrel-ҳои дигар: ду роҳи ворид барои як
// компонент онро ду маротиба ба bundle меовард.

export * from "./rollup";
export * from "./transitions";
export * from "./hooks";
export {
  ProjectProgressView,
  type ProjectProgressViewProps,
} from "./ProjectProgressView";
