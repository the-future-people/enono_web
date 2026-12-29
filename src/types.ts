import type { Closing, ToDo } from "./cash";

/** What the server sends and receives. Every amount is whole pesewas. */
export type Role = "owner" | "manager" | "cashier" | "kitchen";
export type Method = "cash" | "momo" | "card";
export type Service = "eat_in" | "takeaway";
export type Channel = "counter" | "website" | "whatsapp";
export type Status = "new" | "accepted" | "preparing" | "ready" | "completed" | "cancelled";
/** The steps an order spends in the kitchen. */
export type Stage = "accepted" | "preparing" | "ready";

export interface User {
  id: number;
  username: string;
  name: string;
  role: Role;
}

/** Someone whose name shows on an approved device. */
export interface Person {
  id: number;
  name: string;
  role: Role;
  /** Which drawing in public/food is beside their name. */
  picture: string;
}

export type Staff = Person & { hasPin: boolean; locked: boolean };

/** What an approved device shows before anyone signs in. */
export interface DeviceInfo {
  name: string;
  kind: "till" | "kitchen";
  branch: string;
  staff: Staff[];
  /** Who can help with a PIN. */
  managers: Person[];
}

export interface MenuOption {
  id: number;
  name: string;
  /** Added to the item's price. */
  extra: number;
}

/** Something added on the side, such as shito. An order can have several. */
export interface Extra {
  id: number;
  name: string;
  /** 0 when it is free. */
  price: number;
}

export interface MenuItem {
  id: number;
  name: string;
  price: number;
  picture: string;
  soldOut: boolean;
  options: MenuOption[];
  extras: Extra[];
}

export interface Category {
  id: number;
  name: string;
  items: MenuItem[];
}

export interface Shift {
  id: string;
  openedAt: string;
  openingFloat: number;
  explanation: string;
  /** Null while the shift is open, so nobody sees the expected cash before counting. */
  result: {
    taken: Record<Method, number>;
    /** Cash paid out of this drawer. */
    expenses: number;
    expectedCash: number;
    countedCash: number;
    closing: Closing | null;
    closedAt: string;
    closedBy: string;
  } | null;
}

/** What someone at the till needs to keep selling on their own. */
export interface Till {
  business: {
    name: string;
    tin: string;
    pricesIncludeTax: boolean;
    /** Above this, a cashier needs a manager's PIN to record an expense. */
    expenseLimit: number;
    taxes: { name: string; rateBp: number }[];
  };
  menu: Category[];
  /** Set by the owner. */
  tables: string[];
  shift: Shift | null;
  /** This person's shift that closed earlier today, when none is open. */
  lastShift: Shift | null;
  nextNumber: { date: string; number: number };
  /** The oldest day that still has to be closed: today once it opens, or an earlier one. */
  unclosed: string | null;
  /** Today was closed, so no shift can open until a manager opens it again. */
  dayClosed: boolean;
  /** Closed shifts a manager still has to look at. Empty for cashiers. */
  shiftsToDo: ToDo[];
  /** Who can approve a cancelled order with a PIN. */
  approvers: { id: number; name: string }[];
}

/** Kitchen staff get only the first two. */
export type Start = { user: User; branch: { name: string; phone: string } } & Partial<Till>;

export interface Payment {
  method: Method;
  /** Below zero when it was given back. */
  amount: number;
  /** Cash handed over, before change. */
  given: number | null;
  /** The transaction ID from the mobile money message. */
  reference: string;
  /** Sold before that message came, so the ID still has to be added. */
  needsReference: boolean;
  /** The manager who let it through without an ID, or with one used before. */
  approvedBy: string;
}

/** A payment as the till takes it. */
export interface NewPayment {
  method: Method;
  amount: number;
  given: number | null;
  /** Mobile money only. Empty when the message hasn't come. */
  reference?: string;
  /** The server's proof that a manager let it through. */
  approval?: string;
  approvedBy?: string;
}

export interface Tax {
  name: string;
  amount: number;
}

/** What the kitchen sees: no money at all. */
export interface KitchenOrder {
  id: string;
  number: number;
  channel: Channel;
  service: Service;
  status: Status;
  /** Where a cancelled order was, for as long as the kitchen should see that it stopped. */
  stoppedAt: Stage | "";
  /** Eat in: the table. */
  table: string;
  /** Takeaway: the customer. */
  name: string;
  note: string;
  placedAt: string;
  /** When the customer got it, or empty. */
  collectedAt: string;
  lines: {
    name: string;
    option: string;
    extras: string[];
    quantity: number;
    picture: string;
  }[];
}

export interface Order extends KitchenOrder {
  /** Never sent to the kitchen. */
  phone: string;
  lines: (KitchenOrder["lines"][number] & { total: number; extrasTotal: number })[];
  total: number;
  taxes: Tax[];
  payments: Payment[];
  /** Why a manager should look at this sale. */
  review: string;
  cancellation: { reason: string; refunded: number; approvedBy: string } | null;
  /** Only on this device so far. */
  unsent?: boolean;
}

/** A line on the order being built. */
export interface TicketLine {
  item: MenuItem;
  option: MenuOption | null;
  extras: Extra[];
  quantity: number;
}

/** An order that isn't paid yet, kept for whoever was building it. */
export interface Draft {
  lines: TicketLine[];
  service: Service;
  table: string;
  name: string;
  phone: string;
  note: string;
}

export interface OrderBody {
  id: string;
  shift: string;
  number: number;
  numberShown: boolean;
  service: Service;
  table: string;
  name: string;
  phone: string;
  note: string;
  lines: {
    item: number;
    optionId: number | null;
    name: string;
    option: string;
    extras: Extra[];
    unitPrice: number;
    quantity: number;
  }[];
  total: number;
  placedAt: string;
  payments: NewPayment[];
}
