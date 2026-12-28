import { cedis, unitPrice } from "../money";
import { Face, Front } from "../parts/Front";
import { useAction } from "../parts/useAction";
import { carryOn, signOut, useStore } from "../store";
import { firstName } from "../words";

/** While the menu and orders arrive after signing in. */
export function Akwaaba() {
  const { online, session, device } = useStore();
  const { run, busy, error } = useAction();
  const { user } = session!;
  const person = device?.info.staff.find((other) => other.id === user.id);
  return (
    <Front small>
      <section className="step">
        {person && <Face large picture={person.picture} />}
        <h1>Akwaaba, {firstName(user.name)}</h1>
        <p>
          {online
            ? "Getting things ready. If this stays here, ask the owner to set your branch."
            : "Connect to the internet to get the menu."}
        </p>
        {error && <p role="alert">{error}</p>}
        <button className="link" disabled={busy} onClick={() => run(signOut)}>
          Sign out
        </button>
      </section>
    </Front>
  );
}

/** After a lock or a sign-in, when that person had an order open. */
export function WelcomeBack() {
  const { session, draft } = useStore();
  return (
    <Front small>
      <section className="step">
        <h1>Welcome back, {firstName(session!.user.name)}</h1>
        <p>Your order is still here.</p>
        <div className="rows">
          {draft?.lines.map((line) => (
            <div key={`${line.item.id}-${line.option?.id}`}>
              <b>
                {line.quantity} {line.item.name}
                {line.option && `, ${line.option.name.toLowerCase()}`}
              </b>
              <b>{cedis(unitPrice(line) * line.quantity)}</b>
            </div>
          ))}
        </div>
        <button className="main" onClick={carryOn}>
          Carry on with the order
        </button>
      </section>
    </Front>
  );
}
