import { describe, expect, it } from 'vitest';
import { transactionsCsv } from './backup';
import { cycleFor, firstDueAfter, nextMonthDue } from './dates';
import { budgetRow, derive } from './derive';
import { dig, fmt, short } from './format';
import { runMaintenance } from './maintenance';
import { balanceOf, deleteAccount, deleteCategory, emptyData, latestAcct, type Data } from './model';
import { normalize } from './store';
import { cycleStats } from './reports';

function sample(): Data {
  const d = emptyData();
  return {
    ...d,
    onboarded: true,
    accounts: [
      { id: 'bca', name: 'BCA Salary', type: 'Bank', role: 'Salary', start: 1_000_000, target: null, lastRec: '2026-10-01' },
      { id: 'may', name: 'Maybank Savings', type: 'Bank', role: 'Savings', start: 5_000_000, target: 20_000_000, lastRec: '2026-10-01' },
    ],
    settings: { ...d.settings, payday: 25, defSav: 'may', lastCycleStart: '2026-09-25' },
  };
}

describe('format', () => {
  it('formats IDR with dot separators and a true minus', () => {
    expect(fmt(1250000)).toBe('Rp1.250.000');
    expect(fmt(-200000)).toBe('−Rp200.000');
    expect(fmt(0)).toBe('Rp0');
    expect(dig('9000000')).toBe('9.000.000');
    expect(short(1_200_000)).toBe('Rp1,2jt');
    expect(short(450_000)).toBe('Rp450rb');
  });
});

describe('cycles', () => {
  it('runs payday to the day before the next payday', () => {
    expect(cycleFor('2026-10-14', 25)).toMatchObject({ s: '2026-09-25', e: '2026-10-24', label: 'Sep 25 – Oct 24', bar: 'Oct' });
    expect(cycleFor('2026-10-25', 25).s).toBe('2026-10-25');
    expect(cycleFor('2026-10-14', 25, -1).label).toBe('Aug 25 – Sep 24');
    expect(cycleFor('2026-01-10', 25).s).toBe('2025-12-25');
    expect(cycleFor('2026-02-10', 1)).toMatchObject({ s: '2026-02-01', e: '2026-02-28' });
  });

  it('schedules monthly rules, clamping to short months', () => {
    expect(firstDueAfter('2026-10-14', 10)).toBe('2026-11-10');
    expect(firstDueAfter('2026-10-14', 14)).toBe('2026-11-14');
    expect(firstDueAfter('2026-10-14', 20)).toBe('2026-10-20');
    expect(firstDueAfter('2027-02-01', 31)).toBe('2027-02-28');
    expect(nextMonthDue('2027-02-28', 31)).toBe('2027-03-31');
  });
});

describe('balances and available money', () => {
  it('ignores transfers in spending, but moves balances', () => {
    const d = sample();
    d.txns = [
      { id: 't1', seq: 1, type: 'expense', amount: 100_000, acct: 'bca', cat: 'food', date: '2026-10-01', note: '' },
      { id: 't2', seq: 2, type: 'transfer', amount: 300_000, acct: 'bca', to: 'may', date: '2026-10-02', note: '' },
      { id: 't3', seq: 3, type: 'adjust', amount: -50_000, acct: 'bca', date: '2026-10-03', note: 'Untracked' },
    ];
    expect(balanceOf(d, 'bca')).toBe(550_000);
    expect(balanceOf(d, 'may')).toBe(5_300_000);
    const x = derive(d, '2026-10-14');
    expect(x.spentBy).toEqual({ food: 100_000 });
    expect(x.daysLeft).toBe(11);
  });

  it('subtracts upcoming recurring expenses in this cycle from Available', () => {
    const d = sample();
    d.recurring = [
      { id: 'r1', name: 'Gym', type: 'expense', amount: 300_000, acct: 'bca', cat: 'health', day: 20, paused: false, nextDue: '2026-10-20' },
      { id: 'r2', name: 'Rent', type: 'expense', amount: 999_000, acct: 'bca', cat: 'bills', day: 1, paused: false, nextDue: '2026-11-01' },
      { id: 'r3', name: 'Paused', type: 'expense', amount: 50_000, acct: 'bca', cat: 'bills', day: 22, paused: true, nextDue: '2026-10-22' },
    ];
    const x = derive(d, '2026-10-14');
    expect(x.avail).toBe(700_000);
  });

  it('colors budgets amber at 80% and red at 100%', () => {
    const c = { id: 'food', name: 'Food', budget: 1000 };
    expect(budgetRow(c, { food: 790 }).barColor).toBe('var(--salary)');
    expect(budgetRow(c, { food: 800 }).barColor).toBe('var(--warn)');
    expect(budgetRow(c, { food: 1040 })).toMatchObject({ barColor: 'var(--expense)', barPct: 100, pct: 104 });
  });
});

