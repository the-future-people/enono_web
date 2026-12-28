import { cedis, changeFor } from "../money";
import { useTill } from "../store";
import type { Order } from "../types";
import { day, lineName, listOf, METHOD_NAMES, placeOf, SERVICE_NAMES, time } from "../words";

/**
 * Shown on the screen and printed. It must not be called a VAT invoice until GRA
 * has authorised the system, so it says plainly that it isn't one.
 */
export function Receipt({ order }: { order: Order }) {
  const { business, branch } = useTill();
  const change = changeFor(order);
  const taxes = order.taxes.filter((tax) => tax.amount > 0);
  const taxNames = listOf(taxes.map((tax) => tax.name));
  const tax = taxes.reduce((sum, { amount }) => sum + amount, 0);
  const onTop = order.total > order.lines.reduce((sum, line) => sum + line.total, 0);
  return (
    <div className="receipt">
      <div className="receipt-top">
        <b>{business.name}</b>
        <div>
          {branch.name}, order {order.number}
        </div>
        {business.tin && <div>TIN {business.tin}</div>}
        <div>
          {day(order.placedAt)}, {time(order.placedAt)}
        </div>
        <div>
          {SERVICE_NAMES[order.service]}
          {placeOf(order) && `, ${placeOf(order)}`}
        </div>
      </div>
      {order.lines.map((line, index) => (
        <div key={index}>
          <Row name={lineName(line)} amount={line.total} />
          {line.extras.length > 0 && (
            <div className="receipt-more">
              with {listOf(line.extras).toLowerCase()}
              {line.extrasTotal > 0 && ` (${cedis(line.extrasTotal)})`}
            </div>
          )}
        </div>
      ))}
      {onTop && <Row name={taxNames} amount={tax} />}
      <div className="receipt-total">
        <span>Total</span>
        <span>{cedis(order.total)}</span>
      </div>
      {order.payments.map((payment, index) => (
        <div key={index}>
          <Row name={METHOD_NAMES[payment.method]} amount={payment.given ?? payment.amount} />
          {payment.reference && (
            <div className="receipt-more">Transaction ID {payment.reference}</div>
          )}
        </div>
      ))}
      {change > 0 && <Row name="Change" amount={change} />}
      <div className="receipt-end">
        {!onTop && tax > 0 && (
          <div>
            Prices include {taxNames}: {cedis(tax)}
          </div>
        )}
        <div>Order receipt, not a VAT invoice</div>
      </div>
    </div>
  );
}

function Row({ name, amount }: { name: string; amount: number }) {
  return (
    <div className="receipt-row">
      <span>{name}</span>
      <span>{cedis(amount)}</span>
    </div>
  );
}
