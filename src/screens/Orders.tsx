import { Fragment, useRef, useState } from "react";
import { cedis, paidSoFar } from "../money";
import { isReference, ReferenceInput } from "../parts/Momo";
import { Toggle } from "../parts/Toggle";
import { useAction } from "../parts/useAction";
import { addReference, allOrders, cancelOrder, moveOrder, useStore, useTill } from "../store";
import type { Channel, Order } from "../types";
import {
  CHANNEL_NAMES,
  CHANNELS,
  GROUPS,
  lineName,
  listOf,
  METHOD_NAMES,
  phoneText,
  placeOf,
  SERVICE_NAMES,
  STATUS_TEXT,
  time,
} from "../words";

const REASONS = ["Customer changed their mind", "Item finished", "Wrong order"];

export function Orders() {
  const orders = allOrders(useStore());
  const [channel, setChannel] = useState<Channel | "all">("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const detail = useRef<HTMLElement>(null);
  const shown = orders.filter((order) => channel === "all" || order.channel === channel);
  const selected = shown.find((order) => order.id === openId);

  return (
    <div className="split">
      <section>
        <Toggle
          label="Where orders came from"
          value={channel}
          options={[["all", "All"], ...CHANNELS]}
          onChange={setChannel}
        />
        {shown.length === 0 && <p>No orders from this channel yet.</p>}
        {GROUPS.map(({ label, statuses }) => {
          const rows = shown.filter((order) => statuses.includes(order.status));
          return (
            rows.length > 0 && (
              <div key={label}>
                <h3>{label}</h3>
                {rows.map((order) => (
                  <button
                    key={order.id}
                    className="order-row"
                    aria-pressed={order.id === openId}
                    onClick={() => {
                      setOpenId(order.id);
                      // On a phone the detail sits below the list.
                      const block = innerWidth <= 712 ? "start" : "nearest";
                      detail.current!.scrollIntoView({ block, behavior: "smooth" });
                    }}
                  >
                    <b className="order-number">{order.number}</b>
                    <span className="order-what">
                      <b>{placeOf(order) || "No name"}</b>
                      <small>{order.lines.map(lineName).join("; ")}</small>
                    </span>
                    <span className="order-channel">{CHANNEL_NAMES[order.channel]}</span>
                    <span className="order-service">{SERVICE_NAMES[order.service]}</span>
                    <span className="order-money">
                      <b>{cedis(order.total)}</b>
                      <PaidState order={order} />
                    </span>
                  </button>
                ))}
              </div>
            )
          );
        })}
      </section>
      <aside ref={detail}>
        {selected ? (
          <Detail key={selected.id} order={selected} />
        ) : (
          <p className="soft">Choose an order to see it here.</p>
        )}
      </aside>
    </div>
  );
}

const lacksReference = (order: Order) => order.payments.some((paid) => paid.needsReference);

function PaidState({ order }: { order: Order }) {
  if (order.unsent) return <small className="bad">Not sent yet</small>;
  if (order.review) return <small className="bad">Check this</small>;
  if (!order.cancellation && lacksReference(order)) return <small className="bad">No MoMo ID</small>;
  if (order.cancellation?.refunded) return <small>Refunded</small>;
  if (order.status === "cancelled") return null;
  return paidSoFar(order) >= order.total ? (
    <small className="good">Paid</small>
  ) : (
    <small className="bad">To pay</small>
  );
}

function Detail({ order }: { order: Order }) {
  const { run, busy, error } = useAction();
  const { cancellation } = order;
  const [status, text] = STATUS_TEXT[order.status];
  const paidBy = order.payments
    .filter((payment) => payment.amount > 0)
    .map((payment) => `${METHOD_NAMES[payment.method]} ${cedis(payment.amount)}`)
    .join(", ");
  const canCancel = !order.unsent && order.status !== "completed" && !cancellation;
  const linesTotal = order.lines.reduce((sum, line) => sum + line.total, 0);

  return (
    <div className="panel">
      <h2>Order {order.number}</h2>
      <div>
        {placeOf(order) && <b>{placeOf(order)}</b>}
        {order.phone && (
          <div>
            <a href={`tel:${order.phone}`}>{phoneText(order.phone)}</a>
          </div>
        )}
        <div>
          {CHANNEL_NAMES[order.channel]}, {SERVICE_NAMES[order.service].toLowerCase()},{" "}
          {time(order.placedAt)}
        </div>
        {order.note && <div>{order.note}</div>}
      </div>
      <div className="rows">
        {order.lines.map((line, index) => (
          <div key={index}>
            <span>
              {lineName(line)}
              {line.extras.length > 0 && <small>with {listOf(line.extras).toLowerCase()}</small>}
            </span>
            <span>{cedis(line.total)}</span>
          </div>
        ))}
        {order.total > linesTotal && (
          <div>
            <span>Taxes and levies</span>
            <span>{cedis(order.total - linesTotal)}</span>
          </div>
        )}
        <div className="rows-total">
          <span>Total</span>
          <span>{cedis(order.total)}</span>
        </div>
        {paidBy && <b className={cancellation ? "" : "good"}>Paid: {paidBy}</b>}
        {order.payments.map((paid, index) => (
          <Fragment key={index}>
            {paid.reference && <small>Transaction ID {paid.reference}</small>}
            {paid.approvedBy && <small>Approved by {paid.approvedBy}</small>}
            {paid.needsReference && !paid.approvedBy && <small>No manager has approved it</small>}
          </Fragment>
        ))}
        {!!cancellation?.refunded && <b className="bad">Refunded: {cedis(cancellation.refunded)}</b>}
      </div>
      {!cancellation && !order.unsent && lacksReference(order) && <AddReference order={order} />}
      {order.review && <p className="check">{order.review}</p>}
      <div>
        <b>{order.unsent ? "Not sent yet" : status}</b>
        <div className="soft">
          {order.unsent
            ? "The kitchen gets it when the connection is back."
            : cancellation
              ? `${cancellation.reason}. Approved by ${cancellation.approvedBy}.`
              : text}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {order.status === "ready" && (
        <button
          className="main"
          disabled={busy}
          onClick={() => run(() => moveOrder(order.id, "completed"))}
        >
          Handed over
        </button>
      )}
      {canCancel && <Cancel order={order} />}
    </div>
  );
}

/** For a message that came after the food was sold. */
function AddReference({ order }: { order: Order }) {
  const [reference, setReference] = useState("");
  const { run, busy, error } = useAction();
  return (
    <form
      className="cancel"
      onSubmit={(event) => {
        event.preventDefault();
        void run(() => addReference(order.id, reference));
      }}
    >
      <b>This sale has no MoMo transaction ID yet</b>
      <ReferenceInput value={reference} onChange={setReference} />
      {error && <p role="alert">{error}</p>}
      <button className="dark" disabled={busy || !isReference(reference)}>
        Save the ID
      </button>
    </form>
  );
}

function Cancel({ order }: { order: Order }) {
  const { approvers, user } = useTill();
  const isManager = user.role === "manager" || user.role === "owner";
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [approverId, setApproverId] = useState(String(approvers[0]?.id ?? ""));
  const [pin, setPin] = useState("");
  const { run, busy, error } = useAction();
  const approver = approvers.find((person) => String(person.id) === approverId);

  if (!open) {
    return (
      <button className="danger" onClick={() => setOpen(true)}>
        Cancel this order
      </button>
    );
  }
  return (
    <form
      className="cancel"
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          try {
            await cancelOrder(order.id, {
              reason: reason!,
              approver: isManager ? null : approver!.id,
              pin: isManager ? "" : pin,
            });
          } finally {
            setPin("");
          }
        });
      }}
    >
      <b>Why is it cancelled?</b>
      <Toggle
        label="Reason"
        value={reason}
        options={REASONS.map((text): [string, string] => [text, text])}
        onChange={setReason}
      />
      <div className="soft">
        {isManager
          ? "The money goes back the way it was paid. The sale stays on record."
          : "A manager approves with their own PIN. The sale stays on record."}
      </div>
      {!isManager && approvers.length === 0 && (
        <p>No manager has a PIN yet. The owner sets one in owner settings, under Users.</p>
      )}
      {!isManager && approvers.length > 1 && (
        <Toggle
          label="Who approves?"
          value={approverId}
          options={approvers.map((person): [string, string] => [String(person.id), person.name])}
          onChange={(id) => {
            setApproverId(id);
            setPin("");
          }}
        />
      )}
      {!isManager && approver && (
        <label>
          {approver.name}’s PIN
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))}
          />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      {(isManager || approver) && (
        <button className="dark" disabled={busy || !reason || (!isManager && pin.length < 6)}>
          {isManager ? "Cancel the order" : `Approve as ${approver!.name}`}
        </button>
      )}
      <button type="button" disabled={busy} onClick={() => setOpen(false)}>
        Keep the order
      </button>
    </form>
  );
}