describe('maintenance', () => {
  it('auto-logs due recurring items and skips paused ones', () => {
    const d = sample();
    d.recurring = [
      { id: 'r1', name: 'Internet bill', type: 'expense', amount: 350_000, acct: 'bca', cat: 'bills', day: 10, paused: false, nextDue: '2026-09-10' },
      { id: 'r2', name: 'Spotify', type: 'expense', amount: 55_000, acct: 'bca', cat: 'entertainment', day: 5, paused: true, nextDue: '2026-10-05' },
    ];
    const n = runMaintenance(d, '2026-10-14');
    expect(n.txns.map((t) => [t.date, t.note, t.auto])).toEqual([
      ['2026-09-10', 'Internet bill', true],
      ['2026-10-10', 'Internet bill', true],
    ]);
    expect(n.recurring.map((r) => r.nextDue)).toEqual(['2026-11-10', '2026-11-05']);
    expect(runMaintenance(n, '2026-10-14')).toBe(n);
  });

  it('creates a pending sweep for leftover salary when a new cycle starts', () => {
    const d = sample();
    d.txns = [{ id: 't1', seq: 1, type: 'expense', amount: 150_000, acct: 'bca', cat: 'food', date: '2026-10-20', note: '' }];
    d.recurring = [{ id: 'r1', name: 'Salary', type: 'income', amount: 9_000_000, acct: 'bca', cat: null, day: 25, paused: false, nextDue: '2026-10-25' }];
    expect(runMaintenance(d, '2026-10-24').pending).toBeNull();
    const n = runMaintenance(d, '2026-10-26');
    // Leftover is measured at the end of the old cycle, before the new salary lands.
    expect(n.pending).toEqual({ amount: 850_000, from: 'bca', to: 'may', cycle: 'Sep 25 – Oct 24' });
    expect(n.settings.lastCycleStart).toBe('2026-10-25');
    expect(n.txns.some((t) => t.note === 'Salary' && t.cat === 'in_salary')).toBe(true);
    // Balances don't change until the user confirms.
    expect(balanceOf(n, 'may')).toBe(5_000_000);
  });

  it('does nothing before onboarding', () => {
    const d = emptyData();
    expect(runMaintenance(d, '2026-10-14')).toBe(d);
  });
});

describe('reports', () => {
  it('summarizes a cycle with untracked and savings spending', () => {
    const d = sample();
    d.txns = [
      { id: 't1', seq: 1, type: 'expense', amount: 1_200_000, acct: 'may', cat: 'shopping', date: '2026-10-12', note: '' },
      { id: 't2', seq: 2, type: 'expense', amount: 45_000, acct: 'bca', cat: 'food', date: '2026-10-13', note: '' },
      { id: 't3', seq: 3, type: 'adjust', amount: -320_000, acct: 'bca', date: '2026-10-07', note: 'Untracked' },
      { id: 't4', seq: 4, type: 'expense', amount: 99_000, acct: 'bca', cat: 'food', date: '2026-09-01', note: '' },
    ];
    const r = cycleStats(d, '2026-10-14', 0);
    expect(r).toMatchObject({ total: 1_245_000, untracked: 320_000, fromSav: 1_200_000, savings: 3_800_000 });
    expect(r.byCat[0]).toEqual({ id: 'shopping', a: 1_200_000 });
    expect(cycleStats(d, '2026-10-14', -1).total).toBe(99_000);
  });
});

describe('CSV export', () => {
  it('quotes commas and quotes, with readable type and category names', () => {
    const d = sample();
    d.txns = [
      { id: 't1', seq: 7, type: 'expense', amount: 1000, acct: 'bca', cat: 'food', date: '2026-10-01', note: 'Lunch, "big"' },
      { id: 't2', seq: 8, type: 'income', amount: 500, acct: 'bca', cat: 'in_bonus', date: '2026-10-01', note: 'Thanks' },
    ];
    expect(transactionsCsv(d).split('\n')).toEqual([
      'date,type,amount,account,to_account,category,note',
      '2026-10-01,Income,500,BCA Salary,,Bonus,Thanks',
      '2026-10-01,Expense,-1000,BCA Salary,,Food,"Lunch, ""big"""',
    ]);
  });
});

