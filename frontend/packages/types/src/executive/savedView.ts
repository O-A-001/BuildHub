// Намудҳои нигоҳдошташудаи Маркази назорат (Phase 10 W0).
//
// Сарчашма: `models_foundation.ExecutiveSavedView` + `SavedViewScope` ва
// `serializers_foundation.ExecutiveSavedViewSerializer`.

import type { ISODateTime, UUID } from "../index";

/**
 * Кӣ намудро мебинад — `SavedViewScope`.
 *
 * Зинаи сеюм («даста») ҚАСДАН нест: дар ин система ҷадвали «дастаи
 * роҳбарият» вуҷуд надорад.
 */
export const SAVED_VIEW_SCOPES = ["private", "company"] as const;

export type SavedViewScope = (typeof SAVED_VIEW_SCOPES)[number];

export interface ExecutiveSavedView {
  id: UUID;
  name: string;
  slug: string;
  scope: SavedViewScope;
  /** Объекти JSON-и озод — филтрҳои саҳифа. */
  filters: Record<string, unknown>;
  /** Роҳи frontend, ки намуд ба он бармегардад (масалан `/executive/projects`). */
  route: string;
  /**
   * Оё дархосткунанда СОҲИБИ ин намуд аст. Намуди умумии каси дигар танҳо
   * ХОНДА мешавад — тугмаи «таҳрир» набояд намоён бошад.
   */
  is_owner: boolean;
  row_version: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export interface ExecutiveSavedViewWriteBody {
  name: string;
  slug: string;
  scope?: SavedViewScope;
  filters?: Record<string, unknown>;
  route?: string;
}

export interface ExecutiveSavedViewFilters {
  scope?: SavedViewScope;
  search?: string;
  ordering?: string;
}
