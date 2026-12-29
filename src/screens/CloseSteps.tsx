import { useEffect, useRef, useState } from "react";
import { Refused } from "../api";
import { afterCheck, newClosing, sumOf, type Before, type ClosingDraft } from "../cash";
import { cedis } from "../money";
import { CashCount } from "../parts/CashCount";
import { Icon } from "../parts/Icon";
import { isReference, ReferenceInput } from "../parts/Momo";
import { useAction } from "../parts/useAction";
import {
  addReference,
  beforeClosing,
  checkCount,
  closeShift,
  forgetClosing,
  keepClosing,
  savedClosing,
  useStore,
  useTill,
} from "../store";
import { listOf } from "../words";
import { dateOf } from "../day";
import { AddExpense, Pop, type Send } from "./Day";

const STEPS = ["Check", "Notes", "Coins", "Put away"];
const PLACE: Record<ClosingDraft["step"], number> = {
  before: 0,
  notes: 1,
  coins: 2,
  again: 2,
  why: 2,
  away: 3,
};
const ELSE = "Something else";
const PAID = "Paid for something and forgot to write it";
const SHORT = ["Gave too much change", PAID, "I don’t know", ELSE];
const OVER = ["Gave too little change", "Forgot to enter a sale", "I don’t know", ELSE];

/** One small question on each screen. No manager is needed. */
export function CloseSteps(props: {
  shift: { id: string; openedAt: string; openingFloat: number };
  /** Set when a manager counts the drawer of someone who left. */
  name?: string;
  send?: Send;
  onDone: () => void;
}) {
  const { shift, name } = props;
  const [saved, setDraft] = useState<ClosingDraft | null>(null);
  useEffect(
    () => void savedClosing(shift.id).then((found) => setDraft(found ?? newClosing())),
    [shift.id],
  );
  const { user } = useTill();
  const { run, busy, error } = useAction();
  const { online } = useStore();
  const top = useRef<HTMLDivElement>(null);
  // A ref, because numbers can still be typed while the server checks the count.
  const now = useRef(saved);
  now.current = saved;
  const change = (more: Partial<ClosingDraft>) => {
    const next = { ...now.current!, ...more };
    now.current = next;
    setDraft(next);
    void keepClosing(shift.id, next);
  };
  useEffect(() => {
    top.current?.scrollIntoView({ block: "start" });
  }, [saved?.step]);
  if (!saved) return null;
  const draft = saved;
  const { step, cash, difference } = draft;
  const total = sumOf(cash);
  const left = Math.min(total, shift.openingFloat);
  const place = PLACE[step];
  // A manager who closes has the cash in hand.
  const hasIt = user.role !== "cashier";
  const close = () =>
    run(async () => {
      const write = () => closeShift(shift.id, draft.why);
      try {
        await (props.send ? props.send(write) : write());
      } catch (caught) {
        // Something was sold or paid after the count.
        if (caught instanceof Refused && caught.status === 409) {
          return change({ step: "notes", changed: caught.message });
        }
        throw caught;
      }
      props.onDone();
    });
  const back: Partial<Record<ClosingDraft["step"], ClosingDraft["step"]>> = {
    notes: "before",
    coins: "notes",
    again: "coins",
  };

  return (
    <div className="closing" ref={top}>
      <div className="panel-head">
        <h2>{name ? `Close ${name}’s shift` : "Close my shift"}</h2>
        {back[step] ? (
          <button onClick={() => change({ step: back[step]! })}>Back</button>
        ) : (
          step === "before" && (
            <button
              onClick={() => {
                void forgetClosing(shift.id);
                props.onDone();
              }}
            >
              Not now
            </button>
          )
        )}
      </div>
      <ol className="steps" aria-label={`Step ${place + 1} of 4`}>
        {STEPS.map((text, index) => (
          <li
            key={text}
            className={index < place ? "past" : ""}
            aria-current={index === place ? "step" : undefined}
          >
            {text}
          </li>
        ))}
      </ol>

      {step === "before" && (
        <CheckFirst
          shift={shift}
          name={name}
          seller={name ?? user.name}
          onNext={() => change({ step: "notes" })}
        />
      )}

      {(step === "notes" || step === "coins") && (
        <div className="card">
          {draft.changed && <p className="check">{draft.changed}</p>}
          <div>
            <h3 className="ask">
              {step === "notes" ? "How many of each note?" : "How many of each coin?"}
            </h3>
            <p className="soft">
              {step === "notes"
                ? `Count everything in the drawer, with the ${cedis(shift.openingFloat)} it started with.`
                : "No coins? Just check the count."}
            </p>
          </div>
          <CashCount
            key={step}
            kind={step === "notes" ? "note" : "coin"}
            cash={cash}
            onChange={(next) => change({ cash: next })}
          />
          <div className="count-foot">
            <span>
              {step === "notes" ? "Notes" : "Notes and coins"}
              <b>{cedis(step === "notes" ? sumOf(cash, "note") : total)}</b>
            </span>
            {step === "notes" ? (
              <button className="main" onClick={() => change({ step: "coins" })}>
                Go to coins
              </button>
            ) : (
              <button
                className="main"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    change(afterCheck(await checkCount(shift.id, draft.countId, cash)));
                  })
                }
              >
                Check my count
              </button>
            )}
          </div>
          {step === "coins" && online && error && <p role="alert">{error}</p>}
          {step === "coins" && !online && (
            <p className="check">
              There is no internet, so the count can’t be checked yet. It is kept here. Try again
              when the internet is back.
            </p>
          )}
        </div>
      )}

      {step === "again" && (
        <div className="card">
          <h3 className="ask">The cash does not match the sales</h3>
          <p>
            Please count once more. Often a note was missed, or a number went on the wrong line.
          </p>
          <p>Your first numbers are still there, so change only what is wrong.</p>
          <button className="main" onClick={() => change({ step: "notes" })}>
            Count again
          </button>
        </div>
      )}

      {step === "why" && <Why draft={draft} total={total} name={name} onChange={change} />}

      {step === "away" && (
        <div className="card">
          {difference === 0 && (
            <p className="matches">
              <Icon name="check" /> The cash matches
            </p>
          )}
          <h3 className="ask">Put the money away</h3>
          <div className="away">
            <div>
              <span>Leave in the drawer</span>
              <b className="big-sum">{cedis(left)}</b>
              <small>For the next shift. Small notes and coins are best, for change.</small>
            </div>
            <div className="to-manager">
              <span>{hasIt ? "Take with you" : "For the manager"}</span>
              <b className="big-sum">{cedis(total - left)}</b>
              <small>
                {total === left
                  ? "Nothing to hand over today."
                  : hasIt
                    ? "It is marked as received by you."
                    : "Not here? Keep it where you were told to. They confirm later that they have it."}
              </small>
            </div>
          </div>
          {error && <p role="alert">{error}</p>}
          <button className="main" disabled={busy} onClick={close}>
            Done, close {name ? `${name}’s` : "my"} shift
          </button>
        </div>
      )}
    </div>
  );
}

