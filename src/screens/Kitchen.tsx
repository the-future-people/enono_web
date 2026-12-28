import { useEffect, useRef, useState } from "react";
import { messageOf } from "../api";
import {
  adding,
  countOf,
  historyOf,
  keepSeen,
  readSeen,
  STAGES,
  ticketsFor,
  type Ticket,
} from "../kitchen";
import { Food } from "../parts/Food";
import { Face } from "../parts/Front";
import { Icon, type IconName } from "../parts/Icon";
import { leave, useBump, useGlide } from "../parts/motion";
import { OrderView, STEPS } from "../parts/OrderView";
import { ReadyCard } from "../parts/ReadyCard";
import { useAction } from "../parts/useAction";
import { useAwake } from "../parts/useAwake";
import { ring, useBell, wake } from "../parts/useBell";
import { useNow } from "../parts/useNow";
import { moveOrder, signOut, useStore } from "../store";
import type { KitchenOrder, Stage } from "../types";
import { CHANNEL_NAMES, firstName, lineName, placeOf, SERVICE_NAMES, time } from "../words";

const ICONS: Record<Stage, IconName> = { accepted: "list", preparing: "pot", ready: "check" };
const NEXT = { accepted: "preparing", preparing: "ready", ready: "completed" } as const;
const DONE = { preparing: "is now in Preparing", ready: "is ready", completed: "was collected" };
/** How long "Put it back" stays on the screen. */
const UNDO = 8_000;

/** The top of a screen that shows only the kitchen. */
export function KitchenBar() {
  const { session, start, device } = useStore();
  const { run, busy, error } = useAction();
  const user = session!.user;
  const picture = device?.info.staff.find((person) => person.id === user.id)?.picture;
  const now = useNow();
  return (
    <header className="bar">
      {picture && <Face picture={picture} />}
      <div className="bar-who">
        <strong>{firstName(user.name)}</strong>
        <h1>Kitchen, {start!.branch.name}</h1>
      </div>
      <time>{time(new Date(now).toISOString())}</time>
      <button aria-label="Test the bell" onClick={ring}>
        <Icon name="sound" />
        <span>Test the bell</span>
      </button>
      <button disabled={busy} onClick={() => run(signOut)}>
        Sign out
      </button>
      {error && <p role="alert">{error}</p>}
    </header>
  );
}

interface Toast {
  text: string;
  /** What "Put it back" undoes. */
  undo?: { order: KitchenOrder; from: Stage; to: (typeof NEXT)[Stage] };
}

