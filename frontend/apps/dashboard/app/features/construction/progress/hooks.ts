"use client";

// Хониши маълумоти саҳифаи «Пешрафти лоиҳа».
//
// Ҳамон қоидаҳои `features/construction/quality/hooks.ts`:
//   * ҳеҷ `fetch`-и хом — танҳо `client.construction.*`;
//   * `enabled` то маълум шудани ID дархостро нигоҳ медорад;
//   * ҳимояи ҷавоби кӯҳна дар `useConstructionQuery` аст.
//
// Ҳисоботи ҷамъбаст (`useProjectProgress`) ин ҷо ТАКРОР намешавад — он дар
// `../quality/hooks.ts:68` аллакай ҳаст ва саҳифа маҳз ҳамонро ворид мекунад.
// Ин ҷо танҳо он чизест, ки саҳифаи пешрафт ИЛОВА мехоҳад: эълонҳои охирин.

import { useAuth } from "@buildhub/auth";
import type { Paginated, ProgressUpdate } from "@buildhub/types";
import { useConstructionQuery, type ConstructionQueryState } from "../shared";
import { RECENT_UPDATES_PAGE_SIZE } from "./rollup";

/**
 * Эълонҳои ОХИРИНи пешрафти як лоиҳа.
 *
 * `project` филтри воқеии `ProgressUpdateViewSet.filterset_fields` аст ва
 * `-reported_at` дар `ordering_fields` мебошад — ҳарду дар сервер кор
 * мекунанд, на дар клиент (журнали лоиҳаи калон ҳазорҳо сатр дорад).
 *
 * `keepPreviousData: true` — рӯйхат ҳангоми refresh набояд «биларзад»; сатри
 * лоиҳаи ДИГАР пайдо шуда наметавонад, зеро иваз шудани `projectId` тамоми
 * саҳифаро иваз мекунад.
 */
export function useRecentProgressUpdates(
  projectId: string
): ConstructionQueryState<Paginated<ProgressUpdate>> {
  const { client } = useAuth();
  return useConstructionQuery<Paginated<ProgressUpdate>>(
    () =>
      client.construction.progress.list({
        project: projectId,
        ordering: "-reported_at",
        page_size: RECENT_UPDATES_PAGE_SIZE,
      }),
    { deps: [projectId], enabled: projectId !== "", keepPreviousData: true }
  );
}
