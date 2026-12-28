const SHAPES = {
  list: "M6 3h12a1 1 0 0 1 1 1v17l-3-2-2 2-2-2-2 2-2-2-3 2V4a1 1 0 0 1 1-1zM9 8h6M9 12h6",
  flame:
    "M12 2.5c1 4 5.5 6 5.5 11a5.5 5.5 0 0 1-11 0c0-2.5 1.2-4 2.3-5.2.3 1.7 1 2.5 1.9 2.9C10.3 8 10.5 5 12 2.5z",
  pot: "M4 10h16v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3zM1.5 12H4M20 12h2.5M9 7c-1.5-1.5 1.5-2.5 0-4.5M14 7c-1.5-1.5 1.5-2.5 0-4.5",
  check: "M4 13l5.5 5.5L20.5 6.5",
  bell: "M6 17V11a6 6 0 0 1 12 0v6l1.5 1.5h-15zM10 21.5h4M12 5V2.5",
  clock: "M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7v5.5l3.5 2",
  plate:
    "M5.5 12a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0M2 4v16M22 4v16",
  bag: "M5 8h14l1 13H4zM8.5 11V6.5a3.5 3.5 0 0 1 7 0V11",
  stop: "M2.5 12a9.5 9.5 0 1 0 19 0a9.5 9.5 0 1 0-19 0M8 8l8 8M16 8l-8 8",
  sound: "M4 9.5v5h3.5L13 19V5L7.5 9.5zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11",
  back: "M8 5L3.5 9.5 8 14M4 9.5h10a5.5 5.5 0 0 1 0 11h-4",
  note: "M4 4h16v12h-9l-5 4.5V16H4z",
  offline:
    "M3 3l18 18M2.5 9a14 14 0 0 1 5-3M11 5a14 14 0 0 1 10.5 4M6 13a9 9 0 0 1 4-2.3M15 11.5a9 9 0 0 1 3 1.5M9.5 16.5a4 4 0 0 1 5 0",
};

export type IconName = keyof typeof SHAPES;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" aria-hidden="true" viewBox="0 0 24 24">
      <path d={SHAPES[name]} />
    </svg>
  );
}
