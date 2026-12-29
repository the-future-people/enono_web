import "fake-indexeddb/auto";
import { beforeAll, expect, it, vi } from "vitest";
import * as store from "./store";
import { isEasy } from "./pin";
import type { Order, OrderBody, Staff } from "./types";

const today = new Date().toISOString().slice(0, 10);
const staff = (id: number, name: string): Staff => ({
  id,
  name,
  role: "cashier",
  picture: "corn",
  hasPin: true,
  locked: false,
});
const [yaw, ama] = [staff(1, "Yaw"), staff(2, "Ama")];
const PIN = "2468";
const saved = new Map<string, string>();

/** A stand-in server that can be unplugged. */
const server = {
  online: true,
  status: 200,
  /** Added to every number, as if another till had used some. */
  ahead: 0,
  received: [] as OrderBody[],
  orders: [] as Order[],
  wrongPins: 0,
  signedIn: yaw,
};

beforeAll(() => {
  vi.stubGlobal("navigator", { locks: { request: (_: string, run: () => unknown) => run() } });
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
  });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (!server.online) throw new TypeError("Failed to fetch");
    const answer = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
    const info = { name: "Till", kind: "till", branch: "Main", staff: [yaw, ama], managers: [] };
    if (url.endsWith("/device/sign-in")) {
      const { user, pin } = JSON.parse(init.body as string) as { user: number; pin: string };
      if (pin !== PIN) {
        server.wrongPins += 1;
        return answer(["Wrong PIN."], 400);
      }
      server.wrongPins = 0;
      server.signedIn = user === yaw.id ? yaw : ama;
      return answer({ token: `t${user}`, user: server.signedIn });
    }
    if (url.endsWith("/sign-in")) return answer({ token: "o", user: staff(9, "Boss") });
    if (url.endsWith("/device")) return answer(info);
    if (url.endsWith("/devices")) {
      return answer(init.method === "GET" ? { branches: [] } : { token: "d", device: info });
    }
    if (url.endsWith("/sign-out") || url.endsWith("/help")) return answer({});
    if (url.endsWith("/start")) {
      return answer({ user: server.signedIn, shift: { id: "s1" }, nextNumber: { date: today, number: 5 } });
    }
    if (url.endsWith("/momo/check")) {
      return answer({ usedOn: "order 3, on 27 Dec 2026 at 6:05 PM" });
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

const sell = (change: Partial<OrderBody> = {}) =>
  store.placeOrder(
    {
      service: "takeaway",
      table: "",
      name: "",
      phone: "",
      note: "",
      total: 0,
      payments: [],
      lines: [],
      ...change,
    },
    [],
  );
const numberOf = (id: string) =>
  store.allOrders(store.getState()).find((order) => order.id === id)!.number;

/** Nobody touches the till for two minutes. */
async function leaveIt() {
  saved.set("enono-touched", String(Date.now() - store.IDLE));
  await store.lockIfIdle();
}
const isLocked = () => !!store.getState().session?.locked;

it("shows the number the server gave", async () => {
  const approval = await store.startApproval("boss", "pw");
  await store.approveDevice(approval, { name: "Till", kind: "till", branch: 1 });
  await store.signInWithPin(yaw, PIN);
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
  await expect(store.checkCount("s1", "c1", {})).rejects.toThrow("haven't been sent");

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
  await store.signInWithPin(yaw, PIN);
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

it("locks when nobody uses it, and opens again without the internet", async () => {
  store.noteUse();
  await store.lockIfIdle();
  expect(isLocked()).toBe(false);
  await leaveIt();
  expect(isLocked()).toBe(true);

  server.online = false;
  await expect(store.unlock(yaw, "0000")).rejects.toThrow("4 tries left");
  expect(isLocked()).toBe(true);
  await store.unlock(yaw, PIN);
  expect(isLocked()).toBe(false);
  server.online = true;
});

it("the touch that wakes an idle till locks it", async () => {
  saved.set("enono-touched", String(Date.now() - store.IDLE));
  store.noteUse();
  expect(isLocked()).toBe(true);
  await store.unlock(yaw, PIN);
});

it("stops five wrong PINs offline, even if the sixth is right", async () => {
  await leaveIt();
  server.online = false;
  for (let miss = 0; miss < 5; miss += 1) {
    await expect(store.unlock(yaw, "0000")).rejects.toThrow();
  }
  expect(store.lockedHere(store.getState(), yaw.id)).toBe(true);
  await expect(store.unlock(yaw, PIN)).rejects.toThrow("No connection");
  expect(isLocked()).toBe(true);

  server.online = true;
  await store.helpWithPin({ id: 3, pin: "482913" }, yaw, { action: "unlock" });
  await store.unlock(yaw, PIN);
  expect(isLocked()).toBe(false);
});

it("tells the server about wrong PINs at a locked till", async () => {
  await leaveIt();
  await expect(store.unlock(yaw, "0000")).rejects.toThrow("Wrong PIN");
  expect(server.wrongPins).toBe(1);
  await store.unlock(yaw, PIN);
  expect(server.wrongPins).toBe(0);
});

it("keeps each person's unpaid order for when they come back", async () => {
  const draft = {
    lines: [],
    service: "eat_in" as const,
    table: "4",
    name: "",
    phone: "",
    note: "",
  };
  await store.keepDraft(draft);
  await store.signInWithPin(ama, PIN);
  expect(store.getState().draft).toBeNull();
  await store.signInWithPin(yaw, PIN);
  expect(store.getState().draft?.table).toBe("4");
  await sell();
  await store.signInWithPin(yaw, PIN);
  expect(store.getState().draft).toBeNull();
});

it("lets nobody else in while someone's sales are waiting", async () => {
  server.status = 503;
  await sell();
  await expect(store.signInWithPin(ama, PIN)).rejects.toThrow("Yaw must sign in first");
  expect(store.getState().session?.user.id).toBe(yaw.id);
  server.status = 200;
  await store.signInWithPin(ama, PIN);
  expect(store.getState().session?.user.id).toBe(ama.id);
  expect(store.waiting(store.getState())).toHaveLength(0);
});

it("finds a mobile money ID used before, and never holds up a sale to ask", async () => {
  const reference = "31846207715";
  server.online = false;
  const id = await sell({ payments: [{ method: "momo", amount: 10, given: null, reference }] });
  expect(await store.usedOn(reference)).toContain(`order ${numberOf(id)}, `);
  expect(await store.usedOn("99988877766")).toBeNull();
  server.online = true;
  await store.sync();
  expect(await store.usedOn("99988877766")).toContain("order 3");
});

it("refuses PINs that are easy to guess", () => {
  expect(["1111", "1234", "9876"].every(isEasy)).toBe(true);
  expect(["2468", "1123", "1010", "0852"].some(isEasy)).toBe(false);
});
