import { describe, expect, it } from 'vitest';
import { parseCaptionFallback } from '../serverTelegram.ts';

describe('Telegram caption price parsing', () => {
  it.each([
    ['Price: 4,500 ETB', 4500],
    ['4500 birr', 4500],
    ['4,500 Br', 4500],
    ['ETB 4500', 4500],
    ['4,500', 4500],
  ])('recognizes an explicit price in "%s"', (caption, expected) => {
    const parsed = parseCaptionFallback(caption);
    expect(parsed.price).toBe(expected);
    expect(parsed.priceRequired).toBe(false);
  });

  it.each([
    'Call: 0912345678',
    'Date: 2026-12-11',
    'Order ID: 123456',
    'Order #123456',
    'No price listed',
  ])('does not treat "%s" as a price', (caption) => {
    const parsed = parseCaptionFallback(caption);
    expect(parsed.price).toBe(0);
    expect(parsed.priceRequired).toBe(true);
  });
});
describe('Telegram caption size parsing', () => {
  it('reads only the seller-labelled size line', () => {
    const parsed = parseCaptionFallback('Cotton dress\nSizes: S, M, L\nPrice: 4,500 ETB\nCall: 0912345678');
    expect(parsed.sizes).toBe('S, M, L');
    expect(parsed.price).toBe(4500);
  });

  it('does not consume the following caption line as sizes', () => {
    const parsed = parseCaptionFallback('Dress\nSizes: S, M\nPrice: 4,500 ETB');
    expect(parsed.sizes).toBe('S, M');
  });

  it('does not parse a price from the line after an empty Price label', () => {
    const parsed = parseCaptionFallback('Dress\nPrice:\nCall: 0912345678');
    expect(parsed.price).toBe(0);
    expect(parsed.priceRequired).toBe(true);
  });
});

describe('Amharic price and size labels in Telegram captions', () => {
  it.each([
    ['\u12cb\u130b: 4,500', 4500],
    ['\u12cb\u130b 3200 \u1265\u122d', 3200],
    ['2,800 \u1265\u122d', 2800],
  ])('parses Amharic price label "%s"', (caption, expected) => {
    const parsed = parseCaptionFallback(caption);
    expect(parsed.price).toBe(expected);
    expect(parsed.priceRequired).toBe(false);
  });

  it('parses Amharic size labels and slash-separated sizes', () => {
    const shoe = parseCaptionFallback('Leather Sneakers\n\u1241\u1325\u122d: 40, 41, 42\n\u12cb\u130b: 3,800');
    expect(shoe.sizes).toBe('40, 41, 42');
    expect(shoe.price).toBe(3800);

    const slashSizes = parseCaptionFallback('Cotton Hoodie\n\u1218\u1320\u1295: S/M/L/XL\nPrice: 2,400 ETB');
    expect(slashSizes.sizes).toBe('S, M, L, XL');
  });
});

describe("Real Belika Telegram channel caption formats", () => {
  it("expands numeric size ranges like Size 31-36 and skips Tell phone lines", () => {
    const parsed = parseCaptionFallback("New balance\nSize 31-36\nPrice 3500\nTell 0953418516");
    expect(parsed.name).toBe("New balance");
    expect(parsed.sizes).toBe("31, 32, 33, 34, 35, 36");
    expect(parsed.price).toBe(3500);
    expect(parsed.priceRequired).toBe(false);
  });
  it("leaves name empty when caption starts with Price 1200 so AI supplies the garment title", () => {
    const parsed = parseCaptionFallback("Price 1200\n@Asnu14\n0994348345");
    expect(parsed.name).toBe("");
    expect(parsed.price).toBe(1200);
    expect(parsed.priceRequired).toBe(false);
  });
  it("ignores placeholder Size available and normalizes size free", () => {
    const cargo = parseCaptionFallback("Cargo pant\nSize available\nPrice 4000\n@Asnu14");
    expect(cargo.name).toBe("Cargo pant");
    expect(cargo.sizes).toBe("");
    expect(cargo.price).toBe(4000);
    const dress = parseCaptionFallback("Midi Shirt Dress\nPrice 1600\nsize free");
    expect(dress.sizes).toBe("Free Size");
    expect(dress.price).toBe(1600);
  });
});