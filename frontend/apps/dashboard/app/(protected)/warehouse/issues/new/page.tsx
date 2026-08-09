"use client";

// Дархости додани мавод: анбор + лоиҳа + сатрҳо (мавод, миқдор, воҳид).

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { MaterialIssueCreateBody, MaterialIssueLineWriteBody } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  WarehouseErrorState,
  WarehouseField,
  WarehouseGuard,
  WarehousePageHeader,
  controlStyle,
  useWarehouseError,
  useWarehouseMutation,
  warehouseColors,
} from "../../../../features/warehouse/shared";
import { NON_FIELD_KEY } from "../../../../features/warehouse/shared/errors";
import {
  useMaterialOptions,
  useUnits,
  useWarehouseOptions,
} from "../../../../features/warehouse/hooks";
import { WAREHOUSE_PERMISSIONS, warehouseRoutes } from "../../../../features/warehouse/constants";

interface DraftLine {
  material: string;
  quantity: string;
  unit: string;
}

const EMPTY_LINE: DraftLine = { material: "", quantity: "", unit: "" };

function lineComplete(line: DraftLine): boolean {
  return line.material !== "" && line.unit !== "" && /^\d+(\.\d+)?$/.test(line.quantity.trim());
}

function IssueNewContent() {
  const { t } = useLocale();
  const { client } = useAuth();
  const router = useRouter();
  const errors = useWarehouseError();

  const warehouses = useWarehouseOptions();
  const materials = useMaterialOptions();
  const units = useUnits();

  const [warehouse, setWarehouse] = useState("");
  const [project, setProject] = useState("");
  const [task, setTask] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([{ ...EMPTY_LINE }]);

  const create = useWarehouseMutation(
    (body: MaterialIssueCreateBody) => client.warehouse.materialIssues.create(body),
    { onSuccess: (issue) => router.push(warehouseRoutes.issue(issue.id)) }
  );
  const fieldErrors = errors.fieldErrors(create.error);

  const readyLines = useMemo(() => lines.filter(lineComplete), [lines]);
  const canSubmit = warehouse !== "" && project.trim() !== "" && readyLines.length > 0;

  const submit = () => {
    const body: MaterialIssueCreateBody = {
      warehouse,
      project: project.trim(),
      lines: readyLines.map(
        (line): MaterialIssueLineWriteBody => ({
          material: line.material,
          quantity: line.quantity.trim(),
          unit: line.unit,
        })
      ),
    };
    if (task.trim() !== "") body.task = task.trim();
    void create.mutate(body);
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <WarehousePageHeader
        title={t("warehouse.issues.createTitle")}
        breadcrumbs={[
          { label: t("warehouse.common.moduleTitle"), href: warehouseRoutes.overview },
          { label: t("warehouse.issues.title"), href: warehouseRoutes.issues },
          { label: t("warehouse.issues.createTitle") },
        ]}
        backHref={warehouseRoutes.issues}
      />

      <form
        className="stack"
        style={{ gap: 14, maxWidth: 760 }}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <WarehouseField
          label={t("warehouse.issues.field.warehouse")}
          htmlFor="issue-warehouse"
          required
          error={fieldErrors.warehouse}
        >
          {({ describedBy, invalid }) => (
            <select
              id="issue-warehouse"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={warehouse}
              onChange={(event) => setWarehouse(event.target.value)}
            >
              <option value="">{t("warehouse.common.none")}</option>
              {(warehouses.data?.results ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {`${item.code} — ${item.name}`}
                </option>
              ))}
            </select>
          )}
        </WarehouseField>

        <WarehouseField
          label={t("warehouse.issues.field.project")}
          htmlFor="issue-project"
          required
          error={fieldErrors.project}
        >
          {({ describedBy, invalid }) => (
            <input
              id="issue-project"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={project}
              onChange={(event) => setProject(event.target.value)}
            />
          )}
        </WarehouseField>

        <WarehouseField
          label={t("warehouse.issues.field.task")}
          htmlFor="issue-task"
          error={fieldErrors.task}
        >
          {({ describedBy, invalid }) => (
            <input
              id="issue-task"
              type="text"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={task}
              onChange={(event) => setTask(event.target.value)}
            />
          )}
        </WarehouseField>

        <p style={{ margin: 0, fontWeight: 600 }}>{t("warehouse.common.lines")}</p>

        {lines.map((line, index) => (
          <div key={index} className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
            <WarehouseField
              label={t("warehouse.issues.line.material")}
              htmlFor={`issue-line-material-${index}`}
              required
              style={{ flex: "2 1 220px" }}
            >
              {({ describedBy, invalid }) => (
                <select
                  id={`issue-line-material-${index}`}
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={line.material}
                  onChange={(event) =>
                    setLines((previous) =>
                      previous.map((item, i) =>
                        i === index ? { ...item, material: event.target.value } : item
                      )
                    )
                  }
                >
                  <option value="">{t("warehouse.common.none")}</option>
                  {(materials.data?.results ?? []).map((material) => (
                    <option key={material.id} value={material.id}>
                      {`${material.sku} — ${material.name}`}
                    </option>
                  ))}
                </select>
              )}
            </WarehouseField>

            <WarehouseField
              label={t("warehouse.issues.line.quantity")}
              htmlFor={`issue-line-quantity-${index}`}
              required
              style={{ flex: "1 1 130px" }}
            >
              {({ describedBy, invalid }) => (
                <input
                  id={`issue-line-quantity-${index}`}
                  type="text"
                  inputMode="decimal"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={line.quantity}
                  onChange={(event) =>
                    setLines((previous) =>
                      previous.map((item, i) =>
                        i === index ? { ...item, quantity: event.target.value } : item
                      )
                    )
                  }
                />
              )}
            </WarehouseField>

            <WarehouseField
              label={t("warehouse.common.unit")}
              htmlFor={`issue-line-unit-${index}`}
              required
              style={{ flex: "1 1 140px" }}
            >
              {({ describedBy, invalid }) => (
                <select
                  id={`issue-line-unit-${index}`}
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={line.unit}
                  onChange={(event) =>
                    setLines((previous) =>
                      previous.map((item, i) =>
                        i === index ? { ...item, unit: event.target.value } : item
                      )
                    )
                  }
                >
                  <option value="">{t("warehouse.common.none")}</option>
                  {(units.data?.results ?? []).map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {`${unit.code} — ${unit.name}`}
                    </option>
                  ))}
                </select>
              )}
            </WarehouseField>

            <button
              type="button"
              className="bhw-focusable"
              onClick={() => setLines((previous) => previous.filter((_item, i) => i !== index))}
              disabled={lines.length === 1}
            >
              {t("warehouse.common.removeLine")}
            </button>
          </div>
        ))}

        <div className="row" style={{ gap: 8 }}>
          <button
            type="button"
            className="bhw-focusable"
            onClick={() => setLines((previous) => [...previous, { ...EMPTY_LINE }])}
          >
            {t("warehouse.common.addLine")}
          </button>
        </div>

        {create.error !== null && create.error !== undefined ? (
          <WarehouseErrorState
            variant={errors.isBusinessRule(create.error) ? "businessRule" : "error"}
            message={fieldErrors[NON_FIELD_KEY] ?? errors.message(create.error)}
            requestId={errors.requestId(create.error)}
            requiredPermission={errors.requiredPermission(create.error)}
            compact
          />
        ) : null}

        <div className="row" style={{ gap: 8 }}>
          <button
            type="submit"
            className="bhw-focusable"
            disabled={create.loading || !canSubmit}
            style={{
              padding: "8px 16px",
              borderRadius: 8,
              background: warehouseColors.accent,
              color: "#fff",
              fontWeight: 600,
              border: `1px solid ${warehouseColors.accent}`,
              cursor: "pointer",
            }}
          >
            {create.loading ? t("warehouse.common.saving") : t("warehouse.common.create")}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function WarehouseIssueNewPage() {
  return (
    <WarehouseGuard code={WAREHOUSE_PERMISSIONS.issue}>
      <IssueNewContent />
    </WarehouseGuard>
  );
}
