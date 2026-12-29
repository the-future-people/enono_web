import { openDB, type DBSchema } from "idb";
import type { ClosingDraft } from "./cash";
import type { PinCheck } from "./pin";
import type { Queued } from "./queue";
import { currentQueued } from "./saved";
import type { DeviceInfo, Draft, Order, Start, User } from "./types";

export interface Session {
  token: string;
  user: User;
  /** Nobody used the till for a while, so it needs the PIN again. */
  locked?: boolean;
  /** For opening a locked till without the internet. The owner has none. */
  check?: PinCheck;
  /** Wrong PINs at the locked till since the last right one. */
  misses?: number;
}

export interface Device {
  token: string;
  info: DeviceInfo;
}

interface Kept {
  session: Session;
  start: Start;
  orders: Order[];
  /** The next order number, which starts at 1 each day. */
  number: { date: string; number: number };
  device: Device;
  /** Each person's unpaid order. */
  [draft: `draft-${number}`]: Draft;
  /** A shift somebody has started to close. */
  [closing: `closing-${string}`]: ClosingDraft;
}

interface Schema extends DBSchema {
  kept: { key: string; value: Kept[keyof Kept] };
  queue: { key: number; value: Queued };
}

const opened = openDB<Schema>("enono", 1, {
  upgrade(db) {
    db.createObjectStore("kept");
    db.createObjectStore("queue", { keyPath: "seq", autoIncrement: true });
  },
});

export async function recall<K extends keyof Kept>(key: K): Promise<Kept[K] | undefined> {
  return (await (await opened).get("kept", key)) as Kept[K] | undefined;
}

export async function keep<K extends keyof Kept>(key: K, value: Kept[K]) {
  await (await opened).put("kept", value, key);
}

export async function forget(...keys: (keyof Kept)[]) {
  const db = await opened;
  await Promise.all(keys.map((key) => db.delete("kept", key)));
}

export async function readQueue(): Promise<Queued[]> {
  return (await (await opened).getAll("queue")).map(currentQueued);
}

/** Change a waiting sale. Does nothing if it was sent in the meantime. */
export async function changeQueued(seq: number, change: (entry: Queued) => Queued) {
  const tx = (await opened).transaction("queue", "readwrite");
  const entry = await tx.store.get(seq);
  if (entry) await tx.store.put(change(entry));
  await tx.done;
}

export async function removeQueued(seq: number) {
  await (await opened).delete("queue", seq);
}

/**
 * Give a sale its number and save it, together, in place of its draft. "strict" waits until it is
 * really on the disk, so a power cut can't lose it.
 */
export async function saveSale(
  server: { date: string; number: number },
  today: string,
  build: (number: number) => Queued,
) {
  const tx = (await opened).transaction(["kept", "queue"], "readwrite", { durability: "strict" });
  const kept = tx.objectStore("kept");
  const here = (await kept.get("number")) as Kept["number"] | undefined;
  const number = Math.max(
    1,
    ...[here, server].map((next) => (next?.date === today ? next.number : 1)),
  );
  await kept.put({ date: today, number: number + 1 }, "number");
  const entry = build(number);
  await kept.delete(`draft-${entry.userId}`);
  await tx.objectStore("queue").add(entry);
  await tx.done;
}
