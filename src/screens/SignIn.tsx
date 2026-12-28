import { useState, type ReactNode } from "react";
import { Face, Front } from "../parts/Front";
import { PinPad } from "../parts/PinPad";
import { useAction } from "../parts/useAction";
import { lockedHere, signIn, signInWithPin, unlock, useStore } from "../store";
import type { Person, Staff } from "../types";
import { firstName, ROLE_TITLES } from "../words";
import { NewDevice } from "./NewDevice";
import { PinHelp, type Why } from "./PinHelp";

type View =
  | { at: "names" | "owner" }
  | { at: "pin"; id: number }
  | { at: "help"; id: number; why: Why };

/** Tap your name, then enter your PIN. Also what a locked till shows. */
export function SignIn({ onDone }: { onDone: () => void }) {
  const store = useStore();
  const { device, session, draft } = store;
  // Whoever was using the till goes straight to their PIN.
  const [view, setView] = useState<View>(() => {
    if (!session) return { at: "names" };
    return session.user.role === "owner" ? { at: "owner" } : { at: "pin", id: session.user.id };
  });
  const names = () => setView({ at: "names" });

  if (!device) return <NewDevice />;
  const { staff } = device.info;

  if (view.at === "owner") {
    return (
      <Front small>
        <OwnerForm onSubmit={(name, password) => signIn(name, password).then(onDone)}>
          <button type="button" className="link" onClick={names}>
            Back to staff names
          </button>
        </OwnerForm>
      </Front>
    );
  }

  const person = "id" in view && staff.find((other) => other.id === view.id);
  if (person) {
    const isLocked = person.locked || lockedHere(store, person.id);
    if (view.at === "pin" && (isLocked || !person.hasPin)) {
      // Help stays open until it is finished, though it changes both of these.
      setView({ at: "help", id: person.id, why: isLocked ? "locked" : "new" });
      return null;
    }
    if (view.at === "help") {
      const isForgotten = view.why === "forgot";
      return (
        <Front small>
          <PinHelp
            person={person}
            why={view.why}
            onBack={() => (isForgotten ? setView({ at: "pin", id: person.id }) : names())}
            onDone={names}
          />
        </Front>
      );
    }
    const isBack = session?.user.id === person.id;
    return (
      <Front small>
        <PinPad
          key={person.id}
          person={person}
          length={4}
          message={isBack ? "Enter your PIN to carry on" : "Enter your 4-number PIN"}
          onPin={(pin) => (isBack ? unlock(person, pin) : signInWithPin(person, pin)).then(onDone)}
          leave={{ label: "Not you?", onClick: names }}
          onForgot={() => setView({ at: "help", id: person.id, why: "forgot" })}
        />
      </Front>
    );
  }

  return (
    <Front>
      <section className="names">
        <h1>Tap your name</h1>
        {session && !!draft?.lines.length && (
          <p>{firstName(session.user.name)}’s order is kept for when they come back.</p>
        )}
        {staff.length === 0 && <p>The owner adds staff in owner settings.</p>}
        <div>
          {staff.map((other: Staff) => (
            <NameButton
              key={other.id}
              person={other}
              onClick={() => setView({ at: "pin", id: other.id })}
            />
          ))}
        </div>
        <button className="link" onClick={() => setView({ at: "owner" })}>
          Owner sign in
        </button>
      </section>
    </Front>
  );
}

export function NameButton({ person, onClick }: { person: Person; onClick: () => void }) {
  return (
    <button className="name" onClick={onClick}>
      <Face picture={person.picture} />
      <span>
        <b>{person.name}</b>
        <small>{ROLE_TITLES[person.role]}</small>
      </span>
    </button>
  );
}

export function OwnerForm(props: {
  onSubmit: (username: string, password: string) => Promise<unknown>;
  children: ReactNode;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const { run, busy, error } = useAction();
  return (
    <form
      className="step"
      onSubmit={(event) => {
        event.preventDefault();
        void run(() => props.onSubmit(username.trim(), password));
      }}
    >
      <h1>Owner sign in</h1>
      <label>
        Username
        <input
          required
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={username}
          onChange={(event) => setUsername(event.target.value)}
        />
      </label>
      <label>
        Password
        <input
          required
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="main" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
      {props.children}
    </form>
  );
}
