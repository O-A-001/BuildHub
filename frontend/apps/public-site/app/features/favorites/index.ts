// Сарҳади оммавии feature-и дилхоҳҳо.
//
// Ҳар воридоти берунӣ (саҳифаҳо, корти каталог, header) МАҲЗ аз ин ҷо
// меравад — файлҳои дохилӣ метавонанд озод тағйир ёбанд.

export { FavoriteButton, type FavoriteButtonProps } from "./FavoriteButton";
export { FavoriteCard, type FavoriteCardProps } from "./FavoriteCard";
export { FavoritesView, type FavoritesViewProps } from "./FavoritesView";
export { FAV, favoritesMessageKeys, type FavoritesMessageKey } from "./messages";
export {
  COMPARE_LIMIT,
  COMPARE_MIN,
  COMPARE_STORAGE_NAME,
  FAVORITES_LIMIT,
  FAVORITES_STORAGE_NAME,
  useCompare,
  useFavorites,
  useSelection,
  useSelectionHydration,
  type SelectionApi,
  type SelectionHydrationState,
} from "./useSelection";
export {
  HYDRATION_MAX_PAGES,
  HYDRATION_PAGE_SIZE,
  fetchApartmentPage,
  hydrateApartments,
  isAbortedSelectionError,
  type CatalogPageFetcher,
  type HydrationResult,
} from "./api";
export {
  parseApartmentCard,
  parseApartmentCatalogPage,
  type ApartmentStatus,
  type PublicApartmentCard,
} from "./types";
