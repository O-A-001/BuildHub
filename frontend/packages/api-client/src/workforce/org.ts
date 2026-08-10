// API-и 8.3 — `contractors/`, `contractor-worker-links/`, `teams/`,
// `team-members/`.
//
// *** МАҲДУДИЯТҲОИ МЕТОД (аз http_method_names-и backend) ***
// `contractor-worker-links/` PATCH НАДОРАД — анҷоми пайванд танҳо аз
// action-и `end` (таърих аз нав кушода намешавад). `team-members/` танҳо
// GET/PATCH дорад — сохтан/хуруҷ аз action-ҳои дастаанд.

import type {
  ContractorWorkerLink,
  ContractorWorkerLinkCreateBody,
  ContractorWorkerLinkEndBody,
  ContractorWorkerLinkFilters,
  Paginated,
  TeamAddMemberBody,
  TeamRemoveMemberBody,
  TeamSetLeaderBody,
  UUID,
  WorkTeam,
  WorkTeamCreateBody,
  WorkTeamFilters,
  WorkTeamMember,
  WorkTeamMemberFilters,
  WorkTeamMemberUpdateBody,
  WorkTeamWriteBody,
  WorkforceContractor,
  WorkforceContractorCreateBody,
  WorkforceContractorFilters,
  WorkforceContractorWriteBody,
  WorkforceTransitionBody,
} from "@buildhub/types";
import { WORKFORCE_ROOT, type WorkforceHttp } from "./http";

const CONTRACTORS = `${WORKFORCE_ROOT}contractors/`;
const CONTRACTOR_LINKS = `${WORKFORCE_ROOT}contractor-worker-links/`;
const TEAMS = `${WORKFORCE_ROOT}teams/`;
const TEAM_MEMBERS = `${WORKFORCE_ROOT}team-members/`;