describe('income categories, accounts and older data', () => {
  it('upgrades income saved with a source to an income category', () => {
    const old = { onboarded: true, accounts: sample().accounts, cats: [{ id: 'food', name: 'Food', budget: 100, archived: true }], txns: [
      { id: 'a', seq: 1, type: 'income', source: 'Interest', amount: 10, acct: 'may', date: '2026-10-01', note: '' },
      { id: 'b', seq: 2, type: 'income', source: 'Salary', amount: 20, acct: 'bca', date: '2026-10-01', note: '' },
      { id: 'c', seq: 3, type: 'income', amount: 30, acct: 'bca', date: '2026-10-01', note: '' },
    ], recurring: [{ id: 'r', name: 'Bunga', type: 'income', amount: 5, acct: 'may', cat: null, day: 1, paused: false, nextDue: '2026-11-01' }] } as any;
    const d = normalize(old);
    expect(d.txns.map((t) => t.cat)).toEqual(['in_interest', 'in_salary', 'in_other']);
    expect(d.recurring[0].cat).toBe('in_interest');
    expect(d.incomeCats.map((c) => c.name)).toEqual(['Salary', 'Bonus', 'Freelance', 'Investment', 'Interest', 'Gift', 'Other']);
    expect(d.cats[0]).toEqual({ id: 'food', name: 'Food', budget: 100 });
  });

  it('upgrades investment accounts and value updates saved before the Investment type existed', () => {
    const old = { onboarded: true, cats: [], txns: [
      { id: 'v', seq: 1, type: 'revalue', amount: 200_000, acct: 'pluang', date: '2026-11-21', note: 'Value update' },
    ], accounts: [
      { id: 'pluang', name: 'Pluang', type: 'E-wallet', role: 'Investment', start: 10_063_280, target: null, lastRec: '2026-11-21' },
      { id: 'bca', name: 'BCA', type: 'Investment', role: 'Salary', start: 0, target: null, lastRec: '2026-11-21' },
    ] } as any;
    const d = normalize(old);
    expect(d.txns[0].type).toBe('value');
    expect(d.accounts.map((a) => a.type)).toEqual(['Investment', 'Bank']);
    expect(balanceOf(d, 'pluang')).toBe(10_263_280);
  });

  it('moves entries to Other when a category is deleted, and never deletes Other', () => {
    const d = sample();
    d.txns = [{ id: 't1', seq: 1, type: 'expense', amount: 1, acct: 'bca', cat: 'food', date: '2026-10-01', note: '' }];
    const n = deleteCategory(d, 'expense', 'food');
    expect(n.cats.some((c) => c.id === 'food')).toBe(false);
    expect(n.txns[0].cat).toBe('other');
    expect(deleteCategory(n, 'expense', 'other')).toBe(n);
  });

  it('deletes an account with its transactions but protects the last Salary account', () => {
    const d = sample();
    d.txns = [
      { id: 't1', seq: 1, type: 'expense', amount: 1, acct: 'may', cat: 'food', date: '2026-10-01', note: '' },
      { id: 't2', seq: 2, type: 'transfer', amount: 1, acct: 'bca', to: 'may', date: '2026-10-02', note: '' },
    ];
    const n = deleteAccount(d, 'may');
    expect(n.accounts.map((a) => a.id)).toEqual(['bca']);
    expect(n.txns).toEqual([]);
    expect(n.settings.defSav).toBeNull();
    expect(deleteAccount(n, 'bca')).toBe(n);
  });

  it('defaults a new entry to the account of the latest transaction', () => {
    const d = sample();
    d.txns = [
      { id: 't1', seq: 5, type: 'expense', amount: 1, acct: 'bca', cat: 'food', date: '2026-10-03', note: '' },
      { id: 't2', seq: 6, type: 'expense', amount: 1, acct: 'may', cat: 'food', date: '2026-10-02', note: '' },
    ];
    expect(latestAcct(d)).toBe('bca');
  });
});

