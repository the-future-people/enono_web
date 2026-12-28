import type { Channel, KitchenOrder, Method, Role, Service, Status } from "./types";
import type { PayBy } from "./money";

export const PAY_BY: [PayBy, string][] = [
  ["cash", "Cash"],
  ["momo", "Mobile money"],
  ["card", "Card"],
  ["mix", "Cash + MoMo"],
];
export const SERVICES: [Service, string][] = [
  ["eat_in", "Eat in"],
  ["takeaway", "Takeaway"],
];
export const CHANNELS: [Channel, string][] = [
  ["counter", "Counter"],
  ["website", "Website"],
  ["whatsapp", "WhatsApp"],
];

export const METHOD_NAMES: Record<Method, string> = {
  cash: "Cash",
  momo: "Mobile money",
  card: "Card",
};
export const SERVICE_NAMES = Object.fromEntries(SERVICES) as Record<Service, string>;
export const CHANNEL_NAMES = Object.fromEntries(CHANNELS) as Record<Channel, string>;
export const ROLE_TITLES: Record<Role, string> = {
  owner: "Owner",
  manager: "Manager",
  cashier: "Cashier",
  kitchen: "Kitchen",
};

export const firstName = (name: string) => name.split(" ")[0]!;

/** The order list's groups, top to bottom. */
export const GROUPS: { label: string; statuses: Status[] }[] = [
  { label: "New, waiting for you", statuses: ["new"] },
  { label: "In the kitchen", statuses: ["accepted", "preparing"] },
  { label: "Ready", statuses: ["ready"] },
  { label: "Collected", statuses: ["completed"] },
  { label: "Cancelled", statuses: ["cancelled"] },
];

export const STATUS_TEXT: Record<Status, [string, string]> = {
  new: ["New", "Waiting for you to accept it."],
  accepted: ["Accepted", "Waiting for the kitchen to start."],
  preparing: ["Preparing", "The kitchen is preparing it."],
  ready: ["Ready", "Waiting for the customer or waiter."],
  completed: ["Collected", "The customer has it."],
  cancelled: ["Cancelled", ""],
};

export const lineName = (line: KitchenOrder["lines"][number]) =>
  `${line.quantity}\u00a0×\u00a0${line.name}${line.option && `, ${line.option.toLowerCase()}`}`;

/** "5:04 PM" */
export const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

export const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** Who or where the food goes to: "Table 4" or "Kofi". */
export const placeOf = (order: KitchenOrder) => (order.table ? `Table ${order.table}` : order.name);

/** "0241234567" as people say it. */
export const phoneText = (phone: string) => phone.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3");

/** "VAT, NHIL and GETFund" */
export const listOf = (names: string[]) => new Intl.ListFormat("en-GB").format(names);
