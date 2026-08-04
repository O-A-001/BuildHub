// API-и ҷадвал, тақвим, marra, вобастагӣ ва baseline.
//
// *** ЧАРО ҚАРИБ ҲАМАИ РОҲҲО ЛОИҲА-SCOPED-АНД ***
// Роҳҳои воқеӣ дар `views_schedule.SCHEDULE_URLPATTERNS` эълон шудаанд ва
// шакли `projects/{id}/schedule/…` доранд. `urls.py` ҳамон ViewSet-ҳоро дар
// router низ сабт мекунад (`schedules/`, `milestones/`, …), вале он роҳҳо
// КОР НАМЕКУНАНД: `ProjectScopedMixin.get_project` `kwargs["project_id"]`-ро
// мехонад, ки дар роҳи router умуман нест. Барои ҳамин ин ҷо танҳо роҳҳои
// лоиҳа-scoped истифода мешаванд — ҳамон роҳҳое, ки backend воқеан
// коркард мекунад.
//
// Тартиби сегментҳо низ муҳим аст: `critical-path/` ва `change-status/` СОБИТ
// мебошанд ва дар `SCHEDULE_URLPATTERNS` ПЕШ аз роҳҳои параметрдор меистанд.

import type {
  BaselineCompareResponse,
  ConstructionMilestone,
  ConstructionMilestoneFilters,
  ConstructionMilestoneWriteBody,
  ConstructionSchedule,
  ConstructionScheduleWriteBody,
  CriticalPathResponse,
  MilestoneStatusChangeBody,
  NonWorkingDay,
  NonWorkingDayWriteBody,
  Paginated,
  ScheduleBaseline,
  ScheduleBaselineCaptureBody,
  ScheduleBaselineDetail,
  ScheduleEntry,
  ScheduleEntryCreateBody,
  ScheduleEntryUpdateBody,
  ScheduleStatusChangeBody,
  TaskDependency,
  TaskDependencyCreateBody,
  UUID,
  WorkingCalendar,
  WorkingCalendarFilters,
  WorkingCalendarPreview,
  WorkingCalendarWriteBody,
  ConstructionListParams,
} from "@buildhub/types";
import { CONSTRUCTION_ROOT, projectPath, type ConstructionHttp } from "./http";

const CALENDARS = `${CONSTRUCTION_ROOT}calendars/`;

