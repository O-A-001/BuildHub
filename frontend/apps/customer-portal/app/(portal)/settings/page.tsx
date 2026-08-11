"use client";

// Танзимот — ҲАМОН формаи профил бо сарлавҳаи дигар.
//
// Ду роҳ ба як форма қасдан аст: харидор «забон»-ро дар «Танзимот» меҷӯяд,
// вале аз кортҳои профил низ ба он мерасад. Такрори мантиқ нест — ҳарду
// `ProfileSettings`-и ягонаро истифода мебаранд.

import React from "react";
import { ProfileSettings } from "../../components/ProfileSettings";

export default function SettingsPage() {
  return (
    <ProfileSettings
      titleKey="customerPortal.settings.title"
      subtitleKey="customerPortal.settings.subtitle"
    />
  );
}
