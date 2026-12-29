import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  addUp,
  dateOf,
  dayMonth,
  EXPENSE_KINDS,
  longDay,
  monthName,
  range,
  rowsOf,
  shortDay,
  spanOf,
  spanTitle,
  step,
  weekday,
  type Correction,
  type DayShift,
  type DaySheet,
  type DayState,
  type DayTotals,
  type Expense,
  type ExpenseKind,
  type MyDay as MyDaySheet,
  type PeriodRow,
  type Span,
} from "../day";
import { cedis, parseCedis } from "../money";
import { Icon } from "../parts/Icon";
import { Toggle } from "../parts/Toggle";
import { useAction } from "../parts/useAction";
import { ClosingSlip } from "../parts/ClosingSlip";
import { CloseSteps } from "./CloseSteps";
import {
  receiveCash,
  reviewShift,
  getDay,
  getDays,
  sync,
  useStore,
  useTill,
  writeDay,
} from "../store";
import { firstName, listOf, METHOD_NAMES, time } from "../words";

type Open =
  | { what: "expense" | "comment" | "reopen" | "correct" }
  | { what: "look"; expense: Expense }
  | { what: "count" | "shift"; shift: DayShift }
  | null;

const STATES: Record<DayState, string> = {
  not_open: "Not open yet",
  open: "Open",
  closed: "Closed",
  unclosed: "Not closed",
};

export function DayScreen(props: {
  closeDay?: string | null;
  /** Which day to show first, if not today. */
  date?: string | null;
  onShift: () => void;
}) {
  const { user } = useTill();
  const today = dateOf(Date.now());
  const [span, setSpan] = useState<Span>("day");
  const [date, setDate] = useState(props.closeDay ?? props.date ?? today);
  const [closing, setClosing] = useState(!!props.closeDay);
  const go = (next: Span, to: string) => {
    setSpan(next);
    setDate(to);
    setClosing(false);
  };
  if (user.role === "cashier") return <MyDay today={today} onShift={props.onShift} />;
  const isNow = spanOf(span, today)[0] === spanOf(span, date)[0];

  return (
    <section className="day">
      {!closing && (
        <div className="day-nav">
          <Toggle
            label="Look at"
            className="day-spans"
            value={span}
            options={[
              ["day", "Day"],
              ["week", "Week"],
              ["month", "Month"],
              ["year", "Year"],
            ]}
            onChange={(next) => go(next, date > today ? today : date)}
          />
          <div className="day-steps">
            {!isNow && (
              <button className="link" onClick={() => go(span, today)}>
                {span === "day" ? "Today" : `This ${span}`}
              </button>
            )}
            <button aria-label={`Earlier ${span}`} onClick={() => go(span, step(span, date, -1))}>
              <Icon name="earlier" />
            </button>
            <button
              aria-label={`Later ${span}`}
              disabled={isNow}
              onClick={() => go(span, step(span, date, 1))}
            >
              <Icon name="later" />
            </button>
          </div>
        </div>
      )}
      {span === "day" ? (
        <OneDay
          key={date}
          date={date}
          today={today}
          closing={closing}
          onClosing={setClosing}
          onGo={go}
          onShift={props.onShift}
        />
      ) : (
        <Period key={span + date} span={span} date={date} today={today} onGo={go} />
      )}
    </section>
  );
}

/** The sheet, fetched again after every change and whenever the till's orders move. */
function useSheet<T extends MyDaySheet>(date: string) {
  const [sheet, setSheet] = useState<T | null>(null);
  /** Goes up with each request, so a slow answer can't replace a newer one. */
  const latest = useRef(0);
  const load = async () => {
    const mine = ++latest.current;
    const found = await getDay<T>(date);
    if (mine === latest.current) setSheet(found);
  };
  useEffect(() => {
    const look = () => void (document.hidden || load().catch(() => {}));
    look();
    const timer = setInterval(look, 5_000);
    return () => {
      clearInterval(timer);
      latest.current += 1;
    };
  }, [date]);
  /** Write something, then show what the server has, also when it said no. */
  const send = async (write: () => Promise<unknown>) => {
    try {
      await write();
    } finally {
      await load().catch(() => {});
      void sync();
    }
  };
  return { sheet, send };
}

/** While there is nothing to show yet. */
function Loading() {
  return useStore().online ? null : (
    <p className="day-note">The day sheet needs the internet. It shows here once it is back.</p>
  );
}

export type Send = ReturnType<typeof useSheet>["send"];

