"use client";

// Профили харидор — рақами муштарӣ, ном, забон ва огоҳиномаҳо.
//
// Тамоми мантиқ дар `app/components/ProfileSettings.tsx` аст: ин файл танҳо
// сарлавҳаро медиҳад. ҲЕҶ export-и иловагӣ ин ҷо набошад (дарси Phase 8) —
// маҳз барои ҳамин компонент дар пӯшаи `components/` зиндагӣ мекунад, на дар
// худи `page.tsx`.

import React from "react";
import { ProfileSettings } from "../../components/ProfileSettings";

export default function ProfilePage() {
  return (
    <ProfileSettings
      titleKey="customerPortal.profile.title"
      subtitleKey="customerPortal.profile.subtitle"
    />
  );
}
