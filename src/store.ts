/** Everything the screens know, and keeping it in step with the server. */
import { useSyncExternalStore } from "react";
import { Offline, Refused, request } from "./api";
import * as db from "./db";
import type { Before, Cash, Checked, ClosingDraft } from "./cash";
import type { DayTotals, MyDay } from "./day";
import { makeCheck, matches } from "./pin";
import { withQueue, type Queued } from "./queue";
import { currentDraft, currentOrder, currentStart } from "./saved";
import type {
  DeviceInfo,
  Draft,
  Order,
  OrderBody,
  Shift,
  Staff,
  Start,
  Status,
  Tax,
  Till,
  User,
} from "./types";
import { day, firstName, time } from "./words";

const REFRESH = 5_000;
/** How long to wait for the server to confirm an order's number before showing ours. */
const NUMBER_WAIT = 2_500;
/** A till locks when nobody has touched it for this long. */
export const IDLE = 2 * 60_000;
/** The server locks someone out after this many wrong PINs, and so does a till on its own. */
const MAX_MISSES = 5;

interface State {
  loading: boolean;
  /** Set once the owner has approved this device. */
  device: db.Device | null;
  session: db.Session | null;
  /** The unpaid order of whoever is signed in. */
  draft: Draft | null;
  /** They just came back to that order, so the screen says it is still here. */
  resumed: boolean;
  start: Start | null;
  orders: Order[];
  queue: Queued[];
  online: boolean;
  /** The server no longer accepts this sign-in. Selling goes on; sending waits. */
  expired: boolean;
}

