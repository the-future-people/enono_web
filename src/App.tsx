import { useEffect, useState } from "react";
import { API_URL, getHealth, type Health } from "./api";

// A connection check that stands in until the mockup is approved.
export function App() {
  const [health, setHealth] = useState<Health>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getHealth(controller.signal)
      .then(setHealth)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);

  return (
    <main>
      <h1>Enono</h1>
      {health ? (
        <p>React is talking to Django, and Django is using {health.database}.</p>
      ) : failed ? (
        <p role="alert">React is running, but Django at {API_URL} did not answer correctly.</p>
      ) : (
        <p>Checking the server…</p>
      )}
    </main>
  );
}
