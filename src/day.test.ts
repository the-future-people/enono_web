import { describe, expect, it } from "vitest";
import { addUp, dateOf, range, rowsOf, spanOf, step, type DayTotals } from "./day";

const day = (date: string, cash: number, change: Partial<DayTotals> = {}): DayTotals => ({
  date,
  state: "closed",
  taken: { cash, momo: 0, card: 0 },
  refunds: { cash: 0, momo: 0, card: 0 },
  expenses: { cash: 0, momo: 0 },
  corrections: 0,
  ...change,
});

describe("days, weeks, months and years", () => {
  it("starts weeks on Monday, also across a new year", () => {
    expect(spanOf("week", "2026-12-28")).toEqual(["2026-12-28", "2027-01-03"]);
    expect(spanOf("week", "2027-01-03")).toEqual(["2026-12-28", "2027-01-03"]);
    expect(range("2026-12-28", "2027-01-03")).toBe("28 Dec to 3 Jan");
  });

  it("knows how long a month is", () => {
    expect(spanOf("month", "2028-02-10")).toEqual(["2028-02-01", "2028-02-29"]);
    expect(spanOf("month", "2026-12-31")).toEqual(["2026-12-01", "2026-12-31"]);
  });

  it("goes one back and one forward", () => {
    expect(step("day", "2027-01-01", -1)).toBe("2026-12-31");
    expect(step("month", "2026-03-31", -1)).toBe("2026-02-01");
    expect(step("year", "2026-06-01", 1)).toBe("2027-01-01");
  });

  it("reads the date as the eatery does", () => {
    expect(dateOf("2026-12-28T23:59:00Z")).toBe("2026-12-28");
    expect(dateOf("2026-12-29T00:30:00+01:00")).toBe("2026-12-28");
  });

  it("counts every day once, in its own month", () => {
    const days = [day("2026-12-27", 1), day("2026-12-28", 10), day("2026-12-31", 100)];
    const weeks = rowsOf("month", "2026-12-28", days);
    expect(weeks.map(({ from, to }) => [from.slice(8), to.slice(8)])).toEqual([
      ["01", "06"],
      ["07", "13"],
      ["14", "20"],
      ["21", "27"],
      ["28", "31"],
    ]);
    expect(weeks.map((week) => addUp(week.days).sales)).toEqual([0, 0, 0, 1, 110]);
    expect(rowsOf("year", "2026-12-28", days)).toHaveLength(12);
    expect(rowsOf("week", "2026-12-28", days).map((row) => row.days.length)).toEqual([
      1, 0, 0, 1, 0, 0, 0,
    ]);
  });
});

it("works out what is left", () => {
  const sum = addUp([
    day("2026-12-28", 9000, {
      refunds: { cash: 4500, momo: 0, card: 0 },
      expenses: { cash: 1000, momo: 500 },
      corrections: -300,
    }),
    day("2026-12-29", 1000),
  ]);
  expect(sum).toEqual({
    sales: 10000,
    refunds: 4500,
    expenses: 1500,
    corrections: -300,
    left: 3700,
  });
});
