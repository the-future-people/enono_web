/** Everything the screens know, and keeping it in step with the server. */
import { useSyncExternalStore } from "react";
import { Offline, Refused, request } from "./api";
import * as db from "./db";
import { withQueue, type Queued } from "./queue";
import type { Order, OrderBody, Shift, Start, Status, Tax, Till, User } from "./types";

const REFRESH = 5_000;
/** How long to wait for the server to confirm an order's number before showing ours. */
const NUMBER_WAIT = 2_500;

interface State {
  loading: boolean;
  session: db.Session | null;
  start: Start | null;
  orders: Order[];
  queue: Queued[];
  online: boolean;
  /** The server no longer accepts this sign-in. Selling goes on; sending waits. */
  expired: boolean;
}

let state: State = {
  loading: true,
  session: null,
  start: null,
  orders: [],
  queue: [],
  online: true,
  expired: false,
};
const listeners = new Set<() => void>();
/** Goes up when an order or shift changes here, so a slower refresh can't undo it. */
let edits = 0;

function set(change: Partial<State>) {
  state = { ...state, ...change };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const getState = () => state;
export const useStore = (): State => useSyncExternalStore(subscribe, getState);

/** For screens that kitchen staff never see. */
export const useTill = () => useStore().start as Start & Till;

const mine = (entry: Queued) => entry.userId === state.session?.user.id;
export const waiting = (s: State) => s.queue.filter((entry) => !entry.error);
export const turnedDown = (s: State) => s.queue.filter((entry) => entry.error);
export const allOrders = (s: State) => withQueue(s.orders, s.queue.filter(mine));

/** Every signed-in request goes through here, so "no connection" stays true. */
async function call<T>(path: string, body?: unknown): Promise<T> {
  const token = state.session?.token;
  try {
    const result = await request<T>(path, token, body);
    if (!state.online) set({ online: true });
    return result;
  } catch (error) {
    if (error instanceof Offline) set({ online: false });
    else if (error instanceof Refused) {
      set({ online: true });
      if (error.status === 401 && token === state.session?.token) set({ expired: true });
    }
    throw error;
  }
}

// Sending and refreshing

async function sendQueue() {
  set({ queue: await db.readQueue() });
  for (const entry of state.queue.filter((other) => mine(other) && !other.error)) {
    try {
      const order = await call<Order>("orders", entry.body);
      await db.removeQueued(entry.seq!);
      putOrder(order, { queue: state.queue.filter((other) => other.seq !== entry.seq) });
    } catch (error) {
      if (!(error instanceof Refused) || error.status === 401) return;
      if (error.isTemporary) continue;
      await db.changeQueued(entry.seq!, (saved) => ({ ...saved, error: error.message }));
      set({ queue: await db.readQueue() });
    }
  }
}

async function refresh() {
  const [before, session] = [edits, state.session];
  const [start, orders] = await Promise.all([call<Start>("start"), call<Order[]>("orders")]);
  if (session !== state.session || before !== edits) return;
  set({ start, orders });
  await Promise.all([db.keep("start", start), db.keep("orders", orders)]);
}

let syncing: Promise<void> | null = null;
let again = false;

/** Send what is waiting, then fetch what changed. Only one runs at a time. */
export function sync(): Promise<void> {
  if (syncing) {
    again = true;
    return syncing;
  }
  syncing = (async () => {
    do {
      again = false;
      if (!state.session || state.expired) return;
      try {
        await navigator.locks.request("enono-send", sendQueue);
        await refresh();
      } catch {
        // The screen already says so, and the next round tries again.
      }
    } while (again);
  })().finally(() => {
    syncing = null;
  });
  return syncing;
}

export async function retryTurnedDown() {
  for (const entry of turnedDown(state).filter(mine)) {
    await db.changeQueued(entry.seq!, ({ error: _, ...rest }) => rest);
  }
  await sync();
}

async function putShifts(shift: Shift | null, lastShift: Shift | null) {
  if (!state.start) return;
  edits += 1;
  set({ start: { ...state.start, shift, lastShift } });
  await db.keep("start", state.start);
}

function putOrder(order: Order, change: Partial<State> = {}) {
  edits += 1;
  set({ ...change, orders: [order, ...state.orders.filter((other) => other.id !== order.id)] });
  void db.keep("orders", state.orders);
}

// Starting up and signing in

export async function load() {
  const [session, start, orders, queue] = await Promise.all([
    db.recall("session"),
    db.recall("start"),
    db.recall("orders"),
    db.readQueue(),
  ]);
  set({
    loading: false,
    session: session ?? null,
    start: start ?? null,
    orders: orders ?? [],
    queue,
  });
  // Ask the browser not to clear waiting sales when the device runs low on space.
  void navigator.storage?.persist?.();
  void sync();
  window.addEventListener("online", () => void sync());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void sync();
  });
  setInterval(() => {
    if (!document.hidden) void sync();
  }, REFRESH);
}

