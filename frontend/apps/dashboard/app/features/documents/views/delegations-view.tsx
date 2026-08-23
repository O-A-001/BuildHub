"use client";

// Саҳифаи ДЕЛЕГАТСИЯи тасдиқ — `/documents/delegations` (Phase 13).
//
// *** ДУ ДАРВОЗАИ ИҶОЗАТ ДАР ЯК САҲИФА ***
// `approval.delegate_manage` саҳифаро мекушояд ва маънои «ман супоришҳои
// ХУДРО супорида метавонам»-ро дорад. `approval.delegate_for_others` коди
// ҶУДОи пурқувват аст: бе он майдони «делегатор» БАСТА мемонад ва танҳо худи
// корбар интихоб мешавад. Ин ҳамон дарвозаест, ки `_ensure_may_delegate_for`
// дар сервер месанҷад — тугмаи кушода танҳо ба 403 мебурд.
//
// *** ДУ ХАТОИ 422-и МАХСУС ***
//   * `approval_delegation_invalid` — `details.reason` панҷ қимат дорад ва ҳар
//     яке қадами ДИГАРи ислоҳ талаб мекунад (делегати дигар / тартиби санаҳо /
//     тирезаи кӯтоҳтар / навъи дуруст / корбари фаъол). Паёми умумӣ корбарро
//     дар доира мегардонд;
//   * `approval_delegation_cycle` — коди ҶУДО ва маънои «ҷуфти дигар интихоб
//     кун». Омехтани онҳо ду ҳодисаи гуногунро як менамуд.
//
// *** 409 → ДИАЛОГИ КОНФЛИКТ ***
// `PATCH /delegations/{id}/` `expected_version`-и ҲАТМӢ дорад. Ду маъмур
// метавонанд ҳамзамон тирезаи як делегатсияро таҳрир кунанд ва охирин навишт
// рӯйхати пурраи `document_types`-ро иваз мекунад — бинобар ин «маҷбуран нигоҳ
// доштан» вуҷуд надорад, танҳо «аз нав бор кунед».

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { ApprovalDelegation, ApprovalKind, Membership, Paginated } from "@buildhub/types";
import { Button, IconAdd, IconClose, IconEdit, IconForward, bhColors } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { documentNavTrail } from "../navigation";
import {
  DELEGATION_STATE_TONES,
  DOCUMENT_PERMISSIONS,
  DocumentBadge,
  DocumentBanner,
  DocumentConflictDialog,
  DocumentDialog,
  DocumentEmptyState,
  DocumentErrorState,
  DocumentField,
  DocumentFilters,
  DocumentPageHeader,
  DocumentPagination,
  DocumentTable,
  EMPTY_TEXT,
  approvalKindKey,
  checkboxStyle,
  dateTimeText,
  documentControlStyle,
  monoStyle,
  newIdempotencyKey,
  useDocumentError,
  useDocumentList,
  useDocumentMutation,
  useDocumentQuery,
  type DocumentColumn,
} from "../shared";
import { DocumentSectionTabs, useDocumentTrail } from "./_chrome";

interface DelegationFilters {
  active: string;
  [key: string]: string;
}

const DEFAULT_FILTERS: DelegationFilters = { active: "" };

/**
 * Ҳолати НАМОИШИИ як делегатсия.
 *
 * `is_active` ва `is_live` ду саволи ГУНОГУНАНД ва ҳамин ҷо ба ЯК калима
 * табдил меёбанд. Делегатсияи фаъоли моҳи оянда ҳанӯз ҳеҷ супоришро
 * намекӯчонад — ва корбар бояд инро БУБИНАД, вагарна ӯ боварӣ ҳосил мекунад,
 * ки супоришҳояш аллакай мекӯчанд.
 */
function delegationState(row: ApprovalDelegation, now: number): string {
  if (!row.is_active) return "revoked";
  if (row.is_live) return "live";
  return Date.parse(row.ends_at) <= now ? "expired" : "scheduled";
}

