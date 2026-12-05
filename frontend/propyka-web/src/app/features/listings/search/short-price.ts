/**
 * A price short enough for a map marker, in Indian units: ₹85L, ₹1.2Cr, ₹25k/mo.
 * The full price is on the card and the listing page.
 */
export function shortPrice(
  price: number,
  listingType: 'Sale' | 'Rent',
  rentPeriod: 'Monthly' | 'Yearly' | null
): string {
  const units: [number, string][] = [[1_00_00_000, 'Cr'], [1_00_000, 'L'], [1_000, 'k']];
  const [size, suffix] = units.find(([unit]) => price >= unit) ?? [1, ''];

  // One decimal place, dropped when it is zero: ₹1.2Cr, ₹50L.
  const amount = Math.round((price / size) * 10) / 10;
  const text = `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 1 })}${suffix}`;

  if (listingType === 'Rent' && rentPeriod) {
    return `${text}/${rentPeriod === 'Monthly' ? 'mo' : 'yr'}`;
  }

  return text;
}
