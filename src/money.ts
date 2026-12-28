import type { Method, NewPayment, Order, TicketLine } from "./types";

const SIGN = "GH₵\u00a0";

/** Amounts are whole pesewas everywhere. Only these two functions deal in cedis. */
export function cedis(pesewas: number): string {
  const amount = Math.abs(pesewas);
  const whole = Math.floor(amount / 100).toLocaleString("en-GB");
  const part = amount % 100 ? `.${String(amount % 100).padStart(2, "0")}` : "";
  return `${pesewas < 0 ? "-" : ""}${SIGN}${whole}${part}`;
}

/** Read "45", "45.5", "45.50" or "1,200". Null when it isn't an amount. */
export function parseCedis(text: string): number | null {
  const match = /^(\d{1,6})(?:\.(\d{0,2}))?$/.exec(text.replaceAll(",", "").trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

export const unitPrice = (line: Omit<TicketLine, "quantity">) =>
  line.item.price + (line.option?.extra ?? 0) + extrasPrice(line.extras);

export const extrasPrice = (extras: { price: number }[]) =>
  extras.reduce((sum, { price }) => sum + price, 0);

/** Two of the same dish with the same choices share a line. */
export const lineKey = (line: Omit<TicketLine, "quantity">) =>
  [line.item.id, line.option?.id, ...line.extras.map(({ id }) => id).sort()].join("-");

export type PayBy = Method | "mix";

/** What each part of the payment comes to, or null until the cash typed in makes sense. */
export function splitPayment(total: number, by: PayBy, given: number | null): NewPayment[] | null {
  if (by === "momo" || by === "card") return [{ method: by, amount: total, given: null }];
  if (given === null) return null;
  if (by === "cash") return given >= total ? [{ method: "cash", amount: total, given }] : null;
  if (given <= 0 || given >= total) return null;
  return [
    { method: "cash", amount: given, given },
    { method: "momo", amount: total - given, given: null },
  ];
}

/** Likely amounts of cash: exact, then what notes round it up to. For a mix, a part of it. */
export function cashSuggestions(total: number, by: PayBy): number[] {
  if (by === "mix") return [1000, 2000, 5000].filter((amount) => amount < total);
  const rounded = [5000, 10000, 20000].map((note) => Math.ceil(total / note) * note);
  return [...new Set([total, ...rounded])].sort((a, b) => a - b);
}

export const changeFor = (order: Order) =>
  order.payments.reduce((sum, paid) => sum + (paid.given ? paid.given - paid.amount : 0), 0);

export const paidSoFar = (order: Order) =>
  order.payments.reduce((sum, paid) => sum + paid.amount, 0);
