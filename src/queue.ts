/** Sales waiting on this device until the server has them. */
import { extrasPrice } from "./money";
import type { Order, OrderBody, Tax } from "./types";

export interface Queued {
  /** Set by the database: the order they were made in. */
  seq?: number;
  userId: number;
  body: OrderBody;
  /** For the receipt. The server works out its own. */
  taxes: Tax[];
  /** Why the server turned it down. Kept, never dropped, until someone sorts it out. */
  error?: string;
}

function asOrder({ body, taxes }: Queued): Order {
  return {
    id: body.id,
    number: body.number,
    channel: "counter",
    service: body.service,
    status: "accepted",
    stoppedAt: "",
    collectedAt: "",
    table: body.table,
    name: body.name,
    phone: body.phone,
    note: body.note,
    placedAt: body.placedAt,
    lines: body.lines.map((line) => ({
      name: line.name,
      option: line.option,
      extras: line.extras.map(({ name }) => name),
      extrasTotal: extrasPrice(line.extras) * line.quantity,
      quantity: line.quantity,
      // Only the kitchen shows pictures, and it gets its orders from the server.
      picture: "",
      total: line.unitPrice * line.quantity,
    })),
    total: body.total,
    taxes,
    payments: body.payments.map((paid) => ({
      method: paid.method,
      amount: paid.amount,
      given: paid.given,
      reference: paid.reference ?? "",
      needsReference: paid.reference === "",
      approvedBy: paid.approvedBy ?? "",
    })),
    review: "",
    cancellation: null,
    unsent: true,
  };
}

/** The server's orders with the ones still waiting here, newest first. */
export function withQueue(orders: Order[], queue: Queued[]): Order[] {
  const known = new Set(orders.map((order) => order.id));
  const waiting = queue.filter((entry) => !known.has(entry.body.id)).map(asOrder);
  return [...waiting, ...orders].sort((a, b) => b.placedAt.localeCompare(a.placedAt));
}
