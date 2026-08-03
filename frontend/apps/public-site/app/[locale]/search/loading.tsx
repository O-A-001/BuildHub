// Ҳолати боркунии route-и ҷустуҷӯ.
//
// Скелет ҲАМОН тарҳро ишғол мекунад, ки натиҷаи воқеӣ — бинобар ин ҳангоми
// расидани маълумот саҳифа намеҷаҳад (layout shift = 0). Матн локализатсия
// намешавад: `loading.tsx` пеш аз ҳалли locale иҷро мешавад, бинобар ин ин ҷо
// ҳеҷ калиди i18n истифода намешавад ва матн ба screen reader тавассути
// `aria-label`-и умумӣ намеравад — ҳолати воқеии локализатсияшуда фавран
// пас аз он меояд.

import "../../features/search/search.css";

export default function SearchLoading() {
  return (
    <div className="pub-container">
      <div className="search-skeleton" role="status" aria-live="polite">
        <ul aria-hidden="true">
          {Array.from({ length: 5 }, (_, index) => (
            <li key={index}>
              <span />
              <span />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
