// Catch-all-и дохили locale: ҳар роҳи номаълум (аз ҷумла route-ҳои
// feature-ҳои хомӯш, масалан /tg/projects вақте features.projects=false)
// 404-и локализатсияшударо мегирад (қарордод §7.5).

import { notFound } from "next/navigation";

export default function CatchAllPage(): never {
  notFound();
}
