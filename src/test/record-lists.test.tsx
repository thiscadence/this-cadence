import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AwardList, HouseChart, PAGE_SIZE, RecordTable, pageNumbers } from "@/components/core-section";
import { sessionTime } from "@/components/sessions-calendar";
import { housePoints } from "@/lib/student-display";

const bodyRows = () => screen.getAllByRole("row").slice(1).map((r) => r.textContent);

describe("long SBHS lists", () => {
  it("shows ten records a page with Previous, numbered pages and Next, never the whole list", () => {
    const rows = Array.from({ length: 24 }, (_, i) => ({ Date: `Record ${i + 1}` }));
    render(<RecordTable data={rows} noun="absences" />);
    expect(PAGE_SIZE).toBe(10);
    expect(bodyRows()).toEqual(rows.slice(0, 10).map((r) => r.Date));
    expect(screen.getByText("Showing 1–10 of 24 absences")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Previous" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Page 1" }).getAttribute("aria-current")).toBe("page");

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(bodyRows()).toEqual(rows.slice(10, 20).map((r) => r.Date));

    fireEvent.click(screen.getByRole("button", { name: "Page 3" }));
    expect(bodyRows()).toEqual(["Record 21", "Record 22", "Record 23", "Record 24"]);
    expect(screen.getByText("Showing 21–24 of 24 absences")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Next" })).toHaveProperty("disabled", true);

    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(bodyRows()).toHaveLength(10);
    expect(screen.queryByRole("button", { name: /show (more|less|all)/i })).toBeNull();
  });
  it("has no page controls for ten records or fewer", () => {
    render(<RecordTable data={Array.from({ length: 10 }, (_, i) => ({ Date: `${i}` }))} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("offers the first, last and neighbouring page numbers", () => {
    expect(pageNumbers(1, 3)).toEqual([1, 2, 3]);
    expect(pageNumbers(5, 12)).toEqual([1, 0, 4, 5, 6, 0, 12]);
    expect(pageNumbers(12, 12)).toEqual([1, 0, 11, 12]);
  });
  it("shows an award's date, name, category and exact points, and says when SBHS gives no points", () => {
    render(<AwardList rows={[
      { Date: "9 December 2026", Award: "Top in Maths", "Points category": "Academic", Points: "30" },
      { Date: "2 March 2026", Award: "Chess captain", "Points category": "Sport", Points: "" },
    ]} />);
    const [first, second] = screen.getAllByRole("listitem");
    expect(first?.textContent).toBe("Top in Maths9 December 2026 · Academic30 points");
    expect(within(second!).getByText("Points not given by SBHS")).toBeTruthy();
  });
  it("draws houses as horizontal bars, highest first, in their own colour", () => {
    const rows = housePoints([{ context: 2026, name: "Low", points: 5, color: "#00ff00" }, { context: 2026, name: "High", points: 50, color: "#b00020" }], "2026");
    const { container } = render(<HouseChart rows={rows} year="2026" />);
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["High50", "Low5"]);
    const bars = [...container.querySelectorAll<HTMLElement>("li div div")];
    expect(bars.map((b) => [b.style.backgroundColor, b.style.width, b.style.height])).toEqual([["rgb(176, 0, 32)", "100%", ""], ["rgb(0, 255, 0)", "10%", ""]]);
  });
  it("writes a session's Sydney times readably", () => {
    expect(sessionTime({ time: "15:30", end: "17:00" })).toBe("3:30 pm – 5:00 pm");
    expect(sessionTime({ time: "15:30" })).toBe("3:30 pm");
    expect(sessionTime({ time: "" })).toBe("All day");
  });
});
