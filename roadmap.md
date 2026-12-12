# Roadmap

## Demo removal and responsive layouts
- [ ] Remove production demo entry points and sample-data paths; retain test fixtures only
- [ ] Check and repair major pages at 320, 375, 768, 1366 and 1920 pixels
- [ ] Run all automated tests and lint checks

- [x] Import original This Cadence app (thiscadence repo)
- [x] Hardcoded SBHS config, verified scopes, nonce, server-side ID token validation
- [x] All 40 Core API endpoints, studentId resolution, Attendance, Profile, Awards/Clipboard panels
- [x] Endpoint check page (/api-status)
- [ ] Live-test all 40 endpoints signed in at thiscadence.pages.dev (needs a real SBHS student sign-in)
- [ ] Typed adapters and calendar layers (assessments, exams, Clipboard sessions) once real response fields are known
- [ ] Access to hightimetable/project-migration-studio to compare for newer work
- [x] Move the app into this project (code archive import, cadences-main.zip, 12 Dec 2026)
- [ ] Bring over existing shared Canvas links (needs an export from the previous backend, or skip)
- [x] Sign-in return address decided: keep thiscadence.pages.dev (owner chose this)
- [ ] Confirm award points against real SBHS replies: run the connection check signed in and share the copied report (needs a real SBHS student sign-in)

## Additional requirements (12 Dec 2026)
- [x] 1. Clipboard teams: removed at the owner's request; the Clipboard page keeps Calendar and Attendance
- [ ] 2. Scanner names; exact scan-in times; scan-ins for previous days in My day
- [ ] 3. Homework: Due next class
- [ ] 4. Absence filter; exclude authorised Flexible Late
- [ ] 5. Profile cleanup (Sentral account, Ref Id fields)
- [ ] 6. Canvas links section; community confirmation (owner approved a shared store: class code, link, scrambled student marker only)
- [ ] 7. Footer: © This Cadence {year}
- [ ] 8. Settings: Privacy tab
- [ ] 9. Settings: Interface (themes, accents, accessibility)
- [ ] 10. Assessments and examinations (page, Calendar, My day)
- [ ] 11. Final checks and report

## Attendance and final UI (12 Dec 2026)
- [x] Timetable: highlight SBHS room changes and substitute teachers
- [x] Homework: remove import/export
- [x] Clipboard attendance: percentages, calendar, legend, day details, Explain sport absence, Refresh
- [x] Teams: removed at the owner's request
- [x] Canvas links shared with the class automatically
- [ ] Check attendance against a real signed-in student (needs a real SBHS sign-in at thiscadence.pages.dev)
