"use client";

// Шаблони рӯйхати санҷиши супоридан — `/settings/handover`
// (`/customers/handover-templates/` ва `/customers/handover-template-items/`).
//
// *** ЧАРО ИН ЭКРАН ПАЙДО ШУД ***
// `HandoverChecklistTemplate` аз рӯзи сохта шуданаш ТАНҲО аз `seed_portal`
// сохта мешуд: на endpoint, на UI. Дар ҳар ширкати ВОҚЕӢ (яъне бе seed-и
// намоишӣ) `POST /customers/handovers/{id}/checklist/` бо 201 ҷавоб медод ва
// рӯйхати ХОЛӢ месохт. Санҷиши супоридан — ядрои тамоми ҷараён — маънои худро
// гум мекард: нуқс аз куҷо ёфта мешавад, агар ҳеҷ банде барои санҷидан
// набошад?
//
// *** ЧАРО ҲАМИН САҲИФА, НА САҲИФАИ НАВ ***
// `/settings/handover` аллакай сиёсати супоридани ШИРКАТро идора мекунад
// (`PortalHandoverPolicy`). Шаблон ҳамон табиатро дорад: танзими сатҳи ширкат
// бо ҳамон ду иҷозат (`customers.view` барои хониш,
// `customers.manage_handover` барои навишт). Саҳифаи ҷудо ҳамон гейт, ҳамон
// навигатсия ва ҳамон луғатро такрор мекард.
//
// *** ЧАРО ТАРТИБ БО ДУ ТУГМА, НА DRAG-AND-DROP ***
// Backend `POST …/reorder-items/`-ро бо `expected_version`-и ҲАР банд қабул
// мекунад (ҳамон қарордоди `public-floors/reorder`). Ду тугмаи «боло/поён»
// маҳз ҳамон қарордодро ба таври дастрас (клавиатура, screen reader) иҷро
// мекунанд ва ҳеҷ ҳолати «нимкашидашуда»-и маҳаллӣ намесозанд, ки бо 409
// нобуд шавад.
//
// *** ҲЕҶ ВАЛИДАТСИЯИ ТАКРОРӢ ***
// Ягонагии `code`/`key`, як пешфарз ба як доира ва ҳимояи шаблони пешфарз
// ҳама дар СЕРВЕР меистанд. Ин ҷо танҳо `required` ва матни хатои СЕРВЕР.

import { useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  Paginated,
  StaffHandoverTemplate,
  StaffHandoverTemplateItem,
  StaffHandoverTemplateReorderItem,
} from "@buildhub/types";
import {
  CUSTOMERS_PERMISSIONS,
  CustomersDialog,
  CustomersEmptyState,
  CustomersErrorState,
  CustomersField,
  CustomersLoadingState,
  CustomersPanel,
  CustomersStatusBadge,
  CustomersTable,
  CustomersVersionConflictDialog,
  checkboxStyle,
  controlStyle,
  useCustomersError,
  useCustomersMutation,
  useCustomersQuery,
  useCustomersText,
  type CustomersColumn,
} from "./shared";
import { SaasFeatureLockedState, isFeatureLockedError } from "../saas/shared/feature-locked";

/** Ҳолати шакли «шаблони нав». */
interface TemplateDraft {
  name: string;
  code: string;
  description: string;
  is_default: boolean;
}

/** Ҳолати шакли «банди нав». */
interface ItemDraft {
  key: string;
  title: string;
  requires_reading: boolean;
}

const EMPTY_TEMPLATE: TemplateDraft = {
  name: "",
  code: "",
  description: "",
  is_default: false,
};

const EMPTY_ITEM: ItemDraft = { key: "", title: "", requires_reading: false };

/**
 * Коди хатои «шаблони пешфарз нест карда намешавад».
 *
 * Сервер онро ҳамчун `409 conflict` бо `details.reason` медиҳад — коди НАВи
 * хато сохта нашуд, зеро реестри хатоҳо се ҷой дорад ва як қоидаи ҳолатӣ
 * кушодани ҳар серо асоснок намекунад.
 */
const DEFAULT_PROTECTED = "default_template_protected";

