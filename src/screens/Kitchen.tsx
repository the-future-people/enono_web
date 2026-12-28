import { useEffect, useRef, useState } from "react";
import { messageOf } from "../api";
import { adding, keepSeen, readSeen, STAGES, ticketsFor, type Ticket } from "../kitchen";
import { Food } from "../parts/Food";
import { Face } from "../parts/Front";
import { Icon, type IconName } from "../parts/Icon";
import { leave, useBump, useGlide } from "../parts/motion";
import { useAction } from "../parts/useAction";
import { useAwake } from "../parts/useAwake";
import { ring, useBell, wake } from "../parts/useBell";
import { useNow } from "../parts/useNow";
import { moveOrder, signOut, useStore } from "../store";
import type { KitchenOrder, Stage } from "../types";
import { CHANNEL_NAMES, firstName, SERVICE_NAMES, time } from "../words";

const ICONS: Record<Stage, IconName> = { accepted: "list", preparing: "pot", ready: "check" };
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
  undo?: { order: KitchenOrder; from: Stage; to: Stage };
}

/** One list at a time, with big buttons for busy hands. No prices here, on purpose. */
export function Kitchen() {
  const { orders, online, expired } = useStore();
  const [stage, setStage] = useState<Stage>("accepted");
  const [seen, setSeen] = useState(readSeen);
  const [toast, setToast] = useState<Toast | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const tickets = ticketsFor(orders, seen, useNow());
  const at = STAGES.findIndex(({ key }) => key === stage);
  const here = tickets.filter((ticket) => ticket.stage === stage);
  const isOff = !online || expired;
  const grid = useGlide(at);
  const { isMuted } = useBell(tickets.filter((ticket) => ticket.isNew).length);
  useAwake();

  useEffect(() => keepSeen(seen), [seen]);

  // An order that is put back, here or on another screen, isn't new again.
  useEffect(() => {
    const begun = orders.filter(({ status }) => status === "preparing" || status === "ready");
    hear(begun);
  }, [orders]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), UNDO);
    return () => clearTimeout(timer);
  }, [toast]);

  function hear(heard: KitchenOrder[]) {
    setSeen((before) => {
      const ids = adding(before.heard, heard.map((order) => order.id));
      return ids === before.heard ? before : { ...before, heard: ids };
    });
  }

  function show(next: Stage) {
    setStage(next);
    list.current!.scrollTop = 0;
  }

  async function moveOn({ order }: Ticket, card: Element | null) {
    const [from, to]: [Stage, Stage] =
      stage === "accepted" ? ["accepted", "preparing"] : ["preparing", "ready"];
    // Whoever taps Start has the waiting orders in front of them, so the bell can stop.
    if (from === "accepted") hear(orders.filter(({ status }) => status === "accepted"));
    await moveOrder(order.id, to, { leave: () => leave(card) });
    const text = `Order ${order.number} is ${to === "ready" ? "ready" : "cooking"}`;
    setToast({ text, undo: { order, from, to } });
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
    await leave(card);
    setSeen((before) => ({ ...before, stopped: adding(before.stopped, [order.id]) }));
  }

  // Gone once the order moved on, such as when the till handed it over.
  const undo = toast?.undo;
  const canUndo = orders.some(({ id, status }) => id === undo?.order.id && status === undo.to);

  return (
    <div className={`kitchen on-${stage}`}>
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
        <span className="thumb" style={{ transform: `translateX(calc(${at} * (100% + var(--tab-gap))))` }} />
        {STAGES.map(({ key, label }) => (
          <Switch
            key={key}
            stage={key}
            label={label}
            isOn={key === stage}
            tickets={tickets.filter((ticket) => ticket.stage === key)}
            onShow={() => show(key)}
          />
        ))}
      </nav>
      <div className="kitchen-list" ref={list}>
        {!here.length && (
          <div className="kitchen-empty">
            <span>
              <Icon name={(["bell", "flame", "check"] as const)[at]!} />
            </span>
            <p>{STAGES[at]!.empty}</p>
          </div>
        )}
        <div className="kitchen-cards" ref={grid}>
          {here.map((ticket) => (
            <Card
              key={ticket.order.id}
              ticket={ticket}
              isOff={isOff}
              onMove={(card) => moveOn(ticket, card)}
              onClear={(card) => clear(ticket, card)}
            />
          ))}
        </div>
        <a className="kitchen-credits" href="/photo-credits.html">
          Photo credits
        </a>
      </div>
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
      <span className="label">{hasStop ? "Stop" : hasNew ? "New order" : label}</span>
      <span className="count" ref={badge}>
        {tickets.length}
      </span>
    </button>
  );
}

interface CardProps {
  ticket: Ticket;
  isOff: boolean;
  onMove: (card: Element | null) => Promise<void>;
  onClear: (card: Element | null) => Promise<void>;
}

function Card({ ticket, isOff, onMove, onClear }: CardProps) {
  const { order, stage, isNew, isStopped, minutes, pace } = ticket;
  const { run, busy, error } = useAction();
  const card = useRef<HTMLElement>(null);
  const channel = order.channel !== "counter" && CHANNEL_NAMES[order.channel];
  return (
    <article
      ref={card}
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
        <div className="card-words">
          <div className="card-top">
            <b>{order.number}</b>
            <div>
              <span className="service">
                <Icon name={order.service === "eat_in" ? "plate" : "bag"} />
                {order.table ? `Table ${order.table}` : SERVICE_NAMES[order.service]}
              </span>
              <span className="who">
                {[order.table && SERVICE_NAMES[order.service], order.name, channel]
                  .filter(Boolean)
                  .join(", ")}
              </span>
            </div>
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
                <span className="dish">
                  {line.name}
                  {line.option && <small>{line.option}</small>}
                  {line.extras.length > 0 && (
                    <span className="add-ons">
                      {line.extras.map((name) => (
                        <span key={name}>+ {name}</span>
                      ))}
                    </span>
                  )}
                </span>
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
        </div>
        {isStopped ? (
          <button
            className="ok"
            disabled={busy}
            aria-label={`OK, order ${order.number} is cancelled`}
            onClick={() => run(() => onClear(card.current))}
          >
            OK
          </button>
        ) : (
          stage !== "ready" && (
            <button
              className={stage === "accepted" ? "start" : "done"}
              disabled={busy || isOff}
              aria-label={
                stage === "accepted"
                  ? `Start order ${order.number}`
                  : `Order ${order.number} is ready`
              }
              onClick={() => run(() => onMove(card.current))}
            >
              <Icon name={stage === "accepted" ? "flame" : "check"} />
              {stage === "accepted" ? "Start" : "Ready"}
            </button>
          )
        )}
      </div>
    </article>
  );
}
