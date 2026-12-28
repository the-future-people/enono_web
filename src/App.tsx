import { useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { useAction } from "./parts/useAction";
import { Kitchen } from "./screens/Kitchen";
import { Orders } from "./screens/Orders";
import { Sell } from "./screens/Sell";
import { ShiftScreen } from "./screens/Shift";
import { SignIn } from "./screens/SignIn";
import { retryTurnedDown, signOut, turnedDown, useStore, waiting } from "./store";
import { ROLE_NAMES } from "./words";

type Screen = "sell" | "orders" | "shift" | "kitchen";

const HOUR = 60 * 60 * 1000;

export function App() {
  const store = useStore();
  const {
    needRefresh: [updateReady],
    updateServiceWorker,
  } = useRegisterSW({
    // A till can stay open for days, so look for new versions now and then.
    onRegisteredSW: (_url, worker) => {
      if (worker) setInterval(() => void worker.update().catch(() => {}), HOUR);
    },
  });
  const [picked, setScreen] = useState<Screen>("sell");
  const [signingInAgain, setSigningInAgain] = useState(false);
  const { session, start } = store;

  if (store.loading) return null;
  if (!session || (store.expired && (signingInAgain || !start))) {
    return <SignIn again={session?.user} onDone={() => setSigningInAgain(false)} />;
  }
  if (!start) return <Starting />;

  const { role } = session.user;
  const screen = role === "kitchen" ? "kitchen" : picked;
  const tabs: [Screen, string][] = [
    ["sell", "Sell"],
    ["orders", "Orders"],
    ["shift", "Shift"],
  ];
  if (role === "manager" || role === "owner") tabs.push(["kitchen", "Kitchen"]);

  return (
    <div className="app">
      <header className="top">
        <div className="top-name">
          <strong>{role === "kitchen" ? "Kitchen" : "Till"}</strong>
          <span>{start.branch.name}</span>
        </div>
        <nav aria-label="Screens">
          {role !== "kitchen" &&
            tabs.map(([key, name]) => (
              <button
                key={key}
                aria-current={screen === key ? "page" : undefined}
                onClick={() => setScreen(key)}
              >
                {name}
              </button>
            ))}
        </nav>
        <Person />
      </header>
      {updateReady && (
        <div className="notice" role="status">
          <span>A new version is ready. Finish this order first.</span>
          <button onClick={() => updateServiceWorker(true)}>Update now</button>
        </div>
      )}
      <Notices onSignIn={() => setSigningInAgain(true)} />
      {role !== "kitchen" && (
        // Kept in place while hidden, so a half-built order survives a look elsewhere.
        <main hidden={screen !== "sell"}>
          <Sell onOpenShift={() => setScreen("shift")} />
        </main>
      )}
      {screen !== "sell" && (
        <main>
          {screen === "orders" && <Orders />}
          {screen === "shift" && <ShiftScreen />}
          {screen === "kitchen" && <Kitchen />}
        </main>
      )}
    </div>
  );
}

function Person() {
  const { user } = useStore().session!;
  const { run, busy, error } = useAction();
  return (
    <div className="person">
      <span>
        {user.name}, {ROLE_NAMES[user.role]}
      </span>
      <button disabled={busy} onClick={() => run(signOut)}>
        Sign out
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

function Notices({ onSignIn }: { onSignIn: () => void }) {
  const store = useStore();
  const { run, busy } = useAction();
  const kitchen = store.session!.user.role === "kitchen";
  const unsent = waiting(store).length;
  const failed = turnedDown(store);
  const goOn = kitchen
    ? "New orders can't come in until it is back."
    : `You can keep selling.${unsent ? ` ${sales(unsent)} saved here to send.` : ""}`;

  return (
    <div role="status">
      {store.expired ? (
        <div className="notice">
          <span>
            <b>Your sign-in has run out.</b> {kitchen ? "" : goOn}
          </span>
          <button onClick={onSignIn}>Sign in again</button>
        </div>
      ) : (
        !store.online && (
          <div className="notice">
            <span>
              <b>No connection.</b> {goOn}
            </span>
          </div>
        )
      )}
      {failed.length > 0 && (
        <div className="notice bad">
          <span>
            <b>{sales(failed.length)} not accepted:</b> {failed[0]!.error} Still saved here.
          </span>
          <button disabled={busy} onClick={() => run(retryTurnedDown)}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}

const sales = (count: number) => `${count} ${count === 1 ? "sale" : "sales"}`;

function Starting() {
  const { online } = useStore();
  const { run, busy, error } = useAction();
  return (
    <div className="centre">
      <p>
        {online
          ? "Getting the menu. If this stays here, ask the owner to set your branch."
          : "Connect to the internet to get the menu."}
      </p>
      <button disabled={busy} onClick={() => run(signOut)}>
        Sign out
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
