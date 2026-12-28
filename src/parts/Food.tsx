/** Pictures named after the dish's picture on the menu. The rest are still drawings. */
const PHOTOS = new Set(["tomato_rice"]);
const DRAWINGS = new Set([
  "waakye",
  "white_rice",
  "grilled_fish",
  "soup",
  "plantain",
  "salad",
  "red_drink",
  "water",
  "dark_drink",
]);
const OPTIONS = ["chicken", "fish", "egg", "beef", "goat"];

export function Food({ picture, option }: { picture: string; option: string }) {
  const words = option.toLowerCase().split(/\W+/);
  const extra = OPTIONS.find((name) => words.includes(name));
  return (
    <span className="food">
      {PHOTOS.has(picture) && <img className="photo" src={`/dishes/${picture}.webp`} alt="" />}
      {DRAWINGS.has(picture) && <img src={`/dishes/${picture}.svg`} alt="" />}
      {extra && <img className="extra" src={`/dishes/${extra}.svg`} alt="" />}
    </span>
  );
}
