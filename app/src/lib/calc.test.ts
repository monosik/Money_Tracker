import { describe, expect, it } from 'vitest';
import { evaluate, formatExpr, hasOp, pressKey } from './calc';

const type = (keys: string[]) => keys.reduce(pressKey, '');

describe('keypad calculator', () => {
  it('builds numbers and expressions from keys', () => {
    expect(type(['4', '5', '000', '+', '1', '2', '5', '0', '0'])).toBe('45000+12500');
    expect(type(['0', '0', '7'])).toBe('7');
    expect(type(['+'])).toBe('');
    expect(type(['5', '+', '×'])).toBe('5×');
    expect(type(['5', '0', '⌫', '⌫'])).toBe('');
  });

  it('evaluates with × and ÷ before + and −, rounding to whole rupiah', () => {
    expect(evaluate('45000+12500')).toBe(57500);
    expect(evaluate('10000+2500×2')).toBe(15000);
    expect(evaluate('100000÷3')).toBe(33333);
    expect(evaluate('50000−12000−3000')).toBe(35000);
    expect(evaluate('20000×')).toBe(20000);
    expect(evaluate('5000÷0')).toBeNull();
    expect(evaluate('')).toBeNull();
    expect(evaluate('1000−5000')).toBe(-4000);
  });

  it('formats and detects operators', () => {
    expect(formatExpr('45000+12500×2')).toBe('45.000 + 12.500 × 2');
    expect(hasOp('45000')).toBe(false);
    expect(hasOp('45000+')).toBe(false);
    expect(hasOp('45000+1')).toBe(true);
  });
});
