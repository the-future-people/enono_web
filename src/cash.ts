/** Cash as it is counted: how many of each note and coin. Amounts are whole pesewas. */
export const NOTES = [20000, 10000, 5000, 2000, 1000, 500, 200, 100];
export const COINS = [200, 100, 50, 20, 10, 5];
export type Kind = "note" | "coin";
/** "note-20000" to how many. A 2 cedi note and a 2 cedi coin are counted apart. */
export type Cash = Record<string, number>;

export const keyOf = (kind: Kind, value: number) => `${kind}-${value}`;
export const PIECES = [
  ...NOTES.map((value) => ({ kind: "note" as Kind, value, key: keyOf("note", value) })),
  ...COINS.map((value) => ({ kind: "coin" as Kind, value, key: keyOf("coin", value) })),
];
export const sumOf = (cash: Cash, kind?: Kind) =>
  PIECES.reduce((sum, p) => sum + (kind && p.kind !== kind ? 0 : p.value * (cash[p.key] ?? 0)), 0);
export const faceOf = (value: number) => (value < 100 ? `${value}p` : String(value / 100));

export interface Closing {
  /** One, or two when the first didn't match. */
  counts: Cash[];
  left: number;
  handedOver: number;
  received: { by: string; at: string; amount: number } | null;
  /** Managers only, as are the two below. */
  reviewed: { by: string; at: string; note: string } | null;
  /** Too much short or over, and nobody has looked at it yet. */
  toReview: boolean;
  /** Not for a drawer you counted yourself, unless you are the owner. */
  canReview: boolean;
}
/** A closed shift a manager still has to do something about. */
export interface ToDo {
  id: string;
  name: string;
  date: string;
  difference: number;
  why: string;
  toReview: boolean;
  /** 0 once it was received. */
  toReceive: number;
}
/** What a cashier may still want to finish before counting. */
export interface Before {
  waiting: number[];
  withoutId: { id: string; number: number; amount: number }[];
  expenses: { id: string; what: string; amount: number }[];
}

/** How far someone got with closing. */
export interface ClosingDraft {
  step: "before" | "notes" | "coins" | "again" | "why" | "away";
  /** For the next count that is sent, so a retry after a lost reply isn't a second count. */
  countId: string;
  cash: Cash;
  /** Known once the count is settled. */
  difference: number | null;
  toReview: boolean;
  why: string;
  /** Why the count has to be done over. */
  changed: string;
}
export type Checked = { again: true } | { again: false; difference: number; toReview: boolean };

export const newClosing = (): ClosingDraft => ({
  step: "before",
  countId: crypto.randomUUID(),
  cash: {},
  difference: null,
  toReview: false,
  why: "",
  changed: "",
});

/** Where the server's answer to a count leads. */
export const afterCheck = (found: Checked): Partial<ClosingDraft> => ({
  countId: crypto.randomUUID(),
  changed: "",
  ...(found.again
    ? { step: "again" }
    : {
        step: found.difference ? "why" : "away",
        difference: found.difference,
        toReview: found.toReview,
        why: "",
      }),
});
