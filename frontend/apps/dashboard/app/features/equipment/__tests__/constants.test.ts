// Тести контракти доимиҳои таҷҳизот (Phase 6.8).
//
// Модули таҷҳизот кодҳои `warehouse.*`-ро истифода мебарад (қарори W3):
// backend (`apps/equipment/views.py`) view/manage/issue-ро аз ҳамон реестр
// мегирад. Ин тест матни кодҳоро мустаҳкам мекунад, то ислоҳи тасодуфӣ ба
// `equipment.*`-и вуҷуднадошта хомӯшона 403-и умумӣ надиҳад. Ва номи
// филтрҳо бояд АЙНАН `filterset_fields`-и ViewSet-ҳо бошанд — номи худсохт
// аз ҷониби DRF хомӯшона партофта мешавад (филтри «коркунанда»-и қалбакӣ).

import { describe, expect, it } from "vitest";
import {
  ASSIGNMENT_FILTER_DEFAULTS,
  EQUIPMENT_PERMISSIONS,
  ITEM_FILTER_DEFAULTS,
  MAINTENANCE_FILTER_DEFAULTS,
} from "../constants";

describe("иҷозатҳои таҷҳизот", () => {
  it("кодҳо аз реестри warehouse.* ҳастанд (equipment.* вуҷуд надорад)", () => {
    expect(EQUIPMENT_PERMISSIONS).toEqual({
      view: "warehouse.view",
      manage: "warehouse.manage",
      issue: "warehouse.issue",
    });
  });
});

describe("номи филтрҳо = filterset_fields-и backend", () => {
  it("EquipmentViewSet: status/category/ownership", () => {
    expect(Object.keys(ITEM_FILTER_DEFAULTS)).toEqual(
      expect.arrayContaining(["status", "category", "ownership"])
    );
  });

  it("EquipmentAssignmentViewSet: equipment/project/status", () => {
    expect(Object.keys(ASSIGNMENT_FILTER_DEFAULTS)).toEqual(
      expect.arrayContaining(["equipment", "project", "status"])
    );
  });

  it("EquipmentMaintenanceRecordViewSet: equipment/status/kind", () => {
    expect(Object.keys(MAINTENANCE_FILTER_DEFAULTS)).toEqual(
      expect.arrayContaining(["equipment", "status", "kind"])
    );
  });
});
