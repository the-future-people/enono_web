import { useState } from "react";
import { dateOf } from "../day";
import { cedis, parseCedis } from "../money";
import { useAction } from "../parts/useAction";
import { closeShift, explainShift, openShift, useTill } from "../store";
import type { Shift } from "../types";
import { day, METHOD_NAMES, time } from "../words";

export function ShiftScreen() {
  const { shift, lastShift, dayClosed } = useTill();
  return (
    <section className="narrow">
      {shift ? (
        <Close shift={shift} />
      ) : (
        <>
          {lastShift && <Closed key={lastShift.id} shift={lastShift} />}
          {dayClosed ? (
            <div className="card">
              <h2>The day is closed</h2>
              <p>A manager can open it again from the Day tab.</p>
            </div>
          ) : (
            <Open again={!!lastShift} />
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
  const [text, setText] = useState("");
  const { run, busy, error } = useAction();
  const amount = parseCedis(text);
  return (
    <form
      className="card"
      onSubmit={(event) => {
        event.preventDefault();
        if (amount !== null) void run(() => closeShift(shift.id, amount));
      }}
    >
      <h2>Close the shift</h2>
      <Opened shift={shift} />
      <CashInput label="Count the cash, then enter the total" value={text} onChange={setText} />
      <div className="soft">The expected amount shows after the count, so the count is honest.</div>
      {error && <p role="alert">{error}</p>}
      <button className="main" disabled={amount === null || busy}>
        Close shift
      </button>
    </form>
  );
}

function Closed({ shift }: { shift: Shift }) {
  const [why, setWhy] = useState("");
  const { run, busy, error } = useAction();
  const { taken, expenses, expectedCash, countedCash } = shift.result!;
  const difference = countedCash - expectedCash;
  return (
    <div className="card">
      <h2>Shift closed</h2>
      <Opened shift={shift} />
      <div className="rows">
        {(["cash", "momo", "card"] as const).map((method) => (
          <Row key={method} name={`${METHOD_NAMES[method]} taken`} amount={taken[method]} />
        ))}
        {expenses > 0 && <Row name="Expenses paid from the drawer" amount={-expenses} />}
        <Row name="Cash expected, with starting cash" amount={expectedCash} />
        <Row name="Cash counted" amount={countedCash} />
      </div>
      <b role="status" className={`difference ${difference ? "bad" : "good"}`}>
        {difference
          ? `${cedis(Math.abs(difference))} ${difference < 0 ? "short" : "over"}`
          : "The cash matches"}
      </b>
      {shift.explanation ? (
        <div>Sent to the owner: {shift.explanation}</div>
      ) : (
        difference !== 0 && (
          <form
            className="explain"
            onSubmit={(event) => {
              event.preventDefault();
              void run(() => explainShift(shift.id, why.trim()));
            }}
          >
            <label>
              What explains the difference?
              <input
                autoComplete="off"
                maxLength={300}
                value={why}
                onChange={(event) => setWhy(event.target.value)}
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="yellow" disabled={!why.trim() || busy}>
              Save and send to the owner
            </button>
          </form>
        )
      )}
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

function Row({ name, amount }: { name: string; amount: number }) {
  return (
    <div>
      <span>{name}</span>
      <span>{cedis(amount)}</span>
    </div>
  );
}
