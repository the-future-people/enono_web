import { useState } from "react";
import { cashSuggestions, cedis, parseCedis, splitPayment, type PayBy } from "../money";
import type { Payment } from "../types";
import { PAY_BY } from "../words";
import { Toggle } from "./Toggle";
import { useAction } from "./useAction";

export function PayPanel(props: {
  total: number;
  onBack: () => void;
  onPaid: (payments: Payment[]) => Promise<void>;
}) {
  const { total } = props;
  const [by, setBy] = useState<PayBy>("cash");
  const [text, setText] = useState("");
  const { run, busy, error } = useAction();
  const given = parseCedis(text);
  const payments = splitPayment(total, by, given);

  return (
    <form
      className="panel"
      onSubmit={(event) => {
        event.preventDefault();
        if (payments) void run(() => props.onPaid(payments));
      }}
    >
      <div className="panel-head">
        <h2>Take payment</h2>
        <button type="button" disabled={busy} onClick={props.onBack}>
          Back
        </button>
      </div>
      <div>
        To pay
        <b className="to-pay">{cedis(total)}</b>
      </div>
      <Toggle
        label="How are they paying?"
        className="pay-by"
        value={by}
        options={PAY_BY}
        onChange={(value) => {
          setBy(value);
          setText("");
        }}
      />
      {(by === "cash" || by === "mix") && (
        <>
          <label>
            {by === "cash" ? "Cash given" : "Cash part"}
            <input
              className="amount"
              inputMode="decimal"
              autoComplete="off"
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </label>
          <div className="toggle" role="group" aria-label="Likely amounts">
            {cashSuggestions(total, by).map((amount) => (
              <button
                type="button"
                key={amount}
                onClick={() => setText(String(amount / 100))}
              >
                {cedis(amount)}
              </button>
            ))}
          </div>
        </>
      )}
      <p className="pay-message" role="status">
        {message()}
      </p>
      {error && <p role="alert">{error}</p>}
      <button className="main bottom" disabled={!payments || busy}>
        {busy ? "Sending…" : "Paid, send to kitchen"}
      </button>
    </form>
  );

  function message() {
    if (by === "momo") return "Check the payment message, then confirm";
    if (by === "card") return "Use the card machine, then confirm";
    if (text && given === null) return "Type an amount, such as 45 or 45.50";
    if (by === "mix") {
      if (given !== null && given >= total) return "That covers it all. Choose Cash instead";
      return payments ? `Mobile money: ${cedis(payments[1]!.amount)}` : "Enter the cash part first";
    }
    if (given === null) return "";
    return given >= total
      ? `Change: ${cedis(given - total)}`
      : `Still to pay: ${cedis(total - given)}`;
  }
}
