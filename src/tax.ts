/**
 * Mirrors business/tax.py in the enono repo, so the till can charge while offline.
 * Both are tested against the same cases (tax.cases.json here), so change them together.
 */
function rounded(numerator: number, denominator: number): number {
  return Math.floor((2 * numerator + denominator) / (2 * denominator));
}

export function workOut(amount: number, rates: number[], inclusive: boolean) {
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  if (inclusive) {
    const base = rounded(amount * 10_000, 10_000 + sum(rates));
    const taxes = rates.map((rate) => rounded(base * rate, 10_000));
    return { net: amount - sum(taxes), taxes, total: amount };
  }
  const taxes = rates.map((rate) => rounded(amount * rate, 10_000));
  return { net: amount, taxes, total: amount + sum(taxes) };
}