let state: State = {
  loading: true,
  device: null,
  session: null,
  draft: null,
  resumed: false,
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

/** Every request with a sign-in or a device goes through here, so "no connection" stays true. */
async function watched<T>(auth: string, body: unknown, path: string, on401: () => void) {
  try {
    const result = await request<T>(path, auth, body);
    if (!state.online) set({ online: true });
    return result;
  } catch (error) {
    if (error instanceof Offline) set({ online: false });
    else if (error instanceof Refused) {
      set({ online: true });
      if (error.status === 401) on401();
    }
    throw error;
  }
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const token = state.session?.token;
  return watched<T>(`Bearer ${token}`, body, path, () => {
    if (token === state.session?.token) set({ expired: true });
  });
}

/** Ask as this device, for what comes before signing in. */
async function callDevice<T>(path: string, body?: unknown): Promise<T> {
  const token = state.device?.token;
  return watched<T>(`Device ${token}`, body, path, () => {
    if (token !== state.device?.token) return;
    // The owner removed this device.
    set({ device: null });
    void db.forget("device");
  });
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

/** Names, pictures and who is locked out. */
async function refreshDevice() {
  const info = await callDevice<DeviceInfo>("device");
  if (!state.device) return;
  const device = { ...state.device, info };
  set({ device });
  await db.keep("device", device);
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
      if (state.device && (!state.session || state.session.locked || state.expired)) {
        await refreshDevice().catch(() => {});
      }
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

async function savedDraft(userId: number) {
  const draft = await db.recall(`draft-${userId}`);
  return draft ? currentDraft(draft) : null;
}

export async function load() {
  const [device, saved, start, orders, queue] = await Promise.all([
    db.recall("device"),
    db.recall("session"),
    db.recall("start"),
    db.recall("orders"),
    db.readQueue(),
  ]);
  // Only the owner may be signed in before the device is approved.
  const needsPin = saved && !device && saved.user.role !== "owner";
  set({
    loading: false,
    device: device ?? null,
    session: saved ? { ...saved, locked: needsPin || saved.locked } : null,
    draft: saved ? await savedDraft(saved.user.id) : null,
    start: start ? currentStart(start) : null,
    orders: orders?.map(currentOrder) ?? [],
    queue,
  });
  await lockIfIdle();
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

const NOT_SENT = "Some sales haven't been sent yet. Connect to the internet first.";

async function changeSession(change: Partial<db.Session>) {
  if (!state.session) return;
  const session = { ...state.session, ...change };
  set({ session });
  await db.keep("session", session);
}

/** Send everything the person signed in here has sold, before their sign-in goes away. */
async function sendAll() {
  if (!state.queue.some(mine)) return;
  await sync();
  if (state.queue.some(mine)) throw new Error(NOT_SENT);
}

/** End a sign-in on the server. Without a connection its copy simply runs out later. */
const end = (token: string) => request("sign-out", `Bearer ${token}`, {}).catch(() => {});

/** Before someone else signs in, send what the last person sold: it needs their sign-in. */
async function makeWayFor(userId: number) {
  const last = state.session?.user;
  if (!last || last.id === userId) return;
  try {
    await sendAll();
  } catch {
    const name = firstName(last.name);
    throw new Error(`${name} has sales that aren't sent yet. ${name} must sign in first.`);
  }
}

async function enter(session: db.Session) {
  const before = state.session;
  const samePerson = session.user.id === before?.user.id;
  await db.keep("session", session);
  if (!samePerson) await db.forget("start", "orders");
  const draft = await savedDraft(session.user.id);
  set({
    session,
    draft,
    resumed: !!draft?.lines.length,
    expired: false,
    online: true,
    ...(!samePerson && { start: null, orders: [] }),
  });
  touched();
  if (before) void end(before.token);
  await sync();
}

type SignedIn = { token: string; user: User };

/** The owner's way in. Everyone else uses a PIN. */
export async function signIn(username: string, password: string) {
  const session = await request<SignedIn>("sign-in", undefined, { username, password });
  try {
    await makeWayFor(session.user.id);
  } catch (error) {
    void end(session.token);
    throw error;
  }
  await enter(session);
}

export async function signInWithPin(person: Staff, pin: string) {
  await makeWayFor(person.id);
  try {
    const session = await callDevice<SignedIn>("device/sign-in", { user: person.id, pin });
    await enter({ ...session, check: await makeCheck(pin) });
  } catch (error) {
    // They may be locked out now, which the screen reads from the device's list.
    if (error instanceof Refused) await refreshDevice().catch(() => {});
    throw error;
  }
}

export async function signOut() {
  await sendAll();
  const token = state.session?.token;
  if (token) await end(token);
  await db.forget("session", "start", "orders");
  set({ session: null, start: null, orders: [], draft: null, resumed: false, expired: false });
}

// Locking a till nobody is using

const TOUCHED = "enono-touched";

/** Kept across a reload, so closing the page isn't a way past the lock. */
function touched() {
  localStorage.setItem(TOUCHED, String(Date.now()));
}

const isIdle = () => Date.now() - Number(localStorage.getItem(TOUCHED)) >= IDLE;

/** Someone touched the screen. The touch that wakes an idle till locks it instead. */
export function noteUse() {
  if (isIdle() && !neverLocks(state)) void lockIfIdle();
  else touched();
}

/** Kitchen screens stay open: cooks' hands are busy, and there is no money on them. */
export const neverLocks = (s: State) =>
  s.session?.user.role === "kitchen" || s.device?.info.kind === "kitchen";

export async function lockIfIdle() {
  const { session, device } = state;
  // Without an approved device there is no way to enter a PIN again.
  if (!session || session.locked || !device || neverLocks(state)) return;
  if (isIdle()) await changeSession({ locked: true });
}

export const lockedHere = (s: State, id: number) =>
  s.session?.user.id === id && (s.session.misses ?? 0) >= MAX_MISSES;

/** Open the locked till for the person who was using it. */
export async function unlock(person: Staff, pin: string) {
  const { session, expired } = state;
  if (!session) return signInWithPin(person, pin);
  const right = !!session.check && (await matches(pin, session.check));
  const open = async () => {
    touched();
    set({ resumed: !!state.draft?.lines.length });
    await changeSession({ locked: false });
  };
  if (right && !session.misses && !expired) return open();
  // The server counts wrong PINs too, so it has to see them, and the right one that follows.
  try {
    await signInWithPin(person, pin);
  } catch (error) {
    const noAnswer = error instanceof Offline || (error instanceof Refused && error.isTemporary);
    if (right && noAnswer && !lockedHere(state, person.id)) return open();
    if (right) throw error;
    const misses = (session.misses ?? 0) + 1;
    await changeSession({ misses });
    if (!noAnswer) throw error;
    const left = MAX_MISSES - misses;
    throw new Error(left > 0 ? `Wrong PIN. ${left} ${left === 1 ? "try" : "tries"} left.` : LOCKED);
  }
}

const LOCKED = "Locked. Ask a manager to unlock you.";

/** Without an action, only checks the manager's PIN. */
export async function helpWithPin(
  manager: { id: number; pin: string },
  person: Staff,
  action?: { action: "unlock" } | { action: "new_pin"; newPin: string },
) {
  await callDevice("device/help", {
    manager: manager.id,
    managerPin: manager.pin,
    user: person.id,
    ...action,
  });
  if (!action) return;
  if (state.session?.user.id === person.id) {
    await changeSession({
      misses: 0,
      ...(action.action === "new_pin" && { check: undefined }),
    });
  }
  await refreshDevice().catch(() => {});
}

// Approving this device

export interface Approval {
  token: string;
  branches: { id: number; name: string }[];
}

export async function startApproval(username: string, password: string): Promise<Approval> {
  const { token } = await request<SignedIn>("sign-in", undefined, { username, password });
  return { token, ...(await request<Omit<Approval, "token">>("devices", `Bearer ${token}`)) };
}

export async function approveDevice(
  { token }: Approval,
  details: { name: string; kind: DeviceInfo["kind"]; branch: number },
) {
  const { token: own, device } = await request<{ token: string; device: DeviceInfo }>(
    "devices",
    `Bearer ${token}`,
    details,
  );
  const approved = { token: own, info: device };
  await db.keep("device", approved);
  void end(token);
  set({ device: approved, online: true });
}

export const cancelApproval = ({ token }: Approval) => end(token);

// An unpaid order

export async function keepDraft(draft: Draft) {
  const id = state.session?.user.id;
  if (id === undefined) return;
  const { lines, table, name, phone, note } = draft;
  const isEmpty = !lines.length && !table && !name && !phone && !note;
  set({ draft: isEmpty ? null : draft });
  if (isEmpty) await db.forget(`draft-${id}`);
  else await db.keep(`draft-${id}`, draft);
}

export const carryOn = () => set({ resumed: false });

// Selling

type Sale = Omit<OrderBody, "id" | "shift" | "number" | "numberShown" | "placedAt">;

/** Save a sale on this device, then send it. Gives back its ID once its number is settled. */
export async function placeOrder(
  sale: Sale,
  taxes: Tax[],
  id: string = crypto.randomUUID(),
): Promise<string> {
  const { session, start } = state;
  if (!session || !start?.shift || !start.nextNumber) throw new Error("Open a shift first.");
  const [shift, placedAt] = [start.shift.id, new Date().toISOString()];
  // Ghana keeps UTC, so this is also the date at the eatery.
  const today = placedAt.slice(0, 10);
  await db.saveSale(start.nextNumber, today, (number) => ({
    userId: session.user.id,
    taxes,
    body: { ...sale, id, shift, number, numberShown: false, placedAt },
  }));
  set({ queue: await db.readQueue(), draft: null });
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

// Mobile money

/** The order that already carries this transaction ID, in words, as far as this till can tell. */
export async function usedOn(reference: string): Promise<string | null> {
  const here = allOrders(state).find((order) =>
    order.payments.some((paid) => paid.reference === reference),
  );
  if (here) {
    const isToday = day(here.placedAt) === day(new Date().toISOString());
    const when = isToday ? "today" : `on ${day(here.placedAt)}`;
    return `order ${here.number}, ${when} at ${time(here.placedAt)}`;
  }
  if (!canAsk(state)) return null;
  try {
    return (await call<{ usedOn: string | null }>("momo/check", { reference })).usedOn;
  } catch {
    // Selling goes on. The server marks a repeated ID once the sale arrives.
    return null;
  }
}

/** Whether the server can check something now. */
export const canAsk = (s: State) => s.online && !s.expired;

/** Let one sale through. A manager who is signed in needs no PIN. */
export const approveMomo = (order: string, approver: number | null, pin: string) =>
  call<{ approval: string; approvedBy: string }>("momo/approve", { order, approver, pin });

// These need the server's answer, so they only work with a connection.

/** One step on, or one step back. "leave" runs once it worked, before the screens change. */
export async function moveOrder(
  id: string,
  status: Status,
  { back = false, leave }: { back?: boolean; leave?: () => Promise<void> } = {},
) {
  const order = await call<Order>(`orders/${id}/status`, { status, back });
  await leave?.();
  putOrder(order);
}

export async function cancelOrder(
  id: string,
  body: { reason: string; approver: number | null; pin: string },
) {
  putOrder(await call<Order>(`orders/${id}/cancel`, body));
}

export async function addReference(id: string, reference: string) {
  putOrder(await call<Order>(`orders/${id}/reference`, { reference }));
}

export async function openShift(id: string, openingFloat: number) {
  await putShifts(await call<Shift>("shifts", { id, openingFloat }), null);
}

// Closing a shift, step by step

/** Counting takes a while and the till may lock meanwhile, so a half-done closing is kept. */
export const savedClosing = (id: string) => db.recall(`closing-${id}`);
export const keepClosing = (id: string, draft: ClosingDraft) => db.keep(`closing-${id}`, draft);
export const forgetClosing = (id: string) => db.forget(`closing-${id}`);

export const beforeClosing = (id: string) => call<Before>(`shifts/${id}/before`);

/** The server says only whether it matches, until the second count. */
export async function checkCount(id: string, countId: string, cash: Cash) {
  await sendAll();
  return call<Checked>(`shifts/${id}/check`, { id: countId, cash });
}

/** Your own shift, or as a manager that of someone who left. */
export async function closeShift(id: string, explanation: string) {
  await sendAll();
  const shift = await call<Shift>(`shifts/${id}/close`, { explanation });
  await forgetClosing(id);
  if (id === state.start?.shift?.id) await putShifts(null, shift);
}

export const receiveCash = (id: string, amount: number) => call(`shifts/${id}/receive`, { amount });
export const reviewShift = (id: string, note: string) => call(`shifts/${id}/review`, { note });

// The day sheet. The server keeps it, so it needs a connection.

export const getDay = <T extends MyDay>(date: string) => call<T>(`days/${date}`);
export const getDays = (first: string, last: string) =>
  call<DayTotals[]>(`days?first=${first}&last=${last}`);
/** Anything written on a day. */
export const writeDay = (path: string, body: unknown) => call<MyDay>(path, body);
