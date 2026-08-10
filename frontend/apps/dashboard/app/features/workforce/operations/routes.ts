// Роҳҳои бахши OPERATIONS-и қувваи корӣ — сатрҳо дар ЯК ҷо, то тағйири
// сохтори папкаҳо ҳамаи истинодҳоро якбора нав кунад.

export const workforceOperationsRoutes = {
  assignments: "/workforce/assignments",
  roster: (projectId: string) => `/workforce/projects/${projectId}/roster`,
  shifts: "/workforce/shifts",
  attendance: "/workforce/attendance",
  attendanceToday: "/workforce/attendance/today",
  attendanceCalendar: "/workforce/attendance/calendar",
  timesheets: "/workforce/timesheets",
  timesheet: (timesheetId: string) => `/workforce/timesheets/${timesheetId}`,
  overtime: "/workforce/overtime",
  leave: "/workforce/leave",
  leaveNew: "/workforce/leave/new",
  availability: "/workforce/availability",
} as const;
