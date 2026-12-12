// The SBHS Core API endpoint list exactly as the owner supplied it: every section, in order, with the
// endpoints SBHS repeats under several sections and each description as written. Do not tidy, merge or
// reword entries. Each entry is served by the one definition for its address in CORE_ENDPOINTS (./core.ts).
import { CORE_ENDPOINTS, type CoreEndpoint } from "./core";

export interface ListedEndpoint { path: string; description: string }
export interface EndpointSection { section: string; entries: ListedEndpoint[] }

const l = (path: string, description: string): ListedEndpoint => ({ path, description });

export const ENDPOINT_SECTIONS: EndpointSection[] = [
  { section: "Administration", entries: [
    l("/sentral/user-accounts/{username}", "Retrieves a sentral/user-account resource."),
  ] },
  { section: "Assessments", entries: [
    l("/students/{studentId}/assessments/class-assessments", "Retrieves the collection of calendar/student-class-assessment resources."),
    l("/students/{studentId}/assessments/examinations", "Retrieves the collection of timetable/examination resources."),
  ] },
  { section: "Calendar", entries: [
    l("/students/{studentId}/assessments/class-assessments", "Retrieves the collection of calendar/student-class-assessment resources."),
    l("/students/{studentId}/assessments/examinations", "Retrieves the collection of timetable/examination resources."),
    l("/students/{studentId}/clipboard/sessions", "Retrieves the collection of clipboard/session resources."),
    l("/students/{studentId}/timetable/dates", "Retrieves the collection of timetable/date resources."),
    l("/students/{studentId}/timetable/dates/{date}", "Retrieves a timetable/date resource."),
  ] },
  { section: "Student", entries: [
    l("/students/{studentId}/assessments/class-assessments", "Retrieves the collection of calendar/student-class-assessment resources."),
    l("/students/{studentId}/assessments/examinations", "Retrieves the collection of timetable/examination resources."),
    l("/students/{studentId}/attendance/absences", "Retrieves the collection of attendance/absence resources."),
    l("/students/{studentId}/attendance/absences/{id}", "Retrieves a attendance/absence resource."),
    l("/students/{studentId}/attendance/scan-ins", "Retrieves the collection of attendance/scan-in resources."),
    l("/students/{studentId}/attendance/scan-ins/{dateId}", "Retrieves a attendance/scan-in resource."),
    l("/students/{studentId}/award-scheme/awards", "Retrieves the collection of award-scheme/issued-award resources."),
    l("/students/{studentId}/award-scheme/badges", "Retrieves authorised student blazer badges"),
    l("/students/{studentId}/award-scheme/decorations", "Retrieves student decorative awards from presentation nights"),
    l("/students/{studentId}/award-scheme/prizes", "Retrieves the collection of award-scheme/issued-prize resources."),
    l("/students/{studentId}/award-scheme/rollover", "Retrieves a award-scheme/rollover-prize resource."),
    l("/students/{studentId}/clipboard/sessions", "Retrieves the collection of clipboard/session resources."),
    l("/students/{studentId}/timetable/dates", "Retrieves the collection of timetable/date resources"),
    l("/students/{studentId}/timetable/dates/{date}", "Retrieves a timetable/date resource."),
    l("/students/{studentId}/clipboard/attendance", "Retrieves the collection of clipboard/attendance-record resources"),
    l("/students/{studentId}/clipboard/pre-explained-absences", "Retrieves the collection of clipboard/pre-explained-absence resources."),
    l("/students/{studentId}/clipboard/teams", "Retrieves the collection of clipboard/team resources."),
    l("/students/{studentId}/clipboard/teams/{teamId}", "Retrieves a clipboard/team resource."),
    l("/students/{studentId}/enrolments", "Retrieves the collection of student/enrolment resources."),
    l("/students/{studentId}/enrolments/{schoolYear}", "Retrieves a student/enrolment resource."),
    l("/students/{studentId}/timetable", "Retrieves a timetable/student resource."),
    l("/students/{studentId}/timetable/classes", "Retrieves the collection of timetable/class resources."),
  ] },
  { section: "Attendance", entries: [
    l("/attendance/absence-reasons", "Retrieves the collection of attendance/absence-reason resources."),
    l("/attendance/absence-reasons/{id}", "Retrieves a attendance/absence-reason resource."),
    l("/students/{studentId}/attendance/absences", "Retrieves the collection of attendance/absence resources."),
    l("/students/{studentId}/attendance/absences/{id}", "Retrieves a attendance/absence resource."),
    l("/students/{studentId}/attendance/scan-ins", "Retrieves the collection of attendance/scan-in resources."),
    l("/students/{studentId}/attendance/scan-ins/{dateId}", "Retrieves a attendance/scan-in resource."),
  ] },
  { section: "Award Scheme", entries: [
    l("/award-scheme/awards", "Retrieves the collection of award-scheme/award resources"),
    l("/award-scheme/awards/{id}", "Retrieves a award-scheme/award resource."),
    l("/award-scheme/categories", "Retrieves the collection of award-scheme/category resources."),
    l("/award-scheme/categories/{id}", "Retrieves a award-scheme/category resource."),
    l("/award-scheme/house-points", "Retrieves the collection of award-scheme/house-points resources."),
    l("/award-scheme/nominations", "Retrieves the collection of award-scheme/nomination resources."),
    l("/award-scheme/nominations/{id}", "Retrieves a award-scheme/nomination resource."),
    l("/award-scheme/prizes", "Retrieves the collection of award-scheme/prize resources."),
    l("/award-scheme/prizes/{id}", "Retrieves a award-scheme/prize resource."),
    l("/students/{studentId}/award-scheme/awards", "Retrieves the collection of award-scheme/issued-award resources."),
    l("/students/{studentId}/award-scheme/badges", "Retrieves authorised student blazer badges"),
    l("/students/{studentId}/award-scheme/decorations", "Retrieves student decorative awards from presentation nights"),
    l("/students/{studentId}/award-scheme/prizes", "Retrieves the collection of award-scheme/issued-prize resources."),
    l("/students/{studentId}/award-scheme/rollover", "Retrieves a award-scheme/rollover-prize resource."),
  ] },
  { section: "Clipboard", entries: [
    l("/students/{studentId}/clipboard/sessions", "Retrieves the collection of clipboard/session resources."),
    l("/clipboard/activities", "Retrieves the collection of clipboard/activity resources."),
    l("/clipboard/activities/{id}", "Retrieves a clipboard/activity resource."),
    l("/clipboard/departments", "Retrieves the collection of clipboard/department resources."),
    l("/clipboard/departments/{id}", "Retrieves a clipboard/department resource."),
    l("/clipboard/teams/{id}", "Get a team"),
    l("/students/{studentId}/clipboard/attendance", "Retrieves the collection of clipboard/attendance-record resources."),
    l("/students/{studentId}/clipboard/pre-explained-absences", "Retrieves the collection of clipboard/pre-explained-absence resources."),
    l("/students/{studentId}/clipboard/teams", "Retrieves the collection of clipboard/team resources."),
    l("/students/{studentId}/clipboard/teams/{teamId}", "Retrieves a clipboard/team resource."),
  ] },
  { section: "Timetable", entries: [
    l("/students/{studentId}/timetable/dates", "Retrieves the collection of timetable/date resources."),
    l("/students/{studentId}/timetable/dates/{date}", "Retrieves a timetable/date resource."),
    l("/students/{studentId}/timetable", "Retrieves a timetable/student resource."),
    l("/students/{studentId}/timetable/classes", "Retrieves the collection of timetable/class resources."),
    l("/timetable/{date}", "Retrieves a timetable/date resource."),
  ] },
];

/** The single definition that serves a listed address; throws when the list names one the app doesn't call. */
export function endpointFor(path: string): CoreEndpoint {
  const found = CORE_ENDPOINTS.find((e) => `/${e.path}` === path);
  if (!found) throw new Error(`No SBHS endpoint is defined for ${path}`);
  return found;
}
