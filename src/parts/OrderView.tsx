import { useEffect, useRef, useState } from "react";
import { countOf, type Ticket } from "../kitchen";
import type { KitchenOrder } from "../types";
import { CHANNEL_NAMES, time } from "../words";
import { Food, Piece } from "./Food";
import { Icon, type IconName } from "./Icon";
import { useAction } from "./useAction";

export const STEPS = {
  accepted: { icon: "flame", text: "Start", className: "start" },
  preparing: { icon: "check", text: "Ready", className: "done" },
  ready: { icon: "hand", text: "Collected", className: "gone" },
} satisfies Record<Ticket["stage"], { icon: IconName; text: string; className: string }>;

/** One order with nothing left out or shortened, in words a new cook can follow. */
export function OrderView(props: {
  order: KitchenOrder;
  /** Missing once the customer has it. */
  ticket?: Ticket;
  isOff: boolean;
  onMove: () => Promise<void>;
  onClear: () => Promise<void>;
  onClose: () => void;
}) {
  const { order, ticket, isOff } = props;
  const { run, busy, error } = useAction();
  const ref = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [below, setBelow] = useState(0);
  const look = !ticket ? "is-past" : ticket.isStopped ? "stopped" : `on-${ticket.stage}`;
  const step = ticket && !ticket.isStopped && STEPS[ticket.stage];
  const isAway = order.service === "takeaway";
  const count = countOf(order);

  /** How many dishes are still out of sight, so nobody starts without knowing of them. */
  function measure() {
    // A last scroll event can arrive after the view has closed.
    if (!body.current) return;
    const { bottom } = body.current.getBoundingClientRect();
    const parts = [...body.current.querySelectorAll("li, .view-note")];
    setBelow(parts.filter((part) => part.getBoundingClientRect().bottom > bottom + 24).length);
  }

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(body.current!);
    return () => {
      watcher.disconnect();
      dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={`view ${look}`}
      aria-labelledby="view-title"
      onCancel={(event) => {
        event.preventDefault();
        props.onClose();
      }}
      onClick={(event) => event.target === ref.current && props.onClose()}
    >
      <div className="view-inside">
        <header>
          <h2 id="view-title">
            <small>Order</small>
            {order.number}
          </h2>
          <span className="view-icon">
            <Icon name={isAway ? "bag" : "plate"} />
          </span>
          <div className="view-place">
            <strong>
              {isAway ? "Takeaway" : "Eat in"}
              {isAway
                ? order.name && `, for ${order.name}`
                : order.table && `, Table ${order.table}`}
            </strong>
            <span>
              {ticket && (isAway ? "Pack it to go. " : "Serve it at the table. ")}
              Ordered at {time(order.placedAt)}
              {order.channel !== "counter" && ` on ${CHANNEL_NAMES[order.channel]}`}.
            </span>
          </div>
          {ticket && !ticket.isStopped && ticket.stage !== "ready" && (
            <span className={`pace ${ticket.pace}`}>
              <Icon name="clock" />
              {ticket.minutes} min waiting
            </span>
          )}
          <button className="view-close" onClick={props.onClose}>
            <Icon name="close" />
            Close
          </button>
        </header>
        {ticket?.isStopped && (
          <div className="view-stop">
            <Icon name="stop" />
            Stop. This order is cancelled. Do not make it.
          </div>
        )}
        <div className="view-body" ref={body} onScroll={measure}>
          <p className="view-count">
            {count} {count === 1 ? "item" : "items"} in this order:
          </p>
          <ul>
            {order.lines.map((line, index) => (
              <li key={index}>
                <span className="view-quantity">
                  {line.quantity}
                  <small>×</small>
                </span>
                <Food picture={line.picture} option="" />
                <div className="view-dish">
                  <h3>{line.name}</h3>
                  {line.option && (
                    <p>
                      <span className="view-label">With</span>
                      <span className="view-option">
                        <Piece name={line.option} />
                        {line.option}
                      </span>
                    </p>
                  )}
                  {line.extras.length > 0 && (
                    <p>
                      <span className="view-label">
                        {line.quantity > 1 ? "Add to each" : "Add"}
                      </span>
                      <span className="view-extras">
                        {line.extras.map((name) => (
                          <b key={name}>+ {name}</b>
                        ))}
                      </span>
                    </p>
                  )}
                  {!line.option && !line.extras.length && <p className="soft">Nothing to add.</p>}
                </div>
              </li>
            ))}
          </ul>
          {order.note ? (
            <div className="view-note">
              <Icon name="note" />
              <div>
                <span>The customer asks</span>
                <strong>{order.note}</strong>
              </div>
            </div>
          ) : (
            <p className="view-no-note">The customer left no note.</p>
          )}
        </div>
        <footer>
          {below > 0 && (
            <button
              className="view-more"
              onClick={() => {
                const top = body.current!.clientHeight * 0.7;
                body.current!.scrollBy({ top, behavior: "smooth" });
              }}
            >
              <Icon name="down" />
              {below} more below
            </button>
          )}
          {error && <p role="alert">{error}</p>}
          {step && (
            <button
              className={`view-step ${step.className}`}
              disabled={busy || isOff}
              onClick={() => run(props.onMove)}
            >
              <Icon name={step.icon} />
              {step.text}
            </button>
          )}
          {ticket?.isStopped && (
            <button className="view-step ok" disabled={busy} onClick={() => run(props.onClear)}>
              OK, I have stopped
            </button>
          )}
          {!ticket && (
            <p className="view-past">
              <Icon name="check" />
              Collected at {time(order.collectedAt)}
            </p>
          )}
        </footer>
      </div>
    </dialog>
  );
}
