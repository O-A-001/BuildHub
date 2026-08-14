"use client";

import { FIELD_PERMISSIONS, FieldGuard } from "../../../features/field/shared";
import { FieldNotificationsView } from "../../../features/field/views/notifications-view";

// Экрани «Огоҳиномаҳо».
//
// Гейт ҳамон коди зангӯлаи dashboard аст (`notification.view`) — ҳамон
// сарҳадест, ки маълумотро медиҳад. Экран рӯйхати ҷудои «майдонӣ» намесозад:
// огоҳинома як ҷараён аст ва ду рӯйхати мустақил корбарро ба ҳисоби дукаратаи
// хонданашудаҳо мебурд.
export default function FieldNotificationsPage() {
  return (
    <FieldGuard code={FIELD_PERMISSIONS.notifications}>
      <FieldNotificationsView />
    </FieldGuard>
  );
}
