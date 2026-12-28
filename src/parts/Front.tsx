import type { ReactNode } from "react";
import { useStore } from "../store";

/** The frame around every screen before the till: a welcome and a plate of jollof. */
export function Front({ small, children }: { small?: boolean; children: ReactNode }) {
  const { device } = useStore();
  return (
    <div className={`front ${small ? "small" : ""}`}>
      <div className="front-side">
        <div className="front-words">
          <strong>Akwaaba!</strong>
          <span>{device ? `Enono, ${device.info.branch}` : "Enono"}</span>
        </div>
        <img src="/jollof.webp" alt="" />
      </div>
      <main>{children}</main>
    </div>
  );
}

export function Face({ picture, large }: { picture?: string; large?: boolean }) {
  return (
    <span className={`face ${large ? "large" : ""}`}>
      {picture && <img src={`/food/${picture}.svg`} alt="" />}
    </span>
  );
}

export function Sign({ of }: { of: "done" | "device" }) {
  return (
    <span className="face large">
      <svg aria-hidden="true" viewBox="0 0 24 24">
        {of === "done" ? (
          <path d="M4.5 12.5l5 5L20 7" />
        ) : (
          <path d="M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 20h8M12 16v4" />
        )}
      </svg>
    </span>
  );
}
