"use client";

// Роҳи `/construction/tasks` — рӯйхати вазифаҳо (ҷадвал/тахта/тақвим).
//
// Файли саҳифа қасдан КӮТОҲ аст: тамоми мантиқ дар
// `features/construction/work/TaskListView` мебошад ва он ҷо бе router-и Next,
// бо дубли API ва бо `vitest` санҷида мешавад. Ҳар сатри мантиқ дар ин ҷо аз
// доираи тестҳои компонентӣ берун мемонд.
//
// Гейти иҷозат, ҳолатҳои loading/error/empty/forbidden ва филтрҳо дар URL низ
// дар ҳамон компонентанд — ниг. шарҳи он файл.

import { TaskListView } from "../../../features/construction/work";

export default function ConstructionTasksPage() {
  return <TaskListView />;
}
