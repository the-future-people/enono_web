import { useEffect, useRef, useState } from "react";
import { COINS, faceOf, keyOf, NOTES, type Cash, type Kind } from "../cash";
import { cedis } from "../money";

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

/** How many of each. Tap a note, type how many, then Next goes to the one after it. */
export function CashCount(props: { kind: Kind; cash: Cash; onChange: (cash: Cash) => void }) {
  const { kind, cash } = props;
  const values = kind === "note" ? NOTES : COINS;
  const [at, setAt] = useState(0);
  // The first number typed on a line replaces what was there.
  const isFresh = useRef(true);
  const now = useRef(cash);
  now.current = cash;
  const go = (place: number) => {
    isFresh.current = true;
    setAt(place);
  };
  const put = (count: number) => {
    now.current = { ...now.current, [keyOf(kind, values[at]!)]: count };
    props.onChange(now.current);
  };
  const press = (digit: string) => {
    const before = isFresh.current ? 0 : (now.current[keyOf(kind, values[at]!)] ?? 0);
    const next = before * 10 + Number(digit);
    isFresh.current = false;
    if (next <= 9999) put(next);
  };
  const erase = () => {
    isFresh.current = false;
    put(Math.floor((now.current[keyOf(kind, values[at]!)] ?? 0) / 10));
  };
  const next = () => go((at + 1) % values.length);

  // Some tills have a keyboard.
  const onKey = useRef((_: KeyboardEvent) => {});
  onKey.current = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^\d$/.test(event.key)) press(event.key);
    else if (event.key === "Backspace") erase();
    else if (event.key === "ArrowDown") next();
    else if (event.key === "ArrowUp") go((at + values.length - 1) % values.length);
  };
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey.current(event);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  return (
    <div className="cash-count">
      <div className="cash-pieces" role="group" aria-label={kind === "note" ? "Notes" : "Coins"}>
        {values.map((value, place) => {
          const count = cash[keyOf(kind, value)];
          return (
            <button
              type="button"
              key={value}
              className={`cash-piece is-${kind}`}
              aria-pressed={place === at}
              aria-label={`${faceOf(value)} ${value < 100 ? "" : "cedi "}${kind}, ${count ?? 0} counted`}
              onClick={() => go(place)}
            >
              <i>{faceOf(value)}</i>
              <span>
                <b>{count ?? "–"}</b>
                <small>{count !== undefined ? cedis(count * value) : "how many?"}</small>
              </span>
            </button>
          );
        })}
      </div>
      <div className="keys">
        {DIGITS.map((digit) => (
          <button type="button" key={digit} onClick={() => press(digit)}>
            {digit}
          </button>
        ))}
        <button type="button" className="erase" aria-label="Delete the last number" onClick={erase}>
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7zM12 9.5l5 5M17 9.5l-5 5" />
          </svg>
        </button>
        <button type="button" onClick={() => press("0")}>
          0
        </button>
        <button type="button" className="key-next" onClick={next}>
          Next {kind}
        </button>
      </div>
    </div>
  );
}
