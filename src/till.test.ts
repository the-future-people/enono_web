import { describe, expect, it } from "vitest";
import {
  cashSuggestions,
  cedis,
  lineKey,
  parseCedis,
  splitPayment,
  unitPrice,
} from "./money";
import { cleanPhone, isPhone } from "./parts/WhoFor";
import { withQueue, type Queued } from "./queue";
import { currentDraft, currentOrder, currentQueued, currentStart } from "./saved";
import cases from "./tax.cases.json";
import { workOut } from "./tax";
import { time } from "./words";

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

describe("what a dish comes with", () => {
  const [shito, salad] = [
    { id: 1, name: "Shito", price: 0 },
    { id: 2, name: "Salad", price: 500 },
  ];
  const fish = { id: 3, name: "Fish", extra: 200 };
  const item = { id: 9, name: "Jollof", price: 4500, picture: "", soldOut: false };
  const dish = { item: { ...item, options: [fish], extras: [shito, salad] }, option: fish };

  it("adds up", () => expect(unitPrice({ ...dish, extras: [shito, salad] })).toBe(5200));

  it("tells lines apart by it", () => {
    const key = (...extras: (typeof shito)[]) => lineKey({ ...dish, extras });
    expect(key(shito, salad)).toBe(key(salad, shito));
    expect(new Set([key(), key(shito), key(salad), key(shito, salad)]).size).toBe(4);
  });
});

it("reads a phone number however it was typed", () => {
  const typed = ["024 123 4567", "+233 24 123 4567", "00233241234567", "+233 (0)24-123-4567"];
  expect(typed.map(cleanPhone)).toEqual(Array(4).fill("0241234567"));
  expect(["12345", "241234567", "02412345678"].some(isPhone)).toBe(false);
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
      table: "",
      name: "",
      phone: "",
      note: "",
      total: 9000,
      placedAt: "2026-12-26T12:00:00Z",
      payments: [{ method: "cash", amount: 9000, given: 10000 }],
      lines: [
        { item: 1, optionId: 2, name: "Jollof", option: "Fish", extras: [], unitPrice: 4500, quantity: 2 },
      ],
    },
  };
  const [shown] = withQueue([], [entry]);
  expect(shown).toMatchObject({ number: 7, unsent: true, lines: [{ total: 9000 }] });
  const sent = { ...shown!, number: 8, unsent: undefined };
  expect(withQueue([sent], [entry])).toEqual([sent]);
});

/** Turns what this version keeps back into what the version before it kept. */
const older = <T>(value: object, ...fields: string[]) =>
  JSON.parse(
    JSON.stringify(value, (key, inner) => (fields.includes(key) ? undefined : inner)),
  ) as T;

it("shows and sends what an older version left on the device", () => {
  const line = { item: 1, optionId: null, name: "Waakye", option: "", unitPrice: 4000, quantity: 1 };
  const entry = older<Queued>({
    userId: 1,
    taxes: [],
    body: {
      service: "eat_in",
      name: "Table 4",
      note: "",
      placedAt: "2026-12-28T12:00:00Z",
      payments: [{ method: "momo", amount: 4000, given: null }],
      lines: [line],
    },
  });
  const [shown] = withQueue([], [currentQueued(entry)]);
  expect(shown).toMatchObject({ table: "", name: "Table 4", phone: "", lines: [{ extras: [] }] });
  expect(shown!.payments[0]).toMatchObject({ reference: "", needsReference: false });
  // The server can still tell that nobody was asked for the ID.
  expect(currentQueued(entry).body.payments[0]).not.toHaveProperty("reference");

  const before = ["table", "phone", "extras", "extrasTotal", "reference"];
  before.push("needsReference", "approvedBy", "tables", "collectedAt");
  expect(currentOrder(older(shown!, ...before))).toEqual(JSON.parse(JSON.stringify(shown)));
  const start = { menu: [{ items: [{ name: "Waakye" }] }] };
  expect(currentStart(older(start))).toMatchObject({ tables: [], menu: [{ items: [{ extras: [] }] }] });
  // A closed shift from before is only for show, so it is dropped until the next refresh.
  const lastShift = { result: { taken: {}, expectedCash: 1, countedCash: 1 } };
  expect(currentStart(older({ lastShift, business: {} }))).toMatchObject({
    lastShift: null,
    business: { expenseLimit: 0 },
    unclosed: null,
    dayClosed: false,
  });
  const draft = { lines: [{ quantity: 1 }], service: "eat_in", name: "Table 4", note: "" };
  expect(currentDraft(older(draft))).toMatchObject({ table: "", phone: "", lines: [{ extras: [] }] });
});

it("tells the time the way staff say it", () => {
  const at = (hour: number) => time(new Date(2026, 11, 28, hour, 4).toISOString());
  expect([0, 9, 12, 17].map((hour) => at(hour).replace(/\s/, " "))).toEqual([
    "12:04 AM",
    "9:04 AM",
    "12:04 PM",
    "5:04 PM",
  ]);
});
