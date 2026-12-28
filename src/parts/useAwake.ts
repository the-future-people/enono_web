import { useEffect } from "react";

/** Keep the screen on: a tablet that goes to sleep can't ring for new orders. */
export function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let isOver = false;
    const hold = async () => {
      if (document.hidden) return;
      // Refused when the battery is low, and missing in older browsers.
      const got = await navigator.wakeLock?.request("screen").catch(() => undefined);
      if (isOver) void got?.release();
      else lock = got;
    };
    void hold();
    // The browser lets go whenever the page is hidden.
    document.addEventListener("visibilitychange", hold);
    return () => {
      isOver = true;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, []);
}
