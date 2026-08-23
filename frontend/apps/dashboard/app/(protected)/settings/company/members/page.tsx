"use client";

// Аъзоёни ширкат (Phase 11) — рӯйхат, даъват, нақш, боздошт/барқарор, хориҷ.
//
// Ҳамаи endpoint-ҳо кӯҳнаанд (`apps/memberships`), вале то ҳол ЯГОН саҳифа
// онҳоро истифода намебурд: `app/(protected)/members/page.tsx` танҳо ҷадвали
// ТАНҲОХОНИШ буд. Ҳамаи амалҳо маҳз ин ҷо пайдо мешаванд.
//
// =============================================================================
// ДУ ҲИМОЯИ §15 — ва ҳарду дар КОД, на дар шарҳ
// =============================================================================
//
// 1. ТУГМАИ «ХУДРО OWNER КУН» УМУМАН ВУҶУД НАДОРАД.
//    `authz.can_assign_role` худдиҳиро барои ғайри-owner рад мекунад ва
//    нақши `owner`-ро танҳо owner дода метавонад. Тугмае, ки ҳамеша 403
//    мегирад, аз набудани тугма БАДТАР аст: он ба корбар мегӯяд «ин мумкин
//    аст, вале ба ту не» ва ӯро ба такрори беохир мебарад. Аз ин рӯ дар
//    диалоги нақшҳо худи `owner` ҳамчун варианти интихобшаванда БАРОИ ХУД
//    умуман кашида намешавад (ниг. `assignableRoles`).
//
// 2. ХОРИҶ/БОЗДОШТИ ОХИРИН OWNER ПАЁМИ ФАҲМО МЕГИРАД.
//    `authz.protect_last_owner` 422 `business_rule_violation` бо
//    `details.rule = "membership.last_owner_protected"` мепартояд. Саҳифа
//    маҳз ҳамин РАМЗРО месанҷад, на матни серверро: матн тарҷумашаванда аст
//    ва ҳар тағйири он паёми UI-ро хомӯшона ба «хатои номаълум» табдил медод.
//
// Ҳеҷ яке аз ин ду қоида дар frontend ТАКРОР намешавад — гейти воқеӣ дар
// сервер аст. Ин ҷо танҳо тугмаи бемаъно нест карда мешавад ва хатои воқеӣ
// хонда мешавад.

