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
// *** ЧАРО UUID-и КОРБАР ҲАМОНО ДАСТӢ ВОРИД МЕШАВАД ***
// Ин ЯГОНА майдони дастии боқимондаи консол аст ва он қарзи backend мебошад,
// на камбудии UI. Ҳамаи феҳристҳои корбар дар система дар доираи ЯК tenant
// кор мекунанд (`/memberships/` бо `X-Company-ID`), ва консол мафҳуми tenant
// надорад — ҳамаи дархостҳои он cross-tenant мебошанд. Ягона рӯйхати глобалӣ
// `GET /platform/members/`-и ҲАМИН саҳифа аст, вале он маҳз онҳоеро дорад, ки
// АЛЛАКАЙ ҳақи платформа доранд — яъне барои «ба кӣ ҳақ диҳем?» ҷавоб надорад.
// Интихобгар сохтан маънои дархости номавҷудро медошт. То пайдо шудани
// ҷустуҷӯи глобалӣ матни ёрирасон ошкоро мегӯяд, ки рамзро аз куҷо гирифтан
// мумкин аст (`platform.team.form.userIdHint`).
//
// *** ЧАРО САҲИФАБАНДӢ ИЛОВА ШУД ***
// Саҳифа `page_size: 50`-и САХТ навишташуда мефиристод ва сатрҳои 51+
// хомӯшона нопадид мешуданд. Дар рӯйхати онҳое, ки ҳақи cross-tenant доранд,
// сатри ноаён маънои ҳисоби фаромӯшшударо дорад — маҳз ҳамон чизе, ки аудити
// амниятӣ бояд бинад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { formatDateTime, platformRoleLabel } from "@buildhub/i18n";
import { PLATFORM_ROLES, type PlatformMembership, type PlatformRole } from "@buildhub/types";
import { IconRefresh, IconWarning } from "@buildhub/ui";
import { usePlatformAuth } from "../../auth";
import { orDash } from "../../components/platformValue";
import { platformErrorKey } from "../../errors";
import {
  PlatformEmptyView,
  PlatformPageHeader,
  PlatformPager,
  PlatformStatusPlate,
  PlatformTechnicalId,
} from "../../features/pageStates";
import { PLATFORM_PAGE_SIZE, optionalFlag, useUrlFilters } from "../../features/urlFilters";
import { useLocale } from "../../locale";

