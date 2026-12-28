import { useLayoutEffect, useRef } from "react";

const EASE = "cubic-bezier(.2, 0, 0, 1)";

function animate(element: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  return element.animate(frames, { easing: EASE, ...options });
}

/** Lift a card away, before its order goes to another list. */
export async function leave(card: Element | null) {
  const animation =
    card &&
    animate(card, [{ opacity: 1 }, { opacity: 0, transform: "translateY(-24px)" }], {
      duration: 220,
      fill: "forwards",
    });
  // It ends early if the card is taken off the page meanwhile, which is fine.
  await animation?.finished.catch(() => {});
}

/** Bring cards in from the side when the list changes, and close the gaps when one leaves. */
export function useGlide(list: number) {
  const grid = useRef<HTMLDivElement>(null);
  const last = useRef<{ list: number; width: number; places: Map<Element, [number, number]> }>(null);

  useLayoutEffect(() => {
    const cards = [...grid.current!.children] as HTMLElement[];
    const width = grid.current!.offsetWidth;
    const places = new Map(
      cards.map((card): [Element, [number, number]] => [card, [card.offsetLeft, card.offsetTop]]),
    );
    const before = last.current;
    last.current = { list, width, places };
    // Turning the tablet moves everything, and nothing needs to be shown then.
    if (!before || before.width !== width) return;
    const turned = before.list !== list;
    for (const [card, [left, top]] of places) {
      const old = before.places.get(card);
      if (turned || !old) {
        const from = turned ? `translateX(${list > before.list ? 28 : -28}px)` : "translateY(-16px)";
        animate(card, [{ opacity: 0, transform: from }, { opacity: 1 }], { duration: 280 });
      } else if (old[0] !== left || old[1] !== top) {
        const from = `translate(${old[0] - left}px, ${old[1] - top}px)`;
        animate(card, [{ transform: from }, { transform: "none" }], { duration: 300 });
      }
    }
  });

  return grid;
}

/** A small bump when a count goes up. */
export function useBump(count: number) {
  const badge = useRef<HTMLElement>(null);
  const last = useRef(count);
  useLayoutEffect(() => {
    if (count > last.current) {
      const scales = [1, 1.18, 1].map((size) => ({ transform: `scale(${size})` }));
      animate(badge.current!, scales, { duration: 320, easing: "ease-in-out" });
    }
    last.current = count;
  }, [count]);
  return badge;
}
