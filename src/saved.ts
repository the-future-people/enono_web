/**
 * What an older version kept on this device lacks the fields added since. A till that updates while
 * offline still has to show and send it, so the gaps are filled as it is read.
 */
import type { Queued } from "./queue";
import type { Draft, Order, Shift, Start } from "./types";

export const currentOrder = (order: Order): Order => ({
  ...order,
  table: order.table ?? "",
  phone: order.phone ?? "",
  collectedAt: order.collectedAt ?? "",
  lines: order.lines.map((line) => ({
    ...line,
    extras: line.extras ?? [],
    extrasTotal: line.extrasTotal ?? 0,
  })),
  // Kitchen staff get orders without payments.
  payments: order.payments?.map((paid) => ({
    ...paid,
    reference: paid.reference ?? "",
    needsReference: paid.needsReference ?? false,
    approvedBy: paid.approvedBy ?? "",
  })),
});

const currentShift = (shift: Shift): Shift => ({
  ...shift,
  result: shift.result && { ...shift.result, expenses: shift.result.expenses ?? 0 },
});

export const currentStart = (start: Start): Start => ({
  ...start,
  tables: start.tables ?? [],
  unclosed: start.unclosed ?? null,
  dayClosed: start.dayClosed ?? false,
  business: start.business && {
    ...start.business,
    expenseLimit: start.business.expenseLimit ?? 0,
  },
  shift: start.shift && currentShift(start.shift),
  lastShift: start.lastShift && currentShift(start.lastShift),
  menu: start.menu?.map((group) => ({
    ...group,
    items: group.items.map((item) => ({ ...item, extras: item.extras ?? [] })),
  })),
});

export const currentDraft = (draft: Draft): Draft => ({
  ...draft,
  table: draft.table ?? "",
  phone: draft.phone ?? "",
  lines: draft.lines.map((line) => ({ ...line, extras: line.extras ?? [] })),
});

/** Its payments stay as they were: without an ID the server knows this till never asked for one. */
export const currentQueued = (entry: Queued): Queued => ({
  ...entry,
  body: {
    ...entry.body,
    table: entry.body.table ?? "",
    phone: entry.body.phone ?? "",
    lines: entry.body.lines.map((line) => ({ ...line, extras: line.extras ?? [] })),
  },
});
