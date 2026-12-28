import { describe, expect, it } from "vitest";
import { cashSuggestions, cedis, parseCedis, splitPayment } from "./money";
import { withQueue, type Queued } from "./queue";
import cases from "./tax.cases.json";
import { workOut } from "./tax";

describe("money", () => {
  it("shows and reads cedis without rounding errors", () => {
    expect([4500, 123456705, -500].map(cedis)).toEqual(["GH₵\u00a045", "GH₵\u00a01,234,567.05", "-GH₵\u00a05"]);
    expect(["45", "45.5", "45.50", "0.29", "19.99", "1,200"].map(parseCedis)).toEqual([
      4500, 4550, 4550, 29, 1999, 120000,
    ]);
    expect(["", ".", "4.555", "-1", "abc"].map(parseCedis)).toEqual(Array(5).fill(null));
  });

  it("suggests likely cash", () => {
    expect(cashSuggestions(4500, "cash")).toEqual([4500, 5000, 10000, 20000]);
    expect(cashSuggestions(4500, "mix")).toEqual([1000, 2000]);
  });

  it("only takes cash that covers the total, or a part of it in a mix", () => {
    expect(splitPayment(4500, "cash", 4400)).toBeNull();
    expect(splitPayment(4500, "cash", 5000)).toEqual([
      { method: "cash", amount: 4500, given: 5000 },
    ]);
    expect(splitPayment(4500, "mix", 0)).toBeNull();
    expect(splitPayment(4500, "mix", 4500)).toBeNull();
    expect(splitPayment(4500, "mix", 2000)?.map((paid) => paid.amount)).toEqual([2000, 2500]);
    expect(splitPayment(4500, "momo", null)?.[0]?.amount).toBe(4500);
  });
});

describe("tax", () => {
  it.each(cases)("agrees with the server: $amount, inclusive $inclusive", (c) => {
    expect(workOut(c.amount, c.rates, c.inclusive)).toEqual({
      net: c.net,
      taxes: c.taxes,
      total: c.total,
    });
  });
});

it("shows a waiting sale until the server has it", () => {
  const entry: Queued = {
    userId: 1,
    taxes: [],
    body: {
      id: "a",
      shift: "s",
      number: 7,
      numberShown: true,
      service: "takeaway",
      name: "",
      note: "",
      total: 9000,
      placedAt: "2026-12-26T12:00:00Z",
      payments: [{ method: "cash", amount: 9000, given: 10000 }],
      lines: [
        { item: 1, optionId: 2, name: "Jollof", option: "Fish", unitPrice: 4500, quantity: 2 },
      ],
    },
  };
  const [shown] = withQueue([], [entry]);
  expect(shown).toMatchObject({ number: 7, unsent: true, lines: [{ total: 9000 }] });
  const sent = { ...shown!, number: 8, unsent: undefined };
  expect(withQueue([sent], [entry])).toEqual([sent]);
});