function OneDay(props: {
  date: string;
  today: string;
  closing: boolean;
  onClosing: (closing: boolean) => void;
  onGo: (span: Span, date: string) => void;
  onShift: () => void;
}) {
  const { date, today } = props;
  const { sheet, send } = useSheet<DaySheet>(date);
  const [open, setOpen] = useState<Open>(null);
  const done = () => setOpen(null);
  if (!sheet) return <Loading />;
  if (open?.what === "count") {
    return (
      <CloseSteps shift={open.shift} name={firstName(open.shift.name)} send={send} onDone={done} />
    );
  }
  const shiftOpen =
    open?.what === "shift" ? sheet.shifts.find((shift) => shift.id === open.shift.id) : null;
  if (props.closing) {
    return (
      <CloseDay
        sheet={sheet}
        send={send}
        onCount={(shift) => setOpen({ what: "count", shift })}
        onLook={(shift) => setOpen({ what: "shift", shift })}
        onBack={() => props.onClosing(false)}
      >
        {shiftOpen && <LookShift shift={shiftOpen} send={send} onDone={done} />}
      </CloseDay>
    );
  }
  const [weekFrom, weekTo] = spanOf("week", date);
  const writable = sheet.state === "open" || sheet.state === "unclosed";
  const { taken } = sheet.totals;
  const sum = addUp([sheet.totals]);

  return (
    <>
      <header className="day-head">
        <div>
          <h2>
            {longDay(date)}{" "}
            {(date === today || sheet.state !== "not_open") && <Pill state={sheet.state} />}
          </h2>
          <p className="soft">
            In the{" "}
            <button className="link" onClick={() => props.onGo("week", date)}>
              week of {range(weekFrom, weekTo)}
            </button>
            ,{" "}
            <button className="link" onClick={() => props.onGo("month", date)}>
              {monthName(date)}
            </button>
            ,{" "}
            <button className="link" onClick={() => props.onGo("year", date)}>
              {date.slice(0, 4)}
            </button>
          </p>
        </div>
        {writable && (
          <div className="day-do">
            <button onClick={() => setOpen({ what: "expense" })}>Add expense</button>
            <button onClick={() => setOpen({ what: "comment" })}>Add comment</button>
            <button className="dark" onClick={() => props.onClosing(true)}>
              Close the day
            </button>
          </div>
        )}
        {sheet.state === "closed" && (
          <div className="day-do">
            {date === today ? (
              <button onClick={() => setOpen({ what: "reopen" })}>Open the day again</button>
            ) : (
              <button onClick={() => setOpen({ what: "correct" })}>Add a correction</button>
            )}
          </div>
        )}
      </header>

      <ShiftsToDo
        sheet={sheet}
        onLook={(shift) => setOpen({ what: "shift", shift })}
        onGo={(day) => props.onGo("day", day)}
      />

      {sheet.state === "not_open" ? (
        date !== today ? (
          <p className="day-note">Nothing was sold or written down on this day.</p>
        ) : (
          <div className="card day-empty">
            <b>Nothing sold yet</b>
            <p>
              The day opens on its own when the first shift opens. From then on, every sale, refund,
              expense and comment goes on this sheet.
            </p>
            <button className="main" onClick={props.onShift}>
              Open a shift
            </button>
          </div>
        )
      ) : (
        <>
          {sheet.close && <ClosedNote sheet={sheet} />}
          {sheet.reopened.map((again) => (
            <p key={again.at} className="day-note">
              Opened again at {time(again.at)} by {firstName(again.by)}: {again.why}
            </p>
          ))}

          <h3>Money in</h3>
          <div className="tiles">
            {(["cash", "momo", "card"] as const).map((method) => (
              <div key={method} className={`tile by-${method}`}>
                <span>{METHOD_NAMES[method]}</span>
                <b>{cedis(taken[method])}</b>
              </div>
            ))}
            <div className="tile by-left">
              <span>Cash that should be left</span>
              <b>{cedis(sheet.cashLeft)}</b>
              <small>After cash refunds and expenses, without starting cash</small>
            </div>
          </div>

          <div className="day-total">
            <div>
              <span>Sales</span>
              <b>{cedis(sum.sales)}</b>
            </div>
            <div>
              <span>Refunds</span>
              <b>{cedis(-sum.refunds)}</b>
            </div>
            <div>
              <span>Expenses</span>
              <b>{cedis(-sum.expenses)}</b>
            </div>
            {sum.corrections !== 0 && (
              <div>
                <span>Corrections</span>
                <b>{cedis(sum.corrections)}</b>
              </div>
            )}
            <div className="day-left">
              <span>Left from the day</span>
              <b>{cedis(sum.left)}</b>
            </div>
          </div>

          <h3>Orders</h3>
          <div className="counts">
            <Count name="All" value={sheet.orders.total} />
            <Count name="Collected" value={sheet.orders.collected} />
            <Count name="Not collected yet" value={sheet.orders.waiting} />
            <Count name="Cancelled" value={sheet.orders.cancelled} />
            <Count
              name="No MoMo ID"
              value={sheet.orders.withoutId}
              isBad={sheet.orders.withoutId > 0}
            />
          </div>

          <div className="day-lists">
            <List title="Expenses" none="No expenses." amount={-sum.expenses}>
              {sheet.expenses.map((expense) => (
                <li key={expense.id}>
                  <button onClick={() => setOpen({ what: "look", expense })}>
                    <ExpenseWords expense={expense} />
                  </button>
                </li>
              ))}
            </List>
            <List title="Refunds" none="No refunds." amount={-sum.refunds}>
              {sheet.refunds.map((refund) => (
                <li key={refund.id}>
                  <span>
                    <b>
                      Order {refund.order}
                      {refund.soldOn !== date && `, sold on ${shortDay(refund.soldOn)}`}
                    </b>
                    <small>
                      {refund.reason}. {METHOD_NAMES[refund.method]}, {firstName(refund.by)},{" "}
                      {time(refund.at)}
                    </small>
                  </span>
                  <b>{cedis(-refund.amount)}</b>
                </li>
              ))}
            </List>
            <List title="Comments" none="No comments.">
              {sheet.comments.map((comment) => (
                <li key={comment.id}>
                  <span>
                    {comment.text}
                    <small>
                      {firstName(comment.by)}, {time(comment.at)}
                    </small>
                  </span>
                </li>
              ))}
            </List>
            <List title="Shifts" none="No shifts.">
              {sheet.shifts.map((shift) => (
                <ShiftRow
                  key={shift.id}
                  shift={shift}
                  onLook={shift.closing ? () => setOpen({ what: "shift", shift }) : undefined}
                />
              ))}
            </List>
            {sheet.corrections.length > 0 && (
              <Corrections
                title="Corrections to earlier days"
                list={sheet.corrections}
                name={(row) => `For ${shortDay(row.forDay)}`}
                onGo={(row) => props.onGo("day", row.forDay)}
              />
            )}
            {sheet.correctedBy.length > 0 && (
              <Corrections
                title="Corrected later"
                list={sheet.correctedBy}
                name={(row) => `Counted on ${shortDay(row.writtenOn)}`}
                onGo={(row) => props.onGo("day", row.writtenOn)}
              />
            )}
          </div>
        </>
      )}
      {open?.what === "expense" && (
        <AddExpense
          date={date}
          drawers={sheet.shifts.filter((shift) => !shift.closed)}
          send={send}
          onDone={done}
        />
      )}
      {shiftOpen && <LookShift shift={shiftOpen} send={send} onDone={done} />}
      {open?.what === "comment" && <AddComment date={date} send={send} onDone={done} />}
      {open?.what === "look" && (
        <LookExpense expense={open.expense} canChange={writable} send={send} onDone={done} />
      )}
      {open?.what === "reopen" && <Reopen date={date} send={send} onDone={done} />}
      {open?.what === "correct" && (
        <Correct
          date={date}
          today={today}
          send={send}
          onDone={(saved) => {
            done();
            if (saved) props.onGo("day", today);
          }}
        />
      )}
    </>
  );
}