export async function signIn(username: string, password: string) {
  const session = await request<{ token: string; user: User }>("sign-in", undefined, {
    username,
    password,
  });
  const samePerson = session.user.id === state.session?.user.id;
  await db.keep("session", session);
  if (!samePerson) await db.forget("start", "orders");
  set({
    session,
    expired: false,
    online: true,
    ...(!samePerson && { start: null, orders: [] }),
  });
  await sync();
}

const NOT_SENT = "Some sales haven't been sent yet. Connect to the internet first.";

export async function signOut() {
  if (state.queue.some(mine)) {
    await sync();
    if (state.queue.some(mine)) throw new Error(NOT_SENT);
  }
  // Without a connection the server's copy simply runs out later.
  await call("sign-out", {}).catch(() => {});
  await db.forget("session", "start", "orders");
  set({ session: null, start: null, orders: [], expired: false });
}

// Selling

type Sale = Pick<OrderBody, "service" | "name" | "note" | "lines" | "total" | "payments">;

/** Save a sale on this device, then send it. Gives back its ID once its number is settled. */
export async function placeOrder(sale: Sale, taxes: Tax[]): Promise<string> {
  const { session, start } = state;
  if (!session || !start?.shift || !start.nextNumber) throw new Error("Open a shift first.");
  const [id, shift, placedAt] = [crypto.randomUUID(), start.shift.id, new Date().toISOString()];
  // Ghana keeps UTC, so this is also the date at the eatery.
  const today = placedAt.slice(0, 10);
  await db.saveSale(start.nextNumber, today, (number) => ({
    userId: session.user.id,
    taxes,
    body: { ...sale, id, shift, number, numberShown: false, placedAt },
  }));
  set({ queue: await db.readQueue() });
  const wasOnline = state.online;
  void sync();
  if (wasOnline) await sentOrTimeUp(id);
  const entry = state.queue.find((other) => other.body.id === id);
  if (entry) {
    // Staff now see our number, so the server should say if it has to change it.
    await db.changeQueued(entry.seq!, (saved) => ({
      ...saved,
      body: { ...saved.body, numberShown: true },
    }));
  }
  return id;
}

function sentOrTimeUp(id: string): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      const isWaiting = waiting(state).some((entry) => entry.body.id === id);
      if (!isWaiting || !state.online || state.expired) finish();
    };
    const finish = () => {
      clearTimeout(timer);
      stop();
      resolve();
    };
    const stop = subscribe(check);
    const timer = setTimeout(finish, NUMBER_WAIT);
    check();
  });
}

// These need the server's answer, so they only work with a connection.

export async function moveOrder(id: string, status: Status) {
  putOrder(await call<Order>(`orders/${id}/status`, { status }));
}

export async function cancelOrder(
  id: string,
  body: { reason: string; approver: number | null; pin: string },
) {
  putOrder(await call<Order>(`orders/${id}/cancel`, body));
}

export async function openShift(id: string, openingFloat: number) {
  await putShifts(await call<Shift>("shifts", { id, openingFloat }), null);
}

export async function closeShift(id: string, countedCash: number) {
  if (state.queue.some(mine)) {
    await sync();
    if (state.queue.some(mine)) throw new Error(NOT_SENT);
  }
  await putShifts(null, await call<Shift>(`shifts/${id}/close`, { countedCash }));
}

export async function explainShift(id: string, explanation: string) {
  await putShifts(null, await call<Shift>(`shifts/${id}/explain`, { explanation }));
}