import { useCallback, useMemo, useRef, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { ApiClientError } from "@buildhub/api-client";
import { saasNavTrail, type SaasNavTrailItem } from "../../../../features/saas/navigation";
import {
  LAST_OWNER_PROTECTED_RULE,
  OWNER_ROLE_CODE,
  type Membership,
  type RoleSummary,
} from "@buildhub/types";
import { BH_TONES, Button, IconAdd, badgeStyle, bhColors } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import {
  EMPTY_TEXT,
  SAAS_PERMISSIONS,
  SaasDialog,
  SaasErrorState,
  SaasField,
  SaasGuard,
  SaasLoadingState,
  SaasPageHeader,
  SaasStatusBadge,
  SaasTable,
  dateText,
  newIdempotencyKey,
  saasControlStyle,
  useSaasError,
  useSaasMutation,
  useSaasQuery,
  type SaasColumn,
} from "../../../../features/saas/shared";

type MemberAction = "suspend" | "activate" | "revoke";

export default function MembersPage() {
  return (
    <SaasGuard code={SAAS_PERMISSIONS.companyManage}>
      <MembersBody />
    </SaasGuard>
  );
}

function MembersBody() {
  const { client, me, hasPermission } = useAuth();
  const { t, locale } = useLocale();
  const errors = useSaasError();

  const members = useSaasQuery<Membership[]>(
    async () => (await client.saas.members.list({ page_size: 100 })).results,
    { keepPreviousData: true }
  );
  const roles = useSaasQuery<RoleSummary[]>(
    async () => (await client.saas.members.roles({ page_size: 200 })).results,
    { keepPreviousData: true }
  );

  const [confirm, setConfirm] = useState<{ member: Membership; action: MemberAction } | null>(null);
  const [rolesFor, setRolesFor] = useState<Membership | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRoles, setInviteRoles] = useState<string[]>([]);
  const [inviteSent, setInviteSent] = useState(false);

  const currentUserId = me?.user.id ?? "";
  const viewerIsOwner = useMemo(
    () =>
      (members.data ?? []).some(
        (member) => member.user.id === currentUserId && member.roles.includes(OWNER_ROLE_CODE)
      ),
    [members.data, currentUserId]
  );

  const reloadMembers = members.reload;

  const runAction = useSaasMutation(
    ({ id, action }: { id: string; action: MemberAction }) => {
      if (action === "suspend") return client.saas.members.suspend(id);
      if (action === "activate") return client.saas.members.activate(id);
      return client.saas.members.revoke(id);
    },
    { onSuccess: () => reloadMembers() }
  );

  const assignRoles = useSaasMutation(
    ({ id, codes }: { id: string; codes: string[] }) =>
      client.saas.members.assignRoles(id, { roles: codes }),
    { onSuccess: () => reloadMembers() }
  );

  // *** ЧАРО КАЛИД БА ПАЙКАРАИ ДАРХОСТ БАСТА МЕШАВАД ***
  // `POST /invitations/` идемпотентӣ аст. Калиди НАВ дар ҳар кӯшиш маънои
  // онро дошт, ки такрори шабакавӣ ДУ даъватнома мефиристад; калиди ЯККАРАТА
  // барои тамоми умри саҳифа бошад пас аз ислоҳи почта 409
  // `idempotency_key_conflict` медод (сервер баданро hash мекунад). Ҳамон
  // маълумот — ҳамон калид, маълумоти дигар — калиди нав.
  const inviteKeyRef = useRef<{ payload: string; key: string } | null>(null);
  const inviteKeyFor = useCallback((payload: string): string => {
    if (inviteKeyRef.current?.payload !== payload) {
      inviteKeyRef.current = { payload, key: newIdempotencyKey() };
    }
    return inviteKeyRef.current.key;
  }, []);

  const invite = useSaasMutation(
    ({ email, codes }: { email: string; codes: string[] }) =>
      client.saas.members.invite(
        { channel: "email", email, roles: codes },
        inviteKeyFor(JSON.stringify({ email, codes }))
      ),
    {
      onSuccess: () => {
        setInviteSent(true);
        setInviteOpen(false);
        setInviteEmail("");
        setInviteRoles([]);
        reloadMembers();
      },
    }
  );

  /**
   * Нақшҳое, ки барои ҲАМИН ҳадаф кашида мешаванд.
   *
   * `owner` барои ХУДИ корбар ҳеҷ гоҳ нест (ҳимояи 1-и сарлавҳа) ва барои
   * дигарон танҳо вақте, ки худи корбар owner бошад — маҳз ҳамон шарти
   * `can_assign_role`. Ин ҷо қоида ТАКРОР намешавад: сервер ҳамоно ҳамаро
   * аз нав месанҷад ва рад мекунад; ин филтр танҳо вариантҳои бемаъноро
   * намекашад.
   */
  const assignableRoles = useCallback(
    (target: Membership): RoleSummary[] =>
      (roles.data ?? []).filter((role) => {
        if (!role.is_active) return false;
        if (role.code !== OWNER_ROLE_CODE) return true;
        if (target.user.id === currentUserId) return false;
        return viewerIsOwner;
      }),
    [roles.data, currentUserId, viewerIsOwner]
  );

  const openRoles = useCallback((member: Membership) => {
    setSelectedRoles(member.roles);
    setRolesFor(member);
  }, []);

  const columns: ReadonlyArray<SaasColumn<Membership>> = useMemo(
    () => [
      {
        key: "user",
        header: t("saas.members.column.user"),
        render: (row) => (
          <span className="stack" style={{ gap: 2 }}>
            <strong>{row.user.full_name || row.user.email}</strong>
            <span className="muted" style={{ fontSize: 12 }}>
              {row.user.email}
              {row.user.id === currentUserId ? ` · ${t("saas.members.self")}` : ""}
            </span>
          </span>
        ),
      },
      {
        key: "roles",
        header: t("saas.members.column.roles"),
        render: (row) =>
          row.roles.length === 0 ? (
            <span className="muted">{t("saas.members.noRoles")}</span>
          ) : (
            <span className="row" style={{ gap: 4, flexWrap: "wrap" }}>
              {row.roles.map((code) => {
                // Соҳиб плейти аксент мегирад — ва ҳамеша матни «Соҳиб» (§28).
                const palette = code === OWNER_ROLE_CODE ? BH_TONES.accent : BH_TONES.neutral;
                return (
                  <span
                    key={code}
                    data-role={code}
                    style={{
                      ...badgeStyle,
                      background: palette.background,
                      color: palette.color,
                      borderColor: palette.border,
                    }}
                  >
                    {code === OWNER_ROLE_CODE ? t("saas.members.ownerBadge") : roleName(roles.data, code)}
                  </span>
                );
              })}
            </span>
          ),
      },
      {
        key: "status",
        header: t("saas.members.column.status"),
        render: (row) => (
          <SaasStatusBadge code={row.status} namespace="saas.memberStatus" withDot />
        ),
      },
      {
        key: "joined",
        header: t("saas.members.column.joined"),
        render: (row) => dateText(locale, row.joined_at),
      },
      {
        key: "actions",
        header: t("saas.members.column.actions"),
        render: (row) => (
          <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            <Button
              variant="secondary"
              size="sm"
              data-testid={`member-roles-${row.id}`}
              disabled={!hasPermission("role.assign")}
              onClick={() => openRoles(row)}
            >
              {t("saas.members.action.changeRoles")}
            </Button>

            {row.status === "suspended" ? (
              <Button
                variant="secondary"
                size="sm"
                data-testid={`member-activate-${row.id}`}
                disabled={!hasPermission("membership.update")}
                onClick={() => setConfirm({ member: row, action: "activate" })}
              >
                {t("saas.members.action.activate")}
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                data-testid={`member-suspend-${row.id}`}
                disabled={!hasPermission("membership.suspend")}
                onClick={() => setConfirm({ member: row, action: "suspend" })}
              >
                {t("saas.members.action.suspend")}
              </Button>
            )}

            <Button
              variant="ghost"
              size="sm"
              data-testid={`member-revoke-${row.id}`}
              disabled={!hasPermission("membership.revoke")}
              onClick={() => setConfirm({ member: row, action: "revoke" })}
              style={{ color: bhColors.danger }}
            >
              {t("saas.members.action.revoke")}
            </Button>
          </span>
        ),
      },
    ],
    [currentUserId, hasPermission, locale, openRoles, roles.data, t]
  );

  if (members.loading && members.data === null) {
    return <SaasLoadingState variant="panel" rows={6} label={t("saas.common.loading")} />;
  }

  if (members.error !== null && members.data === null) {
    return (
      <SaasErrorState
        variant={errors.isForbidden(members.error) ? "forbidden" : "error"}
        message={errors.message(members.error)}
        requestId={errors.requestId(members.error)}
        onRetry={members.reload}
      />
    );
  }

  const rows = members.data ?? [];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <SaasPageHeader
        title={t("saas.members.title")}
        subtitle={t("saas.members.subtitle")}
        breadcrumbs={saasNavTrail("/settings/company/members").map((item: SaasNavTrailItem) => ({
          label: t(item.labelKey),
          href: item.href ?? undefined,
        }))}
        actions={
          <Button
            variant="primary"
            icon={<IconAdd size={16} />}
            data-testid="member-invite"
            disabled={!hasPermission("membership.invite")}
            onClick={() => {
              setInviteSent(false);
              setInviteOpen(true);
            }}
          >
            {t("saas.members.action.invite")}
          </Button>
        }
        meta={<span>{t("saas.members.ownerHint")}</span>}
      />

      {inviteSent ? (
        <p role="status" style={{ margin: 0 }}>
          {t("saas.members.invite.sent")}
        </p>
      ) : null}

      {runAction.error !== null ? <MemberActionError error={runAction.error} /> : null}

      <SaasTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        caption={t("saas.members.caption")}
        loading={members.loading}
      />

      {/* --- диалоги тасдиқи амал --- */}
      <SaasDialog
        open={confirm !== null}
        title={confirm === null ? "" : t(`saas.members.action.${confirm.action}`)}
        message={confirm === null ? "" : t(`saas.members.confirm.${confirm.action}`)}
        danger={confirm?.action === "revoke"}
        pending={runAction.loading}
        error={runAction.error === null ? null : memberErrorText(t, errors.message, runAction.error)}
        confirmLabel={t("saas.common.action.confirm")}
        cancelLabel={t("saas.common.action.cancel")}
        onCancel={() => {
          runAction.reset();
          setConfirm(null);
        }}
        onConfirm={() => {
          if (confirm === null) return;
          void runAction
            .mutate({ id: confirm.member.id, action: confirm.action })
            .then((outcome) => {
              if (outcome.status === "success") setConfirm(null);
            });
        }}
      />

      {/* --- диалоги нақшҳо --- */}
      <SaasDialog
        open={rolesFor !== null}
        title={t("saas.members.roles.title")}
        message={t("saas.members.roles.hint")}
        pending={assignRoles.loading}
        error={
          assignRoles.error === null ? null : memberErrorText(t, errors.message, assignRoles.error)
        }
        confirmLabel={t("saas.common.action.save")}
        cancelLabel={t("saas.common.action.cancel")}
        confirmDisabled={selectedRoles.length === 0}
        onCancel={() => {
          assignRoles.reset();
          setRolesFor(null);
        }}
        onConfirm={() => {
          if (rolesFor === null) return;
          void assignRoles
            .mutate({ id: rolesFor.id, codes: selectedRoles })
            .then((outcome) => {
              if (outcome.status === "success") setRolesFor(null);
            });
        }}
      >
        <div className="stack" style={{ gap: 6 }}>
          {rolesFor === null
            ? null
            : assignableRoles(rolesFor).map((role) => (
                <label key={role.code} className="row" style={{ gap: 8 }}>
                  <input
                    type="checkbox"
                    data-role-option={role.code}
                    checked={selectedRoles.includes(role.code)}
                    onChange={(event) =>
                      setSelectedRoles((previous) =>
                        event.target.checked
                          ? [...new Set([...previous, role.code])]
                          : previous.filter((code) => code !== role.code)
                      )
                    }
                  />
                  <span>{role.name || role.code}</span>
                </label>
              ))}
        </div>
      </SaasDialog>

      {/* --- диалоги даъват --- */}
      <SaasDialog
        open={inviteOpen}
        title={t("saas.members.invite.title")}
        pending={invite.loading}
        error={invite.error === null ? null : memberErrorText(t, errors.message, invite.error)}
        confirmLabel={t("saas.members.action.invite")}
        cancelLabel={t("saas.common.action.cancel")}
        confirmDisabled={inviteEmail.trim() === ""}
        onCancel={() => {
          invite.reset();
          setInviteOpen(false);
        }}
        onConfirm={() => {
          void invite.mutate({ email: inviteEmail.trim(), codes: inviteRoles });
        }}
      >
        <div className="stack" style={{ gap: 12 }}>
          <SaasField label={t("saas.members.invite.email")} htmlFor="invite-email" required>
            {({ describedBy, invalid }) => (
              <input
                id="invite-email"
                type="email"
                value={inviteEmail}
                aria-describedby={describedBy}
                style={saasControlStyle(invalid)}
                onChange={(event) => setInviteEmail(event.target.value)}
              />
            )}
          </SaasField>

          <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
            <legend style={{ fontSize: 13, fontWeight: 600, color: bhColors.textStrong, marginBottom: 6 }}>
              {t("saas.members.invite.roles")}
            </legend>
            <div className="stack" style={{ gap: 6 }}>
              {(roles.data ?? [])
                // Ҳамон ҳимоя: `owner` дар даъватнома танҳо аз owner меояд —
                // `can_invite_with_role` ҳамон шартро дорад.
                .filter(
                  (role) =>
                    role.is_active && (role.code !== OWNER_ROLE_CODE || viewerIsOwner)
                )
                .map((role) => (
                  <label key={role.code} className="row" style={{ gap: 8 }}>
                    <input
                      type="checkbox"
                      data-invite-role={role.code}
                      checked={inviteRoles.includes(role.code)}
                      onChange={(event) =>
                        setInviteRoles((previous) =>
                          event.target.checked
                            ? [...new Set([...previous, role.code])]
                            : previous.filter((code) => code !== role.code)
                        )
                      }
                    />
                    <span>{role.name || role.code}</span>
                  </label>
                ))}
            </div>
          </fieldset>
        </div>
      </SaasDialog>
    </div>
  );
}

