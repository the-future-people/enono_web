import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { cedis, unitPrice } from "../money";
import { Food } from "../parts/Food";
import { OptionPicker } from "../parts/OptionPicker";
import { PayPanel } from "../parts/PayPanel";
import { Receipt } from "../parts/Receipt";
import { Toggle } from "../parts/Toggle";
import { allOrders, keepDraft, placeOrder, useStore, useTill } from "../store";
import { workOut } from "../tax";
import type { Category, MenuItem, MenuOption, Payment, Service, TicketLine } from "../types";
import { SERVICES } from "../words";

const ALL = "all";

/** A kept order with today's prices, without anything that has left the menu. */
function refreshed(lines: TicketLine[], menu: Category[]): TicketLine[] {
  const items = menu.flatMap((group) => group.items);
  return lines.flatMap((line) => {
    const item = items.find((other) => other.id === line.item.id);
    const option = item?.options.find((other) => other.id === line.option?.id) ?? null;
    if (!item || (line.option ? !option : item.options.length > 0)) return [];
    return [{ item, option, quantity: line.quantity }];
  });
}

export function Sell({ onOpenShift }: { onOpenShift: () => void }) {
  const store = useStore();
  const { menu, shift, business } = useTill();
  const [category, setCategory] = useState(ALL);
  const [picking, setPicking] = useState<MenuItem | null>(null);
  const { draft } = store;
  const [lines, setLines] = useState(() => refreshed(draft?.lines ?? [], menu));
  const [service, setService] = useState<Service>(draft?.service ?? "eat_in");
  const [name, setName] = useState(draft?.name ?? "");
  const [note, setNote] = useState(draft?.note ?? "");
  const [step, setStep] = useState<"order" | "pay">("order");
  const [doneId, setDoneId] = useState<string | null>(null);

  // Kept as it is built, so it survives the till locking or someone else signing in.
  useEffect(() => void keepDraft({ lines, service, name, note }), [lines, service, name, note]);

  const subtotal = lines.reduce((sum, line) => sum + unitPrice(line) * line.quantity, 0);
  const rates = business.taxes.map((tax) => tax.rateBp);
  const { taxes, total } = workOut(subtotal, rates, business.pricesIncludeTax);
  // Read from the store, so a number the server had to change shows here too.
  const done = doneId && allOrders(store).find((order) => order.id === doneId);
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const items = menu
    .filter(({ id }) => category === ALL || String(id) === category)
    .flatMap((group) => group.items);

  function add(item: MenuItem, option: MenuOption | null) {
    const same = lines.find((l) => l.item.id === item.id && l.option?.id === option?.id);
    if (same) change(same, 1);
    else setLines([...lines, { item, option, quantity: 1 }]);
  }

  function change(line: TicketLine, by: number) {
    const quantity = Math.min(line.quantity + by, 999);
    setLines(
      quantity > 0
        ? lines.map((other) => (other === line ? { ...line, quantity } : other))
        : lines.filter((other) => other !== line),
    );
  }

  function tap(item: MenuItem) {
    setDoneId(null);
    setStep("order");
    if (item.options.length) setPicking(item);
    else add(item, null);
  }

  async function pay(payments: Payment[]) {
    const id = await placeOrder(
      {
        service,
        name: name.trim(),
        note: note.trim(),
        total,
        payments: payments.filter((payment) => payment.amount > 0),
        lines: lines.map((line) => ({
          item: line.item.id,
          optionId: line.option?.id ?? null,
          name: line.item.name,
          option: line.option?.name ?? "",
          unitPrice: unitPrice(line),
          quantity: line.quantity,
        })),
      },
      business.taxes.map((tax, index) => ({ name: tax.name, amount: taxes[index]! })),
    );
    setDoneId(id);
    setLines([]);
    setName("");
    setNote("");
    setService("eat_in");
    setStep("order");
  }

  return (
    <div className="split">
      <section>
        <Toggle
          label="Menu"
          className="menu-tabs"
          value={category}
          onChange={setCategory}
          options={[[ALL, "All"], ...menu.map((group): [string, string] => [`${group.id}`, group.name])]}
        />
        {menu.length === 0 && <p>The menu is empty. The owner adds items in owner settings.</p>}
        <div className="items">
          {items.map((item) => {
            const chosen = lines
              .filter((line) => line.item.id === item.id)
              .reduce((sum, line) => sum + line.quantity, 0);
            return (
              <button
                key={item.id}
                className="item"
                disabled={item.soldOut || !shift}
                onClick={() => tap(item)}
              >
                <Food picture={item.picture} option="" />
                <b>{item.name}</b>
                <span className="price">{item.soldOut ? "Sold out" : cedis(item.price)}</span>
                {chosen > 0 && (
                  <span className="count">
                    {chosen}
                    <span className="vh"> in this order</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>
      <aside id="ticket">
        {!shift ? (
          <div className="panel">
            <h2>No open shift</h2>
            <p>Count the cash in the drawer to start selling.</p>
            <button className="main" onClick={onOpenShift}>
              Open a shift
            </button>
          </div>
        ) : done ? (
          <div className="panel">
            <h2 role="status">
              {done.unsent
                ? `Order ${done.number} is saved here`
                : `Order ${done.number} is in the kitchen`}
            </h2>
            {done.unsent && (
              <p>The kitchen gets it when the connection is back. Tell them for now.</p>
            )}
            <Receipt order={done} />
            <button className="main" onClick={() => setDoneId(null)}>
              Next order
            </button>
            <button onClick={() => window.print()}>Print receipt</button>
            {createPortal(<Receipt order={done} />, document.body)}
          </div>
        ) : step === "pay" && lines.length > 0 ? (
          <PayPanel total={total} onBack={() => setStep("order")} onPaid={pay} />
        ) : (
          <div className="panel">
            <h2>This order</h2>
            <Toggle
              label="Eat in or takeaway"
              className="wide"
              value={service}
              options={SERVICES}
              onChange={setService}
            />
            {lines.length === 0 && <p className="soft">Tap an item to add it.</p>}
            <ul className="ticket">
              {lines.map((line) => {
                const full = [line.item.name, line.option?.name].filter(Boolean).join(", ");
                return (
                  <li key={`${line.item.id}-${line.option?.id}`}>
                    <span>
                      <b>{line.item.name}</b>
                      <small>{line.option?.name}</small>
                    </span>
                    <button aria-label={`One less ${full}`} onClick={() => change(line, -1)}>
                      −
                    </button>
                    <b className="quantity">{line.quantity}</b>
                    <button aria-label={`One more ${full}`} onClick={() => change(line, 1)}>
                      +
                    </button>
                    <span className="line-total">{cedis(unitPrice(line) * line.quantity)}</span>
                  </li>
                );
              })}
            </ul>
            <label>
              Name or table
              <input
                autoComplete="off"
                maxLength={80}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label>
              Note for the kitchen
              <input
                autoComplete="off"
                maxLength={200}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
            <div className="bottom charge">
              {!business.pricesIncludeTax && total > subtotal && (
                <div className="between">
                  <span>Taxes and levies</span>
                  <span>{cedis(total - subtotal)}</span>
                </div>
              )}
              <div className="between">
                <span>Total</span>
                <b>{cedis(total)}</b>
              </div>
              <button className="main" disabled={total === 0} onClick={() => setStep("pay")}>
                Charge
              </button>
            </div>
          </div>
        )}
      </aside>
      {/* On a phone the order sits below the menu, so this keeps it one tap away. */}
      {count > 0 && step === "order" && (
        <button
          className="main to-ticket"
          onClick={() => document.getElementById("ticket")!.scrollIntoView({ behavior: "smooth" })}
        >
          See the order, {count} {count === 1 ? "item" : "items"}, {cedis(total)}
        </button>
      )}
      {picking && (
        <OptionPicker
          item={picking}
          onClose={() => setPicking(null)}
          onPick={(option) => {
            add(picking, option);
            setPicking(null);
          }}
        />
      )}
    </div>
  );
}
