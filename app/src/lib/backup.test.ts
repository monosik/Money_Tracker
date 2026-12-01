import { describe, expect, it } from 'vitest';
import { backupXlsx, restoreFile, RestoreError, transactionsCsv } from './backup';
import { emptyData, type Data } from './model';

function sample(): Data {
  const d = emptyData();
  return {
    ...d,
    onboarded: true,
    accounts: [
      { id: 'may', name: 'Maybank', type: 'Bank', role: 'Salary', start: 1_000_000, target: null, lastRec: '2026-11-01', logo: 'data:image/png;base64,AAAA' },
      { id: 'sea', name: 'Seabank', type: 'Bank', role: 'Savings', start: 5_000_000, target: 9_000_000, lastRec: '2026-11-01' },
    ],
    // Big enough to span several 30,000-character chunks in the hidden sheet.
    txns: Array.from({ length: 900 }, (_, i) => ({ id: 't' + i, seq: i + 1, type: 'expense' as const, amount: 1000 + i, acct: 'may', cat: 'food', date: '2026-11-0' + (1 + (i % 9)), note: 'Lunch "big", #' + i })),
  };
}

describe('Excel backup', () => {
  it('restores exactly what was exported', async () => {
    const d = sample();
    const buf = await backupXlsx(d, '2026-12-01');
    const back = await restoreFile(new File([buf], 'money-tracker-2026-12-01.xlsx'));
    expect(back.accounts).toEqual(d.accounts);
    expect(back.txns).toEqual(d.txns);
    expect(back.incomeCats.length).toBe(7);
  });

  it('explains why CSV and other files cannot be restored', async () => {
    const csv = new File([transactionsCsv(sample())], 'money-tracker.csv', { type: 'text/csv' });
    await expect(restoreFile(csv)).rejects.toThrow(/CSV export can't be restored/);
    await expect(restoreFile(new File(['{}'], 'old.json'))).rejects.toBeInstanceOf(RestoreError);
    await expect(restoreFile(new File(['not a zip'], 'x.xlsx'))).rejects.toThrow(/couldn't be opened/);
  });
});
