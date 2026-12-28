import { openDB, type DBSchema } from "idb";
import type { Queued } from "./queue";
import type { Order, Start, User } from "./types";

export interface Session {
  token: string;
  user: User;
}

interface Kept {
  session: Session;
  start: Start;
  orders: Order[];
  /** The next order number, which starts at 1 each day. */
  number: { date: string; number: number };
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
  return (await opened).getAll("queue");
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
 * Give a sale its number and save it, together. "strict" waits until it is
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
  await tx.objectStore("queue").add(build(number));
  await tx.done;
}
