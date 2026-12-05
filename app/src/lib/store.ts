import { useSyncExternalStore } from 'react';
import { DEFAULT_CATS, DEFAULT_INCOME_CATS, defaultSettings, emptyData, incomeCatFor, INTEREST, OTHER_INCOME, type Data } from './model';

const KEY = 'money-tracker:v1';

const SOURCE_CAT: Record<string, string> = { Salary: 'in_salary', Bonus: 'in_bonus', Interest: INTEREST, Other: OTHER_INCOME };

/** Fills in fields missing from older or imported data, and upgrades older shapes. */
export function normalize(raw: Partial<Data>): Data {
  const base = emptyData();
  const incomeCats = Array.isArray(raw.incomeCats) && raw.incomeCats.length ? raw.incomeCats : DEFAULT_INCOME_CATS.map((c) => ({ ...c }));
  const inIds = new Set(incomeCats.map((c) => c.id));
  // Income used to carry a `source` (Salary/Bonus/Interest/Other); it now has an income category.
  const txns = (Array.isArray(raw.txns) ? raw.txns : []).map((t) =>
    t.type === 'income' && !(t.cat && inIds.has(t.cat)) ? { ...t, cat: (t.source && SOURCE_CAT[t.source]) || OTHER_INCOME } : t,
  );
  // Value updates used to be stored as type `revalue`.
  const txns2 = txns.map((t) => ((t.type as string) === 'revalue' ? { ...t, type: 'value' as const } : t));
  // Investment accounts now carry the type Investment; leaving that role falls back to Bank.
  const accounts = (Array.isArray(raw.accounts) ? raw.accounts : []).map((a) =>
    a.role === 'Investment' && a.type !== 'Investment' ? { ...a, type: 'Investment' as const } : a.role !== 'Investment' && a.type === 'Investment' ? { ...a, type: 'Bank' as const } : a,
  );
  const recurring = (Array.isArray(raw.recurring) ? raw.recurring : []).map((r) =>
    r.type === 'income' && !(r.cat && inIds.has(r.cat)) ? { ...r, cat: incomeCatFor(r.name) } : r,
  );
  // Archiving was replaced by deleting; archived categories come back as normal ones.
  const cats = (Array.isArray(raw.cats) && raw.cats.length ? raw.cats : DEFAULT_CATS.map((c) => ({ ...c }))).map(({ archived: _a, ...c }) => c);
  const maxSeq = txns.reduce((m, t) => Math.max(m, Number(t.seq) || 0), 0);
  return {
    ...base,
    ...raw,
    version: 1,
    onboarded: raw.onboarded ?? (Array.isArray(raw.accounts) && raw.accounts.length > 0),
    accounts,
    cats,
    incomeCats,
    txns: txns2,
    recurring,
    pending: raw.pending || null,
    sweeps: Array.isArray(raw.sweeps) ? raw.sweeps : [],
    settings: { ...defaultSettings(), ...(raw.settings || {}) },
    seq: Math.max(Number(raw.seq) || 1, maxSeq + 1),
  };
}

function load(): Data {
  try {
    const s = localStorage.getItem(KEY);
    if (s) return normalize(JSON.parse(s));
  } catch {
    // Unreadable storage falls through to a fresh start.
  }
  return emptyData();
}

let data: Data = load();
let saveError = false;
const listeners = new Set<() => void>();

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    saveError = false;
  } catch {
    saveError = true;
  }
}

// Write data upgraded from an older shape straight back, so storage matches what the app uses.
try {
  if (data.onboarded && localStorage.getItem(KEY) !== JSON.stringify(data)) save();
} catch {
  // No storage access: nothing to upgrade.
}

export const getData = () => data;
export const hasSaveError = () => saveError;

export function setData(next: Data | ((d: Data) => Data)) {
  const v = typeof next === 'function' ? next(data) : next;
  if (v === data) return;
  data = v;
  save();
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useData = () => useSyncExternalStore(subscribe, getData);

// Another tab changed the data: pick it up.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    data = load();
    listeners.forEach((l) => l());
  });
}
