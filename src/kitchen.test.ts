import { expect, it } from "vitest";
import { adding, ticketsFor, type Seen } from "./kitchen";
import type { KitchenOrder } from "./types";

const NOW = Date.parse("2026-12-28T12:00:00Z");
const nothing: Seen = { heard: [], stopped: [] };

const order = (number: number, minutes: number, change: Partial<KitchenOrder> = {}): KitchenOrder => ({
  id: `o${number}`,
  number,
  channel: "counter",
  service: "eat_in",
  status: "accepted",
  stoppedAt: "",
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

it("rings for an order until it was heard", () => {
  const isNew = (seen: Seen, change?: Partial<KitchenOrder>) =>
    ticketsFor([order(1, 0, change)], seen, NOW)[0]!.isNew;
  expect(isNew(nothing)).toBe(true);
  expect(isNew(nothing, { status: "preparing" })).toBe(false);
  expect(isNew({ heard: ["o1"], stopped: [] })).toBe(false);
});

it("keeps a cancelled order where it was until the cook says OK", () => {
  const cancelled = order(1, 25, { status: "cancelled", stoppedAt: "preparing" });
  const [ticket] = ticketsFor([cancelled], nothing, NOW);
  expect(ticket).toMatchObject({ stage: "preparing", isStopped: true, isNew: false, pace: "" });
  expect(ticketsFor([cancelled], { heard: [], stopped: ["o1"] }, NOW)).toEqual([]);
  expect(ticketsFor([{ ...cancelled, stoppedAt: "" }], nothing, NOW)).toEqual([]);
});

it("adds to a list only what is missing", () => {
  const list = ["a"];
  expect(adding(list, ["a"])).toBe(list);
  expect(adding(list, ["a", "b"])).toEqual(["a", "b"]);
});