export function DocumentDelegationsView() {
  const { client, hasPermission, me } = useAuth();
  const { t, locale } = useLocale();
  const errors = useDocumentError();
  const trail = useDocumentTrail(documentNavTrail);

  const canDelegateForOthers = hasPermission(DOCUMENT_PERMISSIONS.delegateForOthers);

  const list = useDocumentList<ApprovalDelegation, DelegationFilters>({
    defaults: DEFAULT_FILTERS,
    fetch: (params) =>
      client.documents.delegations.list({
        page: params.page,
        page_size: params.page_size,
        ...(params.active === "" ? {} : { is_active: params.active === "1" }),
      }),
  });

  /**
   * Аъзоёни ширкат барои интихобкунандаи делегат.
   *
   * Нокомии он саҳифаро НАМЕШИКАНАД: рӯйхат ҳамоно кор мекунад ва танҳо
   * формаи сохтан хомӯш мешавад — бе рӯйхати узвият ID-и делегатро дастӣ
   * навиштан ғайриимкон аст ва майдони «озод» танҳо ба 404 мебурд.
   */
  const membersQuery = useDocumentQuery<Paginated<Membership>>(() =>
    client.memberships({ page_size: 200 })
  );
  const members = membersQuery.data?.results ?? [];

  /**
   * Реестри навъҳои САБАД — маҳз он холигоҳест, ки то мавҷи W3-A майдони
   * `document_types`-ро истифоданашаванда мемонд.
   *
   * Дархост дар view-и АСОСӢ меравад, на дар диалог: ду диалог (сохтан ва
   * таҳрир) ҳамзамон дар дарахт ҳастанд ва ду нусхаи дархост месохтанд.
   */
  const approvalKinds = useDocumentQuery<ApprovalKind[]>(() =>
    client.documents.approvals.kinds()
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<ApprovalDelegation | null>(null);
  const [revoking, setRevoking] = useState<ApprovalDelegation | null>(null);
  const [conflict, setConflict] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const now = Date.now();

  const columns: DocumentColumn<ApprovalDelegation>[] = [
    {
      key: "delegator",
      header: t("documents.delegations.column.delegator"),
      render: (row) => (
        <span style={{ fontWeight: 500, color: bhColors.text }}>
          {row.delegator.display_name || EMPTY_TEXT}
        </span>
      ),
    },
    {
      key: "delegate",
      header: t("documents.delegations.column.delegate"),
      // Тир занҷири «кӣ → ба кӣ»-ро такрор мекунад; сарлавҳаи сутун маъноро мебарад.
      render: (row) => (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <span style={{ display: "inline-flex", color: bhColors.textSubtle }}>
            <IconForward size={14} />
          </span>
          <span style={{ fontWeight: 500, color: bhColors.text }}>
            {row.delegate.display_name || EMPTY_TEXT}
          </span>
        </span>
      ),
    },
    {
      key: "window",
      header: t("documents.delegations.column.window"),
      render: (row) => (
        <span>{`${dateTimeText(locale, row.starts_at)} — ${dateTimeText(locale, row.ends_at)}`}</span>
      ),
    },
    {
      key: "scope",
      header: t("documents.delegations.column.scope"),
      hideOnMobile: true,
      // Доираи ХОЛӢ маънои «ҲАМАИ навъҳо»-ро дорад — ин ҷои осонтарини
      // нофаҳмист ва аз ин рӯ матни ошкор мегирад, на сатри холӣ.
      // Кодҳо ба НОМ табдил меёбанд: `purchase_request` барои корбар матн нест.
      render: (row) =>
        row.document_types.length === 0 ? (
          <span>{t("documents.delegations.scopeAll")}</span>
        ) : (
          <span>
            {row.document_types
              .map((code) => {
                const key = approvalKindKey(code);
                const label = t(key);
                return label === key ? code : label;
              })
              .join(", ")}
          </span>
        ),
    },
    {
      key: "state",
      header: t("documents.delegations.column.state"),
      render: (row) => {
        const state = delegationState(row, now);
        return (
          <DocumentBadge
            code={state}
            label={t(`documents.delegations.state.${state}`)}
            toneMap={DELEGATION_STATE_TONES}
            title={t("documents.delegations.stateHint")}
          />
        );
      },
    },
    {
      key: "action",
      header: t("documents.delegations.column.action"),
      render: (row) =>
        row.is_active ? (
          <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            <Button
              variant="secondary"
              size="sm"
              className="bhd-focusable"
              icon={<IconEdit size={14} />}
              onClick={() => setEditing(row)}
              data-testid="documents-delegation-edit"
            >
              {t("documents.delegations.edit")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="bhd-focusable"
              icon={<IconClose size={14} />}
              onClick={() => setRevoking(row)}
              data-testid="documents-delegation-revoke"
            >
              {t("documents.delegations.revoke")}
            </Button>
          </span>
        ) : (
          <span className="muted">{t("documents.delegations.state.revoked")}</span>
        ),
    },
  ];

  const revoke = useDocumentMutation(
    async (row: ApprovalDelegation, comment: string) =>
      client.documents.delegations.revoke(
        row.id,
        { expected_version: row.row_version, reason: comment },
        newIdempotencyKey()
      ),
    {
      onSuccess: () => {
        setRevoking(null);
        setNotice(t("documents.delegations.revoked"));
        list.reload();
      },
      onStale: (error) => setConflict(error),
    }
  );

  return (
    <div className="stack" style={{ gap: 16 }}>
      <DocumentPageHeader
        title={t("documents.delegations.title")}
        subtitle={t("documents.delegations.subtitle")}
        breadcrumbs={trail}
        actions={
          <Button
            variant="primary"
            className="bhd-focusable"
            icon={<IconAdd size={16} />}
            onClick={() => setCreateOpen(true)}
            data-testid="documents-delegation-create"
          >
            {t("documents.delegations.create")}
          </Button>
        }
      />

      <DocumentSectionTabs />

      {/* Ду қоидаи меъмории backend, ки корбар бояд ОШКОРО бидонад. */}
      <DocumentBanner
        tone="info"
        title={t("documents.delegations.permissionNotice")}
        message={t("documents.delegations.chainNotice")}
        testId="documents-delegations-notice"
      />

      {!canDelegateForOthers ? (
        <DocumentBanner
          tone="neutral"
          title={t("documents.delegations.selfOnly")}
          message={t("documents.delegations.selfOnlyHint")}
          testId="documents-delegations-self-only"
        />
      ) : null}

      {notice ? (
        <DocumentBanner tone="success" title={notice} testId="documents-delegations-notice-ok" />
      ) : null}

      <DocumentFilters activeCount={list.activeFilterCount} onClear={list.clearFilters}>
        <DocumentField
          label={t("documents.delegations.filter.activeOnly")}
          htmlFor="documents-delegations-active"
        >
          {({ describedBy }) => (
            <input
              id="documents-delegations-active"
              type="checkbox"
              checked={list.filters.active === "1"}
              aria-describedby={describedBy}
              onChange={(event) => list.setFilters({ active: event.target.checked ? "1" : "" })}
              style={checkboxStyle}
            />
          )}
        </DocumentField>
      </DocumentFilters>

      {list.error ? (
        <DocumentErrorState
          variant={errors.isForbidden(list.error) ? "forbidden" : "error"}
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error)}
          requiredPermission={errors.requiredPermission(list.error) || null}
          onRetry={list.reload}
        />
      ) : list.items.length === 0 && !list.loading ? (
        <DocumentEmptyState
          title={t("documents.delegations.empty")}
          hint={t("documents.delegations.emptyHint")}
        />
      ) : (
        <>
          <DocumentTable
            columns={columns}
            rows={list.items}
            rowKey={(row) => row.id}
            caption={t("documents.delegations.tableCaption")}
            loading={list.loading}
          />
          <DocumentPagination
            page={list.page}
            pageCount={list.pageCount}
            count={list.count}
            pageSize={list.pageSize}
            onPage={list.setPage}
            disabled={list.loading}
          />
        </>
      )}

      <DelegationFormDialog
        open={createOpen}
        mode="create"
        members={members}
        kinds={approvalKinds.data ?? []}
        kindsFailed={approvalKinds.error !== null}
        currentUserId={me?.user.id ?? ""}
        canDelegateForOthers={canDelegateForOthers}
        onCancel={() => setCreateOpen(false)}
        onDone={() => {
          setCreateOpen(false);
          setNotice(t("documents.delegations.saved"));
          list.reload();
        }}
        onStale={(error) => setConflict(error)}
      />

      <DelegationFormDialog
        open={editing !== null}
        mode="edit"
        row={editing}
        members={members}
        kinds={approvalKinds.data ?? []}
        kindsFailed={approvalKinds.error !== null}
        currentUserId={me?.user.id ?? ""}
        canDelegateForOthers={canDelegateForOthers}
        onCancel={() => setEditing(null)}
        onDone={() => {
          setEditing(null);
          setNotice(t("documents.delegations.saved"));
          list.reload();
        }}
        onStale={(error) => setConflict(error)}
      />

      <DocumentDialog
        open={revoking !== null}
        title={t("documents.delegations.revokeTitle")}
        message={t("documents.delegations.revokeHint")}
        pending={revoke.loading}
        error={revoke.error === null ? null : errors.message(revoke.error)}
        confirmLabel={t("documents.delegations.revoke")}
        onConfirm={() => {
          if (revoking === null) return;
          void revoke.mutate(revoking, "");
        }}
        onCancel={() => {
          setRevoking(null);
          revoke.reset();
        }}
      />

      <DocumentConflictDialog
        error={conflict}
        onReload={() => {
          setConflict(null);
          list.reload();
        }}
        onDismiss={() => setConflict(null)}
      />
    </div>
  );
}