const Pill = ({ state }: { state: DayState }) => (
  <span className={`pill is-${state}`}>{STATES[state]}</span>
);

function Count({ name, value, isBad }: { name: string; value: number; isBad?: boolean }) {
  return (
    <div className={isBad ? "bad" : ""}>
      <span>{name}</span>
      <b>{value}</b>
    </div>
  );
}

function List(props: { title: string; none: string; amount?: number; children: ReactNode[] }) {
  return (
    <div className="card day-list">
      <div className="between">
        <h3>{props.title}</h3>
        {!!props.amount && <b>{cedis(props.amount)}</b>}
      </div>
      {props.children.length ? <ul>{props.children}</ul> : <p className="soft">{props.none}</p>}
    </div>
  );
}

function Corrections(props: {
  title: string;
  list: Correction[];
  name: (row: Correction) => string;
  onGo: (row: Correction) => void;
}) {
  return (
    <List title={props.title} none="">
      {props.list.map((row) => (
        <li key={row.id}>
          <button onClick={() => props.onGo(row)}>
            <span>
              <b>{props.name(row)}</b>
              <small>
                {row.text}. {row.method && `${METHOD_NAMES[row.method]}, `}
                {firstName(row.by)}, {time(row.at)}
              </small>
            </span>
            <b>{row.amount ? cedis(row.amount) : ""}</b>
          </button>
        </li>
      ))}
    </List>
  );
}

function ExpenseWords({ expense }: { expense: Expense }) {
  return (
    <>
      <span className={expense.mistake ? "struck" : ""}>
        <b>{expense.what}</b>
        <small>
          {expense.mistake
            ? `A mistake: ${expense.mistake.why}. ${firstName(expense.mistake.by)}`
            : `${EXPENSE_KINDS[expense.kind]}. ${expense.method === "cash" ? `${firstName(expense.drawer)}’s drawer` : "Mobile money"}, ${expense.by === expense.drawer ? "" : `${firstName(expense.by)}, `}${time(expense.at)}`}
        </small>
      </span>
      <b className={expense.mistake ? "struck" : ""}>{cedis(-expense.amount)}</b>
    </>
  );
}

const gap = (counted: number, expected: number) => {
  const difference = counted - expected;
  if (!difference) return <b className="good">Matches</b>;
  return (
    <b className="bad">
      {cedis(Math.abs(difference))} {difference < 0 ? "short" : "over"}
    </b>
  );
};

function ShiftRow(props: { shift: DayShift; onLook?: () => void; children?: ReactNode }) {
  const { shift, children } = props;
  const { closed } = shift;
  const words = (
    <>
      <span>
        <b>{firstName(shift.name)}</b>
        <small>
          {time(shift.openedAt)} to {closed ? time(closed.at) : "now"}. Started with{" "}
          {cedis(shift.openingFloat)}
          {closed?.why && `. ${closed.why}`}
          {closed && closed.by !== shift.name && `. Counted by ${firstName(closed.by)}`}
        </small>
        {shift.closing && <small>{cashWords(shift)}</small>}
      </span>
      {children || (closed ? gap(closed.counted, closed.expected) : <b>Still open</b>)}
    </>
  );
  return <li>{props.onLook ? <button onClick={props.onLook}>{words}</button> : words}</li>;
}

const toReview = ({ closing }: DayShift) => !!closing?.toReview;
const toReceive = ({ closing }: DayShift) =>
  closing && !closing.received ? closing.handedOver : 0;