describe('interest and investments', () => {
  function withInvest(): Data {
    const d = sample();
    d.accounts.push({ id: 'bibit', name: 'Bibit', type: 'E-wallet', role: 'Investment', start: 1_000_000, target: null, lastRec: '2026-10-01' });
    d.txns = [
      { id: 'i1', seq: 1, type: 'income', cat: 'in_interest', amount: 25_000, acct: 'may', date: '2026-10-01', note: 'Interest' },
      { id: 'i2', seq: 2, type: 'income', cat: 'in_interest', amount: 20_000, acct: 'may', date: '2026-08-01', note: 'Interest' },
      { id: 'v1', seq: 3, type: 'value', amount: 50_000, acct: 'bibit', date: '2026-09-10', note: 'Value update' },
      { id: 'v2', seq: 4, type: 'transfer', amount: 500_000, acct: 'bca', to: 'bibit', date: '2026-10-02', note: 'Top up' },
      { id: 'v3', seq: 5, type: 'value', amount: -30_000, acct: 'bibit', date: '2026-10-12', note: 'Value update' },
    ];
    return d;
  }

  it('counts revaluations in balance but not in spending or untracked', () => {
    const d = withInvest();
    expect(balanceOf(d, 'bibit')).toBe(1_520_000);
    const x = derive(d, '2026-10-14');
    expect(x.invTotal).toBe(1_520_000);
    expect(x.spentBy).toEqual({});
    // Growth excludes the top-up transfer; start value is the value before the cycle began.
    expect(x.growthOf('bibit')).toEqual({ gain: -30_000, startValue: 1_050_000 });
    const r = cycleStats(d, '2026-10-14', 0);
    expect(r).toMatchObject({ total: 0, untracked: 0, interest: 25_000, invGain: -30_000, invValue: 1_520_000 });
    expect(cycleStats(d, '2026-10-14', -1)).toMatchObject({ invGain: 50_000, invValue: 1_050_000 });
  });

  it('tracks interest per account this cycle and this year', () => {
    const x = derive(withInvest(), '2026-10-14');
    expect(x.interestOf('may')).toEqual({ cycle: 25_000, year: 45_000 });
    expect(x.savInterest).toBe(25_000);
  });

  it('logs recurring interest rules as Interest income', () => {
    const d = sample();
    d.recurring = [{ id: 'r1', name: 'Bunga deposito', type: 'income', amount: 40_000, acct: 'may', cat: null, day: 1, paused: false, nextDue: '2026-10-01' }];
    expect(runMaintenance(d, '2026-10-14').txns[0]).toMatchObject({ cat: 'in_interest', amount: 40_000 });
  });
});

describe('initials', () => {
  it('uses two letters for one-word acronyms and first letters otherwise', async () => {
    const { initials } = await import('./format');
    expect(['BCA', 'BRI', 'Maybank', 'BCA Salary', 'Real Cash', 'GoPay'].map(initials)).toEqual(['BC', 'BR', 'M', 'BS', 'RC', 'G']);
  });
});

describe('daily and weekly recurring rules', () => {
  it('finds the first and next occurrence for each frequency', async () => {
    const { firstDue, nextDue } = await import('./dates');
    // 2026-10-14 is a Wednesday.
    expect(firstDue('2026-10-14', 'daily', 1)).toBe('2026-10-15');
    expect(firstDue('2026-10-14', 'weekly', 5)).toBe('2026-10-16'); // Friday
    expect(firstDue('2026-10-14', 'weekly', 3)).toBe('2026-10-21'); // Wednesday: next week, not today
    expect(firstDue('2026-10-14', 'monthly', 10)).toBe('2026-11-10');
    expect(nextDue('2026-10-31', 'daily', 1)).toBe('2026-11-01');
    expect(nextDue('2026-10-30', 'weekly', 5)).toBe('2026-11-06');
  });

  it('logs every missed day of a daily rule, and counts every remaining one as upcoming', () => {
    const d = sample();
    d.recurring = [{ id: 'r', name: 'Parking', type: 'expense', amount: 5_000, acct: 'bca', cat: 'transport', freq: 'daily', day: 1, paused: false, nextDue: '2026-10-11' }];
    const n = runMaintenance(d, '2026-10-14');
    expect(n.txns.map((t) => t.date)).toEqual(['2026-10-11', '2026-10-12', '2026-10-13', '2026-10-14']);
    expect(n.recurring[0].nextDue).toBe('2026-10-15');
    // Oct 15 – Oct 24 is 10 more days in this cycle.
    expect(derive(n, '2026-10-14').upSum).toBe(50_000);
  });

  it('treats rules saved before frequencies existed as monthly', () => {
    const d = sample();
    d.recurring = [{ id: 'r', name: 'Internet', type: 'expense', amount: 350_000, acct: 'bca', cat: 'bills', day: 10, paused: false, nextDue: '2026-10-10' }];
    expect(runMaintenance(d, '2026-10-14').recurring[0].nextDue).toBe('2026-11-10');
  });
});

describe('transfer recurring rules', () => {
  it('logs a daily auto-save as a transfer that is never spending or upcoming bills', () => {
    const d = sample();
    d.recurring = [{ id: 'r', name: 'Auto-save', type: 'transfer', amount: 20_000, acct: 'bca', to: 'may', cat: null, freq: 'daily', day: 1, paused: false, nextDue: '2026-10-13' }];
    const n = runMaintenance(d, '2026-10-14');
    expect(n.txns.map((t) => [t.type, t.date, t.acct, t.to, t.cat])).toEqual([
      ['transfer', '2026-10-13', 'bca', 'may', undefined],
      ['transfer', '2026-10-14', 'bca', 'may', undefined],
    ]);
    const x = derive(n, '2026-10-14');
    expect(x.spentBy).toEqual({});
    expect(x.upSum).toBe(0);
    expect(balanceOf(n, 'may')).toBe(5_040_000);
  });
});
