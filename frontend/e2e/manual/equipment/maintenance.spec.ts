// §27.16 — хизматрасонии таҷҳизот: schedule -> start -> complete.
//
// Ҳангоми хизматрасонии фаъол таҷҳизот `maintenance` аст ва таъин 422
// `equipment_not_available` мегирад (assignment блок). Матритсаи гузариши
// сабт: planned -> scheduled -> in_progress -> completed
// (`services_equipment._RECORD_TRANSITIONS`).

import { EQUIPMENT_API, expect, p6ErrorCodeOf, test } from "../../support/procurement";

/** ISO-и фардо — барои scheduled_at. */
function tomorrowIso(): string {
  return new Date(Date.now() + 86_400_000).toISOString();
}

test.describe("equipment maintenance", () => {
  test("schedules, starts (blocking assignment) and completes maintenance", async ({ p6 }) => {
    const created = await p6.createEquipment();
    const responsible = await p6.firstMemberUserId();

    const planned = await p6.createMaintenanceRecord(created.id);
    expect(planned.status).toBe("planned");

    const scheduled = await p6.scheduleMaintenance(planned, tomorrowIso());
    expect(scheduled.status).toBe("scheduled");

    const started = await p6.startMaintenance(scheduled);
    expect(started.status).toBe("in_progress");

    // Таҷҳизот дар хизматрасонӣ — таъин баста аст.
    const equipment = await p6.equipment(created.id);
    expect(equipment.status).toBe("maintenance");
    const assignBlocked = await p6.tryAssignEquipment(equipment, responsible);
    expect(assignBlocked.status).toBe(422);
    expect(p6ErrorCodeOf(assignBlocked.text), assignBlocked.text).toBe("equipment_not_available");

    const completed = await p6.completeMaintenance(started);
    expect(completed.status).toBe("completed");
    // Пас аз анҷом таҷҳизот боз дастрас аст.
    expect((await p6.equipment(created.id)).status).toBe("available");
  });

  test("rejects completing a maintenance record that has not started", async ({ p6 }) => {
    const created = await p6.createEquipment();
    const planned = await p6.createMaintenanceRecord(created.id);

    // planned -> completed дар матритса нест — 409 invalid_status_transition.
    const rejected = await p6.raw(
      "POST",
      `${EQUIPMENT_API}/maintenance-records/${planned.id}/complete/`,
      { expected_version: planned.row_version, notes: "e2e" }
    );
    expect(rejected.status).toBe(409);
    expect(p6ErrorCodeOf(rejected.text), rejected.text).toBe("invalid_status_transition");
  });
});
