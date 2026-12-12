// MOCK replies for the 10 Clipboard endpoints, shaped after the JSON-LD schemas in SBHS Core's OpenAPI document
// (https://api.sbhs.net.au/api/core/docs.jsonopenapi, read 2026-12-12): clipboard.team, clipboard.activity,
// clipboard.department, clipboard.session, clipboard.attendance-record, clipboard.roll and
// clipboard.pre-explained-absence. Every name and id is fictional. These are not SBHS responses and
// prove nothing about what the live API sends. Tests only; never imported by application modules.

export const STUDENT = "000000001";
const core = (path: string) => `/api/core/${path}`;

/** A collection as documented: `member`, `totalItems`, and `view.next` when another page exists. */
export const collection = (path: string, member: unknown[], next?: string) => ({
  "@context": core("contexts/x"), "@id": core(path), "@type": "Collection", member, totalItems: member.length,
  ...(next ? { view: { "@id": core(path), "@type": "PartialCollectionView", next } } : {}),
});

export const department = { "@id": core("clipboard/departments/3"), "@type": "clipboard/department", id: 3, name: "Fixture Department" };
export const activity = { "@id": core("clipboard/activities/40"), "@type": "clipboard/activity", id: 40, name: "Fixture Activity", department, hexColour: "#3366cc" };
export const activityByAddress = { "@id": core("clipboard/activities/41"), "@type": "clipboard/activity", id: 41, name: "Fixture Ensembles", department: core("clipboard/departments/3"), hexColour: null };

export const team = (id: number, name: string, category: string | null = "Fixture Category", act: unknown = activity) => ({ "@id": core(`clipboard/teams/${id}`), "@type": "clipboard/team", id, name, activity: act, category });

export const session = { "@id": core("clipboard/sessions/900"), "@type": "clipboard/session", id: 900, title: "Fixture Training", activity, startDateTime: "2026-03-03T15:30:00+11:00", endDateTime: "2026-03-03T17:00:00+11:00" };
export const lateSession = { "@id": core("clipboard/sessions/901"), "@type": "clipboard/session", id: 901, title: "Fixture Evening", activity: activityByAddress, startDateTime: "2026-06-30T13:30:00+00:00", endDateTime: "2026-06-30T15:00:00+00:00" };

export const attendanceRecord = {
  "@id": core("clipboard/attendance-records/7000"), "@type": "clipboard/attendance-record", id: 7000,
  absent: false, explained: false, addedToRoll: true, comment: "",
  student: core(`students/${STUDENT}`), session, team: team(501, "Fixture Team A"),
  roll: { "@id": core("clipboard/rolls/80"), "@type": "clipboard/roll", id: 80, timeMarked: "2026-03-03T04:42:07+00:00", timeEdited: null, markedByUser: null, editedByUser: null },
  updatedTimestamp: "2026-03-03T04:42:09+00:00", updatedByUser: core("users/x"), attendanceFlags: [],
};

export const preExplainedAbsence = { "@id": core("clipboard/pre-explained-absences/60"), "@type": "clipboard/pre-explained-absence", startDateTime: "2026-05-04T08:00:00+10:00", endDateTime: "2026-05-05T15:30:00+10:00", isExplained: true, reason: "Fixture appointment", isAbsenceFromSchool: false };
