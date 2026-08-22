// API-и феҳристи мавод (Phase 6.3): воҳидҳо, табдилҳо, категорияҳо, мавод,
// штрих-кодҳо.
//
// Мавод DELETE НАДОРАД (таърихи ҳаракат дорад) — роҳи ягона `archive` бо
// version аст; боқимонда CRUD-и пурра бо soft-delete доранд.

import type { Paginated, UUID } from "@buildhub/types";
import type {
  Material,
  MaterialBarcode,
  MaterialBarcodeCreateBody,
  MaterialBarcodeFilters,
  MaterialBarcodeUpdateBody,
  MaterialCategory,
  MaterialCategoryCreateBody,
  MaterialCategoryFilters,
  MaterialCategoryUpdateBody,
  MaterialCreateBody,
  MaterialFilters,
  MaterialUpdateBody,
  UnitConversion,
  UnitConversionCreateBody,
  UnitConversionFilters,
  UnitConversionUpdateBody,
  UnitOfMeasure,
  UnitOfMeasureCreateBody,
  UnitOfMeasureFilters,
  UnitOfMeasureUpdateBody,
} from "@buildhub/types/src/warehouse";
import { WAREHOUSE_ROOT, type WarehouseHttp } from "./http";

const UNITS = `${WAREHOUSE_ROOT}units/`;
const CONVERSIONS = `${WAREHOUSE_ROOT}unit-conversions/`;
const CATEGORIES = `${WAREHOUSE_ROOT}material-categories/`;
const MATERIALS = `${WAREHOUSE_ROOT}materials/`;
const BARCODES = `${WAREHOUSE_ROOT}material-barcodes/`;

export function createWarehouseUnitsApi(http: WarehouseHttp) {
  return {
    list(params?: UnitOfMeasureFilters): Promise<Paginated<UnitOfMeasure>> {
      return http.getList<UnitOfMeasure>(UNITS, { ...params });
    },
    get(id: UUID): Promise<UnitOfMeasure> {
      return http.get<UnitOfMeasure>(`${UNITS}${id}/`);
    },
    create(body: UnitOfMeasureCreateBody): Promise<UnitOfMeasure> {
      return http.post<UnitOfMeasure>(UNITS, body);
    },
    update(id: UUID, body: UnitOfMeasureUpdateBody, expectedVersion: number): Promise<UnitOfMeasure> {
      return http.patch<UnitOfMeasure>(`${UNITS}${id}/`, http.withVersion(body, expectedVersion));
    },
    /** Воҳиди истифодашаванда ҳазф намешавад — 409. */
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${UNITS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createUnitConversionsApi(http: WarehouseHttp) {
  return {
    list(params?: UnitConversionFilters): Promise<Paginated<UnitConversion>> {
      return http.getList<UnitConversion>(CONVERSIONS, { ...params });
    },
    get(id: UUID): Promise<UnitConversion> {
      return http.get<UnitConversion>(`${CONVERSIONS}${id}/`);
    },
    create(body: UnitConversionCreateBody): Promise<UnitConversion> {
      return http.post<UnitConversion>(CONVERSIONS, body);
    },
    update(
      id: UUID,
      body: UnitConversionUpdateBody,
      expectedVersion: number
    ): Promise<UnitConversion> {
      return http.patch<UnitConversion>(
        `${CONVERSIONS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${CONVERSIONS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createMaterialCategoriesApi(http: WarehouseHttp) {
  return {
    list(params?: MaterialCategoryFilters): Promise<Paginated<MaterialCategory>> {
      return http.getList<MaterialCategory>(CATEGORIES, { ...params });
    },
    get(id: UUID): Promise<MaterialCategory> {
      return http.get<MaterialCategory>(`${CATEGORIES}${id}/`);
    },
    create(body: MaterialCategoryCreateBody): Promise<MaterialCategory> {
      return http.post<MaterialCategory>(CATEGORIES, body);
    },
    update(
      id: UUID,
      body: MaterialCategoryUpdateBody,
      expectedVersion: number
    ): Promise<MaterialCategory> {
      return http.patch<MaterialCategory>(
        `${CATEGORIES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },
    /** Категорияи дорои зеркатегория ё мавод ҳазф намешавад — 409. */
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${CATEGORIES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createMaterialsApi(http: WarehouseHttp) {
  return {
    list(params?: MaterialFilters): Promise<Paginated<Material>> {
      return http.getList<Material>(MATERIALS, { ...params });
    },
    get(id: UUID): Promise<Material> {
      return http.get<Material>(`${MATERIALS}${id}/`);
    },
    create(body: MaterialCreateBody, idempotencyKey?: string): Promise<Material> {
      return http.post<Material>(MATERIALS, body, idempotencyKey);
    },
    /** `status: "archived"` дар PATCH РАД мешавад — амали `archive` ҳаст. */
    update(id: UUID, body: MaterialUpdateBody, expectedVersion: number): Promise<Material> {
      return http.patch<Material>(`${MATERIALS}${id}/`, http.withVersion(body, expectedVersion));
    },
    /** Бойгонӣ бо version; амали такрорӣ ҳолати ҷориро бармегардонад. */
    archive(id: UUID, expectedVersion: number): Promise<Material> {
      return http.post<Material>(
        `${MATERIALS}${id}/archive/`,
        http.withVersion({}, expectedVersion)
      );
    },
  };
}

export function createMaterialBarcodesApi(http: WarehouseHttp) {
  return {
    list(params?: MaterialBarcodeFilters): Promise<Paginated<MaterialBarcode>> {
      return http.getList<MaterialBarcode>(BARCODES, { ...params });
    },
    get(id: UUID): Promise<MaterialBarcode> {
      return http.get<MaterialBarcode>(`${BARCODES}${id}/`);
    },
    create(body: MaterialBarcodeCreateBody): Promise<MaterialBarcode> {
      return http.post<MaterialBarcode>(BARCODES, body);
    },
    update(
      id: UUID,
      body: MaterialBarcodeUpdateBody,
      expectedVersion: number
    ): Promise<MaterialBarcode> {
      return http.patch<MaterialBarcode>(
        `${BARCODES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${BARCODES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export type WarehouseUnitsApi = ReturnType<typeof createWarehouseUnitsApi>;
export type UnitConversionsApi = ReturnType<typeof createUnitConversionsApi>;
export type MaterialCategoriesApi = ReturnType<typeof createMaterialCategoriesApi>;
export type MaterialsApi = ReturnType<typeof createMaterialsApi>;
export type MaterialBarcodesApi = ReturnType<typeof createMaterialBarcodesApi>;
