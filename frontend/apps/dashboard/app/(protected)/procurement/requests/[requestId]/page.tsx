"use client";

// Тафсилоти дархости харид: сатрҳо, амалҳои lifecycle (аз рӯи status +
// permission), занҷири тасдиқ ва коркарди 409/422.

import { useParams } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  PurchaseRequest,
  PurchaseRequestLine,
  PurchaseRequestStatus,
} from "@buildhub/types/src/procurement";
import { useLocale } from "../../../../locale";
import {
  PROCUREMENT_NAMESPACES,
  ProcurementDialog,
  ProcurementErrorState,
  ProcurementField,
  ProcurementGuard,
  ProcurementLoadingState,
  ProcurementPageHeader,
  ProcurementStatusBadge,
  ProcurementTable,
  ProcurementVersionConflictDialog,
  controlStyle,
  dateText,
  decimalText,
  isForbiddenError,
  isNotFoundError,
  panelStyle,
  procurementColors,
  materialLabel,
  nameResolver,
  procurementRoutes,
  requestActionsFor,
  shortId,
  useProcurementError,
  useProcurementMaterialOptions,
  useProcurementMutation,
  usePurchaseRequest,
  type ProcurementActionSpec,
  type ProcurementColumn,
  type RequestAction,
} from "../../../../features/procurement";

/**
 * Занҷири МУҚАРРАРИИ тасдиқ. Ин танҳо НАМОИШ аст: гузаришҳо дар backend
 * ҳисоб мешаванд; ҳолатҳои хотимавии рад/бекор алоҳида нишон дода мешаванд.
 */
const APPROVAL_CHAIN: readonly PurchaseRequestStatus[] = [
  "draft",
  "submitted",
  "in_review",
  "approved",
  "partially_sourced",
  "fully_sourced",
  "closed",
];

function ApprovalTimeline({ status }: { status: PurchaseRequestStatus }) {
  const { t } = useLocale();
  const currentIndex = APPROVAL_CHAIN.indexOf(status);
  const terminal = currentIndex === -1;

  return (
    <section className="stack" style={{ ...panelStyle, gap: 10 }}>
      <h2 style={{ margin: 0, fontSize: 16 }}>{t("procurement.requests.timelineTitle")}</h2>
      <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 6 }}>
        {APPROVAL_CHAIN.map((step, index) => {
          const passed = !terminal && index <= currentIndex;
          const current = !terminal && index === currentIndex;
          return (
            <li key={step} className="row" style={{ gap: 8, alignItems: "center" }}>
              <span
                aria-hidden="true"
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 999,
                  background: passed
                    ? procurementColors.accent
                    : procurementColors.borderStrong,
                }}
              />
              <span
                style={{
                  fontSize: 13,
                  fontWeight: current ? 700 : 400,
                  color: passed ? procurementColors.text : procurementColors.textMuted,
                }}
                aria-current={current ? "step" : undefined}
              >
                {t(`${PROCUREMENT_NAMESPACES.requestStatus}.${step}`)}
              </span>
            </li>
          );
        })}
      </ol>
      {terminal ? (
        <ProcurementStatusBadge
          code={status}
          namespace={PROCUREMENT_NAMESPACES.requestStatus}
        />
      ) : null}
    </section>
  );
}

function RequestActions({
  request,
  onUpdated,
  onReload,
}: {
  request: PurchaseRequest;
  onUpdated: (next: PurchaseRequest) => void;
  onReload: () => void;
}) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useProcurementError();

  const [pendingSpec, setPendingSpec] = useState<ProcurementActionSpec<RequestAction> | null>(
    null
  );
  const [reason, setReason] = useState("");

  const mutation = useProcurementMutation(
    (spec: ProcurementActionSpec<RequestAction>) =>
      client.procurement.purchaseRequests[spec.action](
        request.id,
        reason === "" ? {} : { reason },
        request.row_version
      ),
    {
      onSuccess: (next) => {
        onUpdated(next);
        setPendingSpec(null);
        setReason("");
      },
    }
  );

  const actions = requestActionsFor(request.status, hasPermission);
  if (actions.length === 0) return null;

  return (
    <>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        {actions.map((spec) => (
          <button
            key={spec.action}
            type="button"
            className="bhp-focusable"
            onClick={() => {
              mutation.reset();
              setReason("");
              setPendingSpec(spec);
            }}
            style={
              spec.danger
                ? { borderColor: procurementColors.danger, color: procurementColors.danger }
                : undefined
            }
          >
            {t(spec.labelKey)}
          </button>
        ))}
      </div>

      <ProcurementDialog
        open={pendingSpec !== null && !errors.isStale(mutation.error)}
        title={pendingSpec ? t(pendingSpec.labelKey) : ""}
        danger={pendingSpec?.danger === true}
        pending={mutation.loading}
        // 422-и гузариш ҳамин ҷо graceful нишон дода мешавад.
        error={
          mutation.error === null || errors.isStale(mutation.error)
            ? null
            : errors.message(mutation.error)
        }
        confirmDisabled={pendingSpec?.requiresReason === true && reason.trim() === ""}
        onConfirm={() => {
          if (pendingSpec !== null) void mutation.mutate(pendingSpec);
        }}
        onCancel={() => {
          setPendingSpec(null);
          setReason("");
          mutation.reset();
        }}
      >
        <ProcurementField
          label={
            pendingSpec?.requiresReason === true
              ? t("procurement.common.reason")
              : t("procurement.common.reasonOptional")
          }
          htmlFor="request-action-reason"
          required={pendingSpec?.requiresReason === true}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="request-action-reason"
              rows={2}
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </ProcurementField>
      </ProcurementDialog>

      <ProcurementVersionConflictDialog
        error={mutation.error}
        onReload={() => {
          mutation.reset();
          setPendingSpec(null);
          onReload();
        }}
        onDismiss={mutation.reset}
      />
    </>
  );
}