/** One list at a time, with big buttons for busy hands. No prices here, on purpose. */
export function Kitchen() {
  const { orders, online, expired } = useStore();
  const [stage, setStage] = useState<Stage>("accepted");
  const [inHistory, setInHistory] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [seen, setSeen] = useState(readSeen);
  const [toast, setToast] = useState<Toast | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const tickets = ticketsFor(orders, seen, useNow());
  const at = STAGES.findIndex(({ key }) => key === stage);
  const here = tickets.filter((ticket) => ticket.stage === stage);
  const past = historyOf(orders);
  const open = orders.find((order) => order.id === openId);
  const isOff = !online || expired;
  const grid = useGlide(at);
  const { isMuted } = useBell(tickets.filter((ticket) => ticket.isRinging).length);
  useAwake();

  useEffect(() => keepSeen(seen), [seen]);

  // An order that is put back, here or on another screen, isn't new again.
  useEffect(() => {
    const begun = orders
      .filter(({ status }) => status === "preparing" || status === "ready")
      .map((order) => order.id);
    note(begun, begun);
  }, [orders]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), UNDO);
    return () => clearTimeout(timer);
  }, [toast]);

  function note(heardIds: string[], openedIds: string[]) {
    setSeen((before) => {
      const heard = adding(before.heard, heardIds);
      const opened = adding(before.opened, openedIds);
      const isSame = heard === before.heard && opened === before.opened;
      return isSame ? before : { ...before, heard, opened };
    });
  }

  function show(next: Stage) {
    setStage(next);
    setInHistory(false);
    list.current!.scrollTop = 0;
  }

  /** Whoever opens an order has the waiting ones in front of them, so the bell can stop. */
  function view(order: KitchenOrder) {
    setOpenId(order.id);
    if (order.status !== "accepted") return;
    const waiting = orders.filter(({ status }) => status === "accepted");
    note(waiting.map(({ id }) => id), [order.id]);
  }

  async function moveOn({ order, stage: from }: Ticket, card: Element | null) {
    const to = NEXT[from];
    await moveOrder(order.id, to, {
      leave: () => {
        setOpenId(null);
        return leave(card);
      },
    });
    setToast({ text: `Order ${order.number} ${DONE[to]}`, undo: { order, from, to } });
  }

  async function putBack({ order, from }: NonNullable<Toast["undo"]>) {
    setToast(null);
    try {
      await moveOrder(order.id, from, { back: true });
    } catch (error) {
      setToast({ text: messageOf(error) });
    }
  }

  async function clear({ order }: Ticket, card: Element | null) {
    setOpenId(null);
    await leave(card);
    setSeen((before) => ({ ...before, stopped: adding(before.stopped, [order.id]) }));
  }

  const cardOf = (id: string) => grid.current?.querySelector(`[data-order="${id}"]`) ?? null;
  // Gone once the order moved on, such as when the till marked it as collected.
  const undo = toast?.undo;
  const canUndo = orders.some(({ id, status }) => id === undo?.order.id && status === undo.to);

  return (
    <div className={`kitchen on-${inHistory ? "history" : stage}`}>
      {!online && (
        <div className="kitchen-offline" role="alert">
          <Icon name="offline" />
          <span>No internet. New orders will not show here. Ask the till for them.</span>
        </div>
      )}
      {isMuted && (
        <button className="kitchen-muted" onClick={wake}>
          <Icon name="bell" />
          <span>The bell is off. Tap here to turn it on.</span>
        </button>
      )}
      <nav aria-label="Lists">
        <span
          className="thumb"
          hidden={inHistory}
          style={{ transform: `translateX(calc(${at} * (100% + var(--tab-gap))))` }}
        />
        {STAGES.map(({ key, label }) => (
          <Switch
            key={key}
            stage={key}
            label={label}
            isOn={key === stage && !inHistory}
            tickets={tickets.filter((ticket) => ticket.stage === key)}
            onShow={() => show(key)}
          />
        ))}
        <button className="past" aria-pressed={inHistory} onClick={() => setInHistory(true)}>
          <Icon name="history" />
          <span className="label">History</span>
        </button>
      </nav>
      <div className="kitchen-list" ref={list}>
        {inHistory && <History orders={past} onOpen={view} />}
        {!inHistory && !here.length && (
          <div className="kitchen-empty">
            <span>
              <Icon name={(["bell", "flame", "check"] as const)[at]!} />
            </span>
            <p>{STAGES[at]!.empty}</p>
          </div>
        )}
        <div className="kitchen-cards" ref={grid} hidden={inHistory}>
          {here.map((ticket) => {
            const Shown = ticket.stage === "ready" ? ReadyCard : Card;
            return (
              <Shown
                key={ticket.order.id}
                ticket={ticket}
                isOff={isOff}
                onOpen={() => view(ticket.order)}
                onMove={() => moveOn(ticket, cardOf(ticket.order.id))}
                onClear={() => clear(ticket, cardOf(ticket.order.id))}
              />
            );
          })}
        </div>
        <a className="kitchen-credits" href="/photo-credits.html">
          Photo credits
        </a>
      </div>
      {open && (
        <OrderView
          key={open.id}
          order={open}
          ticket={tickets.find((ticket) => ticket.order.id === open.id)}
          isOff={isOff}
          onMove={async () => {
            const ticket = tickets.find(({ order }) => order.id === open.id);
            if (ticket) await moveOn(ticket, cardOf(open.id));
          }}
          onClear={async () => {
            const ticket = tickets.find(({ order }) => order.id === open.id);
            if (ticket) await clear(ticket, cardOf(open.id));
          }}
          onClose={() => setOpenId(null)}
        />
      )}
      <div className="kitchen-toast" role="status">
        {toast && (canUndo || !undo) && (
          <div key={undo ? undo.order.id + undo.to : toast.text}>
            <span>{toast.text}</span>
            {undo && (
              <button disabled={isOff} onClick={() => putBack(undo)}>
                <Icon name="back" />
                Put it back
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface SwitchProps {
  stage: Stage;
  label: string;
  isOn: boolean;
  tickets: Ticket[];
  onShow: () => void;
}

/** Says what is waiting on a list the cook isn't looking at. */
function Switch({ stage, label, isOn, tickets, onShow }: SwitchProps) {
  const badge = useBump(tickets.length);
  const hasStop = !isOn && tickets.some((ticket) => ticket.isStopped);
  const hasNew = !isOn && !hasStop && tickets.some((ticket) => ticket.isNew);
  const isLate = tickets.some((ticket) => ticket.pace === "late");
  return (
    <button
      className={[hasStop && "stop", hasNew && "new", isLate && "late"].filter(Boolean).join(" ")}
      aria-pressed={isOn}
      onClick={onShow}
    >
      <Icon name={hasStop ? "stop" : hasNew ? "bell" : ICONS[stage]} />
      <span className="label">{label}</span>
      <span className="count" ref={badge}>
        {tickets.length}
      </span>
    </button>
  );
}

/** What the customers already have, for when someone asks. */
function History(props: { orders: KitchenOrder[]; onOpen: (order: KitchenOrder) => void }) {
  const { orders, onOpen } = props;
  return (
    <section className="history">
      <h2>Collected today</h2>
      {!orders.length && <p>Nothing yet. Tap Collected on a ready order and it comes here.</p>}
      {orders.map((order) => (
        <button key={order.id} onClick={() => onOpen(order)}>
          <b>{order.number}</b>
          <span className="history-who">
            <Icon name={order.service === "eat_in" ? "plate" : "bag"} />
            {placeOf(order) || SERVICE_NAMES[order.service]}
          </span>
          <span className="history-what">{order.lines.map(lineName).join("; ")}</span>
          <span className="history-when">Collected {time(order.collectedAt)}</span>
          <Icon name="eye" />
        </button>
      ))}
    </section>
  );
}

interface CardProps {
  ticket: Ticket;
  isOff: boolean;
  onOpen: () => void;
  onMove: () => Promise<void>;
  onClear: () => Promise<void>;
}

/** The order at a glance. A new one can only be started from its full view. */
function Card({ ticket, isOff, onOpen, onMove, onClear }: CardProps) {
  const { order, stage, isNew, isStopped, minutes, pace } = ticket;
  const { run, busy, error } = useAction();
  const channel = order.channel !== "counter" && CHANNEL_NAMES[order.channel];
  const step = STEPS[stage];
  const count = countOf(order);
  return (
    <article
      data-order={order.id}
      className={isStopped ? "stopped" : isNew ? "new" : ""}
      aria-label={`Order ${order.number}`}
    >
      {isNew && (
        <div className="strip">
          <Icon name="bell" />
          New order
        </div>
      )}
      {isStopped && (
        <div className="strip">
          <Icon name="stop" />
          Stop. This order is cancelled.
        </div>
      )}
      <div className="card-body">
        {/* The whole card opens it. The button below does the same for a keyboard. */}
        <div className="card-words" onClick={onOpen}>
          <div className="card-top">
            <b>{order.number}</b>
            <span className={`place ${order.service}`}>
              <Icon name={order.service === "eat_in" ? "plate" : "bag"} />
              {placeOf(order) || SERVICE_NAMES[order.service]}
            </span>
            <span className="who">
              {[placeOf(order) && SERVICE_NAMES[order.service], channel].filter(Boolean).join(", ")}
            </span>
            {!isStopped && stage !== "ready" && (
              <span className={`pace ${pace}`}>
                <Icon name="clock" />
                {minutes} min
              </span>
            )}
          </div>
          <ul>
            {order.lines.map((line, index) => (
              <li key={index}>
                <span className="quantity">
                  {line.quantity}
                  <small>×</small>
                </span>
                <Food picture={line.picture} option={line.option} />
                <div className="dish">
                  {line.name}
                  {line.option && <span className="with">with {line.option.toLowerCase()}</span>}
                  {line.extras.length > 0 && (
                    <span className="add-ons">
                      {line.extras.map((name) => (
                        <span key={name}>+ {name}</span>
                      ))}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {order.note && (
            <p className="card-note">
              <Icon name="note" />
              <span>{order.note}</span>
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          {(isStopped || stage !== "accepted") && (
            <button
              className="see"
              onClick={(event) => {
                event.stopPropagation();
                onOpen();
              }}
            >
              <Icon name="eye" />
              See full order
            </button>
          )}
        </div>
        {isStopped ? (
          <button
            className="ok"
            disabled={busy}
            aria-label={`OK, order ${order.number} is cancelled`}
            onClick={() => run(onClear)}
          >
            OK
          </button>
        ) : stage === "accepted" ? (
          <button className="open" aria-label={`Open order ${order.number}`} onClick={onOpen}>
            <Icon name="eye" />
            Open
            <small>
              {count} {count === 1 ? "item" : "items"}
            </small>
          </button>
        ) : (
          <button
            className={step.className}
            disabled={busy || isOff}
            aria-label={`Order ${order.number}: ${step.text}`}
            onClick={() => run(onMove)}
          >
            <Icon name={step.icon} />
            {step.text}
          </button>
        )}
      </div>
    </article>
  );
}
