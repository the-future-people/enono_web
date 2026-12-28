import { useState } from "react";
import { Front, Sign } from "../parts/Front";
import { Toggle } from "../parts/Toggle";
import { useAction } from "../parts/useAction";
import { approveDevice, cancelApproval, startApproval, type Approval } from "../store";
import type { DeviceInfo } from "../types";
import { OwnerForm } from "./SignIn";

const KINDS: [DeviceInfo["kind"], string][] = [
  ["till", "Till"],
  ["kitchen", "Kitchen screen"],
];

/** PINs only work on devices the owner has approved, which happens here, once. */
export function NewDevice() {
  const [step, setStep] = useState<"new" | "owner">("new");
  const [approval, setApproval] = useState<Approval | null>(null);

  function restart() {
    if (approval) void cancelApproval(approval);
    setApproval(null);
    setStep("new");
  }

  return (
    <Front small>
      {approval ? (
        <Details approval={approval} onCancel={restart} />
      ) : step === "owner" ? (
        <OwnerForm onSubmit={async (...entered) => setApproval(await startApproval(...entered))}>
          <button type="button" className="link" onClick={restart}>
            Go back
          </button>
        </OwnerForm>
      ) : (
        <section className="step">
          <Sign of="device" />
          <h1>This device is new</h1>
          <p>The owner must approve it before staff can sign in here.</p>
          <button className="main" onClick={() => setStep("owner")}>
            Owner sign in
          </button>
        </section>
      )}
    </Front>
  );
}

function Details({ approval, onCancel }: { approval: Approval; onCancel: () => void }) {
  const { branches } = approval;
  const [name, setName] = useState("");
  const [kind, setKind] = useState<DeviceInfo["kind"]>("till");
  const [branch, setBranch] = useState(String(branches[0]?.id ?? ""));
  const { run, busy, error } = useAction();
  return (
    <form
      className="step"
      onSubmit={(event) => {
        event.preventDefault();
        void run(() => approveDevice(approval, { name: name.trim(), kind, branch: Number(branch) }));
      }}
    >
      <h1>Approve this device</h1>
      <label>
        What do you call it?
        <input
          required
          autoComplete="off"
          maxLength={60}
          placeholder="Front till"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <div>
        <b>What is it for?</b>
        <Toggle label="What is it for?" className="wide" value={kind} options={KINDS} onChange={setKind} />
      </div>
      {branches.length > 1 && (
        <div>
          <b>Where is it?</b>
          <Toggle
            label="Where is it?"
            value={branch}
            options={branches.map((place): [string, string] => [String(place.id), place.name])}
            onChange={setBranch}
          />
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="main" disabled={busy || !name.trim()}>
        Approve device
      </button>
      <button type="button" className="link" onClick={onCancel}>
        Cancel
      </button>
    </form>
  );
}
