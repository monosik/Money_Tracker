import { dots } from './format';

// Keypad calculator for amounts: whole rupiah, + − × ÷, with × and ÷ before + and −.
export const OPS = ['+', '−', '×', '÷'] as const;
export type Op = (typeof OPS)[number];
const isOp = (c: string): c is Op => (OPS as readonly string[]).includes(c);

/** Applies one keypad key ("0"–"9", "000", an operator, or "⌫") to the expression string. */
export function pressKey(expr: string, key: string): string {
  if (key === '⌫') return expr.slice(0, -1);
  if (isOp(key)) {
    if (!expr) return expr; // nothing to operate on yet
    return isOp(expr.slice(-1)) ? expr.slice(0, -1) + key : expr + key;
  }
  // Digits extend the last number, without leading zeros and up to 12 digits.
  const m = expr.match(/(\d*)$/)!;
  const head = expr.slice(0, expr.length - m[1].length);
  const num = (m[1] + key).replace(/^0+(?=\d)/, '').replace(/^0+$/, '');
  return head + num.slice(0, 12);
}

export const hasOp = (expr: string) => /[+−×÷]/.test(expr.replace(/[+−×÷]$/, ''));

/** Evaluates the expression; a trailing operator is ignored. Returns null for ÷ 0 or an empty expression. */
export function evaluate(expr: string): number | null {
  const parts = expr.replace(/[+−×÷]$/, '').match(/\d+|[+−×÷]/g);
  if (!parts || !parts.length) return null;
  // First pass: × and ÷; second pass: + and −.
  const terms: number[] = [];
  const signs: Op[] = [];
  let cur = Number(parts[0]);
  for (let i = 1; i < parts.length; i += 2) {
    const op = parts[i] as Op;
    const n = Number(parts[i + 1]);
    if (op === '×') cur *= n;
    else if (op === '÷') {
      if (n === 0) return null;
      cur /= n;
    } else {
      terms.push(cur);
      signs.push(op);
      cur = n;
    }
  }
  terms.push(cur);
  let total = terms[0];
  signs.forEach((op, i) => (total = op === '+' ? total + terms[i + 1] : total - terms[i + 1]));
  return Math.round(total);
}

/** "45000+12500" → "45.000 + 12.500" for display. */
export const formatExpr = (expr: string) =>
  expr.replace(/\d+/g, (n) => dots(Number(n))).replace(/([+−×÷])/g, ' $1 ').trim();
