/** Pick one from a few, as large buttons. */
export function Toggle<T extends string>(props: {
  label: string;
  className?: string;
  value: T | null;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={props.label} className={`toggle ${props.className ?? ""}`}>
      {props.options.map(([value, text]) => (
        <button
          type="button"
          key={value}
          aria-pressed={props.value === value}
          onClick={() => props.onChange(value)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