function CheckFirst(props: {
  shift: { id: string; openedAt: string };
  name?: string;
  /** Whose drawer it is. */
  seller: string;
  onNext: () => void;
}) {
  const { id } = props.shift;
  const [found, setFound] = useState<Before | null>(null);
  const [open, setOpen] = useState<"expense" | Before["withoutId"][number] | null>(null);
  const [failed, setFailed] = useState(false);
  const { user } = useTill();
  const load = () => beforeClosing(id).then(setFound, () => setFailed(true));
  useEffect(() => void load(), []);
  if (!found) {
    return failed ? (
      <div className="card before">
        <h3 className="ask">Anything left to finish?</h3>
        <p>This list needs the internet. You can count the cash meanwhile.</p>
        <button className="main" onClick={props.onNext}>
          Count the cash
        </button>
      </div>
    ) : null;
  }
  const { waiting, withoutId, expenses } = found;
  const person = props.name ?? "you";
  return (
    <div className="card before">
      <h3 className="ask">Anything left to finish?</h3>
      <ul>
        <li>
          <Mark good={expenses.length > 0} />
          <span>
            <b>Did {person} pay for anything from the drawer?</b>
            <small>
              {expenses.length
                ? `Written down: ${listOf(expenses.map((e) => `${e.what} ${cedis(e.amount)}`))}.`
                : "Nothing is written down today."}
            </small>
          </span>
          <button onClick={() => setOpen("expense")}>Add</button>
        </li>
        <li>
          <Mark good={!withoutId.length} />
          <span>
            <b>
              {withoutId.length
                ? `Mobile money ID missing on order ${withoutId[0]!.number}`
                : "Every mobile money sale has its ID"}
            </b>
            {withoutId.length > 0 && (
              <small>
                {cedis(withoutId[0]!.amount)}
                {withoutId.length > 1 && `. ${withoutId.length - 1} more after this`}
              </small>
            )}
          </span>
          {withoutId.length > 0 && <button onClick={() => setOpen(withoutId[0]!)}>Add</button>}
        </li>
        <li>
          <Mark good={!waiting.length} />
          <span>
            <b>
              {waiting.length
                ? `${waiting.length} ${waiting.length === 1 ? "order" : "orders"} not collected yet`
                : "Every order is collected"}
            </b>
            {waiting.length > 0 && (
              <small>{`Order ${listOf(waiting.map(String))}. Still waiting for the customer.`}</small>
            )}
          </span>
        </li>
      </ul>
      <button className="main" onClick={props.onNext}>
        Count the cash
      </button>
      {withoutId.length + waiting.length > 0 && (
        <p className="soft">You can go on even if something is not finished.</p>
      )}
      {open === "expense" && (
        <AddExpense
          // Only managers may write on an earlier day.
          date={dateOf(user.role === "cashier" ? Date.now() : props.shift.openedAt)}
          drawers={[{ id, name: props.seller }]}
          send={async (write) => {
            await write();
            await load();
          }}
          onDone={() => setOpen(null)}
        />
      )}
      {open && open !== "expense" && (
        <AddId
          order={open}
          onDone={async () => {
            await load();
            setOpen(null);
          }}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

const Mark = ({ good }: { good: boolean }) => (
  <i className={`mark ${good ? "is-good" : ""}`}>{good ? <Icon name="check" /> : "!"}</i>
);

function AddId(props: {
  order: Before["withoutId"][number];
  onDone: () => Promise<void>;
  onClose: () => void;
}) {
  const { order } = props;
  const [text, setText] = useState("");
  const { run, busy, error } = useAction();
  return (
    <Pop title={`Order ${order.number}, ${cedis(order.amount)}`} onClose={props.onClose}>
      <form
        className="panel"
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            await addReference(order.id, text);
            await props.onDone();
          });
        }}
      >
        <ReferenceInput value={text} onChange={setText} />
        {error && <p role="alert">{error}</p>}
        <button className="main" disabled={!isReference(text) || busy}>
          Save the ID
        </button>
      </form>
    </Pop>
  );
}

