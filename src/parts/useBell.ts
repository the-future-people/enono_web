import { useEffect, useState } from "react";

const RING_AGAIN = 8_000;
/** Seconds after the start, and pitch. */
const NOTES = [
  [0, 880],
  [0.22, 1175],
  [0.6, 880],
  [0.82, 1175],
] as const;

let audio: AudioContext | null = null;

/** Browsers keep a page silent until someone touches it, such as after a reload. */
export const wake = () => void audio?.resume();

export function ring() {
  audio ??= new AudioContext();
  void audio.resume();
  for (const [after, pitch] of NOTES) {
    const start = audio.currentTime + after;
    const [tone, level] = [audio.createOscillator(), audio.createGain()];
    tone.frequency.value = pitch;
    level.gain.setValueAtTime(0.35, start);
    level.gain.exponentialRampToValueAtTime(0.001, start + 0.5);
    tone.connect(level).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.5);
  }
}

/** Ring at once when an order comes in, and again until none is new. Says if it can be heard. */
export function useBell(newOrders: number): { isMuted: boolean } {
  const [sound, setSound] = useState<"waking" | "on" | "muted">("waking");

  useEffect(() => {
    const context = (audio ??= new AudioContext());
    const check = () => setSound(context.state === "running" ? "on" : "muted");
    // Where sound is allowed it still takes a moment to start, which isn't worth a warning.
    const timer = setTimeout(check, 500);
    context.addEventListener("statechange", check);
    window.addEventListener("pointerdown", wake, true);
    window.addEventListener("pointerup", wake, true);
    return () => {
      clearTimeout(timer);
      context.removeEventListener("statechange", check);
      window.removeEventListener("pointerdown", wake, true);
      window.removeEventListener("pointerup", wake, true);
    };
  }, []);

  useEffect(() => {
    // Notes started while muted would all sound together at the first touch.
    if (!newOrders || sound !== "on") return;
    ring();
    const timer = setInterval(ring, RING_AGAIN);
    return () => clearInterval(timer);
  }, [newOrders, sound]);

  return { isMuted: sound === "muted" };
}
