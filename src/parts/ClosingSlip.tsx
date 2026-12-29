import { faceOf, PIECES, sumOf } from "../cash";
import { dateOf, shortDay, type DayShift } from "../day";
import { cedis } from "../money";
import { firstName, METHOD_NAMES, time } from "../words";
import type { Shift } from "../types";

const NTH = ["First count", "Second count", "Third count"];

/** The end of a shift on one slip, the same for the cashier and the manager. */
export function ClosingSlip({
  shift,
  taken,
}: {
  shift: DayShift;
  taken?: NonNullable<Shift["result"]>;
}) {
  const { closed, closing } = shift;
  if (!closed) return null;
  const isEarlier = dateOf(shift.openedAt) < dateOf(closed.at);
  const difference = closed.counted - closed.expected;
  const counts = closing?.counts ?? [];
  const last = counts.at(-1);
  return (
    <div className="slip">
      <div className="rows">
        <Line
          name="Opened"
          value={`${isEarlier ? `${shortDay(dateOf(shift.openedAt))}, ` : ""}${time(shift.openedAt)}`}
        />
        <Line name="Closed" value={time(closed.at)} />
        {taken &&
          (["cash", "momo", "card"] as const).map((method) => (
            <Line
              key={method}
              name={`${METHOD_NAMES[method]} sales`}
              value={cedis(taken.taken[method])}
            />
          ))}
        {taken && taken.expenses > 0 && (
          <Line name="Paid out of the drawer" value={cedis(-taken.expenses)} />
        )}
        <Line name="Starting cash" value={cedis(shift.openingFloat)} />
        <Line name="Cash there should be" value={cedis(closed.expected)} />
        {counts.length > 1 &&
          counts.map((cash, index) => (
            <Line
              key={index}
              name={NTH[index] ?? `Count ${index + 1}`}
              value={cedis(sumOf(cash))}
            />
          ))}
        {counts.length < 2 && <Line name="Cash counted" value={cedis(closed.counted)} />}
        <div className="rows-total">
          <span>{difference ? (difference < 0 ? "Short" : "Over") : "Cash matches"}</span>
          <span className={difference ? "bad" : "good"}>
            {difference ? cedis(Math.abs(difference)) : "Yes"}
          </span>
        </div>
      </div>
      {closed.by !== shift.name && <p>Counted by {firstName(closed.by)}</p>}
      {closed.why && <p>Reason: {closed.why}</p>}
      {closing?.reviewed && (
        <p>
          Looked at by {firstName(closing.reviewed.by)}, {time(closing.reviewed.at)}
          {closing.reviewed.note && `: ${closing.reviewed.note}`}
        </p>
      )}
      {closing && (
        <div className="rows">
          <Line name="Left in the drawer" value={cedis(closing.left)} />
          <Line name="For the manager" value={cedis(closing.handedOver)} />
          {closing.handedOver > 0 && (
            <div>
              <span>
                {closing.received
                  ? `Received by ${firstName(closing.received.by)}, ${time(closing.received.at)}`
                  : "Has the manager received it?"}
              </span>
              <span className={closing.received ? "" : "tag"}>
                {closing.received ? cedis(closing.received.amount) : "Not yet"}
              </span>
            </div>
          )}
        </div>
      )}
      {last && (
        <details>
          <summary>Notes and coins counted</summary>
          <div className="rows">
            {PIECES.filter((piece) => last[piece.key]).map((piece) => (
              <Line
                key={piece.key}
                name={`${last[piece.key]} × ${faceOf(piece.value)} ${piece.value < 100 ? "coin" : `cedi ${piece.kind}`}`}
                value={cedis(piece.value * last[piece.key]!)}
              />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

const Line = ({ name, value }: { name: string; value: string }) => (
  <div>
    <span>{name}</span>
    <span>{value}</span>
  </div>
);
