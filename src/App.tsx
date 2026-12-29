import { useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { Face } from "./parts/Front";
import { Icon, type IconName } from "./parts/Icon";
import { useAction } from "./parts/useAction";
import { useNow } from "./parts/useNow";
import { Kitchen, KitchenBar } from "./screens/Kitchen";
import { DayNotice, DayScreen, ShiftNotice } from "./screens/Day";
import { Orders } from "./screens/Orders";
import { Sell } from "./screens/Sell";
import { ShiftScreen } from "./screens/Shift";
import { SignIn } from "./screens/SignIn";
import { Akwaaba, WelcomeBack } from "./screens/Welcome";
import {
  lockIfIdle,
  noteUse,
  retryTurnedDown,
  signOut,
  turnedDown,
  useStore,
  waiting,
} from "./store";
import { firstName, ROLE_TITLES, time } from "./words";

type Screen = "sell" | "orders" | "shift" | "kitchen" | "day";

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
  const [closingFor, setClosingFor] = useState<string | null>(null);
  const [dayShown, setDayShown] = useState<string | null>(null);
  const [dayKey, setDayKey] = useState(0);
  const [signingInAgain, setSigningInAgain] = useState(false);
  const { session, start } = store;
  const inUse = !!session && !session.locked;
  useIdleLock(inUse);

  if (store.loading) return null;
  if (!session || session.locked || (store.expired && (signingInAgain || !start))) {
    return <SignIn onDone={() => setSigningInAgain(false)} />;
  }
  if (!start) return <Akwaaba />;
  // Cooks see only the kitchen, and so does anyone on a kitchen screen.
  const onlyKitchen = session.user.role === "kitchen" || store.device?.info.kind === "kitchen";
  if (store.resumed && !onlyKitchen) return <WelcomeBack />;

  const { role } = session.user;
  const openDay = () => {
    setClosingFor(start.unclosed ?? null);
    setDayKey((key) => key + 1);
    setScreen("day");
  };
  const screen = onlyKitchen ? "kitchen" : picked;
  const tabs: [Screen, string, IconName][] = [
    ["sell", "Sell", "plate"],
    ["orders", "Orders", "list"],
    ["shift", "Shift", "clock"],
    ["day", "Day", "day"],
  ];
  if (role === "manager" || role === "owner") tabs.push(["kitchen", "Kitchen", "pot"]);

  return (
    <div className={`app ${screen === "kitchen" ? "in-kitchen" : ""}`}>
      {onlyKitchen ? (
        <KitchenBar />
      ) : (
        <header className="bar top">
          <TopName place={start.branch.name} />
          <nav aria-label="Screens">
            {tabs.map(([key, name, icon]) => (
              <button
                key={key}
                aria-current={screen === key ? "page" : undefined}
                onClick={() => {
                  setClosingFor(null);
                  setDayShown(null);
                  setScreen(key);
                }}
              >
                <Icon name={icon} />
                {name}
              </button>
            ))}
          </nav>
          <Clock />
          <Leave />
        </header>
      )}
      {updateReady && (
        <div className="notice" role="status">
          <span>A new version is ready. {!onlyKitchen && "Finish this order first."}</span>
          <button onClick={() => updateServiceWorker(true)}>Update now</button>
        </div>
      )}
      {!onlyKitchen && <DayNotice onOpen={openDay} />}
      {!onlyKitchen && screen !== "day" && (
        <ShiftNotice
          onOpen={(date) => {
            setClosingFor(null);
            setDayShown(date);
            setScreen("day");
          }}
        />
      )}
      <Notices inKitchen={screen === "kitchen"} onSignIn={() => setSigningInAgain(true)} />
      {!onlyKitchen && (
        // Kept in place while hidden, so a half-built order survives a look elsewhere.
        <main hidden={screen !== "sell"}>
          <Sell key={session.user.id} onOpenShift={() => setScreen("shift")} />
        </main>
      )}
      {screen !== "sell" && (
        <main>
          {screen === "orders" && <Orders />}
          {screen === "shift" && <ShiftScreen />}
          {screen === "kitchen" && <Kitchen />}
          {screen === "day" && (
            <DayScreen
              key={dayKey}
              closeDay={closingFor}
              date={dayShown}
              onShift={() => setScreen("shift")}
            />
          )}
        </main>
      )}
    </div>
  );
}

/** Note every touch and key press, and lock the till once they stop. */
function useIdleLock(inUse: boolean) {
  useEffect(() => {
    if (!inUse) return;
    let last = 0;
    const note = () => {
      if (Date.now() - last < 1_000) return;
      last = Date.now();
      noteUse();
    };
    // Straight away too, for a tablet that wakes up after a long sleep.
    const check = () => void (document.hidden || lockIfIdle());
    const timer = setInterval(check, 1_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pointerdown", note, true);
    window.addEventListener("keydown", note, true);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pointerdown", note, true);
      window.removeEventListener("keydown", note, true);
    };
  }, [inUse]);
}

function TopName({ place }: { place: string }) {
  const { session, device } = useStore();
  const { user } = session!;
  const picture = device?.info.staff.find((person) => person.id === user.id)?.picture;
  return (
    <>
      {picture && <Face picture={picture} />}
      <div className="bar-who">
        <strong>{firstName(user.name)}</strong>
        <h1>
          {ROLE_TITLES[user.role]}, {place}
        </h1>
      </div>
    </>
  );
}

function Clock() {
  return <time>{time(new Date(useNow()).toISOString())}</time>;
}

function Leave() {
  const { run, busy, error } = useAction();
  return (
    <>
      <button disabled={busy} onClick={() => run(signOut)}>
        Sign out
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

function Notices({ inKitchen, onSignIn }: { inKitchen: boolean; onSignIn: () => void }) {
  const store = useStore();
  const { run, busy } = useAction();
  const unsent = waiting(store).length;
  const failed = turnedDown(store);
  const goOn = `You can keep selling.${unsent ? ` ${sales(unsent)} saved here to send.` : ""}`;

  return (
    <div role="status">
      {store.expired ? (
        <div className="notice">
          <span>
            <b>Your sign-in has run out.</b> {inKitchen ? "New orders will not show here." : goOn}
          </span>
          <button onClick={onSignIn}>Sign in again</button>
        </div>
      ) : (
        // The kitchen says so itself, in its own words.
        !store.online &&
        !inKitchen && (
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
