import { useEffect, useRef, useState } from "react";
import { cedis, unitPrice } from "../money";
import type { MenuItem, TicketLine } from "../types";
import { Icon } from "./Icon";
import { Piece } from "./Food";

export type Choice = Omit<TicketLine, "quantity">;

/** What a dish comes with. The browser's own dialog handles focus and Escape. */
export function ItemPicker(props: {
  item: MenuItem;
  /** The line being changed, if it is already on the order. */
  line?: TicketLine;
  onPick: (choice: Choice) => void;
  onClose: () => void;
}) {
  const { item, line } = props;
  const [option, setOption] = useState(line?.option ?? null);
  const [extras, setExtras] = useState(line?.extras ?? []);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const choice = { item, option, extras };
  const needsOption = item.options.length > 0 && !option;

  // With nothing else to choose, one tap is enough.
  const isQuick = !item.extras.length && !line;

  return (
    <dialog
      ref={ref}
      className="picker"
      aria-labelledby="picker-title"
      onCancel={(event) => {
        event.preventDefault();
        props.onClose();
      }}
    >
      <div className="panel-head">
        <h2 id="picker-title">{item.name}</h2>
        <button className="plain" onClick={props.onClose}>
          Close
        </button>
      </div>
      {item.options.length > 0 && (
        <div role="group" aria-label="With">
          <h3>With</h3>
          <div className="pieces">
            {item.options.map((other) => (
              <button
                key={other.id}
                aria-pressed={other.id === option?.id}
                onClick={() => {
                  if (isQuick) props.onPick({ ...choice, option: other });
                  else setOption(other);
                }}
              >
                <Piece name={other.name} />
                <span>{other.name}</span>
                {other.extra > 0 && <small>+ {cedis(other.extra)}</small>}
              </button>
            ))}
          </div>
        </div>
      )}
      {item.extras.length > 0 && (
        <div role="group" aria-label="Extras">
          <h3>Extras, tick any</h3>
          <div className="extras">
            {item.extras.map((extra) => {
              const isOn = extras.some(({ id }) => id === extra.id);
              return (
                <button
                  key={extra.id}
                  role="checkbox"
                  aria-checked={isOn}
                  onClick={() =>
                    // In the menu's order, however they were tapped.
                    setExtras(
                      item.extras.filter(({ id }) =>
                        id === extra.id ? !isOn : extras.some((other) => other.id === id),
                      ),
                    )
                  }
                >
                  <span className="tick">{isOn && <Icon name="check" />}</span>
                  <span>{extra.name}</span>
                  <small>{extra.price ? `+ ${cedis(extra.price)}` : "Free"}</small>
                </button>
              );
            })}
          </div>
        </div>
      )}
      {!isQuick && (
        <button className="main" disabled={needsOption} onClick={() => props.onPick(choice)}>
          {needsOption
            ? `Choose ${choices(item.options.map(({ name }) => name.toLowerCase()))}`
            : `${line ? "Save" : "Add to order"}, ${cedis(unitPrice(choice))}`}
        </button>
      )}
    </dialog>
  );
}

const choices = (names: string[]) =>
  new Intl.ListFormat("en-GB", { type: "disjunction" }).format(names);
