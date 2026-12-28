import { useEffect, useRef, useState } from "react";
import { messageOf } from "../api";
import type { Person } from "../types";
import { Face } from "./Front";

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

/** Large number keys. It answers by itself on the last number, so there is nothing to confirm. */
export function PinPad(props: {
  person: Person;
  length: 4 | 6;
  message: string;
  /** Why they are here again, such as two new PINs that didn't match. */
  problem?: string;
  onPin: (pin: string) => Promise<unknown> | void;
  leave: { label: string; onClick: () => void };
  onForgot?: () => void;
}) {
  const { person, length, leave } = props;
  const [pin, setPin] = useState("");
  const [error, setError] = useState(props.problem ?? "");
  const [busy, setBusy] = useState(false);
  // A ref, because quick taps arrive before the screen is redrawn.
  const typed = useRef("");

  function show(next: string) {
    typed.current = next;
    setPin(next);
  }

  async function press(digit: string) {
    if (typed.current.length >= length) return;
    show(typed.current + digit);
    setError("");
    if (typed.current.length < length) return;
    setBusy(true);
    try {
      await props.onPin(typed.current);
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      show("");
      setBusy(false);
    }
  }

  function erase() {
    if (typed.current.length < length) show(typed.current.slice(0, -1));
  }

  // Some tills have a keyboard.
  const onKey = useRef((_: KeyboardEvent) => {});
  onKey.current = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^\d$/.test(event.key)) void press(event.key);
    else if (event.key === "Backspace") erase();
  };
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey.current(event);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  return (
    <section className="pin">
      <div className="pin-head">
        <Face picture={person.picture} />
        <h1>{person.name}</h1>
        <button onClick={leave.onClick}>{leave.label}</button>
      </div>
      <div>
        <div
          className={`dots ${error ? "wrong" : ""}`}
          role="img"
          aria-label={`${pin.length} of ${length} numbers entered`}
        >
          {Array.from({ length }, (_, place) => (
            <span key={place} className={place < pin.length ? "full" : ""} />
          ))}
        </div>
        <p role="status" className={error ? "bad" : ""}>
          {error || (busy ? "Checking…" : props.message)}
        </p>
      </div>
      <div className="keys">
        {DIGITS.map((digit) => (
          <button key={digit} disabled={busy} onClick={() => press(digit)}>
            {digit}
          </button>
        ))}
        <button className="zero" disabled={busy} onClick={() => press("0")}>
          0
        </button>
        <button className="erase" aria-label="Delete the last number" disabled={busy} onClick={erase}>
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7zM12 9.5l5 5M17 9.5l-5 5" />
          </svg>
        </button>
      </div>
      {props.onForgot && (
        <button className="link" onClick={props.onForgot}>
          Forgot PIN?
        </button>
      )}
    </section>
  );
}
