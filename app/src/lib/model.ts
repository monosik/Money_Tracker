import type { Freq } from './dates';

export type Role = 'Salary' | 'Savings' | 'Investment';
/** Investment accounts have the type Investment; the others are Bank, E-wallet or Cash. */
export type AcctType = 'Bank' | 'E-wallet' | 'Cash' | 'Investment';
/** `adjust` = untracked difference found by reconciling; `value` = market gain/loss on an investment. */
export type TxnType = 'expense' | 'income' | 'transfer' | 'adjust' | 'value';
export type ThemePref = 'system' | 'light' | 'dark';

export interface Account {
  id: string;
  name: string;
  type: AcctType;
  role: Role;
  /** Starting balance entered at setup. */
  start: number;
  target: number | null;
  /** Last day the balance was checked against the bank app. */
  lastRec: string;
  /** The user's own logo, a 128px square PNG data URL. Without one an initials badge shows. */
  logo?: string;
}

export interface Category {
  id: string;
  name: string;
  budget: number | null;
  /** Kept for older saved data; categories are now deleted, not archived. */
  archived?: boolean;
  /** Icon name, used by income categories. */
  icon?: string;
}

export interface Txn {
  id: string;
  /** Insertion order, used to sort same-day entries. */
  seq: number;
  type: TxnType;
  /** Always positive, except adjustments and revaluations, which are signed. */
  amount: number;
  acct: string;
  to?: string;
  /** Expense category id, or income category id for income. */
  cat?: string;
  /** Older saved data only: income source before income categories existed. */
  source?: string;
  date: string;
  note: string;
  auto?: boolean;
  ruleId?: string;
}

export interface Rule {
  id: string;
  name: string;
  /** A transfer rule moves money (e.g. a daily auto-save); it never counts as spending. */
  type: 'expense' | 'income' | 'transfer';
  amount: number;
  /** For a transfer: the From account. */
  acct: string;
  /** For a transfer: the To account. */
  to?: string;
  /** Expense rules only; income rules pick an income category from their name. */
  cat: string | null;
  /** Missing on rules saved before daily and weekly existed: those are monthly. */
  freq?: Freq;
  /** Day of the month (monthly) or weekday, 0 = Sunday (weekly). Unused for daily. */
  day: number;
  paused: boolean;
  nextDue: string;
}

export interface Pending {
  amount: number;
  from: string;
  to: string;
  cycle: string;
}

export interface Sweep {
  cycle: string;
  amount: number;
  status: 'Transferred' | 'Skipped';
}

export interface Settings {
  payday: number;
  salary: number;
  defSav: string | null;
  reminder: string | null;
  lastBackup: string | null;
  theme: ThemePref;
  /** Start of the cycle the app last ran in; a newer cycle triggers the month-end sweep. */
  lastCycleStart: string | null;
  noSpendDate: string | null;
  lastAcct: string | null;
  lastReminderSent: string | null;
}

export interface Data {
  version: 1;
  onboarded: boolean;
  accounts: Account[];
  cats: Category[];
  incomeCats: Category[];
  txns: Txn[];
  recurring: Rule[];
  pending: Pending | null;
  sweeps: Sweep[];
  settings: Settings;
  seq: number;
}

export const DEFAULT_CATS: Category[] = [
  ['food', 'Food'],
  ['transport', 'Transport'],
  ['bills', 'Bills'],
  ['shopping', 'Shopping'],
  ['entertainment', 'Entertainment'],
  ['health', 'Health'],
  ['other', 'Other'],
].map(([id, name]) => ({ id, name, budget: null }));

/** Income categories; ids start with "in_" so they never clash with expense categories. */
export const INTEREST = 'in_interest';
export const OTHER_EXPENSE = 'other';
export const OTHER_INCOME = 'in_other';
export const DEFAULT_INCOME_CATS: Category[] = [
  ['in_salary', 'Salary', 'briefcase'],
  ['in_bonus', 'Bonus', 'star'],
  ['in_freelance', 'Freelance', 'laptop'],
  ['in_investment', 'Investment', 'invest'],
  [INTEREST, 'Interest', 'percent'],
  ['in_gift', 'Gift', 'gift'],
  [OTHER_INCOME, 'Other', 'income'],
].map(([id, name, icon]) => ({ id, name, icon, budget: null }));

/** Picks an income category from a name, for recurring rules and older data. */
export const incomeCatFor = (name: string) =>
  /salary|gaji|payroll/i.test(name) ? 'in_salary' : /interest|bunga/i.test(name) ? INTEREST : /bonus/i.test(name) ? 'in_bonus' : OTHER_INCOME;

export const defaultSettings = (): Settings => ({
  payday: 25,
  salary: 0,
  defSav: null,
  reminder: '21:00',
  lastBackup: null,
  theme: 'system',
  lastCycleStart: null,
  noSpendDate: null,
  lastAcct: null,
  lastReminderSent: null,
});