function Why(props: {
  draft: ClosingDraft;
  total: number;
  name?: string;
  onChange: (more: Partial<ClosingDraft>) => void;
}) {
  const { user } = useTill();
  const difference = props.draft.difference!;
  const [picked, setPicked] = useState<string | null>(null);
  const [more, setMore] = useState("");
  const isShort = difference < 0;
  const asks = picked === PAID ? "What was it for?" : picked === ELSE ? "What happened?" : "";
  return (
    <form
      className="card"
      onSubmit={(event) => {
        event.preventDefault();
        const said = more.trim();
        props.onChange({
          step: "away",
          why: picked === ELSE ? said : asks ? `Forgot to write down: ${said}` : picked!,
        });
      }}
    >
      <div>
        <span className="soft">After counting again, the cash is</span>
        <b className="big-sum bad">
          {cedis(Math.abs(difference))} {isShort ? "short" : "over"}
        </b>
        <small>
          {cedis(props.total)} counted. There should be {cedis(props.total - difference)}.
        </small>
      </div>
      <h3 className="ask">What do you think happened?</h3>
      <div className="reasons" role="group" aria-label="What happened">
        {(isShort ? SHORT : OVER).map((reason) => (
          <button
            type="button"
            key={reason}
            aria-pressed={picked === reason}
            onClick={() => setPicked(reason)}
          >
            {reason}
          </button>
        ))}
      </div>
      {asks && (
        <label>
          {asks}
          <input
            autoComplete="off"
            maxLength={200}
            value={more}
            onChange={(event) => setMore(event.target.value)}
          />
        </label>
      )}
      {props.draft.toReview && user.role !== "owner" && (
        <p className="soft">
          {user.role === "manager" ? "The owner" : "A manager"} will look at this later. You can
          still close now.
        </p>
      )}
      <button className="main" disabled={!picked || (!!asks && !more.trim())}>
        Go on
      </button>
    </form>
  );
}
