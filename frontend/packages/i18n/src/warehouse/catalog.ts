// Матни бахши 6.3: феҳристи мавод (воҳидҳо, табдилҳо, категорияҳо, мавод,
// штрих-кодҳо).

import type { WarehouseNamespace } from "./types";

export const catalog: WarehouseNamespace = {
  tg: {
    "warehouse.catalog.title": "Феҳристи мавод",
    "warehouse.catalog.subtitle": "Мавод, воҳидҳо ва категорияҳо",
    "warehouse.catalog.materialsTitle": "Мавод",
    "warehouse.catalog.createMaterial": "Маводи нав",
    "warehouse.catalog.editMaterial": "Таҳрири мавод",
    "warehouse.catalog.materialsEmpty": "Ҳоло мавод нест",
    "warehouse.catalog.materialsEmptyHint": "Маводи аввалро ба феҳрист илова кунед.",

    // --- майдонҳои мавод ---
    "warehouse.catalog.field.sku": "SKU",
    "warehouse.catalog.field.code": "Код",
    "warehouse.catalog.field.name": "Ном",
    "warehouse.catalog.field.category": "Категория",
    "warehouse.catalog.field.baseUnit": "Воҳиди асосӣ",
    "warehouse.catalog.field.materialType": "Навъи мавод",
    "warehouse.catalog.field.description": "Тавсиф",
    "warehouse.catalog.field.brand": "Бренд",
    "warehouse.catalog.field.manufacturer": "Истеҳсолкунанда",
    "warehouse.catalog.field.specifications": "Мушаххасот",
    "warehouse.catalog.field.dimensions": "Андозаҳо",
    "warehouse.catalog.field.weightKg": "Вазн (кг)",
    "warehouse.catalog.field.volumeM3": "Ҳаҷм (м³)",
    "warehouse.catalog.field.reorderLevel": "Сатҳи фармоиши такрорӣ",
    "warehouse.catalog.field.safetyStock": "Захираи эҳтиётӣ",
    "warehouse.catalog.field.leadTimeDays": "Мӯҳлати расонидан (рӯз)",
    "warehouse.catalog.field.shelfLifeDays": "Мӯҳлати нигоҳдорӣ (рӯз)",
    "warehouse.catalog.field.batchTracked": "Пайгирии партия",
    "warehouse.catalog.field.serialTracked": "Пайгирии рақами силсилавӣ",
    "warehouse.catalog.field.expiryTracked": "Пайгирии мӯҳлат",
    "warehouse.catalog.field.status": "Ҳолат",

    // --- амалҳо ---
    "warehouse.catalog.action.archive": "Бойгонӣ",
    "warehouse.catalog.archiveHint":
      "Мавод ҳазф намешавад — таърихи ҳаракатҳо дорад; роҳи ягона бойгонист.",

    // --- воҳидҳо ---
    "warehouse.catalog.unitsTitle": "Воҳидҳои ченак",
    "warehouse.catalog.unitsEmpty": "Ҳоло воҳид нест",
    "warehouse.catalog.unit.code": "Код",
    "warehouse.catalog.unit.name": "Ном",
    "warehouse.catalog.unit.category": "Категория",
    "warehouse.catalog.unit.isActive": "Фаъол",

    // --- табдилҳо ---
    "warehouse.catalog.conversionsTitle": "Табдили воҳидҳо",
    "warehouse.catalog.conversionsEmpty": "Ҳоло табдил нест",
    "warehouse.catalog.conversion.fromUnit": "Аз воҳид",
    "warehouse.catalog.conversion.toUnit": "Ба воҳид",
    "warehouse.catalog.conversion.factor": "Зариб",

    // --- категорияҳо ---
    "warehouse.catalog.categoriesTitle": "Категорияҳои мавод",
    "warehouse.catalog.categoriesEmpty": "Ҳоло категория нест",
    "warehouse.catalog.category.parent": "Категорияи волид",
    "warehouse.catalog.category.sortOrder": "Тартиб",
    "warehouse.catalog.category.depth": "Умқ",

    // --- штрих-кодҳо ---
    "warehouse.catalog.barcodesTitle": "Штрих-кодҳо",
    "warehouse.catalog.barcodesEmpty": "Ҳоло штрих-код нест",
    "warehouse.catalog.barcode.value": "Қимат",
    "warehouse.catalog.barcode.type": "Навъ",
    "warehouse.catalog.barcode.isGenerated": "Худкор сохташуда",
  },

  ru: {
    "warehouse.catalog.title": "Каталог материалов",
    "warehouse.catalog.subtitle": "Материалы, единицы и категории",
    "warehouse.catalog.materialsTitle": "Материалы",
    "warehouse.catalog.createMaterial": "Новый материал",
    "warehouse.catalog.editMaterial": "Изменение материала",
    "warehouse.catalog.materialsEmpty": "Материалов пока нет",
    "warehouse.catalog.materialsEmptyHint": "Добавьте первый материал в каталог.",

    // --- поля материала ---
    "warehouse.catalog.field.sku": "Артикул (SKU)",
    "warehouse.catalog.field.code": "Код",
    "warehouse.catalog.field.name": "Название",
    "warehouse.catalog.field.category": "Категория",
    "warehouse.catalog.field.baseUnit": "Базовая единица",
    "warehouse.catalog.field.materialType": "Тип материала",
    "warehouse.catalog.field.description": "Описание",
    "warehouse.catalog.field.brand": "Бренд",
    "warehouse.catalog.field.manufacturer": "Производитель",
    "warehouse.catalog.field.specifications": "Характеристики",
    "warehouse.catalog.field.dimensions": "Размеры",
    "warehouse.catalog.field.weightKg": "Вес (кг)",
    "warehouse.catalog.field.volumeM3": "Объём (м³)",
    "warehouse.catalog.field.reorderLevel": "Точка дозаказа",
    "warehouse.catalog.field.safetyStock": "Страховой запас",
    "warehouse.catalog.field.leadTimeDays": "Срок поставки (дней)",
    "warehouse.catalog.field.shelfLifeDays": "Срок хранения (дней)",
    "warehouse.catalog.field.batchTracked": "Учёт партий",
    "warehouse.catalog.field.serialTracked": "Учёт серийных номеров",
    "warehouse.catalog.field.expiryTracked": "Учёт сроков годности",
    "warehouse.catalog.field.status": "Статус",

    // --- действия ---
    "warehouse.catalog.action.archive": "В архив",
    "warehouse.catalog.archiveHint":
      "Материал не удаляется — у него есть история движений; единственный путь — архив.",

    // --- единицы ---
    "warehouse.catalog.unitsTitle": "Единицы измерения",
    "warehouse.catalog.unitsEmpty": "Единиц пока нет",
    "warehouse.catalog.unit.code": "Код",
    "warehouse.catalog.unit.name": "Название",
    "warehouse.catalog.unit.category": "Категория",
    "warehouse.catalog.unit.isActive": "Активна",

    // --- конверсии ---
    "warehouse.catalog.conversionsTitle": "Конверсии единиц",
    "warehouse.catalog.conversionsEmpty": "Конверсий пока нет",
    "warehouse.catalog.conversion.fromUnit": "Из единицы",
    "warehouse.catalog.conversion.toUnit": "В единицу",
    "warehouse.catalog.conversion.factor": "Коэффициент",

    // --- категории ---
    "warehouse.catalog.categoriesTitle": "Категории материалов",
    "warehouse.catalog.categoriesEmpty": "Категорий пока нет",
    "warehouse.catalog.category.parent": "Родительская категория",
    "warehouse.catalog.category.sortOrder": "Порядок",
    "warehouse.catalog.category.depth": "Глубина",

    // --- штрих-коды ---
    "warehouse.catalog.barcodesTitle": "Штрих-коды",
    "warehouse.catalog.barcodesEmpty": "Штрих-кодов пока нет",
    "warehouse.catalog.barcode.value": "Значение",
    "warehouse.catalog.barcode.type": "Тип",
    "warehouse.catalog.barcode.isGenerated": "Сгенерирован автоматически",
  },

  en: {
    "warehouse.catalog.title": "Material catalog",
    "warehouse.catalog.subtitle": "Materials, units and categories",
    "warehouse.catalog.materialsTitle": "Materials",
    "warehouse.catalog.createMaterial": "New material",
    "warehouse.catalog.editMaterial": "Edit material",
    "warehouse.catalog.materialsEmpty": "No materials yet",
    "warehouse.catalog.materialsEmptyHint": "Add the first material to the catalog.",

    // --- material fields ---
    "warehouse.catalog.field.sku": "SKU",
    "warehouse.catalog.field.code": "Code",
    "warehouse.catalog.field.name": "Name",
    "warehouse.catalog.field.category": "Category",
    "warehouse.catalog.field.baseUnit": "Base unit",
    "warehouse.catalog.field.materialType": "Material type",
    "warehouse.catalog.field.description": "Description",
    "warehouse.catalog.field.brand": "Brand",
    "warehouse.catalog.field.manufacturer": "Manufacturer",
    "warehouse.catalog.field.specifications": "Specifications",
    "warehouse.catalog.field.dimensions": "Dimensions",
    "warehouse.catalog.field.weightKg": "Weight (kg)",
    "warehouse.catalog.field.volumeM3": "Volume (m³)",
    "warehouse.catalog.field.reorderLevel": "Reorder level",
    "warehouse.catalog.field.safetyStock": "Safety stock",
    "warehouse.catalog.field.leadTimeDays": "Lead time (days)",
    "warehouse.catalog.field.shelfLifeDays": "Shelf life (days)",
    "warehouse.catalog.field.batchTracked": "Batch tracked",
    "warehouse.catalog.field.serialTracked": "Serial tracked",
    "warehouse.catalog.field.expiryTracked": "Expiry tracked",
    "warehouse.catalog.field.status": "Status",

    // --- actions ---
    "warehouse.catalog.action.archive": "Archive",
    "warehouse.catalog.archiveHint":
      "A material is never deleted — it has movement history; archiving is the only way.",

    // --- units ---
    "warehouse.catalog.unitsTitle": "Units of measure",
    "warehouse.catalog.unitsEmpty": "No units yet",
    "warehouse.catalog.unit.code": "Code",
    "warehouse.catalog.unit.name": "Name",
    "warehouse.catalog.unit.category": "Category",
    "warehouse.catalog.unit.isActive": "Active",

    // --- conversions ---
    "warehouse.catalog.conversionsTitle": "Unit conversions",
    "warehouse.catalog.conversionsEmpty": "No conversions yet",
    "warehouse.catalog.conversion.fromUnit": "From unit",
    "warehouse.catalog.conversion.toUnit": "To unit",
    "warehouse.catalog.conversion.factor": "Factor",

    // --- categories ---
    "warehouse.catalog.categoriesTitle": "Material categories",
    "warehouse.catalog.categoriesEmpty": "No categories yet",
    "warehouse.catalog.category.parent": "Parent category",
    "warehouse.catalog.category.sortOrder": "Sort order",
    "warehouse.catalog.category.depth": "Depth",

    // --- barcodes ---
    "warehouse.catalog.barcodesTitle": "Barcodes",
    "warehouse.catalog.barcodesEmpty": "No barcodes yet",
    "warehouse.catalog.barcode.value": "Value",
    "warehouse.catalog.barcode.type": "Type",
    "warehouse.catalog.barcode.isGenerated": "Auto-generated",
  },
};