const isToDo = (shift: DayShift) =>
  (toReview(shift) && shift.closing!.canReview) || toReceive(shift) > 0;
const askOf = (shift: DayShift) => (toReceive(shift) ? "Take in cash" : "Look");

function cashWords(shift: DayShift) {
  const { handedOver, received } = shift.closing!;
  if (!handedOver) return "No cash to hand over";
  if (!received) return `${cedis(handedOver)} not received yet`;
  const missing = handedOver - received.amount;
  return `${cedis(received.amount)} received by ${firstName(received.by)}${missing ? `, ${cedis(Math.abs(missing))} ${missing > 0 ? "less" : "more"} than written` : ""}`;
}

/** Closed shifts that still need a manager. Nobody had to wait for one. */
function ShiftsToDo(props: {
  sheet: DaySheet;
  onLook: (shift: DayShift) => void;
  onGo: (date: string) => void;
}) {
  const { date } = props.sheet;
  const rows = props.sheet.shifts.filter(isToDo);
  // Today's sheet also lists what is left from earlier days, so it isn't forgotten.
  const { shiftsToDo } = useTill();
  const earlier = date === dateOf(Date.now()) ? shiftsToDo.filter((row) => row.date < date) : [];
  if (!rows.length && !earlier.length) return null;
  return (
    <div className="card to-do">
      <h3>Closed shifts for you to look at</h3>
      <ul className="day-rows">
        {rows.map((shift) => (
          <li key={shift.id}>
            <span>
              <b>
                {firstName(shift.name)}
                {toReview(shift) && <>, {gap(shift.closed!.counted, shift.closed!.expected)}</>}
              </b>
              <small>
                {toReview(shift) && shift.closed!.why && `${shift.closed!.why}. `}
                {cashWords(shift)}
              </small>
            </span>
            <button className="dark" onClick={() => props.onLook(shift)}>
              {askOf(shift)}
            </button>
          </li>
        ))}
        {earlier.map((row) => (
          <li key={row.id}>
            <span>
              <b>
                {firstName(row.name)}, {shortDay(row.date)}
              </b>
              <small>
                {row.toReceive > 0
                  ? `${cedis(row.toReceive)} not received yet`
                  : `${cedis(Math.abs(row.difference))} ${row.difference < 0 ? "short" : "over"}`}
              </small>
            </span>
            <button onClick={() => props.onGo(row.date)}>Open that day</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function LookShift(props: { shift: DayShift; send: Send; onDone: () => void }) {
  const { shift, send } = props;
  const { closed, closing } = shift;
  const name = firstName(shift.name);
  const [isDifferent, setIsDifferent] = useState(false);
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const { run, busy, error } = useAction();
  const amount = isDifferent ? parseCedis(text) : closing!.handedOver;
  return (
    <Pop title={`${name}’s shift`} onClose={props.onDone}>
      <div className="panel">
        {toReceive(shift) > 0 && (
          <div className="cancel">
            <b>Cash from {name}</b>
            <span className="big-sum">{cedis(closing!.handedOver)}</span>
            {isDifferent && (
              <Field label="How much is there?" isMoney large value={text} onChange={setText} />
            )}
            <button
              className="dark"
              disabled={busy || amount === null}
              onClick={() => run(() => send(() => receiveCash(shift.id, amount!)))}
            >
              {isDifferent ? "Save what I received" : "I have received it"}
            </button>
            <button onClick={() => setIsDifferent(!isDifferent)}>
              {isDifferent ? "The amount is right" : "The amount is different"}
            </button>
          </div>
        )}
        {toReview(shift) && (
          <div className="cancel">
            <b>{gap(closed!.counted, closed!.expected)}</b>
            <span>
              {closed!.why
                ? `${firstName(closed!.by)} said: ${closed!.why}`
                : "It changed after the shift was closed."}
            </span>
            {!closing!.canReview ? (
              <p>You counted this drawer, so the owner will look at it.</p>
            ) : (
              <>
                <Field
                  label="What did you find? You can leave this empty."
                  value={note}
                  onChange={setNote}
                />
                <button
                  className="dark"
                  disabled={busy}
                  onClick={() => run(() => send(() => reviewShift(shift.id, note.trim())))}
                >
                  I have looked at this
                </button>
              </>
            )}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <ClosingSlip shift={shift} />
      </div>
    </Pop>
  );
}

function ClosedNote({ sheet }: { sheet: DaySheet }) {
  const close = sheet.close!;
  return (
    <div className="card day-closed">
      <div className="rows">
        <div>
          <span>
            Closed by {firstName(close.by)}, {dayMonth(dateOf(close.at))} at {time(close.at)}
          </span>
          <Icon name="check" />
        </div>
        <div>
          <span>Cash counted</span>
          <span>{cedis(close.counted)}</span>
        </div>
        <div>
          <span>Cash that should be left</span>
          <span>{cedis(close.expected)}</span>
        </div>
        <div>
          <span>{close.why ? `Difference: ${close.why}` : "Difference"}</span>
          {gap(close.counted, close.expected)}
        </div>
      </div>
      {sheet.late.map((late) => (
        <p key={late.order} className="check">
          Order {late.order}, {cedis(late.amount)}, was sold on this day but reached the server on{" "}
          {dayMonth(dateOf(late.at))} at {time(late.at)}, after closing. It counts here, in the
          sales below. The count above is unchanged.
        </p>
      ))}
    </div>
  );
}

// Forms

/** The browser's own dialog handles focus and Escape. */
export function Pop(props: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="picker"
      aria-label={props.title}
      onCancel={(event) => {
        event.preventDefault();
        props.onClose();
      }}
    >
      <div className="panel-head">
        <h2>{props.title}</h2>
        <button className="plain" onClick={props.onClose}>
          Close
        </button>
      </div>
      {props.children}
    </dialog>
  );
}

export function Field(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  isMoney?: boolean;
  large?: boolean;
}) {
  return (
    <label>
      {props.label}
      <input
        className={props.isMoney ? `amount ${props.large ? "large" : ""}` : ""}
        inputMode={props.isMoney ? "decimal" : undefined}
        placeholder={props.isMoney ? "0" : undefined}
        autoComplete="off"
        maxLength={300}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </label>
  );
}

export function AddExpense(props: {
  date: string;
  /** Whose cash it may come from. */
  drawers: { id: string; name: string }[];
  send: Send;
  onDone: () => void;
}) {
  const { user, approvers, business } = useTill();
  const isCashier = user.role === "cashier";
  // One ID for this form, so a retry after a lost reply adds it once.
  const [id] = useState(() => crypto.randomUUID());
  const [what, setWhat] = useState("");
  const [kind, setKind] = useState<ExpenseKind | null>(null);
  const [text, setText] = useState("");
  const [from, setFrom] = useState(props.drawers[0]?.id ?? "momo");
  const [approverId, setApproverId] = useState(String(approvers[0]?.id ?? ""));
  const [pin, setPin] = useState("");
  const { run, busy, error } = useAction();
  const amount = parseCedis(text);
  const approver = approvers.find((person) => String(person.id) === approverId);
  const needsPin = isCashier && (amount ?? 0) > business.expenseLimit;
  const isReady = what.trim() && kind && amount && (!needsPin || (approver && pin.length === 6));

  return (
    <Pop title="Add expense" onClose={props.onDone}>
      <form
        className="panel"
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            const body = {
              id,
              what: what.trim(),
              kind,
              amount,
              method: from === "momo" ? "momo" : "cash",
              shift: from === "momo" ? null : from,
              ...(needsPin && { approver: approver!.id, pin }),
            };
            await props.send(() => writeDay(`days/${props.date}/expenses`, body));
            props.onDone();
          });
        }}
      >
        <Field label="How much?" isMoney large value={text} onChange={setText} />
        <Field label="What was it for?" value={what} onChange={setWhat} />
        <Toggle
          label="Kind of expense"
          className="day-kinds"
          value={kind}
          options={Object.entries(EXPENSE_KINDS) as [ExpenseKind, string][]}
          onChange={setKind}
        />
        <div>
          <div className="soft day-label">Paid from</div>
          <Toggle
            label="Paid from"
            value={from}
            options={[
              ...props.drawers.map(({ id, name }): [string, string] => [
                id,
                isCashier ? "My drawer" : `${firstName(name)}’s drawer`,
              ]),
              ["momo", "Mobile money"],
            ]}
            onChange={setFrom}
          />
        </div>
        {needsPin && (
          <div className="cancel">
            <b>Above {cedis(business.expenseLimit)}, a manager has to agree</b>
            {!approver && (
              <p>No manager has a PIN yet. The owner sets one in owner settings, under Users.</p>
            )}
            {approvers.length > 1 && (
              <Toggle
                label="Who agrees?"
                value={approverId}
                options={approvers.map((person): [string, string] => [
                  String(person.id),
                  person.name,
                ])}
                onChange={(next) => {
                  setApproverId(next);
                  setPin("");
                }}
              />
            )}
            {approver && (
              <label>
                {approver.name}’s manager PIN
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
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="main" disabled={!isReady || busy}>
          Add expense
        </button>
      </form>
    </Pop>
  );
}

/** Forms with one line to fill in. */
function OneLine(props: {
  title: string;
  label: string;
  button: string;
  children?: ReactNode;
  onSave: (text: string, id: string) => Promise<unknown>;
  onDone: () => void;
}) {
  // One ID for this form, so a retry after a lost reply adds it once.
  const [id] = useState(() => crypto.randomUUID());
  const [text, setText] = useState("");
  const { run, busy, error } = useAction();
  return (
    <Pop title={props.title} onClose={props.onDone}>
      <form
        className="panel"
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            await props.onSave(text.trim(), id);
            props.onDone();
          });
        }}
      >
        {props.children}
        <Field label={props.label} value={text} onChange={setText} />
        {error && <p role="alert">{error}</p>}
        <button className="main" disabled={!text.trim() || busy}>
          {props.button}
        </button>
      </form>
    </Pop>
  );
}

type FormProps = { date: string; send: Send; onDone: () => void };

const AddComment = ({ date, send, onDone }: FormProps) => (
  <OneLine
    title="Add comment"
    label="What should be remembered about this day?"
    button="Add comment"
    onSave={(text, id) => send(() => writeDay(`days/${date}/comments`, { id, text }))}
    onDone={onDone}
  />
);

const Reopen = ({ date, send, onDone }: FormProps) => (
  <OneLine
    title="Open the day again"
    label="Why?"
    button="Open the day again"
    onSave={(reason) => send(() => writeDay(`days/${date}/reopen`, { reason }))}
    onDone={onDone}
  >
    <p>Selling can go on. The cash has to be counted again when you close.</p>
  </OneLine>
);

function LookExpense(props: Omit<FormProps, "date"> & { expense: Expense; canChange: boolean }) {
  const { expense } = props;
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <OneLine
        title="Mark as a mistake"
        label="What was wrong?"
        button="Mark as a mistake"
        onSave={(reason) => props.send(() => writeDay(`expenses/${expense.id}/void`, { reason }))}
        onDone={props.onDone}
      >
        <p>
          {expense.what}, {cedis(expense.amount)}, stays on the sheet crossed out and stops
          counting. If the amount was wrong, add it again with the right one.
        </p>
      </OneLine>
    );
  }
  return (
    <Pop title={expense.what} onClose={props.onDone}>
      <div className="rows">
        <Row name="Amount" value={cedis(expense.amount)} />
        <Row name="Kind" value={EXPENSE_KINDS[expense.kind]} />
        <Row
          name="Paid from"
          value={
            expense.method === "cash" ? `${firstName(expense.drawer)}’s drawer` : "Mobile money"
          }
        />
        <Row name="Added by" value={`${firstName(expense.by)}, ${time(expense.at)}`} />
        {expense.approvedBy && <Row name="Agreed by" value={firstName(expense.approvedBy)} />}
        {expense.mistake && <Row name="A mistake" value={expense.mistake.why} />}
      </div>
      {props.canChange && !expense.mistake && (
        <button className="danger" onClick={() => setAsking(true)}>
          Mark as a mistake
        </button>
      )}
    </Pop>
  );
}

