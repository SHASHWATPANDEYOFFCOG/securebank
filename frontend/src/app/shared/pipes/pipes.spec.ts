import { EnumLabelPipe, InrPipe, MaskAccountPipe, RelativeTimePipe } from './pipes';

describe('shared pipes', () => {
  it('formats rupees with Indian digit grouping', () => {
    const inr = new InrPipe();
    expect(inr.transform(9500000)).toBe('₹95,00,000.00');
    expect(inr.transform(95000, 'whole')).toBe('₹95,000');
    expect(inr.transform(null)).toBe('₹0.00');
  });

  it('masks account numbers and reveals them grouped on request', () => {
    const mask = new MaskAccountPipe();
    expect(mask.transform('502100001001')).toBe('•••• 1001');
    expect(mask.transform('502100001001', true)).toBe('5021 0000 1001');
    expect(mask.transform(undefined)).toBe('');
  });

  it('turns enum values into readable labels', () => {
    expect(new EnumLabelPipe().transform('SUSPECTED_MULE')).toBe('Suspected mule');
  });

  it('describes recent times relatively', () => {
    const rel = new RelativeTimePipe();
    expect(rel.transform(new Date(Date.now() - 10_000))).toBe('just now');
    expect(rel.transform(new Date(Date.now() - 5 * 60_000))).toBe('5 min ago');
  });
});
