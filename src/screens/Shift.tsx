import { useEffect, useState } from "react";
import { dateOf } from "../day";
import { cedis, parseCedis } from "../money";
import { useAction } from "../parts/useAction";
import { openShift, savedClosing, signOut, useTill } from "../store";
import { ClosingSlip } from "../parts/ClosingSlip";
import { Icon } from "../parts/Icon";
import { CloseSteps } from "./CloseSteps";
import type { Shift } from "../types";
import { day, time } from "../words";

export function ShiftScreen() {
  const { shift, lastShift, dayClosed } = useTill();
  const [again, setAgain] = useState(false);
  // Once it is open, the next closing starts from its own slip.
  useEffect(() => setAgain(false), [shift?.id]);
  return (
    <section className="narrow">
      {shift ? (
        <Close shift={shift} />
      ) : (
        <>
          {lastShift && (
            <Closed
              key={lastShift.id}
              shift={lastShift}
              onAgain={dayClosed || again ? undefined : () => setAgain(true)}
            />
          )}
          {dayClosed ? (
            <div className="card">
              <h2>The day is closed</h2>
              <p>A manager can open it again from the Day tab.</p>
            </div>
          ) : (
            (!lastShift || again) && <Open again={!!lastShift} />
          )}
        </>
      )}
    </section>
  );
}

function Open({ again }: { again: boolean }) {
  // One ID for this form, so a retry after a lost reply opens the same shift.
  const [id] = useState(() => crypto.randomUUID());
  const [text, setText] = useState("");
  const { run, busy, error } = useAction();
  const amount = parseCedis(text);
  return (
    <form
      className="card"
      onSubmit={(event) => {
        event.preventDefault();
        if (amount !== null) void run(() => openShift(id, amount));
      }}
    >
      <h2>{again ? "Open another shift" : "Open a shift"}</h2>
      <CashInput label="Cash in the drawer to start with" value={text} onChange={setText} />
      {error && <p role="alert">{error}</p>}
      <button className="main" disabled={amount === null || busy}>
        Open shift
      </button>
    </form>
  );
}

function Close({ shift }: { shift: Shift }) {
  /** Undefined until this device has been asked whether closing was already under way. */
  const [isClosing, setIsClosing] = useState<boolean>();
  useEffect(() => void savedClosing(shift.id).then((draft) => setIsClosing(!!draft)), [shift.id]);
  if (isClosing === undefined) return null;
  if (isClosing) return <CloseSteps shift={shift} onDone={() => setIsClosing(false)} />;
  return (
    <div className="card">
      <h2>Your shift is open</h2>
      <Opened shift={shift} />
      <p>Finished selling? Closing takes four short steps. You don’t need a manager.</p>
      <button className="main" onClick={() => setIsClosing(true)}>
        Close my shift
      </button>
    </div>
  );
}

function Closed({ shift, onAgain }: { shift: Shift; onAgain?: () => void }) {
  const { name } = useTill().user;
  const { run, busy, error } = useAction();
  const { expectedCash, countedCash, closing, closedAt, closedBy } = shift.result!;
  const handedOver = closing?.handedOver ?? 0;
  return (
    <div className="card">
      <div className="closed-head">
        <i className="mark is-good">
          <Icon name="check" />
        </i>
        <div>
          <h2>Your shift is closed</h2>
          <p className="soft">
            {handedOver > 0 && !closing?.received
              ? `${cedis(handedOver)} is waiting for the manager.`
              : "Thank you. You are done for today."}
          </p>
        </div>
      </div>
      <button className="main" disabled={busy} onClick={() => run(signOut)}>
        Sign out
      </button>
      {error && <p role="alert">{error}</p>}
      <ClosingSlip
        taken={shift.result!}
        shift={{
          ...shift,
          name,
          closing,
          closed: {
            at: closedAt,
            by: closedBy,
            counted: countedCash,
            expected: expectedCash,
            why: shift.explanation,
          },
        }}
      />
      {onAgain && <button onClick={onAgain}>Open another shift</button>}
    </div>
  );
}

function Opened({ shift }: { shift: Shift }) {
  const { name } = useTill().user;
  const isEarlier = dateOf(shift.openedAt) < dateOf(Date.now());
  return (
    <div>
      {name}, opened{isEarlier && ` on ${day(shift.openedAt)} at`} {time(shift.openedAt)} with{" "}
      {cedis(shift.openingFloat)} in the drawer.
    </div>
  );
}

function CashInput(props: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label>
      {props.label}
      <input
        className="amount large"
        inputMode="decimal"
        autoComplete="off"
        placeholder="0"
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </label>
  );
}
