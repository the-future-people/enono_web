import type { Service } from "../types";

/** Chosen when the guests haven't sat down yet. */
export const NO_TABLE = "none";

/** Digits only, starting with 0, however it was typed. */
export const cleanPhone = (text: string) =>
  text.replace(/\D/g, "").replace(/^(00)?2330?(?=\d{9}$)/, "0");
export const isPhone = (text: string) => /^0\d{9}$/.test(cleanPhone(text));

/** Where the food goes: a table when they eat in, a name when they take it away. */
export function WhoFor(props: {
  service: Service;
  tables: string[];
  table: string;
  name: string;
  phone: string;
  isMissing: boolean;
  onTable: (table: string) => void;
  onName: (name: string) => void;
  onPhone: (phone: string) => void;
}) {
  const { service, tables, table, name, phone, isMissing } = props;

  if (service === "eat_in") {
    if (!tables.length) return null;
    return (
      <div id="who" role="group" aria-label="Table" className={isMissing ? "missing" : ""}>
        <div className="who-head">
          <span className="soft">Table</span>
          <button
            type="button"
            aria-pressed={table === NO_TABLE}
            onClick={() => props.onTable(table === NO_TABLE ? "" : NO_TABLE)}
          >
            No table yet
          </button>
        </div>
        <div className="tables">
          {tables.map((other) => (
            <button
              type="button"
              key={other}
              aria-label={`Table ${other}`}
              aria-pressed={table === other}
              onClick={() => props.onTable(table === other ? "" : other)}
            >
              {other}
            </button>
          ))}
        </div>
        {isMissing && <p role="alert">Tap their table first.</p>}
      </div>
    );
  }

  const noName = isMissing && !name.trim();
  const badPhone = isMissing && !!phone.trim() && !isPhone(phone);
  return (
    <div id="who" className="customer">
      <label className={noName ? "missing" : ""}>
        Customer name
        <input
          autoComplete="off"
          maxLength={80}
          value={name}
          onChange={(event) => props.onName(event.target.value)}
        />
        {noName && <span role="alert">Type their name first.</span>}
      </label>
      <label className={badPhone ? "missing" : ""}>
        Phone number, if they want to give it
        <input
          type="tel"
          autoComplete="off"
          maxLength={20}
          placeholder="024 123 4567"
          value={phone}
          onChange={(event) => props.onPhone(event.target.value)}
        />
        {badPhone && <span role="alert">A phone number has 10 digits, such as 024 123 4567.</span>}
      </label>
    </div>
  );
}