function Correct(
  props: Omit<FormProps, "onDone"> & { today: string; onDone: (saved: boolean) => void },
) {
  const [id] = useState(() => crypto.randomUUID());
  const [way, setWay] = useState<"in" | "out" | "note">("out");
  const [method, setMethod] = useState<"cash" | "momo">("cash");
  const [text, setText] = useState("");
  const [money, setMoney] = useState("");
  const { run, busy, error } = useAction();
  const amount = way === "note" ? 0 : parseCedis(money);
  return (
    <Pop title={`Correct ${shortDay(props.date)}`} onClose={() => props.onDone(false)}>
      <form
        className="panel"
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            const signed = way === "out" ? -amount! : amount;
            const body = { id, text: text.trim(), amount: signed, method };
            await props.send(() => writeDay(`days/${props.date}/corrections`, body));
            props.onDone(true);
          });
        }}
      >
        <p>
          {weekday(props.date)} is closed and stays as it is. The correction goes on today’s sheet,
          and each day shows a link to the other.
        </p>
        <Field label="What needs correcting?" value={text} onChange={setText} />
        <Toggle
          label="Money"
          value={way}
          options={[
            ["out", "Money out"],
            ["in", "Money in"],
            ["note", "No money"],
          ]}
          onChange={setWay}
        />
        {way !== "note" && (
          <>
            <Field label="How much?" isMoney value={money} onChange={setMoney} />
            <Toggle
              label="Cash or mobile money"
              value={method}
              options={[
                ["cash", "Cash"],
                ["momo", "Mobile money"],
              ]}
              onChange={setMethod}
            />
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button
          className="main"
          disabled={!text.trim() || amount === null || (way !== "note" && !amount) || busy}
        >
          Add to today’s sheet
        </button>
      </form>
    </Pop>
  );
}

