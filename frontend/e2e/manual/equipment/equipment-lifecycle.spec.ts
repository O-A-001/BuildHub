// §27.15 — давраи ҳаёти таҷҳизот: create -> assign -> usage log -> return.
//
// `status` ва `meter_value` ҚАСДАН read-only ҳастанд — гузаришҳо танҳо аз
// action-ҳо ва ҳисобкунак танҳо аз usage-log мегузарад (монотонӣ: камтар аз
// пешина 422). Таъини дубора — 409 `equipment_already_assigned`.

import { EQUIPMENT_API, expect, p6ErrorCodeOf, test } from "../../support/procurement";

test.describe("equipment lifecycle", () => {
  test("assigns equipment, logs monotonic usage and returns it", async ({ p6 }) => {
    const category = await p6.createEquipmentCategory();
    const created = await p6.createEquipment({ category: category.id });
    expect(created.status).toBe("available");

    const responsible = await p6.firstMemberUserId();
    const assignment = await p6.assignEquipment(created, responsible);
    expect(assignment.status).toBe("active");
    // Ҳолати таҷҳизот танҳо аз худи action тағйир ёфт.
    let equipment = await p6.equipment(created.id);
    expect(equipment.status).toBe("assigned");

    // Сабти истифода: ҳисобкунак ба 120 мебарояд.
    const usage = await p6.logUsage(created.id, { meter_reading: "120" });
    expect(Number(usage.meter_reading)).toBeCloseTo(120);
    equipment = await p6.equipment(created.id);
    expect(Number(equipment.meter_value)).toBeCloseTo(120);

    // Монотонӣ: 100 < 120 — 422, ҳисобкунак ақиб намеравад.
    const backwards = await p6.tryLogUsage(created.id, { meter_reading: "100" });
    expect(backwards.status).toBe(422);
    expect((await p6.equipment(created.id)).meter_value).toBe(equipment.meter_value);

    // Бозгашт: таъин баста, таҷҳизот боз дастрас, ҳисобкунак нигоҳ дошта шуд.
    const returned = await p6.returnEquipment(equipment);
    expect(returned.status).toBe("returned");
    equipment = await p6.equipment(created.id);
    expect(equipment.status).toBe("available");
    expect(Number(equipment.meter_value)).toBeCloseTo(120);
  });

  test("rejects a double assignment with 409", async ({ p6 }) => {
    const created = await p6.createEquipment();
    const responsible = await p6.firstMemberUserId();
    await p6.assignEquipment(created, responsible);

    const equipment = await p6.equipment(created.id);
    const second = await p6.tryAssignEquipment(equipment, responsible);
    expect(second.status).toBe(409);
    expect(p6ErrorCodeOf(second.text), second.text).toBe("equipment_already_assigned");
  });

  test("requires at least hours or a meter reading in a usage log", async ({ p6 }) => {
    const created = await p6.createEquipment();
    // На hours ва на meter_reading — 400 аз serializer.
    const rejected = await p6.raw("POST", `${EQUIPMENT_API}/usage-logs/`, {
      equipment: created.id,
      date: new Date().toISOString().slice(0, 10),
    });
    expect(rejected.status).toBe(400);
  });
});
