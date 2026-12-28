import { useEffect, useRef } from "react";
import { cedis } from "../money";
import type { MenuItem, MenuOption } from "../types";

/** Tapping a choice adds the item at once. The browser's own dialog handles focus and Escape. */
export function OptionPicker(props: {
  item: MenuItem;
  onPick: (option: MenuOption) => void;
  onClose: () => void;
}) {
  const { item } = props;
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="picker-title"
      onCancel={(event) => {
        event.preventDefault();
        props.onClose();
      }}
    >
      <h2 id="picker-title">{item.name} with</h2>
      {item.options.map((option) => (
        <button key={option.id} className="pick" onClick={() => props.onPick(option)}>
          <span>{option.name}</span>
          <span>{cedis(item.price + option.extra)}</span>
        </button>
      ))}
      <button className="plain" onClick={props.onClose}>
        Close
      </button>
    </dialog>
  );
}
