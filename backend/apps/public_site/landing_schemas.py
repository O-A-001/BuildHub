"""Strict, versioned schemas for landing-page section configuration."""

from __future__ import annotations

import re
from typing import Any

from django.core.exceptions import ValidationError as DjangoValidationError

from apps.common import exceptions as err

from . import validators

SECTION_TYPES: tuple[str, ...] = (
    "hero",
    "company_intro",
    "featured_projects",
    "featured_apartments",
    "statistics",
    "advantages",
    "testimonials",
    "partners",
    "contact_preview",
    "cta",
)
LAYOUT_VARIANTS: dict[str, tuple[str, ...]] = {
    "hero": ("text-left-image-right", "centered", "full-background"),
    "company_intro": ("image-left", "image-right", "text-only"),
    "featured_projects": ("grid", "cards"),
    "featured_apartments": ("grid", "cards"),
    "statistics": ("cards", "band"),
    "advantages": ("grid", "icon-list"),
    "testimonials": ("grid", "carousel"),
    "partners": ("grid", "logo-row"),
    "contact_preview": ("split", "compact"),
    "cta": ("band", "split"),
}
BACKGROUND_VARIANTS: tuple[str, ...] = ("default", "surface", "primary", "dark")
ICON_ALLOWLIST: tuple[str, ...] = (
    "award",
    "building",
    "check",
    "clock",
    "home",
    "key",
    "map-pin",
    "shield",
    "sparkles",
    "star",
    "users",
)
ACTION_TYPES: tuple[str, ...] = (
    "route",
    "anchor",
    "phone",
    "email",
    "whatsapp",
    "telegram",
    "external",
)
PUBLIC_ROUTES: tuple[str, ...] = ("about", "contact", "projects", "apartments")
ANCHOR_RE = re.compile(r"^[a-z][a-z0-9-]{0,63}$")
PLAIN_TEXT_FORBIDDEN = re.compile(r"<\s*/?\s*(script|style|iframe|object|embed|svg)\b", re.I)
SETTING_KEYS: dict[str, frozenset[str]] = {
    "hero": frozenset({"schema_version", "primary_action", "secondary_action", "show_summary"}),
    "company_intro": frozenset({"schema_version", "year_founded", "primary_action"}),
    "featured_projects": frozenset({"schema_version", "mode", "limit", "sort"}),
    "featured_apartments": frozenset(
        {
            "schema_version",
            "mode",
            "limit",
            "sort",
            "show_price",
            "show_area",
            "show_status",
        }
    ),
    "statistics": frozenset({"schema_version", "mode", "items"}),
    "advantages": frozenset({"schema_version", "items"}),
    "testimonials": frozenset({"schema_version"}),
    "partners": frozenset({"schema_version"}),
    "contact_preview": frozenset({"schema_version"}),
    "cta": frozenset({"schema_version", "primary_action", "secondary_action"}),
}


def validate_plain_text(value: str, *, field: str, maximum: int) -> str:
    text = str(value or "").strip()
    if len(text) > maximum:
        raise err.ValidationError(
            "Text is too long.", details=[{"field": field, "code": "max_length"}]
        )
    if PLAIN_TEXT_FORBIDDEN.search(text):
        raise err.ValidationError(
            "Executable or embedded markup is not allowed.",
            details=[{"field": field, "code": "unsafe_markup"}],
        )
    return text


def validate_anchor(value: str) -> None:
    if value and not ANCHOR_RE.fullmatch(value):
        raise DjangoValidationError(
            "Anchor must start with a letter and contain lowercase letters, digits, or hyphens.",
            code="invalid_anchor",
        )


def _integer(value: Any, *, field: str, minimum: int, maximum: int) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or not minimum <= value <= maximum:
        raise err.ValidationError(
            "Invalid numeric value.", details=[{"field": field, "code": "out_of_range"}]
        )
    return value