// =============================================================================
// Хатоҳои ХОСИ домен
// =============================================================================

/**
 * Оё ин 422-и «охирин соҳиб» аст?
 *
 * Санҷиш ба РАМЗИ мошинии `details.rule` такя мекунад
 * (`membership.last_owner_protected`), на ба матни сервер: матн
 * тарҷумашаванда аст ва ҳар таҳрири он паёми UI-ро ба «хатои номаълум»
 * табдил медод.
 */
function isLastOwnerError(error: unknown): boolean {
  if (!(error instanceof ApiClientError)) return false;
  if (error.code !== "business_rule_violation") return false;
  const details = error.details;
  if (details === null || typeof details !== "object" || Array.isArray(details)) return false;
  return (details as { rule?: unknown }).rule === LAST_OWNER_PROTECTED_RULE;
}

/** `details.refused_roles` -и 403-и таъиноти нақш. */
function refusedRoles(error: unknown): string[] {
  if (!(error instanceof ApiClientError)) return [];
  const details = error.details;
  if (details === null || typeof details !== "object" || Array.isArray(details)) return [];
  const refused = (details as { refused_roles?: unknown }).refused_roles;
  if (Array.isArray(refused)) return refused.filter((item): item is string => typeof item === "string");
  const single = (details as { role?: unknown }).role;
  return typeof single === "string" ? [single] : [];
}

/** Паёми ниҳоии амал — се ҳолати ХОС, баъд паёми умумӣ. */
function memberErrorText(
  t: (key: string) => string,
  message: (error: unknown) => string,
  error: unknown
): string {
  if (isLastOwnerError(error)) return t("saas.members.error.lastOwner");
  if (error instanceof ApiClientError && error.code === "email_verification_required") {
    return t("saas.members.error.emailNotVerified");
  }
  const refused = refusedRoles(error);
  if (refused.length > 0) return `${t("saas.members.error.rolesRefused")} ${refused.join(", ")}`;
  return message(error);
}

function MemberActionError({ error }: { error: unknown }) {
  const { t } = useLocale();
  const errors = useSaasError();
  return (
    <SaasErrorState
      variant={isLastOwnerError(error) ? "businessRule" : "error"}
      message={memberErrorText(t, errors.message, error)}
      requestId={errors.requestId(error)}
      compact
    />
  );
}

/** Номи нақш аз каталог; коди ношинос ҳамон код мемонад (он ID аст, на матн). */
function roleName(roles: RoleSummary[] | null, code: string): string {
  const found = (roles ?? []).find((role) => role.code === code);
  return found?.name || code || EMPTY_TEXT;
}
