import { describe, expect, it } from 'vitest';
import { validBarcode } from './barcode';

describe('validBarcode', () => {
  it('accepts real EAN-13, EAN-8 and UPC-A codes', () => {
    expect(validBarcode('4006381333931')).toBe(true);
    expect(validBarcode('96385074')).toBe(true);
    expect(validBarcode('036000291452')).toBe(true);
  });
  it('rejects a misread digit and wrong lengths', () => {
    expect(validBarcode('4006381333932')).toBe(false);
    expect(validBarcode('123')).toBe(false);
    expect(validBarcode('40063813339a1')).toBe(false);
  });
});