export const Row = ({ name, value }: { name: string; value: string }) => (
  <div>
    <span>{name}</span>
    <span>{value}</span>
  </div>
);

// Closing

function CloseDay(props: {
  sheet: DaySheet;
  send: Send;
  onCount: (shift: DayShift) => void;
  onLook: (shift: DayShift) => void;
  onBack: () => void;
  children?: ReactNode;
}) {
  const { sheet } = props;
  const [text, setText] = useState("");
  const [counted, setCounted] = useState<number | null>(null);
  const [why, setWhy] = useState("");
  const { run, busy, error } = useAction();
  const amount = parseCedis(text);
  const openShifts = sheet.shifts.filter((shift) => !shift.closed);
  // Below zero, expenses used some of the starting cash, and nothing is left to count.
  const expected = Math.max(0, sheet.cashLeft);
  const difference = counted === null ? 0 : counted - expected;
  const orders = sheet.orders.waiting;

  return (
    <div className="day-close">
      <div className="panel-head">
        <h2>Close {longDay(sheet.date)}</h2>
        <button onClick={props.onBack}>Back to the day</button>
      </div>

      <div className="card">
        <h3>1. Every shift counted</h3>
        <ul className="day-rows">
          {sheet.shifts.map((shift) => (
            <ShiftRow key={shift.id} shift={shift}>
              {!shift.closed ? (
                <button onClick={() => props.onCount(shift)}>Count it</button>
              ) : (
                isToDo(shift) && <button onClick={() => props.onLook(shift)}>{askOf(shift)}</button>
              )}
            </ShiftRow>
          ))}
        </ul>
        {openShifts.length > 0 && (
          <p className="check">
            Ask {listOf(openShifts.map((shift) => firstName(shift.name)))} to count the drawer on
            the Shift tab. If they have left, tap Count it.
          </p>
        )}
        {sheet.shifts.some(
          (shift) => shift.closing && !shift.closing.received && shift.closing.handedOver > 0,
        ) && (
          <p className="soft">
            Take in the cash from each shift first, so the count below is complete.
          </p>
        )}
        {(orders > 0 || sheet.orders.withoutId > 0) && (
          <p className="soft">
            {orders > 0 &&
              `${orders} ${orders === 1 ? "order is" : "orders are"} not collected yet. `}
            {sheet.orders.withoutId > 0 &&
              `${sheet.orders.withoutId} mobile money ${sheet.orders.withoutId === 1 ? "sale has" : "sales have"} no transaction ID. `}
            You can still close.
          </p>
        )}
      </div>

      {openShifts.length === 0 && counted === null && (
        <form
          className="card"
          onSubmit={(event) => {
            event.preventDefault();
            setCounted(amount);
            // What the cashiers already explained usually explains the day too.
            setWhy(
              sheet.shifts
                .filter((shift) => shift.closed?.why)
                .map((shift) => `${firstName(shift.name)}: ${shift.closed!.why}`)
                .join(". ")
                .slice(0, 300),
            );
          }}
        >
          <h3>2. The day’s cash</h3>
          <p>
            {sheet.cashLeft < 0
              ? `Expenses used ${cedis(-sheet.cashLeft)} of the starting cash. Put aside what is there. If nothing else is left, enter 0.`
              : "Put the starting cash aside for tomorrow. Then count all the rest together."}
          </p>
          <Field label="Cash counted" isMoney large value={text} onChange={setText} />
          <button className="main" disabled={amount === null}>
            Check the count
          </button>
        </form>
      )}

      {openShifts.length === 0 && counted !== null && (
        <form
          className="card"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              const body = { counted, expected, explanation: why.trim() };
              await props.send(() => writeDay(`days/${sheet.date}/close`, body));
              props.onBack();
            });
          }}
        >
          <h3>2. The day’s cash</h3>
          <div className="rows">
            <Row name="Cash sales" value={cedis(sheet.totals.taken.cash)} />
            <Row name="Cash refunds" value={cedis(-sheet.totals.refunds.cash)} />
            <Row name="Cash expenses" value={cedis(-sheet.totals.expenses.cash)} />
            <Row name="Cash that should be left" value={cedis(sheet.cashLeft)} />
            <Row name="Cash counted" value={cedis(counted)} />
          </div>
          <div role="status" className="difference">
            {gap(counted, expected)}
          </div>
          {difference !== 0 && (
            <Field label="What explains the difference?" value={why} onChange={setWhy} />
          )}
          <h3>3. Check these against the phone and the card machine</h3>
          <div className="rows">
            <Row name="Mobile money taken" value={cedis(sheet.totals.taken.momo)} />
            <Row name="Card taken" value={cedis(sheet.totals.taken.card)} />
          </div>
          <p className="soft">Closing locks this sheet.</p>
          {error && <p role="alert">{error}</p>}
          <button className="main" disabled={(difference !== 0 && !why.trim()) || busy}>
            Close the day
          </button>
          <button type="button" onClick={() => setCounted(null)}>
            Count again
          </button>
        </form>
      )}
      {props.children}
    </div>
  );
}

