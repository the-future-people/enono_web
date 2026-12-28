import { useRef, useState } from "react";
import { messageOf } from "../api";

/** Run something slow once at a time, and hold on to its error for the screen to show. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);

  async function run(action: () => Promise<unknown>) {
    // A ref, because two quick taps both arrive before the button is redrawn.
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return { run, busy, error };
}