export function createConstructionScheduleApi(http: ConstructionHttp) {
  return {
    /** Ҷадвали лоиҳа. 404 `schedule_missing`, агар ҳанӯз сохта нашуда бошад. */
    get(projectId: UUID): Promise<ConstructionSchedule> {
      return http.get<ConstructionSchedule>(projectPath(projectId, "schedule/"));
    },

    /**
     * Ҷадвалро месозад ё МАВҶУДАШРО бармегардонад (идемпотент).
     *
     * Дар лоиҳа ЯК ҷадвал аст (`OneToOneField`), бинобар ин дархости такрорӣ
     * 200 медиҳад, на 409 — ва `expected_version` ин ҷо лозим нест.
     */
    create(projectId: UUID, body: ConstructionScheduleWriteBody): Promise<ConstructionSchedule> {
      return http.post<ConstructionSchedule>(projectPath(projectId, "schedule/"), body);
    },

    update(
      projectId: UUID,
      body: ConstructionScheduleWriteBody,
      expectedVersion: number
    ): Promise<ConstructionSchedule> {
      return http.patch<ConstructionSchedule>(
        projectPath(projectId, "schedule/"),
        http.withVersion(body, expectedVersion)
      );
    },

    changeStatus(
      projectId: UUID,
      body: ScheduleStatusChangeBody,
      expectedVersion: number
    ): Promise<ConstructionSchedule> {
      return http.post<ConstructionSchedule>(
        projectPath(projectId, "schedule/change-status/"),
        http.withVersion(body, expectedVersion)
      );
    },

    /** Critical path бо float, блок ва мӯҳлат — ҳисоб ҳамеша дар backend. */
    criticalPath(projectId: UUID): Promise<CriticalPathResponse> {
      return http.get<CriticalPathResponse>(projectPath(projectId, "schedule/critical-path/"));
    },

    // --- сатрҳои ҷадвал ---
    listEntries(projectId: UUID, params?: ConstructionListParams): Promise<Paginated<ScheduleEntry>> {
      return http.getList<ScheduleEntry>(projectPath(projectId, "schedule/entries/"), {
        ...params,
      });
    },

    getEntry(projectId: UUID, entryId: UUID): Promise<ScheduleEntry> {
      return http.get<ScheduleEntry>(projectPath(projectId, `schedule/entries/${entryId}/`));
    },

    createEntry(projectId: UUID, body: ScheduleEntryCreateBody): Promise<ScheduleEntry> {
      return http.post<ScheduleEntry>(projectPath(projectId, "schedule/entries/"), body);
    },

    updateEntry(
      projectId: UUID,
      entryId: UUID,
      body: ScheduleEntryUpdateBody,
      expectedVersion: number
    ): Promise<ScheduleEntry> {
      return http.patch<ScheduleEntry>(
        projectPath(projectId, `schedule/entries/${entryId}/`),
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Ҳазфи сатр.
     *
     * `expected_version` дар БАДАНи `DELETE` меравад — `views_schedule.destroy`
     * онро аз `request.data` мехонад, на аз query (ниг. `ConstructionHttp.del`).
     */
    deleteEntry(projectId: UUID, entryId: UUID, expectedVersion: number): Promise<void> {
      return http.del(
        projectPath(projectId, `schedule/entries/${entryId}/`),
        http.withVersion({}, expectedVersion)
      );
    },
  };
}

export function createConstructionMilestonesApi(http: ConstructionHttp) {
  return {
    list(
      projectId: UUID,
      params?: ConstructionMilestoneFilters
    ): Promise<Paginated<ConstructionMilestone>> {
      return http.getList<ConstructionMilestone>(projectPath(projectId, "milestones/"), {
        ...params,
      });
    },

    get(projectId: UUID, milestoneId: UUID): Promise<ConstructionMilestone> {
      return http.get<ConstructionMilestone>(projectPath(projectId, `milestones/${milestoneId}/`));
    },

    create(
      projectId: UUID,
      body: ConstructionMilestoneWriteBody
    ): Promise<ConstructionMilestone> {
      return http.post<ConstructionMilestone>(projectPath(projectId, "milestones/"), body);
    },

    /** PATCH-и майдонҳо. `status` ин ҷо НЕСТ — барои он `changeStatus`. */
    update(
      projectId: UUID,
      milestoneId: UUID,
      body: ConstructionMilestoneWriteBody,
      expectedVersion: number
    ): Promise<ConstructionMilestone> {
      return http.patch<ConstructionMilestone>(
        projectPath(projectId, `milestones/${milestoneId}/`),
        http.withVersion(body, expectedVersion)
      );
    },

    changeStatus(
      projectId: UUID,
      milestoneId: UUID,
      body: MilestoneStatusChangeBody,
      expectedVersion: number
    ): Promise<ConstructionMilestone> {
      return http.post<ConstructionMilestone>(
        projectPath(projectId, `milestones/${milestoneId}/change-status/`),
        http.withVersion(body, expectedVersion)
      );
    },

    remove(projectId: UUID, milestoneId: UUID, expectedVersion: number): Promise<void> {
      return http.del(
        projectPath(projectId, `milestones/${milestoneId}/`),
        http.withVersion({}, expectedVersion)
      );
    },
  };
}

export function createConstructionDependenciesApi(http: ConstructionHttp) {
  return {
    list(projectId: UUID, params?: ConstructionListParams): Promise<Paginated<TaskDependency>> {
      return http.getList<TaskDependency>(projectPath(projectId, "dependencies/"), { ...params });
    },

    get(projectId: UUID, dependencyId: UUID): Promise<TaskDependency> {
      return http.get<TaskDependency>(projectPath(projectId, `dependencies/${dependencyId}/`));
    },

    /**
     * Камони нав дар граф.
     *
     * `expectedVersion` версияи ГРАФ (сатри ҷадвал) аст, на вобастагӣ: ду
     * корбар метавонистанд ҳамзамон ду камон илова кунанд ва давра созанд.
     */
    create(
      projectId: UUID,
      body: TaskDependencyCreateBody,
      expectedVersion: number
    ): Promise<TaskDependency> {
      return http.post<TaskDependency>(
        projectPath(projectId, "dependencies/"),
        http.withVersion(body, expectedVersion)
      );
    },

    /** `expected_version` ин ҷо низ версияи ГРАФ аст, на вобастагӣ. */
    remove(projectId: UUID, dependencyId: UUID, expectedVersion: number): Promise<void> {
      return http.del(
        projectPath(projectId, `dependencies/${dependencyId}/`),
        http.withVersion({}, expectedVersion)
      );
    },
  };
}

export function createConstructionBaselinesApi(http: ConstructionHttp) {
  return {
    list(projectId: UUID, params?: ConstructionListParams): Promise<Paginated<ScheduleBaseline>> {
      return http.getList<ScheduleBaseline>(projectPath(projectId, "baselines/"), { ...params });
    },

    /** Baseline бо ҳамаи сатрҳояш (`ScheduleBaselineDetailSerializer`). */
    get(projectId: UUID, baselineId: UUID): Promise<ScheduleBaselineDetail> {
      return http.get<ScheduleBaselineDetail>(projectPath(projectId, `baselines/${baselineId}/`));
    },

    /**
     * Сурати ҷадвали ҷориро мебандад.
     *
     * Бе `supersede: true` baseline-и фаъол ХОМӮШОНА иваз намешавад — 409
     * мебарояд, то «нақшаи тасдиқшуда» тасодуфан гум нашавад.
     */
    capture(
      projectId: UUID,
      body: ScheduleBaselineCaptureBody,
      expectedVersion: number
    ): Promise<ScheduleBaseline> {
      return http.post<ScheduleBaseline>(
        projectPath(projectId, "baselines/"),
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Муқоисаи baseline бо ҳолати ҶОРӢ.
     *
     * `POST`, на `GET`: ҳисоб тамоми дарахтро мехонад ва backend онро қасдан
     * аз кэши браузер/proxy берун гузоштааст (`views_schedule` — `{"post":
     * "compare"}`).
     */
    compare(projectId: UUID, baselineId: UUID): Promise<BaselineCompareResponse> {
      return http.post<BaselineCompareResponse>(
        projectPath(projectId, `baselines/${baselineId}/compare/`),
        {}
      );
    },
  };
}

export function createConstructionCalendarsApi(http: ConstructionHttp) {
  return {
    list(params?: WorkingCalendarFilters): Promise<Paginated<WorkingCalendar>> {
      return http.getList<WorkingCalendar>(CALENDARS, { ...params });
    },

    get(id: UUID): Promise<WorkingCalendar> {
      return http.get<WorkingCalendar>(`${CALENDARS}${id}/`);
    },

    create(body: WorkingCalendarWriteBody): Promise<WorkingCalendar> {
      return http.post<WorkingCalendar>(CALENDARS, body);
    },

    update(
      id: UUID,
      body: WorkingCalendarWriteBody,
      expectedVersion: number
    ): Promise<WorkingCalendar> {
      return http.patch<WorkingCalendar>(`${CALENDARS}${id}/`, http.withVersion(body, expectedVersion));
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${CALENDARS}${id}/`, http.withVersion({}, expectedVersion));
    },

    /** Истиснои тақвим (ид, рӯзи бад, шанбеи корӣ). Ҷавоб рӯйхати ХОМ аст. */
    listNonWorkingDays(id: UUID): Promise<NonWorkingDay[]> {
      return http.get<NonWorkingDay[]>(`${CALENDARS}${id}/non-working-days/`);
    },

    /**
     * Истиснои нав.
     *
     * `expectedVersion` версияи ТАҚВИМ аст: рӯзи истисно маънои ТАМОМИ
     * тақвимро иваз мекунад, бинобар ин backend сатри тақвимро қулф мекунад ва
     * `row_version`-и онро бумп мекунад.
     */
    addNonWorkingDay(
      id: UUID,
      body: NonWorkingDayWriteBody,
      expectedVersion: number
    ): Promise<NonWorkingDay> {
      return http.post<NonWorkingDay>(
        `${CALENDARS}${id}/non-working-days/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Ҳазфи истисно — боз ҳам версияи ТАҚВИМ, на худи рӯз. */
    removeNonWorkingDay(id: UUID, dayId: UUID, expectedVersion: number): Promise<void> {
      return http.del(
        `${CALENDARS}${id}/non-working-days/${dayId}/`,
        http.withVersion({}, expectedVersion)
      );
    },

    /**
     * Тақвими ҲАЛШУДА — маҳз он чизе, ки ҳисобкунак мебинад.
     *
     * Танзимот ва натиҷаи он ду чизи гуногунанд: `working_days`-и дуруст бо
     * як рӯзи идона ҳамон ҳафтаро тамоман дигар мекунад.
     */
    preview(id: UUID): Promise<WorkingCalendarPreview> {
      return http.get<WorkingCalendarPreview>(`${CALENDARS}${id}/preview/`);
    },
  };
}

export type ConstructionScheduleApi = ReturnType<typeof createConstructionScheduleApi>;
export type ConstructionMilestonesApi = ReturnType<typeof createConstructionMilestonesApi>;
export type ConstructionDependenciesApi = ReturnType<typeof createConstructionDependenciesApi>;
export type ConstructionBaselinesApi = ReturnType<typeof createConstructionBaselinesApi>;
export type ConstructionCalendarsApi = ReturnType<typeof createConstructionCalendarsApi>;
