"use client";

// Таби «Умумӣ» (§76): профили портал, даъват ва тағйири `portal_status`.
//
// *** СЕ АМАЛ — СЕ ИҶОЗАТИ ҶУДО ***
//   * таҳрири профил ва ҳолат — `customers.manage`;
//   * даъватнома — `customers.invite` (ҶУДО, зеро он SMS/почта мефиристад);
//   * PII-и кушода — `customers.view_sensitive`.
//
// *** ЛИНКИ ФАЪОЛСОЗӢ ***
// `activation_token`/`activation_url` дар production ҲАМЕША `null`-анд
// (`PORTAL_EXPOSE_INVITE_TOKEN` хомӯш аст). UI ба мавҷудияти онҳо такя
// НАМЕКУНАД: агар набошанд, шарҳи ошкоро нишон дода мешавад.

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  CUSTOMER_INVITATION_CHANNELS,
  PORTAL_LANGUAGES,
  PORTAL_STATUSES,
  type CustomerInvitationChannel,
  type CustomerInvitationResult,
  type PortalLanguage,
  type PortalStatus,
  type StaffCustomerDetail,
} from "@buildhub/types";
import {
  CUSTOMERS_NAMESPACES,
  CUSTOMERS_PERMISSIONS,
  CustomerMaskedField,
  CustomersDefinition,
  CustomersDefinitionList,
  CustomersDialog,
  CustomersField,
  CustomersPanel,
  CustomersStatusBadge,
  CustomersVersionConflictDialog,
  controlStyle,
  dateTimeText,
  useCustomersError,
  useCustomersMutation,
  useCustomersText,
} from "../shared";

export interface CustomerOverviewTabProps {
  customer: StaffCustomerDetail;
  /** Аз нав хондани муштарӣ пас аз ҳар mutation — ҷавоб версияи нав дорад. */
  onReload: () => void;
}

type OpenDialog = "none" | "invite" | "status" | "profile";