def validate_action(value: Any, *, field: str) -> dict[str, Any] | None:
    if value in (None, {}):
        return None
    if not isinstance(value, dict):
        raise err.ValidationError(
            "Action must be an object.", details=[{"field": field, "code": "invalid_type"}]
        )
    unknown = set(value) - {"type", "value", "new_tab"}
    if unknown:
        raise err.ValidationError(
            "Unknown action field.",
            details=[
                {"field": f"{field}.{key}", "code": "unknown_field"} for key in sorted(unknown)
            ],
        )
    action_type = value.get("type")
    destination = str(value.get("value") or "").strip()
    if action_type not in ACTION_TYPES or not destination:
        raise err.ValidationError(
            "Action destination is invalid.",
            details=[{"field": field, "code": "unsafe_destination"}],
        )
    if action_type == "route" and destination not in PUBLIC_ROUTES:
        raise err.ValidationError(
            "Route is not allowed.", details=[{"field": field, "code": "route_not_allowed"}]
        )
    if action_type == "anchor" and not ANCHOR_RE.fullmatch(destination.lstrip("#")):
        raise err.ValidationError(
            "Anchor is invalid.", details=[{"field": field, "code": "invalid_anchor"}]
        )
    if action_type == "external":
        try:
            validators.validate_external_url(destination)
        except DjangoValidationError as exc:
            raise err.ValidationError(
                "External URL is unsafe.",
                details=[{"field": field, "code": exc.code or "unsafe_url"}],
            ) from exc
    if action_type in {"phone", "email", "whatsapp", "telegram"} and destination != "settings":
        raise err.ValidationError(
            "Contact actions must use verified public settings.",
            details=[{"field": field, "code": "contact_source_required"}],
        )
    return {
        "type": action_type,
        "value": destination,
        "new_tab": bool(value.get("new_tab", False)) if action_type == "external" else False,
    }


