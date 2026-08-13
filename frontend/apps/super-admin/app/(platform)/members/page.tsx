"use client";

// Дастаи платформа — идораи `PlatformMembership`.
//
// *** ЧАРО ИН САҲИФА ХАТАРНОКТАРИН АСТ ***
// Ин ЯГОНА роҳи додани ҳақи платформа мебошад ва он
// `platform.company_manage` талаб мекунад, ки танҳо `super_admin` дорад.
// Яъне `support` ва `billing` наметавонанд ҳақи худро баланд бардоранд —
// сарҳади асосии зидди эскалатсияи имтиёз. Дар мизоҷ мо ҳамон сарҳадро
// такрор НАМЕКУНЕМ (он дар сервер аст), вале банди меню бе иҷозат нишон
// дода намешавад ва хатои 403 матни фаҳмо мегирад.
//
// *** ЧАРО UUID-и КОРБАР ДАСТӢ ВОРИД МЕШАВАД ***
// Backend ҳеҷ endpoint-и ҷустуҷӯи корбари ГЛОБАЛӢ надорад: `/memberships/`
// дар доираи як tenant кор мекунад ва консол tenant надорад. Интихобгари
// «зебо» маънои дархости номавҷудро медошт. Ин қарзи ошкор аст — то пайдо
// шудани ҷустуҷӯи глобалӣ оператор ID-ро аз саҳифаи ширкат мегирад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import { formatDateTime, platformRoleLabel } from "@buildhub/i18n";
import { PLATFORM_ROLES, type PlatformMembership, type PlatformRole } from "@buildhub/types";
import { usePlatformAuth } from "../../auth";
import { orDash, shortId } from "../../components/platformValue";
import { platformErrorKey } from "../../errors";
import { useLocale } from "../../locale";

export default function MembersPage() {
  const { locale, t } = useLocale();
  const { client } = usePlatformAuth();

  const [rows, setRows] = useState<PlatformMembership[]>([]);
  const [activeOnly, setActiveOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const [userId, setUserId] = useState("");
  const [role, setRole] = useState<PlatformRole>("support");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formErrorKey, setFormErrorKey] = useState<string | null>(null);
  const [successKey, setSuccessKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorKey(null);
    try {
      const data = await client.platform.members.list(
        activeOnly ? { active: true, page_size: 50 } : { page_size: 50 }
      );
      setRows(data.results);
    } catch (error) {
      setRows([]);
      setErrorKey(platformErrorKey(locale, error, "platform.common.error"));
    } finally {
      setLoading(false);
    }
  }, [activeOnly, client, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  const onGrant = useCallback(async () => {
    if (userId.trim() === "") {
      setFormErrorKey("platform.errors.validation_error");
      return;
    }
    setFormErrorKey(null);
    setSuccessKey(null);
    setSubmitting(true);
    try {
      await client.platform.members.create({
        user_id: userId.trim(),
        role,
        note: note.trim(),
      });
      setSuccessKey("platform.team.form.success");
      setUserId("");
      setNote("");
      await load();
    } catch (error) {
      setFormErrorKey(platformErrorKey(locale, error, "platform.common.error"));
    } finally {
      setSubmitting(false);
    }
  }, [client, load, locale, note, role, userId]);

  const onRevoke = useCallback(
    async (membershipId: string) => {
      setErrorKey(null);
      try {
        // Сабаб дар БАДАН меравад — view `?reason=`-и query-ро намехонад.
        await client.platform.members.revoke(membershipId, { reason: "revoked from console" });
        await load();
      } catch (error) {
        setErrorKey(platformErrorKey(locale, error, "platform.common.error"));
      }
    },
    [client, load, locale]
  );

  return (
    <section>
      <h1>{t("platform.team.title")}</h1>
      <p className="muted">{t("platform.team.subtitle")}</p>

      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
          void onGrant();
        }}
      >
        <h2>{t("platform.team.form.title")}</h2>

        <div className="field">
          <label htmlFor="member-user">{t("platform.team.form.userId")}</label>
          <input
            id="member-user"
            type="text"
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="member-role">{t("platform.team.form.role")}</label>
          <select
            id="member-role"
            value={role}
            onChange={(event) => setRole(event.target.value as PlatformRole)}
          >
            {PLATFORM_ROLES.map((code) => (
              <option key={code} value={code}>
                {platformRoleLabel(locale, code)}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="member-note">{t("platform.team.form.note")}</label>
          <input
            id="member-note"
            type="text"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>

        {formErrorKey !== null ? (
          <p className="error" role="alert">
            {t(formErrorKey)}
          </p>
        ) : null}
        {successKey !== null ? (
          <p className="success" role="status">
            {t(successKey)}
          </p>
        ) : null}

        <button type="submit" className="primary" disabled={submitting}>
          {submitting ? t("platform.team.form.submitting") : t("platform.team.form.submit")}
        </button>
      </form>

      <div className="filters">
        <div className="field">
          <label htmlFor="member-active">{t("platform.team.filter.activeOnly")}</label>
          <input
            id="member-active"
            type="checkbox"
            checked={activeOnly}
            onChange={(event) => setActiveOnly(event.target.checked)}
          />
        </div>
        <button type="button" onClick={() => void load()}>
          {t("platform.common.action.refresh")}
        </button>
      </div>

      {errorKey !== null ? (
        <p className="error" role="alert">
          {t(errorKey)}
        </p>
      ) : null}

      {loading ? <p className="muted">{t("platform.common.loading")}</p> : null}

      {!loading && rows.length === 0 && errorKey === null ? (
        <p className="muted">{t("platform.common.empty")}</p>
      ) : null}

      {rows.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("platform.team.column.email")}</th>
                <th>{t("platform.team.column.role")}</th>
                <th>{t("platform.team.column.state")}</th>
                <th>{t("platform.team.column.grantedAt")}</th>
                <th>{t("platform.team.column.revokedAt")}</th>
                <th>{t("platform.team.column.note")}</th>
                <th>{t("platform.common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const live = row.is_active && row.revoked_at === null;
                return (
                  <tr key={row.id}>
                    <td title={row.user_id}>
                      {row.user_email === "" ? shortId(row.user_id) : row.user_email}
                    </td>
                    <td>{platformRoleLabel(locale, row.role)}</td>
                    <td>
                      {live ? t("platform.team.state.live") : t("platform.team.state.revoked")}
                    </td>
                    <td>{formatDateTime(locale, row.granted_at)}</td>
                    <td>{orDash(formatDateTime(locale, row.revoked_at))}</td>
                    <td>{orDash(row.note)}</td>
                    <td>
                      <button type="button" disabled={!live} onClick={() => void onRevoke(row.id)}>
                        {t("platform.team.revoke.action")}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
