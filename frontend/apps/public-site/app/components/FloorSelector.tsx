"use client";

import Link from "next/link";

import type { PublicFloorSummary } from "../../lib/types";

export function FloorSelector({
  floors,
  selected,
  prefix,
  label,
  availableLabel,
}: {
  floors: PublicFloorSummary[];
  selected?: string;
  prefix: string;
  label: string;
  availableLabel: string;
}) {
  function focusAt(current: HTMLAnchorElement, index: number) {
    const items = current
      .closest("ul")
      ?.querySelectorAll<HTMLAnchorElement>("a[data-floor-identifier]");
    items?.[Math.max(0, Math.min(floors.length - 1, index))]?.focus();
  }

  return (
    <nav className="floor-selector" aria-label={label}>
      <ul className="floor-selector-scroll">
        {floors.map((floor, index) => {
          const active = selected === floor.identifier;
          return (
            <li key={floor.public_id}>
              <Link
                href={`${prefix}${floor.detail_path}`}
                aria-current={active ? "page" : undefined}
                aria-label={`${floor.label}: ${floor.available_units} ${availableLabel}`}
                data-analytics-event="floor_select"
                data-floor-identifier={floor.identifier}
                onKeyDown={(event) => {
                  if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                    event.preventDefault();
                    focusAt(event.currentTarget, (index + 1) % floors.length);
                  } else if (
                    event.key === "ArrowLeft" ||
                    event.key === "ArrowUp"
                  ) {
                    event.preventDefault();
                    focusAt(
                      event.currentTarget,
                      (index - 1 + floors.length) % floors.length,
                    );
                  } else if (event.key === "Home") {
                    event.preventDefault();
                    focusAt(event.currentTarget, 0);
                  } else if (event.key === "End") {
                    event.preventDefault();
                    focusAt(event.currentTarget, floors.length - 1);
                  }
                }}
              >
                <strong>{floor.label}</strong>
                <span>
                  {floor.units_count} · {floor.available_units}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