export const emptyData = (): Data => ({
  version: 1,
  onboarded: false,
  accounts: [],
  cats: DEFAULT_CATS.map((c) => ({ ...c })),
  incomeCats: DEFAULT_INCOME_CATS.map((c) => ({ ...c })),
  txns: [],
  recurring: [],
  pending: null,
  sweeps: [],
  settings: defaultSettings(),
  seq: 1,
});

/** Net effect of all transactions on an account, optionally only those dated on or before `upTo`. */
export function netOf(id: string, txns: Txn[], upTo?: string) {
  let s = 0;
  for (const t of txns) {
    if (upTo && t.date > upTo) continue;
    if (t.type === 'expense' && t.acct === id) s -= t.amount;
    else if ((t.type === 'income' || t.type === 'adjust' || t.type === 'value') && t.acct === id) s += t.amount;
    else if (t.type === 'transfer') {
      if (t.acct === id) s -= t.amount;
      if (t.to === id) s += t.amount;
    }
  }
  return s;
}

export function balanceOf(d: Data, id: string, upTo?: string) {
  const a = d.accounts.find((x) => x.id === id);
  return a ? a.start + netOf(id, d.txns, upTo) : 0;
}

export const acctOf = (d: Data, id: string | undefined): Account =>
  d.accounts.find((a) => a.id === id) || {
    id: '',
    name: '—',
    type: 'Bank',
    role: 'Salary',
    start: 0,
    target: null,
    lastRec: '',
  };

export const catOf = (d: Data, id: string | undefined): Category =>
  d.cats.find((c) => c.id === id) || { id: OTHER_EXPENSE, name: 'Other', budget: null };

export const incomeCatOf = (d: Data, id: string | undefined): Category =>
  d.incomeCats.find((c) => c.id === id) || { id: OTHER_INCOME, name: 'Other', icon: 'income', budget: null };

export const isInterest = (t: Txn) => t.type === 'income' && t.cat === INTEREST;

/** Deletes a category; its transactions, budgets and rules move to that kind's "Other". */
export function deleteCategory(d: Data, kind: 'expense' | 'income', id: string): Data {
  const other = kind === 'expense' ? OTHER_EXPENSE : OTHER_INCOME;
  if (id === other) return d;
  const list = kind === 'expense' ? 'cats' : 'incomeCats';
  return {
    ...d,
    [list]: d[list].filter((c) => c.id !== id),
    txns: d.txns.map((t) => (t.type === kind && t.cat === id ? { ...t, cat: other } : t)),
    recurring: d.recurring.map((r) => (r.type === kind && r.cat === id ? { ...r, cat: other } : r)),
  };
}

/** Deletes an account with all its transactions. The last Salary account can't be deleted. */
export function deleteAccount(d: Data, id: string): Data {
  const a = d.accounts.find((x) => x.id === id);
  if (!a || (a.role === 'Salary' && d.accounts.filter((x) => x.role === 'Salary').length <= 1)) return d;
  return {
    ...d,
    accounts: d.accounts.filter((x) => x.id !== id),
    txns: d.txns.filter((t) => t.acct !== id && t.to !== id),
    recurring: d.recurring.filter((r) => r.acct !== id),
    pending: d.pending && (d.pending.from === id || d.pending.to === id) ? null : d.pending,
    settings: { ...d.settings, defSav: d.settings.defSav === id ? null : d.settings.defSav, lastAcct: d.settings.lastAcct === id ? null : d.settings.lastAcct },
  };
}

/** Account of the most recent transaction, the default "paid from" for a new entry. */
export function latestAcct(d: Data) {
  let best: Txn | null = null;
  for (const t of d.txns) if (!best || t.date > best.date || (t.date === best.date && t.seq > best.seq)) best = t;
  return best && d.accounts.some((a) => a.id === best!.acct) ? best.acct : null;
}

/** The primary Salary account: the first one, where pay lands and the month-end sweep starts. */
export const primarySalary = (d: Data) => d.accounts.find((a) => a.role === 'Salary') || null;

// Category colors: fixed hues for defaults, a stable hash for custom ones.
const HUES: Record<string, number> = { food: 55, transport: 235, bills: 295, shopping: 345, entertainment: 185, health: 135, other: 95 };
const hueOf = (id: string) =>
  HUES[id] != null ? HUES[id] : [...String(id)].reduce((h, c) => h + c.charCodeAt(0) * 37, 0) % 360;
export const catFg = (id: string) => `oklch(var(--cat-l) 0.1 ${hueOf(id)})`;
export const catChart = (id: string) => `oklch(0.7 0.1 ${hueOf(id)})`;
export const catBg = (id: string) => `oklch(0.7 0.1 ${hueOf(id)} / 0.2)`;
