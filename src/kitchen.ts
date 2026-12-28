/** What the kitchen screen works out from the orders, and what the cook has already seen. */
import type { KitchenOrder, Stage } from "./types";

export const STAGES: { key: Stage; label: string; empty: string }[] = [
  { key: "accepted", label: "New Orders", empty: "New orders come here. You will hear a bell." },
  {
    key: "preparing",
    label: "Preparing",
    empty: "Nothing here yet. Open a new order and tap Start, and it comes here.",
  },
  { key: "ready", label: "Ready", empty: "Tap Ready when the food is done and it comes here." },
];

/** Minutes until an order's time turns yellow, then red. */
export const SLOW = 10;
export const LATE = 20;

/** Order IDs, kept on this device so a reload doesn't ring for them again. */
export interface Seen {
  /** Orders the bell no longer rings for. */
  heard: string[];
  /** Orders someone has opened and seen in full. */
  opened: string[];
  /** Cancelled orders the cook has said OK to. */
  stopped: string[];
}

export interface Ticket {
  order: KitchenOrder;
  stage: Stage;
  /** Nobody has opened it yet. */
  isNew: boolean;
  isRinging: boolean;
  isStopped: boolean;
  minutes: number;
  pace: "" | "slow" | "late";
}

const isStage = (status: string): status is Stage => STAGES.some(({ key }) => key === status);

/** Everything on the kitchen's three lists, oldest first. */
export function ticketsFor(orders: KitchenOrder[], seen: Seen, now: number): Ticket[] {
  return orders
    .flatMap((order) => {
      const isStopped = order.status === "cancelled";
      const stage = isStopped ? order.stoppedAt : order.status;
      // Orders saved by an older version have no stoppedAt.
      if (!stage || !isStage(stage) || (isStopped && seen.stopped.includes(order.id))) return [];
      const minutes = Math.max(0, Math.floor((now - Date.parse(order.placedAt)) / 60_000));
      const isTimed = !isStopped && stage !== "ready";
      const pace: Ticket["pace"] =
        isTimed && minutes >= LATE ? "late" : isTimed && minutes >= SLOW ? "slow" : "";
      const isNew = order.status === "accepted" && !seen.opened.includes(order.id);
      const isRinging = isNew && !seen.heard.includes(order.id);
      return [{ order, stage, isNew, isRinging, isStopped, minutes, pace }];
    })
    .sort((a, b) => a.order.placedAt.localeCompare(b.order.placedAt));
}

/** What the customers already have, the latest first. */
export const historyOf = (orders: KitchenOrder[]) =>
  orders
    .filter((order) => order.status === "completed")
    .sort((a, b) => b.collectedAt.localeCompare(a.collectedAt));

export const countOf = (order: KitchenOrder) =>
  order.lines.reduce((sum, line) => sum + line.quantity, 0);

/** Enough for a few busy days, without growing for ever. */
const KEEP = 1_000;

/** The same list when there is nothing to add, so React can skip the redraw. */
export function adding(list: string[], ids: string[]): string[] {
  const fresh = ids.filter((id) => !list.includes(id));
  return fresh.length ? [...list, ...fresh].slice(-KEEP) : list;
}

const SEEN = "enono-kitchen";

export function readSeen(): Seen {
  try {
    const saved = JSON.parse(localStorage.getItem(SEEN) ?? "{}") as Partial<Seen>;
    const heard = saved.heard ?? [];
    // An older version didn't note which orders were opened.
    return { heard, opened: saved.opened ?? heard, stopped: saved.stopped ?? [] };
  } catch {
    return { heard: [], opened: [], stopped: [] };
  }
}

export const keepSeen = (seen: Seen) => localStorage.setItem(SEEN, JSON.stringify(seen));