export function createContractorsApi(http: WorkforceHttp) {
  return {
    list(params?: WorkforceContractorFilters): Promise<Paginated<WorkforceContractor>> {
      return http.getList<WorkforceContractor>(CONTRACTORS, { ...params });
    },

    get(id: UUID): Promise<WorkforceContractor> {
      return http.get<WorkforceContractor>(`${CONTRACTORS}${id}/`);
    },

    create(body: WorkforceContractorCreateBody): Promise<WorkforceContractor> {
      return http.post<WorkforceContractor>(CONTRACTORS, body);
    },

    update(
      id: UUID,
      body: WorkforceContractorWriteBody,
      expectedVersion: number
    ): Promise<WorkforceContractor> {
      return http.patch<WorkforceContractor>(
        `${CONTRACTORS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${CONTRACTORS}${id}/`, http.withVersion({}, expectedVersion));
    },

    // --- гузаришҳои ҳолат (матритса дар service) ------------------------------
    approve(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<WorkforceContractor> {
      return http.post<WorkforceContractor>(
        `${CONTRACTORS}${id}/approve/`,
        http.withVersion(body, expectedVersion)
      );
    },

    activate(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<WorkforceContractor> {
      return http.post<WorkforceContractor>(
        `${CONTRACTORS}${id}/activate/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Сабаб ҲАТМист (қоидаи service). */
    suspend(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<WorkforceContractor> {
      return http.post<WorkforceContractor>(
        `${CONTRACTORS}${id}/suspend/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Сабаб ҲАТМист; пудратчии блокшуда таъиноти нав намегирад. */
    block(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<WorkforceContractor> {
      return http.post<WorkforceContractor>(
        `${CONTRACTORS}${id}/block/`,
        http.withVersion(body, expectedVersion)
      );
    },

    archive(
      id: UUID,
      body: WorkforceTransitionBody,
      expectedVersion: number
    ): Promise<WorkforceContractor> {
      return http.post<WorkforceContractor>(
        `${CONTRACTORS}${id}/archive/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export function createContractorWorkerLinksApi(http: WorkforceHttp) {
  return {
    list(params?: ContractorWorkerLinkFilters): Promise<Paginated<ContractorWorkerLink>> {
      return http.getList<ContractorWorkerLink>(CONTRACTOR_LINKS, { ...params });
    },

    get(id: UUID): Promise<ContractorWorkerLink> {
      return http.get<ContractorWorkerLink>(`${CONTRACTOR_LINKS}${id}/`);
    },

    /** Аз service мегузарад: пудратчии blocked ва дубликат 409/422 мегиранд. */
    create(body: ContractorWorkerLinkCreateBody): Promise<ContractorWorkerLink> {
      return http.post<ContractorWorkerLink>(CONTRACTOR_LINKS, body);
    },

    /**
     * Анҷоми пайванд — ЯГОНА роҳи «хуруҷ» (PATCH дар backend нест: таърих
     * аз нав кушода намешавад).
     */
    end(
      id: UUID,
      body: ContractorWorkerLinkEndBody,
      expectedVersion: number
    ): Promise<ContractorWorkerLink> {
      return http.post<ContractorWorkerLink>(
        `${CONTRACTOR_LINKS}${id}/end/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${CONTRACTOR_LINKS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createTeamsApi(http: WorkforceHttp) {
  return {
    list(params?: WorkTeamFilters): Promise<Paginated<WorkTeam>> {
      return http.getList<WorkTeam>(TEAMS, { ...params });
    },

    get(id: UUID): Promise<WorkTeam> {
      return http.get<WorkTeam>(`${TEAMS}${id}/`);
    },

    create(body: WorkTeamCreateBody): Promise<WorkTeam> {
      return http.post<WorkTeam>(TEAMS, body);
    },

    /** `leader` ин ҷо ҚАБУЛ НАМЕШАВАД — танҳо аз `setLeader`. */
    update(id: UUID, body: WorkTeamWriteBody, expectedVersion: number): Promise<WorkTeam> {
      return http.patch<WorkTeam>(`${TEAMS}${id}/`, http.withVersion(body, expectedVersion));
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${TEAMS}${id}/`, http.withVersion({}, expectedVersion));
    },

    // --- амалҳои узвият -------------------------------------------------------
    /** Роҳбар бояд узви ФАЪОЛи даста бошад — service месанҷад. */
    setLeader(id: UUID, body: TeamSetLeaderBody, expectedVersion: number): Promise<WorkTeam> {
      return http.post<WorkTeam>(
        `${TEAMS}${id}/set-leader/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Узвияти фаъоли такрорӣ 409 `team_member_duplicate` мегирад. */
    addMember(
      id: UUID,
      body: TeamAddMemberBody,
      expectedVersion: number
    ): Promise<WorkTeamMember> {
      return http.post<WorkTeamMember>(
        `${TEAMS}${id}/add-member/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Хуруҷ = `left_at`, на ҳазф — таърих нигоҳ дошта мешавад. */
    removeMember(
      id: UUID,
      body: TeamRemoveMemberBody,
      expectedVersion: number
    ): Promise<WorkTeamMember> {
      return http.post<WorkTeamMember>(
        `${TEAMS}${id}/remove-member/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export function createTeamMembersApi(http: WorkforceHttp) {
  return {
    list(params?: WorkTeamMemberFilters): Promise<Paginated<WorkTeamMember>> {
      return http.getList<WorkTeamMember>(TEAM_MEMBERS, { ...params });
    },

    get(id: UUID): Promise<WorkTeamMember> {
      return http.get<WorkTeamMember>(`${TEAM_MEMBERS}${id}/`);
    },

    /** Танҳо `role`/`is_primary` — worker/team/left_at тағйир намеёбанд. */
    update(
      id: UUID,
      body: WorkTeamMemberUpdateBody,
      expectedVersion: number
    ): Promise<WorkTeamMember> {
      return http.patch<WorkTeamMember>(
        `${TEAM_MEMBERS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    // `create`/`remove` ҚАСДАН НЕСТАНД: `WorkTeamMemberViewSet` танҳо
    // GET/PATCH дорад — узвият аз `teams.addMember`/`teams.removeMember`
    // идора мешавад, то таърихи left_at ҳеҷ гоҳ бо ҳазф гум нашавад.
  };
}

export type ContractorsApi = ReturnType<typeof createContractorsApi>;
export type ContractorWorkerLinksApi = ReturnType<typeof createContractorWorkerLinksApi>;
export type TeamsApi = ReturnType<typeof createTeamsApi>;
export type TeamMembersApi = ReturnType<typeof createTeamMembersApi>;
