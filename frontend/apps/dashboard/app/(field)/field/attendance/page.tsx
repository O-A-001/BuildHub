"use client";

import {
  FIELD_PERMISSIONS,
  FieldGuard,
} from "../../../features/field/shared";
import { FieldAttendanceView } from "../../../features/field/views/attendance-view";

// Экрани «Ҳозирӣ».
//
// Гейти ХОНИШ ҳамон коди бахши ҳозирии `/workforce` аст. Гейти НАВИШТ
// (`workforce.manage_attendance`) дар дохили худи экран аст, на ин ҷо: корбари
// бе он ҳақ дорад қайдҳои имрӯзаро БИБИНАД ва бастани тамоми саҳифа ӯро аз
// маълумоти дастрас маҳрум мекард.
export default function FieldAttendancePage() {
  return (
    <FieldGuard code={FIELD_PERMISSIONS.attendance}>
      <FieldAttendanceView />
    </FieldGuard>
  );
}