// =============================================================================
// Формаи сохтан/таҳрир
// =============================================================================

interface DelegationFormProps {
  open: boolean;
  mode: "create" | "edit";
  row?: ApprovalDelegation | null;
  members: readonly Membership[];
  /** Реестри навъҳои САБАД — `GET /documents/approval-kinds/`. */
  kinds: readonly ApprovalKind[];
  /** Каталог бор нашуд — доира хомӯшона ХОЛӢ мемонад ва матн инро мегӯяд. */
  kindsFailed: boolean;
  currentUserId: string;
  canDelegateForOthers: boolean;
  onCancel: () => void;
  onDone: () => void;
  onStale: (error: unknown) => void;
}

/**
 * Як форма барои ҳарду амал.
 *
 * *** ЧАРО ДАР РЕЖИМИ ТАҲРИР ДЕЛЕГАТОР ВА ДЕЛЕГАТ БАСТА МЕШАВАНД ***
 * `ApprovalDelegationUpdateSerializer` онҳоро УМУМАН қабул намекунад: ивази
 * «кӣ ба кӣ» делегатсияи ДИГАР аст ва бояд аудити худро дошта бошад. Майдони
 * кушода танҳо ба хомӯшона партофта шудани қимат мебурд.
 */
function DelegationFormDialog({
  open,
  mode,
  row = null,
  members,
  kinds,
  kindsFailed,
  currentUserId,
  canDelegateForOthers,
  onCancel,
  onDone,
  onStale,
}: DelegationFormProps) {
  const { client } = useAuth();
  const { t } = useLocale();
  const errors = useDocumentError();

  const selfMembership = useMemo(
    () => members.find((member) => member.user.id === currentUserId) ?? null,
    [members, currentUserId]
  );

  const [delegator, setDelegator] = useState("");
  const [delegate, setDelegate] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [reason, setReason] = useState("");
  const [scope, setScope] = useState<readonly string[]>([]);

  // Ҳар кушоиши нав аз майдони ТОЗА сар мешавад — вагарна қимати амали
  // гузашта ба амали навбатӣ мечаспид.
  useEffect(() => {
    if (!open) return;
    if (mode === "edit" && row !== null) {
      setDelegator(row.delegator.membership_id);
      setDelegate(row.delegate.membership_id);
      setStartsAt(row.starts_at.slice(0, 16));
      setEndsAt(row.ends_at.slice(0, 16));
      setReason(row.reason);
      setScope(row.document_types);
      return;
    }
    setDelegator(selfMembership?.id ?? "");
    setDelegate("");
    setStartsAt("");
    setEndsAt("");
    setReason("");
    setScope([]);
  }, [open, mode, row, selfMembership]);

  const submit = useDocumentMutation(
    async () => {
      if (mode === "edit" && row !== null) {
        return client.documents.delegations.update(row.id, {
          expected_version: row.row_version,
          starts_at: new Date(startsAt).toISOString(),
          ends_at: new Date(endsAt).toISOString(),
          document_types: [...scope],
          reason,
        });
      }
      return client.documents.delegations.create(
        {
          // Бе иҷозати `delegate_for_others` делегатор УМУМАН фиристода
          // намешавад: набудани майдон дар backend маънои «барои ХУДАМ»-ро
          // дорад ва ин аз фиристодани ID-и худӣ дурусттар аст.
          ...(canDelegateForOthers && delegator !== "" ? { delegator } : {}),
          delegate,
          starts_at: new Date(startsAt).toISOString(),
          ends_at: new Date(endsAt).toISOString(),
          // Массиви ХОЛӢ маънои «ҳамаи навъҳо»-ро дорад — ҳамон қоидаи backend.
          document_types: [...scope],
          reason,
        },
        newIdempotencyKey()
      );
    },
    {
      onSuccess: () => onDone(),
      onStale: (error) => onStale(error),
    }
  );

  const fieldErrors = errors.fieldErrors(submit.error);
  const cycle = errors.isDelegationCycle(submit.error);
  const maxDays = errors.maxDays(submit.error);
  const unknownKinds = errors.unknownKinds(submit.error);

  const valid = delegate !== "" && startsAt !== "" && endsAt !== "";

  return (
    <DocumentDialog
      open={open}
      title={
        mode === "edit"
          ? t("documents.delegations.editTitle")
          : t("documents.delegations.createTitle")
      }
      message={mode === "edit" ? t("documents.delegations.editHint") : undefined}
      pending={submit.loading}
      // Ду хатои МАХСУС дар ҳамин ҷо ба ду ҷумлаи ҷудо табдил меёбанд.
      error={submit.error === null ? null : errors.message(submit.error)}
      confirmDisabled={!valid}
      confirmLabel={
        mode === "edit" ? t("documents.common.action.save") : t("documents.common.action.create")
      }
      onConfirm={() => {
        void submit.mutate();
      }}
      onCancel={() => {
        submit.reset();
        onCancel();
      }}
      wide
    >
      <DocumentField
        label={t("documents.delegations.field.delegator")}
        htmlFor="documents-delegation-delegator"
        hint={canDelegateForOthers ? undefined : t("documents.delegations.selfOnlyHint")}
        error={fieldErrors.delegator}
      >
        {({ describedBy, invalid }) => (
          <select
            id="documents-delegation-delegator"
            value={delegator}
            // Бе иҷозати иловагӣ ё дар режими таҳрир — БАСТА.
            disabled={!canDelegateForOthers || mode === "edit" || submit.loading}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            onChange={(event) => setDelegator(event.target.value)}
            style={documentControlStyle(invalid)}
          >
            <option value="">{selfMembership?.user.full_name ?? ""}</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.user.full_name || member.user.email}
              </option>
            ))}
          </select>
        )}
      </DocumentField>

      <DocumentField
        label={t("documents.delegations.field.delegate")}
        htmlFor="documents-delegation-delegate"
        required
        error={fieldErrors.delegate}
      >
        {({ describedBy, invalid }) => (
          <select
            id="documents-delegation-delegate"
            value={delegate}
            disabled={mode === "edit" || submit.loading}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            onChange={(event) => setDelegate(event.target.value)}
            style={documentControlStyle(invalid)}
          >
            <option value="">{EMPTY_TEXT}</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.user.full_name || member.user.email}
              </option>
            ))}
          </select>
        )}
      </DocumentField>

      <DocumentField
        label={t("documents.delegations.field.startsAt")}
        htmlFor="documents-delegation-starts"
        required
        error={fieldErrors.starts_at}
      >
        {({ describedBy, invalid }) => (
          <input
            id="documents-delegation-starts"
            type="datetime-local"
            value={startsAt}
            disabled={submit.loading}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            onChange={(event) => setStartsAt(event.target.value)}
            style={documentControlStyle(invalid)}
          />
        )}
      </DocumentField>

      <DocumentField
        label={t("documents.delegations.field.endsAt")}
        htmlFor="documents-delegation-ends"
        required
        hint={maxDays === null ? undefined : `${t("documents.delegations.maxDays")}: ${maxDays}`}
        error={fieldErrors.ends_at}
      >
        {({ describedBy, invalid }) => (
          <input
            id="documents-delegation-ends"
            type="datetime-local"
            value={endsAt}
            disabled={submit.loading}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            onChange={(event) => setEndsAt(event.target.value)}
            style={documentControlStyle(invalid)}
          />
        )}
      </DocumentField>

      <DocumentField
        label={t("documents.delegations.field.reason")}
        htmlFor="documents-delegation-reason"
      >
        {({ describedBy }) => (
          <textarea
            id="documents-delegation-reason"
            rows={2}
            value={reason}
            disabled={submit.loading}
            aria-describedby={describedBy}
            onChange={(event) => setReason(event.target.value)}
            style={documentControlStyle(false)}
          />
        )}
      </DocumentField>

      <DelegationScopePicker
        kinds={kinds}
        failed={kindsFailed}
        selected={scope}
        disabled={submit.loading}
        onToggle={(code, checked) =>
          setScope((current) =>
            checked ? [...current, code] : current.filter((item) => item !== code)
          )
        }
      />

      {cycle ? (
        <p role="alert" className="error" style={{ margin: 0, fontSize: 12 }}>
          {`${t("documents.errors.approval_delegation_cycle")} `}
          {/* Занҷир МАТН мемонад (далели маъмур, тести ошкор) — танҳо мономатн. */}
          <span style={monoStyle}>{errors.cycleChain(submit.error).join(" → ")}</span>
        </p>
      ) : null}

      {unknownKinds.length > 0 ? (
        <p role="alert" className="error" style={{ margin: 0, fontSize: 12 }}>
          {`${t("documents.delegationReason.scope")} ${unknownKinds.join(", ")}`}
        </p>
      ) : null}
    </DocumentDialog>
  );
}

