/**
 * EAN-8, EAN-13, UPC-A (12) and UPC-E expanded codes end with a check digit. A camera sometimes
 * misreads one digit; such a code fails the check and is ignored instead of looked up.
 */
export function validBarcode(code: string): boolean {
  if (!/^\d+$/.test(code) || ![8, 12, 13, 14].includes(code.length)) return false;
  const digits = [...code].map(Number);
  const check = digits.pop()!;
  // From the right: weights 3, 1, 3, 1, ...
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}