export function CustomerOverviewTab({ customer, onReload }: CustomerOverviewTabProps) {
  const { ct } = useCustomersText();
  const { client, hasPermission } = useAuth();
  const errors = useCustomersError();

  const canManage = hasPermission(CUSTOMERS_PERMISSIONS.manage);
  const canInvite = hasPermission(CUSTOMERS_PERMISSIONS.invite);
  const canViewSensitive = hasPermission(CUSTOMERS_PERMISSIONS.viewSensitive);

  const [dialog, setDialog] = useState<OpenDialog>("none");
  const [channel, setChannel] = useState<CustomerInvitationChannel>("phone");
  const [ttlHours, setTtlHours] = useState("72");
  const [invitation, setInvitation] = useState<CustomerInvitationResult | null>(null);
  const [copied, setCopied] = useState(false);

  const [toStatus, setToStatus] = useState<PortalStatus>("active");
  const [reason, setReason] = useState("");

  const [language, setLanguage] = useState<PortalLanguage>(customer.preferred_language);
  const [notes, setNotes] = useState(customer.notes);

  const close = () => {
    setDialog("none");
    setCopied(false);
  };

  const invite = useCustomersMutation(
    () =>
      client.customerPortal.staff.invite(customer.id, {
        channel,
        ttl_hours: Number.parseInt(ttlHours, 10) || 72,
      }),
    {
      onSuccess: (result) => {
        setInvitation(result);
        onReload();
      },
    }
  );

  const changeStatus = useCustomersMutation(
    () =>
      client.customerPortal.staff.status(
        customer.id,
        { to_status: toStatus, reason },
        customer.row_version
      ),
    {
      onSuccess: () => {
        close();
        setReason("");
        onReload();
      },
    }
  );

  const updateProfile = useCustomersMutation(
    () =>
      client.customerPortal.staff.customers.update(
        customer.id,
        { preferred_language: language, notes },
        customer.row_version
      ),
    {
      onSuccess: () => {
        close();
        onReload();
      },
    }
  );

  const copyLink = (url: string): void => {
    const clipboard = typeof navigator === "undefined" ? undefined : navigator.clipboard;
    if (clipboard === undefined) return;
    void clipboard.writeText(url).then(
      () => setCopied(true),
      () => setCopied(false)
    );
  };

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CustomersPanel
        title={ct("customers.overview.profile")}
        actions={
          <>
            {canInvite ? (
              <button
                type="button"
                className="bh-btn"
                data-variant="primary"
                onClick={() => {
                  setInvitation(null);
                  setDialog("invite");
                }}
              >
                {ct("customers.overview.invite")}
              </button>
            ) : null}
            {canManage ? (
              <>
                <button
                  type="button"
                  className="bh-btn"
                  data-variant="secondary"
                  onClick={() => {
                    setToStatus(customer.portal_status);
                    setDialog("status");
                  }}
                >
                  {ct("customers.overview.changeStatus")}
                </button>
                <button
                  type="button"
                  className="bh-btn"
                  data-variant="secondary"
                  onClick={() => {
                    setLanguage(customer.preferred_language);
                    setNotes(customer.notes);
                    setDialog("profile");
                  }}
                >
                  {ct("customers.overview.edit")}
                </button>
              </>
            ) : null}
          </>
        }
      >
        <CustomersDefinitionList>
          <CustomersDefinition label={ct("customers.field.customerNumber")}>
            {customer.customer_number}
          </CustomersDefinition>
          <CustomersDefinition label={ct("customers.field.name")}>
            {customer.display_name === "" ? "—" : customer.display_name}
          </CustomersDefinition>
          <CustomersDefinition label={ct("customers.field.portalStatus")}>
            <CustomersStatusBadge
              code={customer.portal_status}
              namespace={CUSTOMERS_NAMESPACES.portalStatus}
            />
          </CustomersDefinition>
          <CustomersDefinition label={ct("customers.field.phone")}>
            <CustomerMaskedField value={customer.primary_phone} canView={canViewSensitive} />
          </CustomersDefinition>
          <CustomersDefinition label={ct("customers.field.email")}>
            <CustomerMaskedField value={customer.email} canView={canViewSensitive} />
          </CustomersDefinition>
          <CustomersDefinition label={ct("customers.field.language")}>
            {ct(`${CUSTOMERS_NAMESPACES.language}.${customer.preferred_language}`)}
          </CustomersDefinition>
          <CustomersDefinition label={ct("customers.field.phoneVerified")}>
            {customer.phone_verified ? ct("customers.common.yes") : ct("customers.common.no")}
          </CustomersDefinition>
          <CustomersDefinition label={ct("customers.field.emailVerified")}>
            {customer.email_verified ? ct("customers.common.yes") : ct("customers.common.no")}
          </CustomersDefinition>
          <CustomersDefinition label={ct("customers.field.lastLogin")}>
            {dateTimeText(customer.last_login_at)}
          </CustomersDefinition>
          <CustomersDefinition label={ct("customers.field.propertiesCount")}>
            {customer.properties_count}
          </CustomersDefinition>
          <CustomersDefinition label={ct("customers.field.notes")}>
            {customer.notes === "" ? "—" : customer.notes}
          </CustomersDefinition>
        </CustomersDefinitionList>
      </CustomersPanel>

      {/* --- даъват --- */}
      <CustomersDialog
        open={dialog === "invite"}
        title={ct("customers.overview.invite")}
        pending={invite.loading}
        error={invite.error ? errors.message(invite.error) : null}
        confirmLabel={ct("customers.overview.invite")}
        onConfirm={invitation === null ? () => void invite.mutate() : undefined}
        onCancel={close}
      >
        {invitation === null ? (
          <>
            <CustomersField
              label={ct("customers.overview.inviteChannel")}
              htmlFor="customers-invite-channel"
            >
              {({ describedBy }) => (
                <select
                  id="customers-invite-channel"
                  value={channel}
                  aria-describedby={describedBy}
                  style={controlStyle(false)}
                  onChange={(event) =>
                    setChannel(event.target.value as CustomerInvitationChannel)
                  }
                >
                  {CUSTOMER_INVITATION_CHANNELS.map((code) => (
                    <option key={code} value={code}>
                      {ct(`customers.overview.channel.${code}`)}
                    </option>
                  ))}
                </select>
              )}
            </CustomersField>

            <CustomersField label={ct("customers.overview.inviteTtl")} htmlFor="customers-invite-ttl">
              {({ describedBy }) => (
                <input
                  id="customers-invite-ttl"
                  type="number"
                  min={1}
                  max={720}
                  value={ttlHours}
                  aria-describedby={describedBy}
                  style={controlStyle(false)}
                  onChange={(event) => setTtlHours(event.target.value)}
                />
              )}
            </CustomersField>
          </>
        ) : (
          <div className="stack" style={{ gap: 8 }}>
            <p style={{ margin: 0, fontWeight: 600 }}>{ct("customers.overview.inviteSent")}</p>
            <p className="muted" style={{ margin: 0 }}>
              {`${ct("customers.overview.inviteExpires")}: ${dateTimeText(invitation.expires_at)}`}
            </p>
            {invitation.activation_url ? (
              <div className="stack" style={{ gap: 4 }}>
                <span style={{ fontSize: 12, fontWeight: 600 }}>
                  {ct("customers.overview.activationLink")}
                </span>
                <code style={{ userSelect: "all", wordBreak: "break-all" }}>
                  {invitation.activation_url}
                </code>
                <div className="row" style={{ gap: 8 }}>
                  <button
                    type="button"
                    className="bh-btn"
                    data-variant="secondary"
                    onClick={() => copyLink(invitation.activation_url ?? "")}
                  >
                    {ct("customers.common.action.copy")}
                  </button>
                  {copied ? (
                    <span role="status" className="muted">
                      {ct("customers.common.action.copied")}
                    </span>
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="muted" style={{ margin: 0 }}>
                {ct("customers.overview.activationHidden")}
              </p>
            )}
          </div>
        )}
      </CustomersDialog>

      {/* --- ҳолати портал --- */}
      <CustomersDialog
        open={dialog === "status"}
        title={ct("customers.overview.changeStatus")}
        pending={changeStatus.loading}
        error={changeStatus.error ? errors.message(changeStatus.error) : null}
        onConfirm={() => void changeStatus.mutate()}
        onCancel={close}
      >
        <CustomersField label={ct("customers.field.toStatus")} htmlFor="customers-status-to">
          {({ describedBy }) => (
            <select
              id="customers-status-to"
              value={toStatus}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setToStatus(event.target.value as PortalStatus)}
            >
              {PORTAL_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {ct(`${CUSTOMERS_NAMESPACES.portalStatus}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </CustomersField>

        <CustomersField
          label={ct("customers.field.reason")}
          htmlFor="customers-status-reason"
          hint={ct("customers.overview.reasonHint")}
          error={errors.fieldErrors(changeStatus.error).reason}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="customers-status-reason"
              rows={2}
              value={reason}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setReason(event.target.value)}
            />
          )}
        </CustomersField>
      </CustomersDialog>

      {/* --- таҳрири профил --- */}
      <CustomersDialog
        open={dialog === "profile"}
        title={ct("customers.overview.edit")}
        pending={updateProfile.loading}
        error={updateProfile.error ? errors.message(updateProfile.error) : null}
        onConfirm={() => void updateProfile.mutate()}
        onCancel={close}
      >
        <CustomersField label={ct("customers.field.language")} htmlFor="customers-profile-language">
          {({ describedBy }) => (
            <select
              id="customers-profile-language"
              value={language}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setLanguage(event.target.value as PortalLanguage)}
            >
              {PORTAL_LANGUAGES.map((code) => (
                <option key={code} value={code}>
                  {ct(`${CUSTOMERS_NAMESPACES.language}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </CustomersField>

        <CustomersField label={ct("customers.field.notes")} htmlFor="customers-profile-notes">
          {({ describedBy }) => (
            <textarea
              id="customers-profile-notes"
              rows={3}
              value={notes}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setNotes(event.target.value)}
            />
          )}
        </CustomersField>
      </CustomersDialog>

      <CustomersVersionConflictDialog
        error={changeStatus.error ?? updateProfile.error}
        onReload={() => {
          changeStatus.reset();
          updateProfile.reset();
          close();
          onReload();
        }}
        onDismiss={() => {
          changeStatus.reset();
          updateProfile.reset();
        }}
      />
    </div>
  );
}