// Weeks, months and years

function Period(props: {
  span: Exclude<Span, "day">;
  date: string;
  today: string;
  onGo: (span: Span, date: string) => void;
}) {
  const { span, date, today } = props;
  const [first, last] = spanOf(span, date);
  const [days, setDays] = useState<DayTotals[] | null>(null);
  useEffect(() => {
    let isGone = false;
    const look = () =>
      void getDays(first, last).then(
        (found) => isGone || setDays(found),
        () => {},
      );
    look();
    const timer = setInterval(look, 30_000);
    return () => {
      isGone = true;
      clearInterval(timer);
    };
  }, [first, last]);
  if (!days) return <Loading />;
  const sum = addUp(days);
  const rows = rowsOf(span, date, days).map((row) => ({ ...row, sum: addUp(row.days) }));
  const most = Math.max(1, ...rows.map((row) => row.sum.sales));
  const crosses = span === "week" && first.slice(0, 7) !== last.slice(0, 7);
  const inside: Span = span === "week" ? "day" : span === "month" ? "week" : "month";
  const about = (row: PeriodRow) => {
    if (span === "week") return row.days[0] ? STATES[row.days[0].state] : "Nothing sold";
    if (row.days.some((day) => day.state === "unclosed")) return "Has a day that isn’t closed";
    if (span !== "month") return "";
    const [weekFrom, weekTo] = spanOf("week", row.from);
    if (weekFrom < row.from) return `The week began on ${dayMonth(weekFrom)}`;
    return weekTo > row.to ? `The week goes on to ${dayMonth(weekTo)}` : "";
  };

  return (
    <>
      <header className="day-head">
        <div>
          <h2>{span === "week" ? `Week of ${spanTitle(span, date)}` : spanTitle(span, date)}</h2>
          {last >= today && <p className="soft">So far</p>}
        </div>
      </header>
      <div className="day-total">
        <div>
          <span>Sales</span>
          <b>{cedis(sum.sales)}</b>
        </div>
        <div>
          <span>Refunds</span>
          <b>{cedis(-sum.refunds)}</b>
        </div>
        <div>
          <span>Expenses</span>
          <b>{cedis(-sum.expenses)}</b>
        </div>
        {sum.corrections !== 0 && (
          <div>
            <span>Corrections</span>
            <b>{cedis(sum.corrections)}</b>
          </div>
        )}
        <div className="day-left">
          <span>Left from the {span}</span>
          <b>{cedis(sum.left)}</b>
        </div>
      </div>
      {crosses && (
        <p className="day-note">
          This week is in {monthName(first)} and {monthName(last)}. Each day counts in its own month
          {first.slice(0, 4) !== last.slice(0, 4) && " and year"}.
        </p>
      )}
      <div className="card periods">
        <div className="period-top" aria-hidden="true">
          <span>{span === "week" ? "Day" : span === "month" ? "Week" : "Month"}</span>
          <span>Sales</span>
          <span>Expenses</span>
          <span>Left</span>
        </div>
        {rows.map((row) => {
          const isLater = row.from > today;
          const isLeftOpen = row.days.some((day) => day.state === "unclosed");
          return (
            <button
              key={row.from}
              disabled={isLater}
              onClick={() =>
                props.onGo(inside, row.to > today && row.from <= today ? today : row.from)
              }
            >
              <span className="period-name">
                <b>
                  {span === "week"
                    ? shortDay(row.from)
                    : span === "month"
                      ? range(row.from, row.to)
                      : monthName(row.from)}
                </b>
                <small className={isLeftOpen ? "bad" : ""}>{!isLater && about(row)}</small>
              </span>
              {!isLater && (
                <>
                  <span className="period-sales">
                    <i style={{ width: `calc((100% - 100px) * ${row.sum.sales / most})` }} />
                    <b>{cedis(row.sum.sales)}</b>
                  </span>
                  <span className="period-spent">{cedis(-row.sum.expenses)}</span>
                  <b className="period-left">{cedis(row.sum.left)}</b>
                </>
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}

// What a cashier sees: their own expenses and comments, and no totals

function MyDay({ today, onShift }: { today: string; onShift: () => void }) {
  const { shift } = useTill();
  const { sheet, send } = useSheet<MyDaySheet>(today);
  const [open, setOpen] = useState<Open>(null);
  if (!sheet) {
    return (
      <section className="day">
        <Loading />
      </section>
    );
  }
  const { expenses, comments } = sheet;
  const isClosed = sheet.state === "closed";
  return (
    <section className="day">
      <header className="day-head">
        <div>
          <h2>
            {longDay(today)} <Pill state={sheet.state} />
          </h2>
          <p className="soft">
            {isClosed
              ? "The day is closed. A manager can open it again."
              : "Write down money you pay out, and anything the manager should know."}
          </p>
        </div>
        {!isClosed && (
          <div className="day-do">
            {shift ? (
              <button className="dark" onClick={() => setOpen({ what: "expense" })}>
                Add expense
              </button>
            ) : (
              <button className="dark" onClick={onShift}>
                Open a shift
              </button>
            )}
            {sheet.state === "open" && (
              <button onClick={() => setOpen({ what: "comment" })}>Add comment</button>
            )}
          </div>
        )}
      </header>
      <div className="day-lists">
        <List title="My expenses" none="Nothing paid out yet.">
          {expenses.map((expense) => (
            <li key={expense.id}>
              <ExpenseWords expense={expense} />
            </li>
          ))}
        </List>
        <List title="My comments" none="No comments yet.">
          {comments.map((comment) => (
            <li key={comment.id}>
              <span>
                {comment.text}
                <small>{time(comment.at)}</small>
              </span>
            </li>
          ))}
        </List>
      </div>
      {open?.what === "expense" && (
        <AddExpense
          date={today}
          drawers={shift ? [{ id: shift.id, name: "" }] : []}
          send={send}
          onDone={() => setOpen(null)}
        />
      )}
      {open?.what === "comment" && (
        <AddComment date={today} send={send} onDone={() => setOpen(null)} />
      )}
    </section>
  );
}

/** Tells a manager about a shift that closed short or over, on every till screen. */
export function ShiftNotice({ onOpen }: { onOpen: (date: string) => void }) {
  const rows = useTill().shiftsToDo.filter((row) => row.toReview);
  const [first, ...more] = rows;
  if (!first) return null;
  return (
    <div className="notice">
      <span>
        <b>
          {firstName(first.name)} closed {cedis(Math.abs(first.difference))}{" "}
          {first.difference < 0 ? "short" : "over"}.
        </b>{" "}
        {first.why && `${first.why}.`}
        {more.length > 0 && ` ${more.length} more to look at.`}
      </span>
      <button onClick={() => onOpen(first.date)}>Look</button>
    </div>
  );
}

/** Across the top of every till screen, when a day still has to be closed. */
export function DayNotice({ onOpen }: { onOpen: () => void }) {
  const { user, unclosed } = useTill();
  const today = dateOf(Date.now());
  if (!unclosed || user.role === "cashier") return null;
  const late = unclosed < today;
  // The manager closes by default. From 11 PM it is the owner's to do too.
  if (!late && (user.role !== "owner" || new Date().getUTCHours() < 23)) return null;
  return (
    <div className="notice">
      <span>
        <b>{late ? `${longDay(unclosed)} was not closed.` : "Today is not closed yet."}</b>{" "}
        {late
          ? "Selling goes on under today."
          : "The manager hasn’t closed it, so it is yours to close."}
      </span>
      <button onClick={onOpen}>{late ? `Close ${weekday(unclosed)}` : "Close the day"}</button>
    </div>
  );
}
