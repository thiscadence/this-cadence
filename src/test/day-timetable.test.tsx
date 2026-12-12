import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DayTimetable } from "@/components/timetable";
import { DEMO_BELLS, demoLessons } from "@/test/fixtures/school";
import { buildRows } from "@/lib/timetable";

const rows = buildRows(DEMO_BELLS, demoLessons(7));

describe("scan-in row in the day list", () => {
  it("shows the recorded time and kiosk name as the first item of the list", () => {
    render(<DayTimetable rows={rows} seconds={null} extras={[]} scan={{ time: "08:41", exact: "8:41:07 am", kiosk: "Front Office", response: "" }} />);
    const first = screen.getAllByRole("listitem")[0]!;
    expect(first.textContent).toContain("Scanned in");
    expect(first.textContent).toContain("Front Office");
    expect(first.textContent).toContain("8:41");
  });

  it("shows no scan row when SBHS has no scan-in", () => {
    render(<DayTimetable rows={rows} seconds={null} extras={[]} />);
    expect(screen.queryByText("Scanned in")).toBeNull();
  });
});