def validate_settings(section_type: str, value: Any) -> dict[str, Any]:
    if section_type not in SECTION_TYPES:
        raise err.ValidationError(
            "Unsupported section type.",
            details=[{"field": "section_type", "code": "SECTION_TYPE_INVALID"}],
        )
    value = {} if value in (None, "") else value
    if not isinstance(value, dict):
        raise err.ValidationError(
            "Settings must be an object.",
            details=[{"field": "settings", "code": "invalid_type"}],
        )
    unknown = sorted(set(value) - SETTING_KEYS[section_type])
    if unknown:
        raise err.ValidationError(
            "Unknown section setting.",
            details=[{"field": f"settings.{key}", "code": "unknown_field"} for key in unknown],
        )
    if value.get("schema_version", 1) != 1:
        raise err.ValidationError(
            "Unsupported settings schema.",
            details=[{"field": "settings.schema_version", "code": "unsupported_version"}],
        )
    clean: dict[str, Any] = {"schema_version": 1}
    for name in ("primary_action", "secondary_action"):
        if name in value:
            action = validate_action(value[name], field=f"settings.{name}")
            if action:
                clean[name] = action
    if section_type == "hero":
        clean["show_summary"] = bool(value.get("show_summary", False))
    elif section_type == "company_intro" and value.get("year_founded") is not None:
        clean["year_founded"] = _integer(
            value["year_founded"], field="settings.year_founded", minimum=1800, maximum=2100
        )
    elif section_type in {"featured_projects", "featured_apartments"}:
        mode = value.get("mode", "manual")
        if mode not in ("manual", "active", "newest"):
            raise err.ValidationError(
                "Selection mode is invalid.",
                details=[{"field": "settings.mode", "code": "invalid_choice"}],
            )
        clean["mode"] = mode
        clean["limit"] = _integer(
            value.get("limit", 6), field="settings.limit", minimum=1, maximum=12
        )
        sort = value.get("sort", "newest")
        if sort not in ("newest", "name", "price_asc", "position"):
            raise err.ValidationError(
                "Sort mode is invalid.",
                details=[{"field": "settings.sort", "code": "invalid_choice"}],
            )
        clean["sort"] = sort
        if section_type == "featured_apartments":
            for flag in ("show_price", "show_area", "show_status"):
                clean[flag] = bool(value.get(flag, True))
    elif section_type == "statistics":
        mode = value.get("mode", "derived")
        if mode not in ("derived", "manual"):
            raise err.ValidationError(
                "Statistics mode is invalid.",
                details=[{"field": "settings.mode", "code": "invalid_choice"}],
            )
        clean["mode"] = mode
        items = value.get("items", [])
        if not isinstance(items, list) or len(items) > 8:
            raise err.ValidationError(
                "Statistics items are invalid.",
                details=[{"field": "settings.items", "code": "max_items"}],
            )
        normalized = []
        for index, item in enumerate(items):
            if not isinstance(item, dict) or set(item) - {"key", "value", "prefix", "suffix"}:
                raise err.ValidationError(
                    "Statistic item is invalid.",
                    details=[{"field": f"settings.items.{index}", "code": "invalid_item"}],
                )
            normalized.append(
                {
                    "key": validate_plain_text(
                        item.get("key", ""), field=f"settings.items.{index}.key", maximum=40
                    ),
                    "value": _integer(
                        item.get("value"),
                        field=f"settings.items.{index}.value",
                        minimum=0,
                        maximum=1_000_000_000,
                    ),
                    "prefix": validate_plain_text(
                        item.get("prefix", ""), field=f"settings.items.{index}.prefix", maximum=12
                    ),
                    "suffix": validate_plain_text(
                        item.get("suffix", ""), field=f"settings.items.{index}.suffix", maximum=12
                    ),
                }
            )
        clean["items"] = normalized
    elif section_type == "advantages":
        items = value.get("items", [])
        if not isinstance(items, list) or len(items) > 12:
            raise err.ValidationError(
                "Advantage items are invalid.",
                details=[{"field": "settings.items", "code": "max_items"}],
            )
        normalized = []
        for index, item in enumerate(items):
            if not isinstance(item, dict) or set(item) - {"key", "icon"}:
                raise err.ValidationError(
                    "Advantage item is invalid.",
                    details=[{"field": f"settings.items.{index}", "code": "invalid_item"}],
                )
            if item.get("icon") not in ICON_ALLOWLIST:
                raise err.ValidationError(
                    "Icon is not allowed.",
                    details=[{"field": f"settings.items.{index}.icon", "code": "invalid_icon"}],
                )
            normalized.append(
                {
                    "key": validate_plain_text(
                        item.get("key", ""), field=f"settings.items.{index}.key", maximum=40
                    ),
                    "icon": item["icon"],
                }
            )
        clean["items"] = normalized
    return clean


def validate_translation_items(section_type: str, value: Any) -> list[dict[str, str]]:
    if value is None or value == "" or value == []:
        return []
    if section_type not in {"statistics", "advantages"}:
        raise err.ValidationError(
            "This section does not accept translated items.",
            details=[{"field": "items", "code": "not_allowed"}],
        )
    if not isinstance(value, list) or len(value) > 12:
        raise err.ValidationError(
            "Translated items are invalid.", details=[{"field": "items", "code": "max_items"}]
        )
    clean = []
    for index, item in enumerate(value):
        allowed = (
            {"key", "label"} if section_type == "statistics" else {"key", "title", "description"}
        )
        if not isinstance(item, dict) or set(item) - allowed:
            raise err.ValidationError(
                "Translated item is invalid.",
                details=[{"field": f"items.{index}", "code": "invalid_item"}],
            )
        normalized = {
            "key": validate_plain_text(item.get("key", ""), field=f"items.{index}.key", maximum=40)
        }
        if section_type == "statistics":
            normalized["label"] = validate_plain_text(
                item.get("label", ""), field=f"items.{index}.label", maximum=100
            )
        else:
            normalized["title"] = validate_plain_text(
                item.get("title", ""), field=f"items.{index}.title", maximum=120
            )
            normalized["description"] = validate_plain_text(
                item.get("description", ""),
                field=f"items.{index}.description",
                maximum=500,
            )
        clean.append(normalized)
    return clean
