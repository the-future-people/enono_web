import { useState } from "react";
import { cashSuggestions, cedis, parseCedis, splitPayment, type PayBy } from "../money";
import { usedOn } from "../store";
import type { NewPayment } from "../types";
import { PAY_BY } from "../words";
import { isReference, ManagerPass, ReferenceInput } from "./Momo";
import { Toggle } from "./Toggle";
import { useAction } from "./useAction";

export function PayPanel(props: {
  total: number;
  onBack: () => void;
  onPaid: (payments: NewPayment[], saleId: string) => Promise<void>;
}) {
  const { total } = props;
  const [by, setBy] = useState<PayBy>("cash");
  const [text, setText] = useState("");
  const [reference, setReference] = useState("");
  /** Where this ID was used before. */
  const [used, setUsed] = useState("");
  const [passing, setPassing] = useState(false);
  const [saleId] = useState(() => crypto.randomUUID());
  const { run, busy, error } = useAction();
  const isMomo = by === "momo" || by === "mix";
  const given = parseCedis(text);
  const payments = splitPayment(total, by, given);

  return (
    <form
      className="panel"
      onSubmit={(event) => {
        event.preventDefault();
        if (payments) {
          void run(async () => {
            const before = isMomo && (await usedOn(reference));
            if (before) setUsed(before);
            else await props.onPaid(withMomo({ reference }), saleId);
          });
        }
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
          setPassing(false);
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
      {isMomo && !passing && (
        <div>
          <ReferenceInput
            value={reference}
            onChange={(value) => {
              setReference(value);
              setUsed("");
            }}
          />
          {used && <p role="alert">This ID is already on {used}. Check the message again.</p>}
          <button type="button" className="link" onClick={() => setPassing(true)}>
            {used ? "One payment for two orders?" : "The message hasn’t come?"}
          </button>
        </div>
      )}
      {isMomo && passing && (
        <ManagerPass
          reason={used ? `This ID is already on ${used}.` : "No transaction ID yet."}
          canAddLater={!used}
          saleId={saleId}
          disabled={!payments}
          onBack={() => setPassing(false)}
          onPass={(proof) =>
            props.onPaid(withMomo({ ...proof, reference: used ? reference : "" }), saleId)
          }
        />
      )}
      <p className="pay-message" role="status">
        {message()}
      </p>
      {error && <p role="alert">{error}</p>}
      {!(isMomo && passing) && (
        <button
          className="main bottom"
          disabled={!payments || busy || (isMomo && (!isReference(reference) || !!used))}
        >
          {busy ? "Sending…" : "Paid, send to kitchen"}
        </button>
      )}
    </form>
  );

  /** The mobile money part carries the proof. */
  function withMomo(proof: Partial<NewPayment>): NewPayment[] {
    return payments!.map((paid) => (paid.method === "momo" ? { ...paid, ...proof } : paid));
  }

  function message() {
    if (by === "momo") return "";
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
