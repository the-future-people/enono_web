import { useState } from "react";
import { useAction } from "../parts/useAction";
import { signIn } from "../store";
import type { User } from "../types";

/** With "again", only the same person may sign in: their sales may still be waiting here. */
export function SignIn({ again, onDone }: { again?: User; onDone: () => void }) {
  const [username, setUsername] = useState(again?.username ?? "");
  const [password, setPassword] = useState("");
  const { run, busy, error } = useAction();
  return (
    <main className="sign-in">
      <form
        className="card"
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            await signIn(username.trim(), password);
            onDone();
          });
        }}
      >
        <img src="/icon.svg" alt="" width="64" height="64" />
        <h1>{again ? `Welcome back, ${again.name}` : "Sign in to Enono"}</h1>
        <label>
          Username
          <input
            required
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            readOnly={!!again}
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
      </form>
    </main>
  );
}
