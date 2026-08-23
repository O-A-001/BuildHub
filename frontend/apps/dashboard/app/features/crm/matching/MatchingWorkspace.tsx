"use client";

// Экрани «интихоби объект» барои як lead.
//
// СОХТОРИ ХОНИШҲО (се дархости мустақил, ҳар кадом ҳолати худро дорад):
//   1. хоҳишҳои lead      — `crm.matching.leadPreferences`;
//   2. луғати инвентар    — лоиҳа, бино, хусусиятҳо (барои филтр ва номҳо);
//   3. худи мутобиқат     — `crm.matching.matchUnits`.
// Хатои яке дигареро намекушад: агар луғат наомада бошад, натиҷа ба ҷои номи
// лоиҳа сатри холӣ мегирад, вале рӯйхат кор мекунад.
//
// ФИЛТРҲО ДАР URL: лоиҳа, бино, ҳолатҳо, ҳудуди номзадҳо, вазнҳо ва саҳифа.
// Пайванди нусхабардошташуда айнан ҳамон натиҷаро медиҳад — маҳз ин чиз аз
// экрани интихоб абзори корӣ месозад, на панели «як бор нигоҳ кардан».
//
// ҲЕҶ ХОЛ ДАР КЛИЕНТ ҲИСОБ НАМЕШАВАД. Ҳамаи рақамҳо ва сабабҳо ҳамон тавре
// нишон дода мешаванд, ки сервер додааст; тартиб низ тағйир дода намешавад.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  Building,
  CrmMatchUnitsBody,
  CrmMatchUnitsResponse,
  CrmMatchLeadPreferences,
  CrmMatchedUnit,
  CrmUnitInterestCreated,
  CrmUnitInterestWarning,
  Project,
  UnitFeatureDefinition,
  UUID,
} from "@buildhub/types";
import { UNIT_STATUSES } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { useQueryState } from "../../../components/unit/useQueryState";
import {
  CrmEmptyState,
  CrmErrorState,
  CrmLoadingState,
  CrmPageHeader,
  CrmPagination,
  crmColors,
  panelStyle,
} from "../shared/components";
import { useCrmError } from "../shared/errors";
import { useCrmQuery } from "../shared/hooks";
import { findCrmNavItem, canSeeCrmNavItem } from "../navigation";
// Аз ФАЙЛИ доимиҳо, на аз barrel-и домен: barrel `./api`-ро низ мекашад, ва он
// loader-и `allowed-actions`-ро сабт мекунад — ба ин экран лозим нест.
import { RESERVATION_CREATE_HOLD, newHoldHref } from "../reservations/constants";
import { SHOWING_PERMISSIONS, newShowingHref } from "../showings/constants";
import { AddInterestDialog, UnitInterestPanel } from "../unit-interests";
import type { AddInterestTarget, UnitPriceHint } from "../unit-interests";
import { LeadPreferencesPanel } from "./LeadPreferencesPanel";
import { MatchCompare } from "./MatchCompare";
import { MatchResultCard } from "./MatchResultCard";
import { MatchSearchPanel, type MatchSearchValue } from "./MatchSearchPanel";
import { labelled } from "./reasons";
import { decodeStatuses, decodeWeights, encodeStatuses, encodeWeights, hasUsableWeights } from "./searchState";
import { displayPrice, type UnitLookups } from "./unitFacts";

/** Чанд объектро паҳлӯ ба паҳлӯ муқоиса кардан мумкин аст. */
export const MAX_COMPARE = 4;

/** Ҳадди `page_size` барои луғатҳои инвентар (лоиҳа, бино, хусусият). */
const LOOKUP_PAGE_SIZE = 200;

/**
 * Ҳолати ҷустуҷӯ дар URL.
 *
 * ЭЗОҲ: `as const` ҚАСДАН НЕСТ. Бо он ҳар майдон типи ЛИТЕРАЛӢ мегирифт
 * (`page: 1`, на `page: number`) ва `setUrlState({page: 3})` бо TS2322
 * компил намешуд.
 *
 * Қиматҳои `limit`/`page_size` пешфарзи UI мебошанд, на пешфарзи муҳаррик:
 * вазнҳо ва рӯйхати ҳолатҳо холӣ мемонанд, яъне сервер қоидаҳои ХУДро татбиқ
 * мекунад.
 */
const DEFAULTS: {
  project: string;
  building: string;
  statuses: string;
  limit: number;
  page: number;
  page_size: number;
  weights: string;
} = {
  project: "",
  building: "",
  statuses: "",
  limit: 50,
  page: 1,
  page_size: 25,
  weights: "",
};

