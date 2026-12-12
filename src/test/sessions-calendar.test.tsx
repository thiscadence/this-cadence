import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { sessionEvents } from "@/lib/student-display";

const sessions = sessionEvents([
  { id: 1, title: "Training", activity: { name: "Cricket" }, startDateTime: "2026-12-09T04:30:00Z", endDateTime: "2026-12-09T06:00:00Z" },
  { id: 2, title: "Rehearsal", activity: { name: "Orchestra" }, startDateTime: "2026-12-12T22:00:00Z", endDateTime: "2026-12-13T00:00:00Z" },
  { id: 3, title: "Regatta", activity: { name: "Rowing" }, startDateTime: "2027-02-06T21:00:00Z", endDateTime: "2027-02-07T01:00:00Z" },
]);

vi.mock("@/lib/time", async (orig) => ({ ...(await orig<typeof import("@/lib/time")>()), useToday: () => "2026-12-09", useNow: () => null }));
vi.mock("@/lib/core-data", () => ({
  useLive: () => true,
  useClipboardEvents: () => ({ data: sessions, error: null, isPending: false, isFetching: false, fetchStatus: "idle", refetch: () => {}, studentId: "S1", result: { status: "resolved" } }),
  useStudent: () => ({}), useStudentCore: () => ({}), useCore: () => ({}), useWithActivities: (d: unknown) => d,
}));
const { SessionsCalendar } = await import("@/components/sessions-calendar");

describe("Your sessions calendar", () => {
  it("places each session on its Sydney date in a month grid instead of a table", () => {
    render(<SessionsCalendar />);
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("heading", { name: "December 2026" })).toBeTruthy();
    const cells = screen.getAllByRole("gridcell");
    expect(cells).toHaveLength(42);
    // 22:00 UTC on 12 December is 9:00 am on Sunday 13 December in Sydney.
    const cellWith = (title: string) => cells.find((c) => within(c).queryByText(title));
    expect(within(cellWith("Training")!).getByRole("button", { name: /^Show Wed,? 9 Dec$/ })).toBeTruthy();
    expect(cellWith("Rehearsal")?.textContent).toMatch(/^13/);
    expect(screen.queryByText("Regatta")).toBeNull();
    // Today's sessions are listed with readable times.
    const today = screen.getByRole("region", { name: "Sessions on 9 December 2026" });
    expect(today.textContent).toContain("Wednesday 9 December 2026");
    expect(today.textContent).toContain("TrainingCricket3:30 pm – 5:00 pm");
  });
  it("opens a session's day and moves between months", () => {
    render(<SessionsCalendar />);
    fireEvent.click(screen.getByRole("button", { name: /Rehearsal/ }));
    expect(screen.getByRole("region", { name: "Sessions on 13 December 2026" }).textContent).toContain("RehearsalOrchestra9:00 am – 11:00 am");
    fireEvent.click(screen.getByRole("button", { name: "Later" }));
    expect(screen.getByRole("heading", { name: "January 2027" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Go to the next session/ }));
    expect(screen.getByRole("heading", { name: "February 2027" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Sessions on 7 February 2027" }).textContent).toContain("Regatta");
  });
});
