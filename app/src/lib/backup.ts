import { acctOf, balanceOf, catOf, incomeCatOf, type Data, type Txn } from './model';
import { normalize } from './store';

export function download(name: string, body: BlobPart, type: string) {
  const b = new Blob([body], { type });
  const u = URL.createObjectURL(b);
  const a = document.createElement('a');
  a.href = u;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}

const TYPE_LABEL: Record<Txn['type'], string> = { expense: 'Expense', income: 'Income', transfer: 'Transfer', adjust: 'Untracked', revalue: 'Value change' };

/** One row per transaction, newest first, as people read it in a spreadsheet. */
function txnRows(d: Data) {
  return d.txns
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.seq - a.seq)
    .map((t) => ({
      date: t.date,
      type: TYPE_LABEL[t.type],
      amount: t.type === 'expense' ? -t.amount : t.amount,
      account: acctOf(d, t.acct).name,
      to: t.to ? acctOf(d, t.to).name : '',
      category: t.type === 'expense' ? catOf(d, t.cat).name : t.type === 'income' ? incomeCatOf(d, t.cat).name : '',
      note: t.note || '',
    }));
}

const cell = (x: unknown) => {
  const s = String(x);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

export function transactionsCsv(d: Data) {
  const head = ['date', 'type', 'amount', 'account', 'to_account', 'category', 'note'];
  const rows = txnRows(d).map((r) => [r.date, r.type, r.amount, r.account, r.to, r.category, r.note]);
  return [head, ...rows].map((r) => r.map(cell).join(',')).join('\n');
}

const DATA_SHEET = 'MoneyTrackerData';
const MARK = 'money-tracker-backup v1';
// Excel cells hold at most 32,767 characters, so the full data is split over rows.
const CHUNK = 30000;

function fullData(d: Data, today: string) {
  const { accounts, cats, incomeCats, txns, recurring, settings, pending, sweeps, seq } = d;
  return JSON.stringify({ app: 'money-tracker', version: 1, exportedAt: today, accounts, cats, incomeCats, txns, recurring, settings, pending, sweeps, seq });
}

/** Excel backup: readable Transactions and Accounts sheets, plus a hidden sheet with everything Restore needs. */
export async function backupXlsx(d: Data, today: string): Promise<ArrayBuffer> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Money Tracker';

  const tx = wb.addWorksheet('Transactions', { views: [{ state: 'frozen', ySplit: 1 }] });
  tx.columns = [
    { header: 'Date', key: 'date', width: 12 },
    { header: 'Type', key: 'type', width: 12 },
    { header: 'Amount (IDR)', key: 'amount', width: 15, style: { numFmt: '#,##0;-#,##0' } },
    { header: 'Account', key: 'account', width: 18 },
    { header: 'To account', key: 'to', width: 18 },
    { header: 'Category', key: 'category', width: 18 },
    { header: 'Note', key: 'note', width: 32 },
  ];
  tx.addRows(txnRows(d));
  tx.getRow(1).font = { bold: true };

  const ac = wb.addWorksheet('Accounts', { views: [{ state: 'frozen', ySplit: 1 }] });
  ac.columns = [
    { header: 'Account', key: 'name', width: 20 },
    { header: 'Type', key: 'type', width: 10 },
    { header: 'Role', key: 'role', width: 12 },
    { header: 'Balance (IDR)', key: 'bal', width: 16, style: { numFmt: '#,##0;-#,##0' } },
    { header: 'Target (IDR)', key: 'target', width: 16, style: { numFmt: '#,##0' } },
  ];
  ac.addRows(d.accounts.map((a) => ({ name: a.name, type: a.type, role: a.role, bal: balanceOf(d, a.id), target: a.target ?? '' })));
  ac.getRow(1).font = { bold: true };

  const ds = wb.addWorksheet(DATA_SHEET, { state: 'hidden' });
  ds.getCell('A1').value = MARK;
  const json = fullData(d, today);
  for (let i = 0, r = 2; i < json.length; i += CHUNK, r++) ds.getCell('A' + r).value = json.slice(i, i + CHUNK);

  return wb.xlsx.writeBuffer() as Promise<ArrayBuffer>;
}

const isDay = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

export class RestoreError extends Error {}

/** Validates parsed backup data. Throws when it isn't Money Tracker data. */
export function parseData(d: any): Data {
  const ok =
    d &&
    Array.isArray(d.accounts) &&
    Array.isArray(d.txns) &&
    d.accounts.every((a: any) => a && a.id && a.name && typeof a.start === 'number') &&
    d.txns.every((t: any) => t && t.id && t.type && typeof t.amount === 'number' && t.acct && isDay(t.date));
  if (!ok) throw new RestoreError("This file doesn't contain Money Tracker data.");
  return normalize({ ...d, onboarded: true });
}

/** Reads a backup file. Only the Excel backup can be restored; other files get a clear reason. */
export async function restoreFile(file: File): Promise<Data> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv') || file.type === 'text/csv')
    throw new RestoreError("A CSV export can't be restored: it only lists transactions. Choose the Excel backup (.xlsx) instead.");
  if (!name.endsWith('.xlsx')) throw new RestoreError('Choose the Excel backup (.xlsx) exported from Money Tracker.');
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(await file.arrayBuffer());
  } catch {
    throw new RestoreError("This Excel file couldn't be opened. It may be damaged.");
  }
  const ds = wb.getWorksheet(DATA_SHEET);
  if (!ds || String(ds.getCell('A1').value) !== MARK)
    throw new RestoreError('This Excel file is not a Money Tracker backup. Export one from Settings › Export Excel.');
  let json = '';
  for (let r = 2; r <= ds.rowCount; r++) {
    const v = ds.getCell('A' + r).value;
    if (v == null) break;
    // Excel may resave a long text cell as rich text.
    json += typeof v === 'object' && 'richText' in (v as object) ? (v as { richText: { text: string }[] }).richText.map((x) => x.text).join('') : String(v);
  }
  try {
    return parseData(JSON.parse(json));
  } catch (e) {
    if (e instanceof RestoreError) throw e;
    throw new RestoreError("The data inside this backup is damaged and can't be restored.");
  }
}
