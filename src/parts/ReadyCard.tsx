import type { Ticket } from "../kitchen";
import { CHANNEL_NAMES, placeOf, SERVICE_NAMES, time } from "../words";
import { Food } from "./Food";
import { Icon } from "./Icon";
import { useAction } from "./useAction";

/** An order waiting to be collected. Who it is for and what is in it matter most here. */
export function ReadyCard(props: {
  ticket: Ticket;
  isOff: boolean;
  onOpen: () => void;
  onMove: () => Promise<void>;
  onClear: () => Promise<void>;
}) {
  const { order, isStopped } = props.ticket;
  const { run, busy, error } = useAction();
  const isAway = order.service === "takeaway";
  const place = placeOf(order) || (isAway ? "No name" : "No table yet");
  return (
    <article
      data-order={order.id}
      className={`ready-card ${isStopped ? "stopped" : ""}`}
      aria-label={`Order ${order.number}`}
    >
      {isStopped && (
        <div className="strip">
          <Icon name="stop" />
          Stop. This order is cancelled.
        </div>
      )}
      {/* The whole card opens it. The button at the bottom does the same for a keyboard. */}
      <div className="ready-inside" onClick={props.onOpen}>
        <header>
          <b className="ready-number">{String(order.number).padStart(2, "0")}</b>
          <div className="ready-who">
            <strong className={placeOf(order) ? "" : "missing"}>
              <Icon name={isAway ? "bag" : "plate"} />
              {place}
            </strong>
            <span className={`ready-tag ${order.service}`}>{SERVICE_NAMES[order.service]}</span>
            {order.channel !== "counter" && <small>{CHANNEL_NAMES[order.channel]}</small>}
          </div>
          <time dateTime={order.placedAt}>{time(order.placedAt)}</time>
        </header>
        <div className="ready-body">
          <div className="ready-words">
            <ul className={order.lines.length > 1 ? "several" : ""}>
              {order.lines.map((line, index) => (
                <li key={index}>
                  <Food picture={line.picture} option={line.option} />
                  <div className="ready-dish">
                    <span className="ready-quantity">{line.quantity}×</span>
                    <div>
                      <b>{line.name}</b>
                      {line.option && <span>with {line.option.toLowerCase()}</span>}
                    </div>
                    {line.extras.length > 0 && (
                      <div className="ready-extras">
                        {line.extras.map((name) => (
                          <span key={name}>+ {name}</span>
                        ))}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {order.note && (
              <p className="ready-note">
                <Icon name="note" />
                <span>{order.note}</span>
              </p>
            )}
          </div>
          <button
            className={isStopped ? "ok" : "gone"}
            disabled={busy || (props.isOff && !isStopped)}
            aria-label={
              isStopped
                ? `OK, order ${order.number} is cancelled`
                : `Order ${order.number}: Collected`
            }
            onClick={(event) => {
              event.stopPropagation();
              void run(isStopped ? props.onClear : props.onMove);
            }}
          >
            {isStopped ? (
              "OK"
            ) : (
              <>
                <span className="taken">
                  <Icon name={isAway ? "bag" : "hand"} />
                  <Icon name="check" />
                </span>
                Collected
              </>
            )}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        <button
          className="ready-see"
          onClick={(event) => {
            event.stopPropagation();
            props.onOpen();
          }}
        >
          <Icon name="eye" />
          See full order
          <Icon name="next" />
        </button>
      </div>
    </article>
  );
}
