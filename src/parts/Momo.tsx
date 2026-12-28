import { useState } from "react";
import { approveMomo, canAsk, useStore, useTill } from "../store";
import { Toggle } from "./Toggle";
import { useAction } from "./useAction";

export const isReference = (text: string) => /^[A-Z0-9]{6,20}$/.test(text);

/** Spaces are dropped, so an ID copied in groups still matches. */
export function ReferenceInput(props: { value: string; onChange: (value: string) => void }) {
  return (
    <label>
      Transaction ID, from the payment message
      <input
        className="amount"
        inputMode="numeric"
        autoComplete="off"
        maxLength={40}
        value={props.value}
        onChange={(event) =>
          props.onChange(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20))
        }
      />
    </label>
  );
}

/** A manager lets a sale through without an ID, or with one that was used before. */
export function ManagerPass(props: {
  reason: string;
  /** Whether the ID can still be added from the order list. */
  canAddLater: boolean;
  /** The sale it is for, since each approval counts once. */
  saleId: string;
  disabled: boolean;
  onBack: () => void;
  onPass: (proof: { approval?: string; approvedBy?: string }) => Promise<void>;
}) {
  const { approvers, user } = useTill();
  const isManager = user.role === "manager" || user.role === "owner";
  const [approverId, setApproverId] = useState(String(approvers[0]?.id ?? ""));
  const [pin, setPin] = useState("");
  const { run, busy, error } = useAction();
  const approver = approvers.find((person) => String(person.id) === approverId);
  // The server checks the PIN, so offline the sale goes on and is marked instead.
  const isOnline = canAsk(useStore());
  const needsPin = !isManager && isOnline;
  const later = props.canAddLater
    ? " Add the ID from Orders when the message comes."
    : " Both orders keep the same ID.";

  return (
    <div className="cancel">
      <b>{props.reason}</b>
      <div className="soft">
        {needsPin
          ? "A manager can let this sale through with their PIN."
          : isOnline
            ? "You can let this sale through."
            : "The server can’t be asked now, so the sale is marked for a manager to check."}
        {later}
      </div>
      {needsPin && approvers.length === 0 && (
        <p>No manager has a PIN yet. The owner sets one in owner settings, under Users.</p>
      )}
      {needsPin && approvers.length > 1 && (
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
      {needsPin && approver && (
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
      {error && <p role="alert">{error}</p>}
      <button
        type="button"
        className="dark"
        disabled={props.disabled || busy || (needsPin && pin.length < 6)}
        onClick={() =>
          run(async () => {
            const id = needsPin ? approver!.id : null;
            await props.onPass(isOnline ? await approveMomo(props.saleId, id, pin) : {});
          })
        }
      >
        {needsPin && approver ? `Approve as ${approver.name}` : "Send to kitchen"}
      </button>
      <button type="button" disabled={busy} onClick={props.onBack}>
        Back to the ID
      </button>
    </div>
  );
}
