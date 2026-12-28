import "fake-indexeddb/auto";
import { beforeAll, expect, it, vi } from "vitest";
import * as store from "./store";
import type { Order, OrderBody } from "./types";

const today = new Date().toISOString().slice(0, 10);
const user = { id: 1, username: "yaw", name: "Yaw", role: "cashier" as const };

/** A stand-in server that can be unplugged. */
const server = {
  online: true,
  status: 200,
  /** Added to every number, as if another till had used some. */
  ahead: 0,
  received: [] as OrderBody[],
  orders: [] as Order[],
};

beforeAll(() => {
  vi.stubGlobal("navigator", { locks: { request: (_: string, run: () => unknown) => run() } });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (!server.online) throw new TypeError("Failed to fetch");
    const answer = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
    if (url.endsWith("/sign-in")) return answer({ token: "t", user });
    if (url.endsWith("/start")) {
      return answer({ user, shift: { id: "s1" }, nextNumber: { date: today, number: 5 } });
    }
    if (init.method === "GET") return answer(server.orders);
    if (server.status !== 200) return answer({ detail: "Not today." }, server.status);
    const body = JSON.parse(init.body as string) as OrderBody;
    server.received.push(body);
    const order = { ...body, number: body.number + server.ahead } as unknown as Order;
    server.orders = [...server.orders, order];
    return answer(order);
  });
});

const sell = () =>
  store.placeOrder(
    { service: "takeaway", name: "", note: "", total: 0, payments: [], lines: [] },
    [],
  );
const numberOf = (id: string) =>
  store.allOrders(store.getState()).find((order) => order.id === id)!.number;

it("shows the number the server gave", async () => {
  await store.signIn("yaw", "pw");
  expect(numberOf(await sell())).toBe(5);
  server.ahead = 3;
  expect(numberOf(await sell())).toBe(9);
  server.ahead = 0;
  expect(server.received.some((order) => order.numberShown)).toBe(false);
});

it("keeps selling offline, then sends each sale once and in order", async () => {
  server.received = [];
  server.online = false;
  await store.sync();
  expect(numberOf(await sell())).toBe(7);
  await sell();
  expect(store.waiting(store.getState())).toHaveLength(2);
  await expect(store.signOut()).rejects.toThrow("haven't been sent");
  await expect(store.closeShift("s1", 0)).rejects.toThrow("haven't been sent");

  server.online = true;
  await store.sync();
  expect(server.received.map((order) => order.number)).toEqual([7, 8]);
  expect(server.received.every((order) => order.numberShown)).toBe(true);
  expect(store.waiting(store.getState())).toHaveLength(0);
});

it("holds a sale through a server fault or an expired sign-in", async () => {
  server.received = [];
  server.status = 401;
  await sell();
  expect(store.getState().expired).toBe(true);
  expect(store.waiting(store.getState())).toHaveLength(1);
  server.status = 200;
  await store.signIn("yaw", "pw");
  expect(server.received).toHaveLength(1);
});

it("keeps a sale the server turns down, and can try it again", async () => {
  server.received = [];
  server.status = 400;
  await sell();
  expect(store.turnedDown(store.getState())[0]!.error).toBe("Not today.");
  server.status = 200;
  await store.retryTurnedDown();
  expect(store.turnedDown(store.getState())).toHaveLength(0);
  expect(server.received).toHaveLength(1);
});