function MembersTable(): React.ReactElement {
  const { locale, t } = useLocale();
  const { client } = usePlatformAuth();
  const { params, page, setParam, goToPage } = useUrlFilters("/members");

  const [rows, setRows] = useState<PlatformMembership[]>([]);
  // `null` = сервер ҷавоб надод. Ниг. `PlatformPager`: «0» ҳангоми хато
  // ДАЪВО буд, дар ҳоле ки ҳақиқат «намедонам» аст.
  const [count, setCount] = useState<number | null>(0);
  const [loading, setLoading] = useState(true);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  /**
   * Ҳисобаки навсозӣ.
   *
   * Баъди `grant`/`revoke` рӯйхат бояд аз нав хонда шавад, вале ҳеҷ филтр
   * иваз намешавад — яъне `filters` ҳамон шахсиятро нигоҳ медорад ва
   * `useEffect` худ ба худ оташ намегирад. Ҳисобак вобастагии ОШКОРИ
   * «аз нав хон» аст.
   */
  const [reloadToken, setReloadToken] = useState(0);

  const [userId, setUserId] = useState("");
  const [role, setRole] = useState<PlatformRole>("support");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formErrorKey, setFormErrorKey] = useState<string | null>(null);
  const [successKey, setSuccessKey] = useState<string | null>(null);

  const activeOnly = optionalFlag(params, "active") === true;

  const filters = useMemo(
    () => ({
      // `active=false` дар backend ҲЕҶ маъно надорад
      // (`request.query_params.get("active") == "true"`), бинобар ин чекбокси
      // холӣ параметрро УМУМАН намефиристад — ниг. `optionalFlag`.
      ...(activeOnly ? { active: true as const } : {}),
      page,
      page_size: PLATFORM_PAGE_SIZE,
    }),
    [activeOnly, page]
  );

  useEffect(() => {
    let cancelled = false;
    const load = async (): Promise<void> => {
      setLoading(true);
      setErrorKey(null);
      try {
        const data = await client.platform.members.list(filters);
        if (cancelled) return;
        setRows(data.results);
        setCount(data.count);
      } catch (error) {
        if (cancelled) return;
        setRows([]);
        setCount(null);
        setErrorKey(platformErrorKey(locale, error, "platform.common.error"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [client, filters, locale, reloadToken]);

  const reload = useCallback(() => setReloadToken((value) => value + 1), []);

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
      reload();
    } catch (error) {
      setFormErrorKey(platformErrorKey(locale, error, "platform.common.error"));
    } finally {
      setSubmitting(false);
    }
  }, [client, locale, note, reload, role, userId]);

  const onRevoke = useCallback(
    async (membershipId: string) => {
      setErrorKey(null);
      try {
        // Сабаб дар БАДАН меравад — view `?reason=`-и query-ро намехонад.
        await client.platform.members.revoke(membershipId, { reason: "revoked from console" });
        reload();
      } catch (error) {
        setErrorKey(platformErrorKey(locale, error, "platform.common.error"));
      }
    },
    [client, locale, reload]
  );

  return (
    <section>
      <PlatformPageHeader title={t("platform.team.title")} subtitle={t("platform.team.subtitle")} />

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
          {/*
            Матни ёрирасон қарзи ошкорро НОМ мебарад: ҳеҷ ҷустуҷӯи глобалии
            корбар дар backend нест, бинобар ин ин ҷо интихобгар вуҷуд надорад
            ва оператор бояд бидонад, ки рамзро аз куҷо гирад. Бе он майдон
            ҳамчун «сӯрохи бе шарҳ» менамуд.
          */}
          <span className="muted">{t("platform.team.form.userIdHint")}</span>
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
            onChange={(event) => setParam("active", event.target.checked ? "true" : "")}
          />
        </div>
        <button type="button" onClick={reload}>
          <IconRefresh size={16} />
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
        <PlatformEmptyView filtered={activeOnly} t={t} />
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
                    {/*
                      `user_email` `source="user.email"` аст ва метавонад холӣ
                      бошад. Дар он ҳолат ба ҷои порчаи буридашуда рамзи ПУРРА
                      нишон дода мешавад: маҳз ҳамон рамз ба формаи болоӣ
                      («Додани ҳақи платформа») ворид мешавад, пас он бояд
                      қобили нусхабардорӣ бошад.
                    */}
                    <td data-label={t("platform.team.column.email")}>
                      {row.user_email === "" ? (
                        <PlatformTechnicalId
                          value={row.user_id}
                          label={t("platform.common.technicalId")}
                        />
                      ) : (
                        row.user_email
                      )}
                    </td>
                    <td data-label={t("platform.team.column.role")}>
                      {platformRoleLabel(locale, row.role)}
                    </td>
                    <td data-label={t("platform.team.column.state")}>
                      <PlatformStatusPlate code={live ? "active" : "archived"}>
                        {live ? t("platform.team.state.live") : t("platform.team.state.revoked")}
                      </PlatformStatusPlate>
                    </td>
                    <td data-label={t("platform.team.column.grantedAt")}>
                      {formatDateTime(locale, row.granted_at)}
                    </td>
                    <td data-label={t("platform.team.column.revokedAt")}>
                      {orDash(formatDateTime(locale, row.revoked_at))}
                    </td>
                    <td data-label={t("platform.team.column.note")}>{orDash(row.note)}</td>
                    <td data-label={t("platform.common.actions")}>
                      {/* Бозпас гирифтани ҳақи платформа — амали хатарнок, сурх. */}
                      <button
                        type="button"
                        className="danger"
                        disabled={!live}
                        onClick={() => void onRevoke(row.id)}
                      >
                        <IconWarning size={16} />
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

      <PlatformPager
        page={page}
        count={count}
        pageSize={PLATFORM_PAGE_SIZE}
        onGo={goToPage}
        t={t}
      />
    </section>
  );
}

export default function MembersPage(): React.ReactElement {
  // `useSearchParams()` ҳатман дар дохили `Suspense` — вагарна `next build`
  // меафтад ва `tsc` инро НАМЕБИНАД (дарси Phase 8/9).
  return (
    <Suspense fallback={null}>
      <MembersTable />
    </Suspense>
  );
}