interface InventoryLookups {
  projects: Project[];
  buildings: Building[];
  features: UnitFeatureDefinition[];
}

export interface MatchingWorkspaceProps {
  leadId: UUID;
}

export function MatchingWorkspace({ leadId }: MatchingWorkspaceProps) {
  const { client, hasPermission } = useAuth();
  const { t } = useLocale();
  const { message, fieldErrors } = useCrmError();

  const [urlState, setUrlState] = useQueryState({ ...DEFAULTS });

  const [compareIds, setCompareIds] = useState<readonly string[]>([]);
  const [interestTarget, setInterestTarget] = useState<AddInterestTarget | null>(null);
  const [warnings, setWarnings] = useState<readonly CrmUnitInterestWarning[]>([]);
  const [interestsToken, setInterestsToken] = useState(0);
  const [matchToken, setMatchToken] = useState(0);

  // --- хоҳишҳои lead ---------------------------------------------------------
  const leadQuery = useCrmQuery<CrmMatchLeadPreferences>(
    () => client.crm.matching.leadPreferences(leadId),
    { deps: [leadId] }
  );

  // --- луғати инвентар -------------------------------------------------------
  const lookupsQuery = useCrmQuery<InventoryLookups>(
    async () => {
      const [projects, buildings, features] = await Promise.all([
        client.projects({ page_size: LOOKUP_PAGE_SIZE, is_active: true }),
        client.buildings({ page_size: LOOKUP_PAGE_SIZE }),
        client.unitFeatureDefinitions({ page_size: LOOKUP_PAGE_SIZE }),
      ]);
      return {
        projects: projects.results,
        buildings: buildings.results,
        features: features.results,
      };
    },
    { deps: [] }
  );

  const lookupData = lookupsQuery.data;

  const projectNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const project of lookupData?.projects ?? []) map.set(project.id, project.name);
    return map;
  }, [lookupData]);

  const buildingNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const building of lookupData?.buildings ?? []) map.set(building.id, building.name);
    return map;
  }, [lookupData]);

  const featureNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const feature of lookupData?.features ?? []) map.set(feature.code, feature.name);
    return map;
  }, [lookupData]);

  const lookups: UnitLookups = useMemo(
    () => ({
      projectName: (id: string) => projectNames.get(id) ?? "",
      buildingName: (id: string) => buildingNames.get(id) ?? "",
    }),
    [buildingNames, projectNames]
  );

  const featureName = useCallback(
    (code: string) => featureNames.get(code) ?? "",
    [featureNames]
  );

  // --- ҳолати ҷустуҷӯ --------------------------------------------------------
  const statuses = useMemo(
    () => decodeStatuses(urlState.statuses, UNIT_STATUSES),
    [urlState.statuses]
  );

  const weights = useMemo(() => {
    if (urlState.weights === "") return null;
    const decoded = decodeWeights(urlState.weights);
    return Object.keys(decoded).length === 0 ? null : decoded;
  }, [urlState.weights]);

  const search: MatchSearchValue = useMemo(
    () => ({
      project: urlState.project,
      building: urlState.building,
      statuses,
      limit: urlState.limit,
      pageSize: urlState.page_size,
      weights,
    }),
    [statuses, urlState.building, urlState.limit, urlState.page_size, urlState.project, weights]
  );

  const applySearch = useCallback(
    (patch: Partial<MatchSearchValue>) => {
      const next: Record<string, string | number> = { page: 1 };
      if (patch.project !== undefined) next.project = patch.project;
      if (patch.building !== undefined) next.building = patch.building;
      if (patch.statuses !== undefined) next.statuses = encodeStatuses(patch.statuses);
      if (patch.limit !== undefined) next.limit = patch.limit;
      if (patch.pageSize !== undefined) next.page_size = patch.pageSize;
      if (patch.weights !== undefined) {
        next.weights = patch.weights === null ? "" : encodeWeights(patch.weights);
      }
      setUrlState(next);
    },
    [setUrlState]
  );

  const resetSearch = useCallback(() => {
    setUrlState({ ...DEFAULTS });
  }, [setUrlState]);

  // --- худи мутобиқат --------------------------------------------------------
  const body: CrmMatchUnitsBody = useMemo(() => {
    const payload: CrmMatchUnitsBody = {
      limit: urlState.limit,
      page: urlState.page,
      page_size: urlState.page_size,
    };
    if (urlState.project !== "") payload.project = urlState.project;
    if (urlState.building !== "") payload.building = urlState.building;
    if (statuses.length > 0) payload.statuses = statuses;
    // Вазнҳо ТАНҲО он гоҳ фиристода мешаванд, ки ҷамъашон аз сифр калон бошад;
    // вагарна сервер `zero_total` медиҳад, дар ҳоле ки маънои корбар «пешфарз»
    // буд.
    if (weights !== null && hasUsableWeights(weights)) payload.weights = weights;
    return payload;
  }, [statuses, urlState.building, urlState.limit, urlState.page, urlState.page_size, urlState.project, weights]);

  const bodyKey = JSON.stringify(body);

  const matchQuery = useCrmQuery<CrmMatchUnitsResponse>(
    () => client.crm.matching.matchUnits(leadId, body),
    { deps: [leadId, bodyKey, matchToken], keepPreviousData: true }
  );

  // `?? []` дар ҳар render массиви НАВ месозад — бе `useMemo` ҳамаи
  // ҳисобҳои поёнӣ (нархҳо, муқоиса) ҳар бор аз нав иҷро мешуданд.
  const results = useMemo(() => matchQuery.data?.results ?? [], [matchQuery.data]);

  // --- нархи ҷории объектҳо барои муқоиса бо snapshot ------------------------
  const priceHints = useMemo(() => {
    const map = new Map<string, UnitPriceHint>();
    for (const match of results) {
      map.set(match.unit.id, {
        price: displayPrice(match.unit),
        currency: match.unit.currency,
      });
    }
    return map;
  }, [results]);

  // --- муқоиса ---------------------------------------------------------------
  // Объекти интихобшуда, ки дар саҳифаи ҷорӣ нест, аз рӯйхат меафтад — нигоҳ
  // доштани он маънои нигоҳ доштани нусхаи маълумоти кӯҳнаро медошт.
  const compared = useMemo(
    () => compareIds.map((id) => results.find((item) => item.unit.id === id)).filter(isMatch),
    [compareIds, results]
  );

  const toggleCompare = useCallback((unitId: UUID) => {
    setCompareIds((previous) =>
      previous.includes(unitId)
        ? previous.filter((id) => id !== unitId)
        : previous.length >= MAX_COMPARE
          ? previous
          : [...previous, unitId]
    );
  }, []);

  // --- пайвандҳои доменҳои ҳамсоя -------------------------------------------
  // Ҳеҷ роҳ ин ҷо дастӣ навишта намешавад: ҳарду истинод аз ёрдамчии ҲАМОН
  // домен меоянд (`newShowingHref`, `newHoldHref`), яъне номи параметрҳо як
  // сарчашма доранд ва саҳифаи мақсад онҳоро айнан ҳамон тавр мехонад.
  //
  // *** ЧАРО ИҶОЗАТИ ХОНИШ КИФОЯ НЕСТ ***
  // Тугмаҳо АМАЛ пешниҳод мекунанд, на кушодани рӯйхат. Саҳифаи «банди нав»
  // `reservation.create_hold` мехоҳад ва диалоги намоиши нав —
  // `crm_showing.create`. Бо танҳо иҷозати `view` корбар истинодро мезад ва ба
  // саҳифаи «дастрасӣ нест» меафтод. Барои намоиш ҳарду шарт лозим аст: диалог
  // дар саҳифаи РӮЙХАТ зиндагӣ мекунад, ва он бо `crm_showing.view` баста аст.
  const showingsItem = findCrmNavItem("/crm/showings");
  const canSeeShowings = showingsItem !== null && canSeeCrmNavItem(showingsItem, hasPermission);
  const canScheduleShowing = canSeeShowings && hasPermission(SHOWING_PERMISSIONS.create);
  const canCreateHold = hasPermission(RESERVATION_CREATE_HOLD);

  const contactId = leadQuery.data?.contact ?? null;

  // --- deal-и ҳамин lead (агар он аллакай табдил ёфта бошад) -----------------
  //
  // *** ЧАРО ИН ДАРХОСТ ЛОЗИМ АСТ ***
  // Ҳам «объекти асосӣ» (`make-primary`) ва ҳам қоидаи дубликат
  // (`uq_unit_interest_opp_unit`) ТАНҲО дар доираи deal маъно доранд: сервер
  // барои таваҷҷуҳи бе `opportunity` ҳарду-ро сарфи назар мекунад. То ин ҷо
  // экран ҳамеша `opportunity: null` мефиристод, бинобар ин таваҷҷуҳҳое, ки
  // агент баъди табдили lead месохт, ба deal ҲЕҶ ГОҲ намечаспиданд: марҳилаи
  // `unit_selection` талаботи худро иҷрошуда намедид ва `primary_unit`-и deal
  // аз интерфейс умуман гузошта намешуд. Акнун deal ёфта мешавад ва таваҷҷуҳ ба
  // ҳамон ҷое меафтад, ки домен интизор аст.
  const dealQuery = useCrmQuery<UUID | null>(
    async () => {
      const page = await client.crm.opportunities.list({ lead: leadId, page_size: 1 });
      return page.results[0]?.id ?? null;
    },
    { deps: [leadId] }
  );
  const opportunityId = dealQuery.data ?? null;

  // --- сохтани таваҷҷуҳ ------------------------------------------------------
  const onInterestCreated = useCallback(
    (created: CrmUnitInterestCreated) => {
      setInterestTarget(null);
      // Огоҳиҳо СУКУТ карда намешаванд: сервер амалро иҷро кард, вале ошкоро
      // мегӯяд, ки интихоб кафолати дастрасӣ надорад. Агар онҳо партофта
      // мешуданд, агент бо боварии комил объекти бандшударо ба муштарӣ ваъда
      // мекард.
      setWarnings(created.warnings);
      setInterestsToken((token) => token + 1);
      // `can_create_interest` дар натиҷа кӯҳна шуд — мутобиқатро аз нав мехонем.
      setMatchToken((token) => token + 1);
    },
    []
  );

  const createInterest = useCallback(
    (payload: Parameters<typeof client.crm.unitInterests.create>[0]) =>
      client.crm.unitInterests.create(payload),
    [client]
  );

  const onInterestsChanged = useCallback(() => {
    setMatchToken((token) => token + 1);
  }, []);

  // Огоҳии `aria-live` дар бораи натиҷаи нав — корбари screen reader вагарна
  // намедонад, ки ҷадвал иваз шуд.
  const [announcement, setAnnouncement] = useState("");
  useEffect(() => {
    if (matchQuery.loading) {
      setAnnouncement(t("crm.matching.live.loading"));
      return;
    }
    if (matchQuery.data === null) return;
    setAnnouncement(
      labelled(t("crm.matching.live.loaded"), matchQuery.data.count)
    );
  }, [matchQuery.data, matchQuery.loading, t]);

  const searchFieldErrors = fieldErrors(matchQuery.error);
  const count = matchQuery.data?.count ?? 0;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CrmPageHeader
        title={t("crm.matching.title")}
        subtitle={leadQuery.data?.title ?? t("crm.matching.subtitle")}
        backHref={`/crm/leads/${leadId}`}
        backLabel={t("crm.matching.backToLead")}
        breadcrumbs={[
          { key: "leads", label: t("crm.matching.breadcrumb.leads"), href: "/crm/leads" },
          {
            key: "lead",
            label: leadQuery.data?.title ?? t("crm.matching.breadcrumb.lead"),
            href: `/crm/leads/${leadId}`,
          },
          { key: "matching", label: t("crm.matching.title") },
        ]}
      />

      {leadQuery.loading && leadQuery.data === null ? (
        <CrmLoadingState variant="panel" rows={3} />
      ) : leadQuery.error !== null ? (
        <CrmErrorState
          title={t("crm.matching.results.errorTitle")}
          message={message(leadQuery.error)}
          onRetry={leadQuery.reload}
        />
      ) : leadQuery.data === null ? null : (
        <LeadPreferencesPanel
          preferences={leadQuery.data}
          projectName={
            leadQuery.data.preferred_project === null
              ? ""
              : lookups.projectName(leadQuery.data.preferred_project)
          }
          featureName={featureName}
        />
      )}

      {/* Панели ҷустуҷӯ ҳангоми боркунӣ ХОМӮШ НАМЕШАВАД. Маҳз рафтори «зуд
          филтрро иваз кардан» ҷавоби кӯҳнаро ба вуҷуд меорад, ва ҳимоя аз он
          дар `useCrmQuery` аст — на дар манъ кардани корбар. */}
      {warnings.length === 0 ? null : (
        <div
          role="alert"
          className="stack"
          style={{
            gap: 6,
            padding: 12,
            borderRadius: 8,
            border: `1px solid ${crmColors.borderStrong}`,
            background: crmColors.warningSoft,
          }}
        >
          <p style={{ margin: 0, fontWeight: 700, fontSize: 13 }}>
            {t("crm.matching.warning.title")}
          </p>
          <ul style={{ margin: 0, paddingInlineStart: 18, fontSize: 13 }}>
            {warnings.map((warning) => {
              // Матни худӣ аз рӯи код; агар код нав бошад — матни тайёри сервер.
              const key = `crm.matching.warning.${warning.code}`;
              const text = t(key);
              return <li key={warning.code}>{text === key ? warning.message : text}</li>;
            })}
          </ul>
          <button
            type="button"
            onClick={() => setWarnings([])}
            style={{
              alignSelf: "flex-start",
              padding: "4px 10px",
              borderRadius: 8,
              border: `1px solid ${crmColors.borderStrong}`,
              background: crmColors.surface,
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            {t("crm.common.close")}
          </button>
        </div>
      )}

      <MatchSearchPanel
        value={search}
        onChange={applySearch}
        onReset={resetSearch}
        projects={lookupData?.projects ?? []}
        buildings={lookupData?.buildings ?? []}
        fieldErrors={searchFieldErrors}
      />

      <section className="stack" aria-labelledby="crm-match-results-title" style={{ gap: 12 }}>
        <div className="row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div className="stack" style={{ gap: 4, minWidth: 0 }}>
            <h2 id="crm-match-results-title" style={{ margin: 0, fontSize: 16 }}>
              {t("crm.matching.results.title")}
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("crm.matching.results.serverTruth")}
            </p>
          </div>
          <p style={{ margin: 0, fontSize: 13, color: crmColors.textMuted }}>
            {labelled(t("crm.matching.results.count"), count)}
          </p>
        </div>

        <p aria-live="polite" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)" }}>
          {announcement}
        </p>

        {matchQuery.error !== null && results.length === 0 ? (
          <CrmErrorState
            title={t("crm.matching.results.errorTitle")}
            message={message(matchQuery.error)}
            requestId={null}
            onRetry={matchQuery.reload}
          />
        ) : matchQuery.loading && results.length === 0 ? (
          <CrmLoadingState variant="panel" rows={4} />
        ) : results.length === 0 ? (
          <div style={panelStyle}>
            <CrmEmptyState
              variant="noResults"
              title={t("crm.matching.results.empty")}
              hint={t("crm.matching.results.emptyHint")}
            />
          </div>
        ) : (
          <div className="stack" style={{ gap: 12 }} aria-busy={matchQuery.loading}>
            {results.map((match) => (
              <MatchResultCard
                key={match.unit.id}
                match={match}
                lookups={lookups}
                compared={compareIds.includes(match.unit.id)}
                canCompare={compareIds.length < MAX_COMPARE}
                onToggleCompare={toggleCompare}
                onAddInterest={(selected) =>
                  setInterestTarget({
                    unitId: selected.unit.id,
                    unitLabel:
                      selected.unit.label === "" ? selected.unit.number : selected.unit.label,
                  })
                }
                showingHref={
                  canScheduleShowing
                    ? newShowingHref({ unit: match.unit.id, contact: contactId, lead: leadId })
                    : null
                }
                holdHref={
                  canCreateHold
                    ? newHoldHref({ unit: match.unit.id, contact: contactId, lead: leadId })
                    : null
                }
              />
            ))}
          </div>
        )}

        <CrmPagination
          page={urlState.page}
          pageSize={urlState.page_size}
          count={count}
          onPageChange={(next) => setUrlState({ page: next })}
          onPageSizeChange={(size) => setUrlState({ page_size: size, page: 1 })}
          disabled={matchQuery.loading}
        />
      </section>

      <MatchCompare
        matches={compared}
        lookups={lookups}
        maxItems={MAX_COMPARE}
        onClear={() => setCompareIds([])}
      />

      <UnitInterestPanel
        client={client}
        leadId={leadId}
        reloadToken={interestsToken}
        priceHints={priceHints}
        onChanged={onInterestsChanged}
      />

      {contactId === null ? null : (
        <AddInterestDialog
          open={interestTarget !== null}
          target={interestTarget}
          contactId={contactId}
          leadId={leadId}
          // Агар lead аллакай ба deal табдил ёфта бошад, таваҷҷуҳ ба ҲАМОН deal
          // мечаспад — вагарна «объекти асосӣ» ва санҷиши дубликат маъно надоранд
          // (ниг. `dealQuery` дар боло). Барои lead-и ҳанӯз табдилнаёфта ин ҷо
          // `null` мемонад ва рафтори пештара нигоҳ дошта мешавад.
          opportunityId={opportunityId}
          onCancel={() => setInterestTarget(null)}
          onCreated={onInterestCreated}
          createInterest={createInterest}
        />
      )}
    </div>
  );
}

/** Type guard барои `Array.filter` — `undefined`-ро аз рӯйхат мебарорад. */
function isMatch(value: CrmMatchedUnit | undefined): value is CrmMatchedUnit {
  return value !== undefined;
}

export default MatchingWorkspace;
