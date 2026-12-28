/** The colours of each plate: the main food, what lies on it, and the garnish. */
const PLATES: Record<string, [string, string, string]> = {
  tomato_rice: ["#d9481c", "#8a3f12", "#3f7d2c"],
  waakye: ["#6b2f22", "#f6e6d2", "#a3141f"],
  white_rice: ["#fbf3e2", "#c23a1a", "#3f7d2c"],
  grilled_fish: ["#efe0bd", "#8d8b86", "#a3141f"],
  soup: ["#c8501f", "#f1dfb4", "#7a3412"],
  plantain: ["#e79a12", "#a65c08", "#6b2f22"],
  salad: ["#dfe8b0", "#f3f0dc", "#e06a1b"],
  red_drink: ["#6a1135", "#a11e55", "#d25a8a"],
  water: ["#cfe6f2", "#eaf6fc", "#8fc3de"],
  dark_drink: ["#3a1c10", "#6b3a20", "#c98a4b"],
};

export function Plate({ picture }: { picture: string }) {
  const food = PLATES[picture];
  return (
    <svg aria-hidden="true" width="60" height="60" viewBox="0 0 60 60">
      <circle cx="30" cy="31" r="28" fill="#e4d9de" />
      <circle cx="30" cy="29" r="28" fill="#fff" stroke="#d9cdd3" />
      {food ? (
        <>
          <circle cx="30" cy="29" r="21" fill={food[0]} />
          <path d="M18 30c0-8 6-13 13-12s9 7 6 11-8 2-10 6-9 3-9-5z" fill={food[1]} />
          <circle cx="39" cy="36" r="5" fill={food[2]} />
        </>
      ) : (
        <circle cx="30" cy="29" r="19" fill="none" stroke="#d9cdd3" />
      )}
    </svg>
  );
}
