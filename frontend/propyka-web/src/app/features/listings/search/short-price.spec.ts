import { shortPrice } from './short-price';

describe('shortPrice', () => {
  it('uses lakh and crore for sale prices', () => {
    expect(shortPrice(85_00_000, 'Sale', null)).toBe('₹85L');
    expect(shortPrice(1_20_00_000, 'Sale', null)).toBe('₹1.2Cr');
    expect(shortPrice(2_00_00_000, 'Sale', null)).toBe('₹2Cr');
  });

  it('adds the rent period', () => {
    expect(shortPrice(25_000, 'Rent', 'Monthly')).toBe('₹25k/mo');
    expect(shortPrice(3_00_000, 'Rent', 'Yearly')).toBe('₹3L/yr');
  });

  it('keeps small amounts as they are', () => {
    expect(shortPrice(950, 'Sale', null)).toBe('₹950');
  });
});
