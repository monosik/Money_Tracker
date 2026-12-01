import { useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { useApp } from '../ctx';
import { cycleFor, dayDiff, DOW, nice, parse } from '../lib/dates';
import { fmt } from '../lib/format';
import { acctOf, catOf, incomeCatOf, isInterest, type Txn } from '../lib/model';
import { chipStyle, shortName } from '../components/ui';
import { Icon } from '../components/Icon';
import { deco, TxnBody } from '../components/txn';

const TYPES = [
  { label: 'All', value: 'all' },
  { label: 'Expenses', value: 'expense' },
  { label: 'Income', value: 'income' },
  { label: 'Transfers', value: 'transfer' },
  { label: 'Interest', value: 'interest' },
  { label: 'Value updates', value: 'revalue' },
  { label: 'Untracked', value: 'adjust' },
];

const selectStyle = { minWidth: 0, minHeight: 40, border: '1px solid var(--line)', background: 'var(--surface)', borderRadius: 10, padding: '9px 8px', fontSize: 13 };
const HOLD_MS = 500;

export function Transactions() {
  const app = useApp();
  const { data, d, today, filters: F } = app;
  const [swiped, setSwiped] = useState<string | null>(null);
  const press = useRef<{ x: number; id: string } | null>(null);
  const head = useRef<{ x: number; date: string; timer: number; done: boolean } | null>(null);
  const setF = (p: Partial<typeof F>) => {
    app.setFilters({ ...F, ...p });
    setSwiped(null);
  };

  // Cycles that hold data, newest first, for the month dropdown.
  const earliest = data.txns.reduce((m, t) => (t.date < m ? t.date : m), today);
  const cycles: { off: number; label: string; s: string; e: string }[] = [];
  for (let off = 0; off > -60; off--) {
    const c = cycleFor(today, data.settings.payday, off);
    cycles.push({ off, label: c.label, s: c.s, e: c.e });
    if (c.s <= earliest) break;
  }
  const cyc = cycles.find((c) => c.off === F.off) || cycles[0];
  const oldest = cycles[cycles.length - 1].off;

  // Search covers all time: note, category, account and amount.
  const query = F.q.trim().toLowerCase();
  const digits = query.replace(/[^\d]/g, '');
  const matches = (t: Txn) => {
    if (!query) return true;
    const cat = t.type === 'expense' ? catOf(data, t.cat).name : t.type === 'income' ? incomeCatOf(data, t.cat).name : '';
    const text = [t.note, cat, acctOf(data, t.acct).name, t.to ? acctOf(data, t.to).name : ''].join(' ').toLowerCase();
    return text.includes(query) || (digits.length > 0 && /^[\d.,\s]+$/.test(query) && String(Math.abs(t.amount)).includes(digits));
  };

  const filt = d.sorted.filter(
    (t) =>
      (query ? matches(t) : t.date >= cyc.s && t.date <= cyc.e) &&
      (F.type === 'all' || t.type === F.type || (F.type === 'interest' && isInterest(t))) &&
      (F.acct === 'all' || t.acct === F.acct || t.to === F.acct) &&
      (F.cat === 'all' || t.cat === F.cat),
  );
  const groups: { date: string; items: Txn[] }[] = [];
  filt.forEach((t) => {
    const g = groups[groups.length - 1];
    if (g && g.date === t.date) g.items.push(t);
    else groups.push({ date: t.date, items: [t] });
  });

  const del = (t: Txn) => {
    setSwiped(null);
    app.commit((x) => ({ ...x, txns: x.txns.filter((y) => y.id !== t.id) }), 'Transaction deleted');
  };
  const addOn = (date: string) => app.openSheet({ kind: 'qa', preset: { mode: 'expense', date: date > today ? today : date } });

  // Date header: tap, hold, or swipe left adds a transaction on that day.
  const headDown = (e: RPointerEvent, date: string) => {
    const timer = window.setTimeout(() => {
      if (head.current) head.current.done = true;
      addOn(date);
    }, HOLD_MS);
    head.current = { x: e.clientX, date, timer, done: false };
  };
  const headUp = (e: RPointerEvent, date: string) => {
    const h = head.current;
    head.current = null;
    if (!h || h.date !== date) return;
    clearTimeout(h.timer);
    if (h.done) return;
    const dx = e.clientX - h.x;
    if (dx < -30 || Math.abs(dx) <= 10) addOn(date);
  };
  const headCancel = () => {
    if (head.current) clearTimeout(head.current.timer);
    head.current = null;
  };

  return (
    <div className="screen" style={{ gap: 12 }}>
      <div className="title" style={{ padding: '0 4px' }}>Transactions</div>
      <label className="money-field" style={{ background: 'var(--surface)', minHeight: 44 }}>
        <Icon name="search" size={18} style={{ color: 'var(--ink3)' }} />
        <input type="search" value={F.q} onChange={(e) => setF({ q: e.target.value })} placeholder="Search notes, categories, accounts, amounts" aria-label="Search transactions" style={{ padding: '11px 8px', fontSize: 14 }} />
        {F.q && (
          <button onClick={() => setF({ q: '' })} aria-label="Clear search" style={{ border: 0, background: 'none', color: 'var(--ink3)', cursor: 'pointer', display: 'flex', padding: 8, margin: '0 -8px 0 0' }}>
            <Icon name="x" size={16} />
          </button>
        )}
      </label>
      <div className="hscroll" data-drag="1" style={{ gap: 6 }}>
        {TYPES.map((o) => (
          <button key={o.value} onClick={() => setF({ type: o.value })} style={chipStyle(o.value === F.type, { flex: 'none', minHeight: 40, borderRadius: 999, padding: '8px 14px', fontSize: 14 })}>
            {o.label}
          </button>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        <select aria-label="Account" value={F.acct} onChange={(e) => setF({ acct: e.target.value })} style={selectStyle}>
          <option value="all">All accounts</option>
          {data.accounts.map((a) => <option key={a.id} value={a.id}>{shortName(a.name)}</option>)}
        </select>
        <select aria-label="Category" value={F.cat} onChange={(e) => setF({ cat: e.target.value })} style={selectStyle}>
          <option value="all">All categories</option>
          <optgroup label="Expense">
            {data.cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </optgroup>
          <optgroup label="Income">
            {data.incomeCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </optgroup>
        </select>
      </div>
      {query ? (
        <div style={{ fontSize: 13, color: 'var(--ink3)', padding: '0 4px' }}>Searching all months · {filt.length} result{filt.length === 1 ? '' : 's'}</div>
      ) : (
        <div className="card" style={{ display: 'flex', alignItems: 'center', borderRadius: 12, padding: 2 }}>
          <button aria-label="Previous month" disabled={F.off <= oldest} onClick={() => setF({ off: F.off - 1 })} style={{ width: 44, height: 40, border: 0, background: 'none', cursor: 'pointer', opacity: F.off <= oldest ? 0.25 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="chev-l" />
          </button>
          <select aria-label="Month" value={cyc.off} onChange={(e) => setF({ off: Number(e.target.value) })} style={{ flex: 1, minWidth: 0, border: 0, background: 'none', textAlign: 'center', textAlignLast: 'center', fontWeight: 600, fontSize: 14, padding: '8px 0', minHeight: 44, cursor: 'pointer' }}>
            {cycles.map((c) => <option key={c.off} value={c.off}>{c.label}</option>)}
          </select>
          <button aria-label="Next month" disabled={F.off >= 0} onClick={() => setF({ off: F.off + 1 })} style={{ width: 44, height: 40, border: 0, background: 'none', cursor: 'pointer', opacity: F.off >= 0 ? 0.25 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="chev-r" />
          </button>
        </div>
      )}
      <div style={{ fontSize: 12, color: 'var(--ink3)', padding: '0 4px' }}>Tap a date to add on that day. Swipe left or tap a row to edit or delete.</div>

      {groups.map((g) => {
        const spent = g.items.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
        const dd = dayDiff(g.date, today);
        const label = dd === 0 ? 'Today' : dd === 1 ? 'Yesterday' : DOW[parse(g.date).getDay()] + ', ' + nice(g.date) + (g.date.slice(0, 4) !== today.slice(0, 4) ? ' ' + g.date.slice(0, 4) : '');
        return (
          <div key={g.date}>
            <div
              role="button"
              tabIndex={0}
              aria-label={`Add a transaction on ${label}`}
              onPointerDown={(e) => headDown(e, g.date)}
              onPointerUp={(e) => headUp(e, g.date)}
              onPointerCancel={headCancel}
              onPointerLeave={headCancel}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); addOn(g.date); } }}
              onContextMenu={(e) => e.preventDefault()}
              style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 44, padding: '2px 4px', fontSize: 13, color: 'var(--ink3)', cursor: 'pointer', touchAction: 'pan-y', userSelect: 'none' }}
            >
              <span style={{ fontWeight: 600, color: 'var(--ink2)' }}>{label}</span>
              <Icon name="plus" size={14} style={{ color: 'var(--ink3)' }} />
              <span style={{ marginLeft: 'auto' }}>{spent ? '−' + fmt(spent) : ''}</span>
            </div>
            <div className="card" style={{ borderRadius: 18, overflow: 'hidden' }}>
              {g.items.map((t, i) => {
                const v = deco(data, t);
                const untracked = t.type === 'adjust';
                const canEdit = t.type !== 'revalue';
                const on = swiped === t.id;
                const actionStyle = { width: 74, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, fontSize: 13 } as const;
                return (
                  <div key={t.id} style={{ position: 'relative', borderTop: i ? '1px solid var(--line)' : 'none' }}>
                    <div style={{ position: 'absolute', top: 0, right: 0, bottom: 0, display: 'flex' }}>
                      {canEdit && (
                        <button className="btn" tabIndex={on ? 0 : -1} onClick={() => { setSwiped(null); app.openSheet(untracked ? { kind: 'details', txn: t } : { kind: 'qa', edit: t }); }} style={{ ...actionStyle, background: 'var(--surface2)' }}>
                          <Icon name="pencil" size={18} />
                          {untracked ? 'Details' : 'Edit'}
                        </button>
                      )}
                      <button className="btn" tabIndex={on ? 0 : -1} onClick={() => del(t)} style={{ ...actionStyle, background: 'var(--expense)', color: 'var(--on-accent)' }}>
                        <Icon name="trash" size={18} />
                        Delete
                      </button>
                    </div>
                    <div
                      role="button"
                      tabIndex={0}
                      aria-expanded={on}
                      aria-label={`${v.title}, ${v.amtStr}. ${untracked ? 'Add details or delete' : 'Show edit and delete'}`}
                      onPointerDown={(e) => { press.current = { x: e.clientX, id: t.id }; }}
                      onPointerUp={(e) => {
                        const p = press.current;
                        if (!p || p.id !== t.id) return;
                        press.current = null;
                        const dx = e.clientX - p.x;
                        // A plain tap on an Untracked entry goes straight to adding its details.
                        if (untracked && Math.abs(dx) <= 30 && !on) return app.openSheet({ kind: 'details', txn: t });
                        setSwiped(dx < -30 ? t.id : dx > 30 ? null : on ? null : t.id);
                      }}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSwiped(on ? null : t.id); } }}
                      style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', background: 'var(--surface)', transform: `translateX(${on ? (canEdit ? -148 : -74) : 0}px)`, transition: 'transform .22s ease', cursor: 'pointer', touchAction: 'pan-y', userSelect: 'none' }}
                    >
                      <TxnBody v={v} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      {!groups.length && (
        <div style={{ textAlign: 'center', padding: '50px 20px', color: 'var(--ink2)', fontSize: 15, lineHeight: 1.5 }}>
          {query ? `Nothing matches "${F.q.trim()}".` : data.txns.length ? 'No transactions in this month match these filters.' : 'No transactions yet. Tap + to log your first one.'}
          {!query && (
            <div>
              <button className="btn-soft row-btn" onClick={() => addOn(cyc.off === 0 ? today : cyc.e)} style={{ margin: '14px auto 0', height: 44, padding: '0 16px', borderRadius: 12 }}>
                <Icon name="plus" size={16} />
                Add a transaction
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