function isDefaultProtected(error: unknown): boolean {
  // `ApiClientError.details` МУСТАҚИМ аст (на `payload.details`) — ниг.
  // `packages/api-client/src/index.ts`.
  const details = (error as { details?: unknown } | null)?.details;
  if (details === null || details === undefined || typeof details !== "object") return false;
  if (Array.isArray(details)) return false;
  return (details as { reason?: unknown }).reason === DEFAULT_PROTECTED;
}

export function HandoverTemplatesView() {
  const { ct } = useCustomersText();
  const { client, hasPermission } = useAuth();
  const errors = useCustomersError();

  const canManage = hasPermission(CUSTOMERS_PERMISSIONS.manageHandover);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [templateDraft, setTemplateDraft] = useState<TemplateDraft | null>(null);
  const [itemDraft, setItemDraft] = useState<ItemDraft | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<StaffHandoverTemplate | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StaffHandoverTemplate | null>(null);

  const templates = useCustomersQuery<Paginated<StaffHandoverTemplate>>(() =>
    client.customerPortal.staff.handoverTemplates.list()
  );

  const rows = useMemo(() => templates.data?.results ?? [], [templates.data]);

  // Интихоб аз ҶАВОБИ сервер ҳисоб мешавад, на дар ҳолати маҳаллӣ нусхабардорӣ
  // — вагарна пас аз ҳар навсозӣ ду ҳақиқат пайдо мешуд.
  const selected = useMemo(
    () => rows.find((row) => row.id === selectedId) ?? rows[0] ?? null,
    [rows, selectedId]
  );

  const afterChange = () => {
    templates.reload();
  };

  const createTemplate = useCustomersMutation(
    (draft: TemplateDraft) =>
      client.customerPortal.staff.handoverTemplates.create({
        name: draft.name,
        code: draft.code,
        description: draft.description,
        is_default: draft.is_default,
      }),
    {
      onSuccess: (row) => {
        setTemplateDraft(null);
        setSelectedId(row.id);
        afterChange();
      },
    }
  );

  const makeDefault = useCustomersMutation(
    (row: StaffHandoverTemplate) =>
      client.customerPortal.staff.handoverTemplates.update(
        row.id,
        { is_default: true },
        row.row_version
      ),
    { onSuccess: afterChange }
  );

  const archive = useCustomersMutation(
    (row: StaffHandoverTemplate) =>
      client.customerPortal.staff.handoverTemplates.archive(row.id, row.row_version),
    {
      onSuccess: () => {
        setArchiveTarget(null);
        afterChange();
      },
    }
  );

  const restore = useCustomersMutation(
    (row: StaffHandoverTemplate) =>
      client.customerPortal.staff.handoverTemplates.restore(row.id, row.row_version),
    { onSuccess: afterChange }
  );

  const remove = useCustomersMutation(
    (row: StaffHandoverTemplate) =>
      client.customerPortal.staff.handoverTemplates.remove(row.id, row.row_version),
    {
      onSuccess: () => {
        setDeleteTarget(null);
        setSelectedId(null);
        afterChange();
      },
    }
  );

  const addItem = useCustomersMutation(
    (templateId: string, draft: ItemDraft) =>
      client.customerPortal.staff.handoverTemplates.addItem({
        template: templateId,
        key: draft.key,
        title: draft.title,
        requires_reading: draft.requires_reading,
      }),
    {
      onSuccess: () => {
        setItemDraft(null);
        afterChange();
      },
    }
  );

  const removeItem = useCustomersMutation(
    (item: StaffHandoverTemplateItem) =>
      client.customerPortal.staff.handoverTemplates.removeItem(item.id, item.row_version),
    { onSuccess: afterChange }
  );

  const reorder = useCustomersMutation(
    (templateId: string, items: StaffHandoverTemplateReorderItem[]) =>
      client.customerPortal.staff.handoverTemplates.reorderItems(templateId, { items }),
    { onSuccess: afterChange }
  );

  if (templates.loading && templates.data === null) {
    return <CustomersLoadingState rows={4} />;
  }

  if (templates.error !== null) {
    if (isFeatureLockedError(templates.error)) {
      return <SaasFeatureLockedState requestId={errors.requestId(templates.error)} />;
    }
    return (
      <CustomersErrorState
        variant={errors.isForbidden(templates.error) ? "forbidden" : "error"}
        message={errors.message(templates.error)}
        requestId={errors.requestId(templates.error)}
        requiredPermission={errors.requiredPermission(templates.error)}
        onRetry={templates.reload}
      />
    );
  }

  const pending =
    createTemplate.loading ||
    makeDefault.loading ||
    archive.loading ||
    restore.loading ||
    remove.loading ||
    addItem.loading ||
    removeItem.loading ||
    reorder.loading;

  /**
   * Ду банди ҳамсояро ҷой иваз мекунад.
   *
   * Ҳарду сатр бо `expected_version`-и ХУДашон фиристода мешаванд: сервер
   * ҳар яке аз онҳоро ҷудо месанҷад ва ихтилофи браузери дигар 409 медиҳад.
   */
  const swap = (items: readonly StaffHandoverTemplateItem[], index: number, delta: number) => {
    const other = index + delta;
    if (selected === null || other < 0 || other >= items.length) return;
    const a = items[index];
    const b = items[other];
    if (a === undefined || b === undefined) return;
    void reorder.mutate(selected.id, [
      { item: a.id, sort_order: b.sort_order, expected_version: a.row_version },
      { item: b.id, sort_order: a.sort_order, expected_version: b.row_version },
    ]);
  };

  const templateColumns: ReadonlyArray<CustomersColumn<StaffHandoverTemplate>> = [
    {
      key: "name",
      header: ct("customers.handoverTemplate.column.name"),
      render: (row) => (
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          aria-label={`${ct("customers.handoverTemplate.action.select")}: ${row.name}`}
          aria-pressed={selected?.id === row.id}
          onClick={() => setSelectedId(row.id)}
          style={{
            background: "transparent",
            border: 0,
            padding: 0,
            font: "inherit",
            fontWeight: selected?.id === row.id ? 700 : 500,
            textDecoration: "underline",
            cursor: "pointer",
            width: "auto",
          }}
        >
          {row.name}
        </button>
      ),
    },
    {
      key: "code",
      header: ct("customers.handoverTemplate.column.code"),
      render: (row) => <code>{row.code}</code>,
    },
    {
      key: "scope",
      header: ct("customers.handoverTemplate.column.scope"),
      hideOnMobile: true,
      render: (row) =>
        row.project === null ? ct("customers.handoverTemplate.scope.company") : row.project_name,
    },
    {
      key: "items",
      header: ct("customers.handoverTemplate.column.items"),
      numeric: true,
      render: (row) => row.items_count,
    },
    {
      key: "state",
      header: ct("customers.handoverTemplate.column.state"),
      render: (row) => (
        <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          {row.is_default ? (
            <CustomersStatusBadge
              label={ct("customers.handoverTemplate.state.default")}
              tone="success"
            />
          ) : null}
          <CustomersStatusBadge
            label={ct(
              row.archived_at === null
                ? "customers.handoverTemplate.state.active"
                : "customers.handoverTemplate.state.archived"
            )}
            tone={row.archived_at === null ? "info" : "muted"}
          />
        </span>
      ),
    },
    {
      key: "actions",
      header: ct("customers.handoverTemplate.column.actions"),
      render: (row) => (
        <span className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          {!row.is_default && row.archived_at === null ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              disabled={!canManage || pending}
              onClick={() => void makeDefault.mutate(row)}
            >
              {ct("customers.handoverTemplate.action.makeDefault")}
            </button>
          ) : null}
          {row.archived_at === null ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              disabled={!canManage || pending}
              onClick={() => setArchiveTarget(row)}
            >
              {ct("customers.handoverTemplate.action.archive")}
            </button>
          ) : (
            <button
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              disabled={!canManage || pending}
              onClick={() => void restore.mutate(row)}
            >
              {ct("customers.handoverTemplate.action.restore")}
            </button>
          )}
          <button
            type="button"
            className="bh-btn"
            data-variant="ghost"
            data-size="sm"
            disabled={!canManage || pending}
            onClick={() => setDeleteTarget(row)}
          >
            {ct("customers.handoverTemplate.action.delete")}
          </button>
        </span>
      ),
    },
  ];

  const selectedItems = selected?.items ?? [];

  const itemColumns: ReadonlyArray<CustomersColumn<StaffHandoverTemplateItem>> = [
    {
      key: "order",
      header: "#",
      numeric: true,
      render: (row) => row.sort_order,
    },
    {
      key: "title",
      header: ct("customers.handoverTemplate.field.itemTitle"),
      render: (row) => row.title,
    },
    {
      key: "key",
      header: ct("customers.handoverTemplate.field.itemKey"),
      hideOnMobile: true,
      render: (row) => <code>{row.key}</code>,
    },
    {
      key: "reading",
      header: ct("customers.handoverTemplate.field.requiresReading"),
      render: (row) => ct(row.requires_reading ? "customers.common.yes" : "customers.common.no"),
    },
    {
      key: "actions",
      header: ct("customers.handoverTemplate.column.actions"),
      render: (row) => {
        const index = selectedItems.findIndex((candidate) => candidate.id === row.id);
        return (
          <span className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              aria-label={`${ct("customers.handoverTemplate.action.up")}: ${row.title}`}
              disabled={!canManage || pending || index <= 0}
              onClick={() => swap(selectedItems, index, -1)}
            >
              {ct("customers.handoverTemplate.action.up")}
            </button>
            <button
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              aria-label={`${ct("customers.handoverTemplate.action.down")}: ${row.title}`}
              disabled={!canManage || pending || index < 0 || index >= selectedItems.length - 1}
              onClick={() => swap(selectedItems, index, 1)}
            >
              {ct("customers.handoverTemplate.action.down")}
            </button>
            <button
              type="button"
              className="bh-btn"
              data-variant="ghost"
              data-size="sm"
              aria-label={`${ct("customers.handoverTemplate.action.delete")}: ${row.title}`}
              disabled={!canManage || pending}
              onClick={() => void removeItem.mutate(row)}
            >
              {ct("customers.handoverTemplate.action.delete")}
            </button>
          </span>
        );
      },
    },
  ];

  const createErrors = errors.fieldErrors(createTemplate.error);
  const itemErrors = errors.fieldErrors(addItem.error);

  const deleteError = remove.error;
  const deleteMessage = isDefaultProtected(deleteError)
    ? ct("customers.handoverTemplate.error.defaultProtected")
    : deleteError !== null && !errors.isStale(deleteError)
      ? errors.message(deleteError)
      : null;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CustomersPanel
        title={ct("customers.handoverTemplate.title")}
        actions={
          <button
            type="button"
            className="bh-btn"
            data-variant="primary"
            disabled={!canManage || pending}
            onClick={() => setTemplateDraft({ ...EMPTY_TEMPLATE })}
          >
            {ct("customers.handoverTemplate.action.create")}
          </button>
        }
      >
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {ct("customers.handoverTemplate.subtitle")}
        </p>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {ct("customers.handoverTemplate.snapshotHint")}
        </p>

        {canManage ? null : (
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            {ct("customers.handoverTemplate.readOnly")}
          </p>
        )}

        {rows.length === 0 ? (
          /*
            Ҳолати «шаблон нест» матни ХОСИ домен дорад, на «сабте нест»-и
            умумӣ: маҳз ин ҳолат буд, ки рӯйхати санҷиши ҳар супоридани навро
            холӣ мемонд ва ҳеҷ ҷо гуфта намешуд.
          */
          <CustomersEmptyState
            title={ct("customers.handoverTemplate.empty")}
            hint={ct("customers.handoverTemplate.emptyHint")}
          />
        ) : (
          <CustomersTable
            columns={templateColumns}
            rows={rows}
            rowKey={(row) => row.id}
            caption={ct("customers.handoverTemplate.caption")}
            loading={templates.loading}
          />
        )}

        {deleteMessage === null ? null : (
          <span role="alert" style={{ fontSize: 13, fontWeight: 600 }}>
            {deleteMessage}
          </span>
        )}
      </CustomersPanel>

      {selected === null ? null : (
        <CustomersPanel
          title={selected.name}
          actions={
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              disabled={!canManage || pending}
              onClick={() => setItemDraft({ ...EMPTY_ITEM })}
            >
              {ct("customers.handoverTemplate.action.addItem")}
            </button>
          }
        >
          {selectedItems.length === 0 ? (
            /*
              Ин матн аз «шаблон нест» ФАРҚ мекунад: ин ҷо шаблон ҳаст, вале
              банд надорад — амали дуруст «банд илова кунед» аст, на «шаблон
              созед». Ҳамон фарқро backend дар `template_state` медиҳад.
            */
            <CustomersEmptyState
              title={ct("customers.handoverTemplate.items.empty")}
              hint={ct("customers.handoverTemplate.items.emptyHint")}
            />
          ) : (
            <CustomersTable
              columns={itemColumns}
              rows={selectedItems}
              rowKey={(row) => row.id}
              caption={ct("customers.handoverTemplate.items.caption")}
              loading={reorder.loading}
            />
          )}
        </CustomersPanel>
      )}

      {/* --- диалоги «шаблони нав» --- */}
      <CustomersDialog
        open={templateDraft !== null}
        title={ct("customers.handoverTemplate.dialog.create")}
        confirmLabel={ct("customers.handoverTemplate.action.create")}
        pending={createTemplate.loading}
        error={
          createTemplate.error !== null && Object.keys(createErrors).length === 0
            ? errors.message(createTemplate.error)
            : null
        }
        confirmDisabled={
          templateDraft === null ||
          templateDraft.name.trim() === "" ||
          templateDraft.code.trim() === ""
        }
        onConfirm={
          templateDraft === null
            ? undefined
            : () => {
                void createTemplate.mutate(templateDraft);
              }
        }
        onCancel={() => {
          createTemplate.reset();
          setTemplateDraft(null);
        }}
      >
        {templateDraft === null ? null : (
          <div className="stack" style={{ gap: 12 }}>
            <CustomersField
              label={ct("customers.handoverTemplate.field.name")}
              htmlFor="handover-template-name"
              error={createErrors.name}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="handover-template-name"
                  value={templateDraft.name}
                  aria-describedby={describedBy}
                  style={controlStyle(invalid)}
                  onChange={(event) =>
                    setTemplateDraft({ ...templateDraft, name: event.target.value })
                  }
                />
              )}
            </CustomersField>

            <CustomersField
              label={ct("customers.handoverTemplate.field.code")}
              htmlFor="handover-template-code"
              hint={ct("customers.handoverTemplate.field.codeHint")}
              error={createErrors.code}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="handover-template-code"
                  value={templateDraft.code}
                  aria-describedby={describedBy}
                  style={controlStyle(invalid)}
                  onChange={(event) =>
                    setTemplateDraft({ ...templateDraft, code: event.target.value })
                  }
                />
              )}
            </CustomersField>

            <CustomersField
              label={ct("customers.handoverTemplate.field.description")}
              htmlFor="handover-template-description"
              error={createErrors.description}
            >
              {({ describedBy, invalid }) => (
                <textarea
                  id="handover-template-description"
                  rows={3}
                  value={templateDraft.description}
                  aria-describedby={describedBy}
                  style={controlStyle(invalid)}
                  onChange={(event) =>
                    setTemplateDraft({ ...templateDraft, description: event.target.value })
                  }
                />
              )}
            </CustomersField>

            <div className="stack" style={{ gap: 4 }}>
              <label className="row" style={{ gap: 8, alignItems: "center" }}>
                <input
                  type="checkbox"
                  checked={templateDraft.is_default}
                  style={checkboxStyle}
                  onChange={(event) =>
                    setTemplateDraft({ ...templateDraft, is_default: event.target.checked })
                  }
                />
                <span>{ct("customers.handoverTemplate.field.default")}</span>
              </label>
              <span className="muted" style={{ fontSize: 12 }}>
                {ct("customers.handoverTemplate.field.defaultHint")}
              </span>
            </div>
          </div>
        )}
      </CustomersDialog>

      {/* --- диалоги «банди нав» --- */}
      <CustomersDialog
        open={itemDraft !== null}
        title={ct("customers.handoverTemplate.dialog.addItem")}
        confirmLabel={ct("customers.handoverTemplate.action.addItem")}
        pending={addItem.loading}
        error={
          addItem.error !== null && Object.keys(itemErrors).length === 0
            ? errors.message(addItem.error)
            : null
        }
        confirmDisabled={
          itemDraft === null || itemDraft.key.trim() === "" || itemDraft.title.trim() === ""
        }
        onConfirm={
          itemDraft === null || selected === null
            ? undefined
            : () => {
                void addItem.mutate(selected.id, itemDraft);
              }
        }
        onCancel={() => {
          addItem.reset();
          setItemDraft(null);
        }}
      >
        {itemDraft === null ? null : (
          <div className="stack" style={{ gap: 12 }}>
            <CustomersField
              label={ct("customers.handoverTemplate.field.itemTitle")}
              htmlFor="handover-template-item-title"
              error={itemErrors.title}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="handover-template-item-title"
                  value={itemDraft.title}
                  aria-describedby={describedBy}
                  style={controlStyle(invalid)}
                  onChange={(event) => setItemDraft({ ...itemDraft, title: event.target.value })}
                />
              )}
            </CustomersField>

            <CustomersField
              label={ct("customers.handoverTemplate.field.itemKey")}
              htmlFor="handover-template-item-key"
              hint={ct("customers.handoverTemplate.field.itemKeyHint")}
              error={itemErrors.key}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="handover-template-item-key"
                  value={itemDraft.key}
                  aria-describedby={describedBy}
                  style={controlStyle(invalid)}
                  onChange={(event) => setItemDraft({ ...itemDraft, key: event.target.value })}
                />
              )}
            </CustomersField>

            <label className="row" style={{ gap: 8, alignItems: "center" }}>
              <input
                type="checkbox"
                checked={itemDraft.requires_reading}
                style={checkboxStyle}
                onChange={(event) =>
                  setItemDraft({ ...itemDraft, requires_reading: event.target.checked })
                }
              />
              <span>{ct("customers.handoverTemplate.field.requiresReading")}</span>
            </label>
          </div>
        )}
      </CustomersDialog>

      {/* --- тасдиқи бойгонӣ --- */}
      <CustomersDialog
        open={archiveTarget !== null}
        title={ct("customers.handoverTemplate.dialog.archive")}
        message={ct("customers.handoverTemplate.dialog.archiveHint")}
        confirmLabel={ct("customers.handoverTemplate.action.archive")}
        pending={archive.loading}
        error={
          archive.error !== null && !errors.isStale(archive.error)
            ? errors.message(archive.error)
            : null
        }
        onConfirm={
          archiveTarget === null
            ? undefined
            : () => {
                void archive.mutate(archiveTarget);
              }
        }
        onCancel={() => {
          archive.reset();
          setArchiveTarget(null);
        }}
      />

      {/* --- тасдиқи нестшавӣ --- */}
      <CustomersDialog
        open={deleteTarget !== null}
        danger
        title={ct("customers.handoverTemplate.dialog.delete")}
        message={ct("customers.handoverTemplate.dialog.deleteHint")}
        confirmLabel={ct("customers.handoverTemplate.action.delete")}
        pending={remove.loading}
        error={deleteMessage}
        onConfirm={
          deleteTarget === null
            ? undefined
            : () => {
                void remove.mutate(deleteTarget);
              }
        }
        onCancel={() => {
          remove.reset();
          setDeleteTarget(null);
        }}
      />

      {/*
        409 `stale_version` диалоги ЯГОНА дорад: ҳар мутатсия метавонад онро
        диҳад ва матни «маълумотро аз нав хонед» дар ҳама ҳолат якхела аст.
      */}
      <CustomersVersionConflictDialog
        error={
          [makeDefault.error, archive.error, restore.error, remove.error, reorder.error].find(
            (candidate) => candidate !== null && errors.isStale(candidate)
          ) ?? null
        }
        onReload={() => {
          makeDefault.reset();
          archive.reset();
          restore.reset();
          remove.reset();
          reorder.reset();
          templates.reload();
        }}
        onDismiss={() => {
          makeDefault.reset();
          archive.reset();
          restore.reset();
          remove.reset();
          reorder.reset();
        }}
      />
    </div>
  );
}