function RequestDetailContent({ requestId }: { requestId: string }) {
  const { t } = useLocale();
  const errors = useProcurementError();
  const detail = usePurchaseRequest(requestId);

  // Ном ба ҷои порчаи UUID — serializer танҳо ID медиҳад.
  const materials = useProcurementMaterialOptions();
  const materialName = nameResolver(materials.data?.results ?? [], materialLabel);

  const request = detail.data;

  if (detail.loading && request === null) return <ProcurementLoadingState rows={6} />;

  if (request === null) {
    const notFound = isNotFoundError(detail.error);
    const forbidden = isForbiddenError(detail.error);
    return (
      <ProcurementErrorState
        variant={notFound ? "notFound" : forbidden ? "forbidden" : "error"}
        message={errors.message(detail.error)}
        requestId={errors.requestId(detail.error)}
        requiredPermission={errors.requiredPermission(detail.error)}
        onRetry={notFound || forbidden ? undefined : detail.reload}
      />
    );
  }

  const lineColumns: ReadonlyArray<ProcurementColumn<PurchaseRequestLine>> = [
    {
      key: "material",
      header: t("procurement.requests.line.material"),
      render: (row) => materialName(row.material),
    },
    {
      key: "quantity",
      header: t("procurement.requests.line.quantity"),
      numeric: true,
      render: (row) => row.quantity,
    },
    {
      key: "estimated_price",
      header: t("procurement.requests.line.estimatedPrice"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => decimalText(row.estimated_price, t("procurement.common.notSet")),
    },
    {
      key: "sourced_quantity",
      header: t("procurement.requests.line.sourcedQuantity"),
      numeric: true,
      render: (row) => row.sourced_quantity,
    },
    {
      key: "note",
      header: t("procurement.requests.line.note"),
      hideOnMobile: true,
      render: (row) => (row.note === "" ? "—" : row.note),
    },
  ];

  const title = request.number === "" ? shortId(request.id) : request.number;
  const editable = request.status === "draft" || request.status === "rejected";

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ProcurementPageHeader
        title={title}
        subtitle={t("procurement.requests.subtitle")}
        breadcrumbs={[
          { label: t("procurement.common.moduleTitle"), href: procurementRoutes.home },
          { label: t("procurement.requests.title"), href: procurementRoutes.requests },
          { label: title },
        ]}
        backHref={procurementRoutes.requests}
        badges={
          <>
            <ProcurementStatusBadge
              code={request.status}
              namespace={PROCUREMENT_NAMESPACES.requestStatus}
            />
            <ProcurementStatusBadge
              code={request.priority}
              namespace={PROCUREMENT_NAMESPACES.priority}
            />
          </>
        }
        meta={
          <>
            <span>
              {`${t("procurement.requests.field.requiredDate")}: ${dateText(request.required_date)}`}
            </span>
            <span>
              {`${t("procurement.requests.field.totalEstimated")}: ${request.total_estimated}`}
            </span>
            {request.cancel_reason !== "" ? (
              <span>
                {`${t("procurement.requests.field.cancelReason")}: ${request.cancel_reason}`}
              </span>
            ) : null}
          </>
        }
        actions={
          <RequestActions
            request={request}
            onUpdated={(next) => detail.setData(next)}
            onReload={detail.reload}
          />
        }
      />

      {!editable ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("procurement.requests.hint.editableOnlyDraft")}
        </p>
      ) : (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("procurement.requests.hint.lineResetsApproval")}
        </p>
      )}

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("procurement.common.lines")}</h2>
        <ProcurementTable
          caption={t("procurement.common.lines")}
          columns={lineColumns}
          rows={request.lines}
          rowKey={(row) => row.id}
        />
        <p style={{ margin: 0, fontSize: 14, fontWeight: 700, textAlign: "right" }}>
          {`${t("procurement.common.total")}: ${request.total_estimated}`}
        </p>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("procurement.common.serverTotalsHint")}
        </p>
      </section>

      <ApprovalTimeline status={request.status} />
    </div>
  );
}

export default function ProcurementRequestDetailPage() {
  const params = useParams();
  const raw = params.requestId;
  const requestId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  return (
    <ProcurementGuard>
      <RequestDetailContent requestId={requestId} />
    </ProcurementGuard>
  );
}