// =============================================================================
// Интихобкунандаи ДОИРАи навъҳо
// =============================================================================

interface DelegationScopePickerProps {
  kinds: readonly ApprovalKind[];
  /** Каталог бор нашуд. */
  failed: boolean;
  selected: readonly string[];
  disabled: boolean;
  onToggle: (code: string, checked: boolean) => void;
}

/**
 * Рӯйхати навъҳо бо се ҳолати ОШКОР.
 *
 * *** ЧАРО НАВЪИ ДЕЛЕГАТСИЯНОПАЗИР ПИНҲОН НАМЕШАВАД ***
 * `construction_document` ва `customer_contract` дар САБАД ҳастанд — корбар
 * онҳоро ҳар рӯз мебинад. Агар онҳо аз ин рӯйхат ғоиб мешуданд, ӯ инро
 * камбудӣ мешумурд ва вақти худро ба ҷустуҷӯи «навъи гумшуда» сарф мекард.
 * Агар онҳо ҳамчун интихоби кордор меистоданд, backend `422
 * approval_delegation_invalid` бо `reason: "not_delegatable"` медод — яъне
 * корбар танҳо пас аз пахши тугма мефаҳмид.
 *
 * Роҳи сеюм: банд НАМОЁН, вале ҒАЙРИФАЪОЛ ва бо сабаби фаҳмо дар паҳлӯи он.
 * Сабаб МАТН аст, на танҳо ранги хокистарӣ (§28).
 *
 * *** ЧАРО `can_view` НИШОНА МЕГИРАД, ВАЛЕ БАНДРО НАМЕБАНДАД ***
 * Каталог қасдан аз рӯи иҷозат филтр НАМЕШАВАД: маъмури дорои
 * `approval.delegate_for_others` метавонад делегатсияро барои директори молия
 * созад, вале худаш `finance.view` надорад. Бастани банд ӯро аз кори ВОҚЕИИ
 * худ маҳрум мекард, бинобар ин `can_view === false` танҳо як эзоҳ аст.
 */
