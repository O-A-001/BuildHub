// Композитсияи API-и модули қувваи корӣ (Phase 8) — ҳамон нақшаи
// `finance/index.ts`: як seam-и `WorkforceHttp` ва калидҳо аз рӯи сохтори
// МЕНЮ (8.1 -> 8.9).

import { createWorkforceAnalyticsApi, createWorkforceReportsApi } from "./analytics";
import {
  createProjectRosterApi,
  createTeamAssignmentsApi,
  createWorkerAssignmentsApi,
} from "./assignment";
import {
  createAttendanceApi,
  createAttendanceRecordsApi,
  createShiftTemplatesApi,
  createShiftsApi,
} from "./attendance";
import {
  createContractorWorkerLinksApi,
  createContractorsApi,
  createTeamMembersApi,
  createTeamsApi,
} from "./org";
import {
  createCertificationTypesApi,
  createQualificationRequirementsApi,
  createSkillsApi,
  createTradesApi,
  createWorkerCertificationsApi,
  createWorkerSkillsApi,
} from "./qualification";
import {
  createPPERequirementsApi,
  createSafetyInductionsApi,
  createSiteAccessApi,
  createSiteAccessRulesApi,
  createWorkerDocumentTypesApi,
  createWorkerDocumentsApi,
} from "./safety";
import {
  createAvailabilityApi,
  createLeaveRequestsApi,
  createLeaveTypesApi,
  createOvertimeRequestsApi,
  createTimesheetEntriesApi,
  createTimesheetsApi,
} from "./time";
import {
  createWorkerAddressesApi,
  createWorkerEmergencyContactsApi,
  createWorkersApi,
} from "./worker";
import type { WorkforceHttp } from "./http";

export function createWorkforceApi(http: WorkforceHttp) {
  return {
    // 8.1 — феҳристи кормандон
    workers: createWorkersApi(http),
    workerAddresses: createWorkerAddressesApi(http),
    workerEmergencyContacts: createWorkerEmergencyContactsApi(http),

    // 8.2 — касбу малака ва сертификатҳо
    trades: createTradesApi(http),
    skills: createSkillsApi(http),
    workerSkills: createWorkerSkillsApi(http),
    certificationTypes: createCertificationTypesApi(http),
    workerCertifications: createWorkerCertificationsApi(http),
    qualificationRequirements: createQualificationRequirementsApi(http),

    // 8.3 — пудратчиён ва дастаҳо
    contractors: createContractorsApi(http),
    contractorWorkerLinks: createContractorWorkerLinksApi(http),
    teams: createTeamsApi(http),
    teamMembers: createTeamMembersApi(http),

    // 8.4 — таъинот ва roster (роҳи СОБИТ)
    workerAssignments: createWorkerAssignmentsApi(http),
    teamAssignments: createTeamAssignmentsApi(http),
    roster: createProjectRosterApi(http),

    // 8.5 — бастҳо ва ҳозирӣ (роҳҳои СОБИТи check-in/out, today, presence)
    shiftTemplates: createShiftTemplatesApi(http),
    shifts: createShiftsApi(http),
    attendanceRecords: createAttendanceRecordsApi(http),
    attendance: createAttendanceApi(http),

    // 8.6–8.7 — корвақт, изофакорӣ, рухсатӣ ва дастрасӣ (роҳи СОБИТ)
    timesheets: createTimesheetsApi(http),
    timesheetEntries: createTimesheetEntriesApi(http),
    overtimeRequests: createOvertimeRequestsApi(http),
    leaveTypes: createLeaveTypesApi(http),
    leaveRequests: createLeaveRequestsApi(http),
    availability: createAvailabilityApi(http),

    // 8.8 — ҳуҷҷатҳо, бехатарӣ ва дастрасии объект (access/evaluate СОБИТ)
    workerDocumentTypes: createWorkerDocumentTypesApi(http),
    workerDocuments: createWorkerDocumentsApi(http),
    safetyInductions: createSafetyInductionsApi(http),
    ppeRequirements: createPPERequirementsApi(http),
    siteAccessRules: createSiteAccessRulesApi(http),
    siteAccess: createSiteAccessApi(http),

    // 8.9 — analytics (9 endpoint) ва ҳисоботҳо (роҳҳои СОБИТ)
    analytics: createWorkforceAnalyticsApi(http),
    reports: createWorkforceReportsApi(http),
  };
}

export type WorkforceApi = ReturnType<typeof createWorkforceApi>;

export type { WorkforceHttp } from "./http";
export { WORKFORCE_ROOT } from "./http";

export * from "./analytics";
export * from "./assignment";
export * from "./attendance";
export * from "./org";
export * from "./qualification";
export * from "./safety";
export * from "./time";
export * from "./worker";
