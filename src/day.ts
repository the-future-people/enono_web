/** A day sheet: everything that belongs to one day at one branch. Amounts are whole pesewas. */
import type { Closing } from "./cash";
import type { Method } from "./types";

export type DayState = "not_open" | "open" | "closed" | "unclosed";
export type Span = "day" | "week" | "month" | "year";
type Money = Record<Method, number>;

/** What a day came to. */
export interface Totals {
  /** Everything paid in, before refunds. */
  taken: Money;
  refunds: Money;
  expenses: Omit<Money, "card">;
  corrections: number;
}

/** One day in a longer look back. */
export type DayTotals = Totals & { date: string; state: DayState };

export const EXPENSE_KINDS = {
  ingredients: "Ingredients",
  gas: "Gas",
  transport: "Transport",
  repairs: "Repairs",
  staff: "Staff",
  other: "Other",
};
export type ExpenseKind = keyof typeof EXPENSE_KINDS;

export interface Expense {
  id: string;
  what: string;
  kind: ExpenseKind;
  amount: number;
  method: "cash" | "momo";
  /** Whose drawer the cash came out of. */
  drawer: string;
  by: string;
  at: string;
  approvedBy: string;
  /** Set when it was a mistake. It stays on the sheet and stops counting. */
  mistake: { by: string; why: string } | null;
}

export interface Comment {
  id: string;
  text: string;
  by: string;
  at: string;
}

export interface Refund {
  id: number;
  order: number;
  /** The day of the sale, which may be an earlier one. */
  soldOn: string;
  amount: number;
  method: Method;
  reason: string;
  by: string;
  at: string;
}

/** Puts right a day that is already closed. It counts on the day it is written. */
export interface Correction {
  id: string;
  forDay: string;
  writtenOn: string;
  text: string;
  /** Below zero when money went out. */
  amount: number;
  method: "cash" | "momo" | "";
  by: string;
  at: string;
}

interface Count {
  at: string;
  by: string;
  counted: number;
  expected: number;
  why: string;
}

export interface DayShift {
  id: string;
  name: string;
  openedAt: string;
  openingFloat: number;
  closed: Count | null;
  closing: Closing | null;
}

/** What a cashier gets: their own expenses and comments. */
export interface MyDay {
  date: string;
  state: DayState;
  expenses: Expense[];
  comments: Comment[];
}

export interface DaySheet extends MyDay {
  totals: Totals;
  /** Cash the day should have, without the drawers' starting cash. */
  cashLeft: number;
  orders: {
    total: number;
    collected: number;
    waiting: number;
    cancelled: number;
    withoutId: number;
  };
  refunds: Refund[];
  corrections: Correction[];
  /** Written on later days, about this one. */
  correctedBy: Correction[];
  shifts: DayShift[];
  /** Sales that reached the server after the day was closed. */
  late: { order: number; amount: number; at: string }[];
  close: Count | null;
  reopened: { at: string; by: string; why: string }[];
}

const all = (money: Partial<Money>) =>
  Object.values(money).reduce((total, amount) => total + amount, 0);

export function addUp(days: Totals[]) {
  const sum = { sales: 0, refunds: 0, expenses: 0, corrections: 0, left: 0 };
  for (const day of days) {
    sum.sales += all(day.taken);
    sum.refunds += all(day.refunds);
    sum.expenses += all(day.expenses);
    sum.corrections += day.corrections;
  }
  sum.left = sum.sales - sum.refunds - sum.expenses + sum.corrections;
  return sum;
}

// Dates are "2026-12-28" and always the eatery's own. Ghana keeps UTC, so they are read as UTC,
// whatever a device's own clock is set to.

export const toDate = (date: string) => new Date(`${date}T00:00:00Z`);
export const dateOf = (at: string | number) => new Date(at).toISOString().slice(0, 10);
export const addDays = (date: string, days: number) =>
  dateOf(toDate(date).getTime() + days * 24 * 60 * 60 * 1000);
export const mondayOf = (date: string) => addDays(date, -((toDate(date).getUTCDay() + 6) % 7));

/** The first and last day of the week, month or year a date is in. */
export function spanOf(span: Span, date: string): [string, string] {
  const year = date.slice(0, 4);
  if (span === "day") return [date, date];
  if (span === "year") return [`${year}-01-01`, `${year}-12-31`];
  if (span === "week") return [mondayOf(date), addDays(mondayOf(date), 6)];
  const first = `${date.slice(0, 7)}-01`;
  // The 32nd day from the first is always in the next month.
  return [first, addDays(`${addDays(first, 31).slice(0, 7)}-01`, -1)];
}

/** One span back or forward. */
export function step(span: Span, date: string, by: 1 | -1) {
  const [from, to] = spanOf(span, date);
  return by === 1 ? addDays(to, 1) : spanOf(span, addDays(from, -1))[0];
}

const say = (date: string, options: Intl.DateTimeFormatOptions) =>
  toDate(date).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
export const weekday = (date: string) => say(date, { weekday: "long" });
export const shortDay = (date: string) =>
  say(date, { weekday: "short", day: "numeric", month: "short" });
export const dayMonth = (date: string) => say(date, { day: "numeric", month: "short" });
export const monthName = (date: string) => say(date, { month: "long" });
export const longDay = (date: string) =>
  `${weekday(date)} ${say(date, { day: "numeric", month: "long" })}`;

/** "28 Dec to 3 Jan", "7 to 13 Dec" */
export const range = (from: string, to: string) =>
  from === to
    ? dayMonth(from)
    : from.slice(0, 7) === to.slice(0, 7)
      ? `${toDate(from).getUTCDate()} to ${dayMonth(to)}`
      : `${dayMonth(from)} to ${dayMonth(to)}`;

export function spanTitle(span: Span, date: string) {
  if (span === "day") return longDay(date);
  if (span === "week") return range(...spanOf("week", date));
  return span === "month" ? `${monthName(date)} ${date.slice(0, 4)}` : date.slice(0, 4);
}

export interface PeriodRow {
  from: string;
  to: string;
  days: DayTotals[];
}

/** A week by its days, a month by its weeks, a year by its months. A week is cut at the month. */
export function rowsOf(span: Exclude<Span, "day">, date: string, days: DayTotals[]): PeriodRow[] {
  const [first, last] = spanOf(span, date);
  const inside = ({ week: "day", month: "week", year: "month" } as const)[span];
  const rows: PeriodRow[] = [];
  for (let from = first; from <= last; from = addDays(rows.at(-1)!.to, 1)) {
    const end = spanOf(inside, from)[1];
    const to = end < last ? end : last;
    rows.push({ from, to, days: days.filter((day) => day.date >= from && day.date <= to) });
  }
  return rows;
}