function DelegationScopePicker({
  kinds,
  failed,
  selected,
  disabled,
  onToggle,
}: DelegationScopePickerProps) {
  const { t } = useLocale();

  if (failed) {
    return (
      <p role="alert" className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("documents.delegations.scopeCatalogError")}
      </p>
    );
  }

  if (kinds.length === 0) {
    return (
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("documents.delegations.scopeHint")}
      </p>
    );
  }

  return (
    <fieldset
      style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}
      data-testid="documents-delegation-scope"
    >
      <legend style={{ fontSize: 13, fontWeight: 600, padding: 0 }}>
        {t("documents.delegations.field.documentTypes")}
      </legend>

      <p className="muted" style={{ margin: "4px 0 8px", fontSize: 12 }}>
        {t("documents.delegations.scopeHint")}
      </p>

      <div className="stack" style={{ gap: 6 }}>
        {kinds.map((kind) => {
          const key = kind.label_key === "" ? approvalKindKey(kind.code) : kind.label_key;
          const label = t(key);
          const id = `documents-delegation-scope-${kind.code}`;
          return (
            <div key={kind.code} className="row" style={{ gap: 8, alignItems: "flex-start" }}>
              <input
                id={id}
                type="checkbox"
                checked={selected.includes(kind.code)}
                // Навъи делегатсиянопазир ҳеҷ гоҳ интихоб намешавад — backend
                // онро бо 422 рад мекунад ва тугмаи кушода банди «мурда» буд.
                disabled={disabled || !kind.supports_delegation}
                onChange={(event) => onToggle(kind.code, event.target.checked)}
                style={checkboxStyle}
                data-supports-delegation={kind.supports_delegation ? "1" : "0"}
              />
              <label htmlFor={id} style={{ fontSize: 13, minWidth: 0 }}>
                <span>{label === key ? kind.code : label}</span>
                {kind.supports_delegation ? null : (
                  <>
                    {" "}
                    {/* §28: сабаб МАТН аст, на танҳо ранги хокистарӣ. */}
                    <span className="muted" style={{ fontSize: 12 }}>
                      {`— ${t("documents.delegations.scopeUnavailable")}: ${t(
                        "documents.delegations.scopeUnavailableHint"
                      )}`}
                    </span>
                  </>
                )}
                {kind.supports_delegation && !kind.can_view ? (
                  <>
                    {" "}
                    <span className="muted" style={{ fontSize: 12 }}>
                      {`— ${t("documents.common.forbidden")}`}
                    </span>
                  </>
                ) : null}
              </label>
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
