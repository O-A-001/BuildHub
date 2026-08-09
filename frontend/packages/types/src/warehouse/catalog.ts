// Феҳристи мавод (Phase 6.3): воҳидҳо, категорияҳо, мавод, штрих-кодҳо.
//
// САРЧАШМА: `backend/apps/warehouse/serializers_catalog.py` ва
// `models_catalog.py`.

import type {
  DecimalString,
  ISODateTime,
  UUID,
  WarehouseListParams,
  WarehouseRowVersionFields,
} from "./common";

// --- Enum-ҳо (аз `models_catalog.py`) ----------------------------------------

/** `UnitOfMeasure.Category`. */
export const UNIT_OF_MEASURE_CATEGORIES = [
  "mass",
  "length",
  "area",
  "volume",
  "count",
  "other",
] as const;
export type UnitOfMeasureCategory = (typeof UNIT_OF_MEASURE_CATEGORIES)[number];

/** `Material.MaterialType`. */
export const MATERIAL_TYPES = [
  "cement",
  "steel",
  "brick",
  "sand",
  "aggregate",
  "wood",
  "cable",
  "pipe",
  "paint",
  "tile",
  "glass",
  "insulation",
  "equipment_part",
  "consumable",
  "other",
] as const;
export type MaterialType = (typeof MATERIAL_TYPES)[number];

/** `Material.Status`. */
export const MATERIAL_STATUSES = ["draft", "active", "archived"] as const;
export type MaterialStatus = (typeof MATERIAL_STATUSES)[number];

/** `MaterialBarcode.BarcodeType`. */
export const MATERIAL_BARCODE_TYPES = ["ean13", "code128", "qr", "manual"] as const;
export type MaterialBarcodeType = (typeof MATERIAL_BARCODE_TYPES)[number];

// --- UnitOfMeasure -----------------------------------------------------------

/** `UnitOfMeasureSerializer`. */
export interface UnitOfMeasure extends WarehouseRowVersionFields {
  id: UUID;
  code: string;
  name: string;
  category: UnitOfMeasureCategory;
  is_active: boolean;
  archived_at: ISODateTime | null;
}

export interface UnitOfMeasureCreateBody {
  code: string;
  name: string;
  category?: UnitOfMeasureCategory;
  is_active?: boolean;
}

export type UnitOfMeasureUpdateBody = Partial<UnitOfMeasureCreateBody>;

/** Филтрҳои `GET /warehouse/units/`. */
export type UnitOfMeasureFilters = WarehouseListParams & {
  category?: UnitOfMeasureCategory;
  is_active?: boolean;
};

// --- UnitConversion ----------------------------------------------------------

/** `UnitConversionSerializer` — ин сатр `archived_at` НАДОРАД. */
export interface UnitConversion extends WarehouseRowVersionFields {
  id: UUID;
  from_unit: UUID;
  to_unit: UUID;
  factor: DecimalString;
}

export interface UnitConversionCreateBody {
  from_unit: UUID;
  to_unit: UUID;
  factor: DecimalString;
}

export type UnitConversionUpdateBody = Partial<UnitConversionCreateBody>;

/** Филтрҳои `GET /warehouse/unit-conversions/`. */
export type UnitConversionFilters = WarehouseListParams & {
  from_unit?: UUID;
  to_unit?: UUID;
};

// --- MaterialCategory --------------------------------------------------------

/** `MaterialCategorySerializer` — `depth` ҳисобшаванда аст. */
export interface MaterialCategory extends WarehouseRowVersionFields {
  id: UUID;
  parent: UUID | null;
  code: string;
  name: string;
  sort_order: number;
  depth: number;
  archived_at: ISODateTime | null;
}

export interface MaterialCategoryCreateBody {
  parent?: UUID | null;
  code: string;
  name: string;
  sort_order?: number;
}

export type MaterialCategoryUpdateBody = Partial<MaterialCategoryCreateBody>;

/** Филтрҳои `GET /warehouse/material-categories/`. */
export type MaterialCategoryFilters = WarehouseListParams & {
  parent?: UUID;
};

// --- Material ----------------------------------------------------------------

/** `MaterialSerializer`. */
export interface Material extends WarehouseRowVersionFields {
  id: UUID;
  sku: string;
  code: string;
  name: string;
  category: UUID | null;
  base_unit: UUID;
  material_type: MaterialType;
  description: string;
  brand: string;
  manufacturer: string;
  /** Танҳо сохтори key -> scalar | рӯйхати scalar-ҳо (валидатсияи backend). */
  specifications: Record<string, unknown>;
  dimensions: string;
  weight_kg: DecimalString | null;
  volume_m3: DecimalString | null;
  reorder_level: DecimalString | null;
  safety_stock: DecimalString | null;
  lead_time_days: number | null;
  shelf_life_days: number | null;
  batch_tracked: boolean;
  serial_tracked: boolean;
  expiry_tracked: boolean;
  status: MaterialStatus;
  archived_at: ISODateTime | null;
}

/**
 * Бадани навишт — `status: "archived"` ин ҷо РАД мешавад: барои бойгонӣ
 * амали `archive` бо `expected_version` ҳаст.
 */
export interface MaterialCreateBody {
  sku: string;
  code?: string;
  name: string;
  category?: UUID | null;
  base_unit: UUID;
  material_type?: MaterialType;
  description?: string;
  brand?: string;
  manufacturer?: string;
  specifications?: Record<string, unknown>;
  dimensions?: string;
  weight_kg?: DecimalString | null;
  volume_m3?: DecimalString | null;
  reorder_level?: DecimalString | null;
  safety_stock?: DecimalString | null;
  lead_time_days?: number | null;
  shelf_life_days?: number | null;
  batch_tracked?: boolean;
  serial_tracked?: boolean;
  expiry_tracked?: boolean;
  status?: Exclude<MaterialStatus, "archived">;
}

export type MaterialUpdateBody = Partial<MaterialCreateBody>;

/** Филтрҳои `GET /warehouse/materials/`. */
export type MaterialFilters = WarehouseListParams & {
  material_type?: MaterialType;
  status?: MaterialStatus;
  category?: UUID;
};

// --- MaterialBarcode ---------------------------------------------------------

/** `MaterialBarcodeSerializer` — на nested: филтр аз рӯи `?material=`. */
export interface MaterialBarcode extends WarehouseRowVersionFields {
  id: UUID;
  material: UUID;
  value: string;
  barcode_type: MaterialBarcodeType;
  is_generated: boolean;
}

export interface MaterialBarcodeCreateBody {
  material: UUID;
  value: string;
  barcode_type?: MaterialBarcodeType;
  is_generated?: boolean;
}

export type MaterialBarcodeUpdateBody = Partial<MaterialBarcodeCreateBody>;

/** Филтрҳои `GET /warehouse/material-barcodes/`. */
export type MaterialBarcodeFilters = WarehouseListParams & {
  material?: UUID;
  barcode_type?: MaterialBarcodeType;
};
