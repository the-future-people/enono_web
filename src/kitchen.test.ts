import { expect, it, vi } from "vitest";
import { adding, countOf, historyOf, readSeen, ticketsFor, type Seen } from "./kitchen";
import type { KitchenOrder } from "./types";

const NOW = Date.parse("2026-12-28T12:00:00Z");
const nothing: Seen = { heard: [], opened: [], stopped: [] };

const order = (number: number, minutes: number, change: Partial<KitchenOrder> = {}): KitchenOrder => ({
  id: `o${number}`,
  number,
  channel: "counter",
  service: "eat_in",
  status: "accepted",
  stoppedAt: "",
  collectedAt: "",
  table: "",
  name: "",
  note: "",
  placedAt: new Date(NOW - minutes * 60_000).toISOString(),
  lines: [],
  ...change,
});

it("shows only what the kitchen has to do, oldest first", () => {
  const orders = [
    order(5, 1),
    order(4, 3, { status: "new" }),
    order(3, 6, { status: "completed" }),
    order(2, 8, { status: "ready" }),
    order(1, 9),
  ];
  const tickets = ticketsFor(orders, nothing, NOW);
  expect(tickets.map(({ order, stage }) => [order.number, stage])).toEqual([
    [1, "accepted"],
    [2, "ready"],
    [5, "accepted"],
  ]);
});

it("marks slow and late orders until they are ready", () => {
  const pace = (minutes: number, change?: Partial<KitchenOrder>) =>
    ticketsFor([order(1, minutes, change)], nothing, NOW)[0]!.pace;
  expect([9, 10, 19, 20].map((minutes) => pace(minutes))).toEqual(["", "slow", "slow", "late"]);
  expect(pace(30, { status: "ready" })).toBe("");
  // A tablet's clock may run behind the till's.
  expect(ticketsFor([order(1, -2)], nothing, NOW)[0]!.minutes).toBe(0);
});

it("rings until it was heard, and stays new until it was opened", () => {
  const look = (seen: Partial<Seen>, change?: Partial<KitchenOrder>) => {
    const [ticket] = ticketsFor([order(1, 0, change)], { ...nothing, ...seen }, NOW);
    return [ticket!.isRinging, ticket!.isNew];
  };
  expect(look({})).toEqual([true, true]);
  expect(look({ heard: ["o1"] })).toEqual([false, true]);
  expect(look({ heard: ["o1"], opened: ["o1"] })).toEqual([false, false]);
  expect(look({}, { status: "preparing" })).toEqual([false, false]);
});

it("takes what an older version heard as opened", () => {
  const saved = { heard: ["o1"], stopped: [] };
  vi.stubGlobal("localStorage", { getItem: () => JSON.stringify(saved) });
  expect(readSeen()).toEqual({ heard: ["o1"], opened: ["o1"], stopped: [] });
  vi.unstubAllGlobals();
});

it("lists collected orders in the history, the latest first", () => {
  const collected = (number: number, collectedAt: string) =>
    order(number, 40, { status: "completed", collectedAt });
  const orders = [
    collected(1, "2026-12-28T11:30:00Z"),
    order(2, 5, { status: "ready" }),
    collected(3, "2026-12-28T11:50:00Z"),
  ];
  expect(historyOf(orders).map(({ number }) => number)).toEqual([3, 1]);
});

it("counts every portion of an order", () => {
  const line = { name: "Waakye", option: "", extras: [], picture: "" };
  const lines = [2, 1].map((quantity) => ({ ...line, quantity }));
  expect(countOf(order(1, 0, { lines }))).toBe(3);
});

it("keeps a cancelled order where it was until the cook says OK", () => {
  const cancelled = order(1, 25, { status: "cancelled", stoppedAt: "preparing" });
  const [ticket] = ticketsFor([cancelled], nothing, NOW);
  expect(ticket).toMatchObject({ stage: "preparing", isStopped: true, isNew: false, pace: "" });
  expect(ticketsFor([cancelled], { heard: [], opened: [], stopped: ["o1"] }, NOW)).toEqual([]);
  expect(ticketsFor([{ ...cancelled, stoppedAt: "" }], nothing, NOW)).toEqual([]);
});

it("adds to a list only what is missing", () => {
  const list = ["a"];
  expect(adding(list, ["a"])).toBe(list);
  expect(adding(list, ["a", "b"])).toEqual(["a", "b"]);
});
