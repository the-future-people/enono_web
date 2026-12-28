import { useAction } from "../parts/useAction";
import { moveOrder, useStore } from "../store";
import type { KitchenOrder, Status } from "../types";
import { CHANNEL_NAMES, lineName, SERVICE_NAMES, time } from "../words";

const COLUMNS: { label: string; status: Status; next?: [Status, string] }[] = [
  { label: "To start", status: "accepted", next: ["preparing", "Start cooking"] },
  { label: "Cooking", status: "preparing", next: ["ready", "Mark ready"] },
  { label: "Ready", status: "ready" },
];

/** No prices here, on purpose. */
export function Kitchen() {
  const orders = useStore().orders;
  const unaccepted = orders.filter((order) => order.status === "new").length;
  return (
    <div className="kitchen">
      <div className="kitchen-head">
        <h1>Kitchen</h1>
        <span>
          {unaccepted ? `${unaccepted} waiting for the till to accept` : "All orders accepted"}
        </span>
      </div>
      <div className="columns">
        {COLUMNS.map(({ label, status, next }) => {
          const rows = orders
            .filter((order) => order.status === status)
            .sort((a, b) => a.placedAt.localeCompare(b.placedAt));
          return (
            <section key={status} aria-label={label}>
              <h2>
                <span>{label}</span>
                <span>{rows.length}</span>
              </h2>
              {rows.length === 0 && <p>Nothing here.</p>}
              {rows.map((order) => (
                <Docket key={order.id} order={order} next={next} />
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Docket({ order, next }: { order: KitchenOrder; next?: [Status, string] }) {
  const { run, busy, error } = useAction();
  return (
    <article className={order.status}>
      <div className="docket-top">
        <b>{order.number}</b>
        <span>
          {SERVICE_NAMES[order.service]}, {time(order.placedAt)}
        </span>
      </div>
      <div>{[order.name, CHANNEL_NAMES[order.channel]].filter(Boolean).join(", ")}</div>
      <ul>
        {order.lines.map((line, index) => (
          <li key={index}>{lineName(line)}</li>
        ))}
      </ul>
      {order.note && <div className="docket-note">{order.note}</div>}
      {error && <p role="alert">{error}</p>}
      {next && (
        <button
          className="dark"
          disabled={busy}
          onClick={() => run(() => moveOrder(order.id, next[0]))}
        >
          {next[1]}
        </button>
      )}
    </article>
  );
}
