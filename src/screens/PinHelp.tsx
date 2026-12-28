import { useState } from "react";
import { Face, Sign } from "../parts/Front";
import { PinPad } from "../parts/PinPad";
import { useAction } from "../parts/useAction";
import { isEasy } from "../pin";
import { helpWithPin, useStore } from "../store";
import type { Person, Staff } from "../types";
import { NameButton } from "./SignIn";

/** What they need help with. "new" is someone who has never had a PIN. */
export type Why = "locked" | "forgot" | "new";

type Step =
  | { at: "why" | "who" | "choose" | "saved" | "unlocked" }
  | { at: "manager"; manager: Person }
  | { at: "new"; problem?: string }
  | { at: "again"; first: string };

/** A manager unlocks someone, or stays with them while they pick a new PIN. */
export function PinHelp(props: {
  person: Staff;
  why: Why;
  onBack: () => void;
  onDone: () => void;
}) {
  const { person, why, onDone } = props;
  const managers = useStore().device?.info.managers ?? [];
  const [step, setStep] = useState<Step>({ at: why === "forgot" ? "who" : "why" });
  const [manager, setManager] = useState({ id: 0, pin: "" });
  const { run, busy, error } = useAction();
  const cancel = { label: "Cancel", onClick: props.onBack };

  switch (step.at) {
    case "why":
      return (
        <section className="step">
          <Face large picture={person.picture} />
          <h1>{why === "locked" ? `${person.name} is locked` : `${person.name} needs a PIN`}</h1>
          <p>
            {why === "locked"
              ? "The PIN was wrong five times. Ask a manager to help you."
              : "Ask a manager to help you pick one."}
          </p>
          <button className="main" onClick={() => setStep({ at: "who" })}>
            A manager is here
          </button>
          <button className="link" onClick={props.onBack}>
            Back to names
          </button>
        </section>
      );
    case "who":
      return (
        <section className="step">
          <h1>Which manager is here?</h1>
          {managers.length ? (
            <p>Hand the till to a manager.</p>
          ) : (
            <p>No manager has a manager PIN yet. The owner sets one in owner settings, under Users.</p>
          )}
          {managers.map((other) => (
            <NameButton
              key={other.id}
              person={other}
              onClick={() => setStep({ at: "manager", manager: other })}
            />
          ))}
          <button className="link" onClick={props.onBack}>
            Go back
          </button>
        </section>
      );
    case "manager":
      return (
        <PinPad
          key="manager"
          person={step.manager}
          length={6}
          message="Enter your 6-number manager PIN"
          onPin={async (pin) => {
            const checked = { id: step.manager.id, pin };
            await helpWithPin(checked, person);
            setManager(checked);
            setStep({ at: why === "new" ? "new" : "choose" });
          }}
          leave={cancel}
        />
      );
    case "choose":
      return (
        <section className="step">
          <Face large picture={person.picture} />
          <h1>Help {person.name} sign in</h1>
          <p>Does {person.name} remember their PIN?</p>
          {error && <p role="alert">{error}</p>}
          <button
            className="main"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await helpWithPin(manager, person, { action: "unlock" });
                setStep({ at: "unlocked" });
              })
            }
          >
            Yes, just unlock
          </button>
          <button className="other" disabled={busy} onClick={() => setStep({ at: "new" })}>
            No, set a new PIN
          </button>
          <button className="link" onClick={props.onBack}>
            Cancel
          </button>
        </section>
      );
    case "new":
      return (
        <PinPad
          key={`new ${step.problem}`}
          person={person}
          length={4}
          message="Pick a new 4-number PIN"
          problem={step.problem}
          onPin={(first) => {
            if (isEasy(first)) throw new Error("Too easy to guess. Pick another.");
            setStep({ at: "again", first });
          }}
          leave={cancel}
        />
      );
    case "again":
      return (
        <PinPad
          key="again"
          person={person}
          length={4}
          message="Enter the new PIN once more"
          onPin={async (newPin) => {
            if (newPin !== step.first) {
              setStep({ at: "new", problem: "They did not match. Start again." });
              return;
            }
            await helpWithPin(manager, person, { action: "new_pin", newPin });
            setStep({ at: "saved" });
          }}
          leave={cancel}
        />
      );
    case "saved":
    case "unlocked":
      return (
        <section className="step">
          <Sign of="done" />
          <h1>{step.at === "saved" ? "New PIN saved" : `${person.name} is unlocked`}</h1>
          <p>
            {step.at === "unlocked"
              ? `${person.name} can sign in with the same PIN and gets five new tries.`
              : `${person.name} can sign in now.${why === "new" ? "" : " The old PIN has stopped working."}`}
          </p>
          <button className="main" onClick={onDone}>
            Go to names
          </button>
        </section>
      );
  }
}
