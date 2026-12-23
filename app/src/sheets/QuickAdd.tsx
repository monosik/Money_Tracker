import { useRef, useState, type ChangeEvent } from 'react';
import { useApp } from '../ctx';
import { addDays } from '../lib/dates';
import { dig, fmt, onlyDigits, short } from '../lib/format';
import { evaluate, formatExpr, hasOp, pressKey } from '../lib/calc';
import { acctOf, OTHER_EXPENSE, catBg, catFg, catOf, incomeCatOf, latestAcct, type Category, type Txn, type TxnType } from '../lib/model';
import { AcctBadge, CatGlyph, catLabel, chip, roleColor, roleIcon, Seg } from '../components/ui';
import { Icon, isIconName } from '../components/Icon';

type Mode = Exclude<TxnType, 'adjust' | 'value'>;
export interface QaPreset {
  mode: 'expense' | 'income' | 'transfer';
  cat?: string;
  acct?: string;
  /** Transfer destination, e.g. money put into an investment account. */
  to?: string;
  date?: string;
}

const KEY_LABEL: Record<string, string> = { '⌫': 'Delete last digit', '+': 'Plus', '−': 'Minus', '×': 'Times', '÷': 'Divide', '=': 'Equals, use the total' };

const scanBtn = { height: 46, borderRadius: 14, border: '1.5px dashed var(--line)', background: 'none', color: 'var(--ink)', fontSize: 14, fontWeight: 600, cursor: 'pointer' } as const;

export function QuickAdd({ edit, preset }: { edit?: Txn; preset?: QaPreset }) {
  const app = useApp();
  const { data, d, today } = app;
  const noteRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState(() => {
    if (edit) return { mode: edit.type as Mode, digits: String(edit.amount), cat: edit.cat || null, acct: edit.acct, to: edit.to || data.settings.defSav || '', date: edit.date, note: edit.note || '' };
    // A new entry starts from the account of the most recent transaction.
    const def = latestAcct(data) || (data.accounts.find((a) => a.role === 'Salary') || data.accounts[0])?.id || '';
    let acct = preset?.acct || def;
    if (preset?.to && acct === preset.to) acct = (data.accounts.find((a) => a.role === 'Salary' && a.id !== preset.to) || data.accounts.find((a) => a.id !== preset.to))?.id || '';
    const to = preset?.to || (data.settings.defSav && data.settings.defSav !== acct ? data.settings.defSav : data.accounts.find((a) => a.id !== acct)?.id) || '';
    return { mode: (preset?.mode || 'expense') as Mode, digits: '', cat: preset?.cat || (null as string | null), acct, to, date: preset?.date || today, note: '' };
  });
  const set = (p: Partial<typeof q>) => setQ({ ...q, ...p });
  const [moreCats, setMoreCats] = useState(false);
  const [picking, setPicking] = useState<'acct' | 'to' | null>(null);
  const [feeDigits, setFeeDigits] = useState('');
  const setMode = (m: Mode) => { setQ({ ...q, mode: m, cat: m === q.mode ? q.cat : null }); setMoreCats(false); };

  // q.digits holds the keypad expression, e.g. "45000+12500"; the amount is its result.
  const result = evaluate(q.digits);
  // Negative totals become Rp0; Save uses the result without pressing =.
  const amt = Math.max(0, result ?? 0);
  const calc = hasOp(q.digits);
  // Transfer admin fee: only when adding a transfer; saved as a separate expense on the From account.
  const fee = q.mode === 'transfer' && !edit ? Number(feeDigits) || 0 : 0;
  const a = acctOf(data, q.acct);
  const ab = d.bal(q.acct);
  const valid = amt > 0 && (q.mode === 'transfer' ? !!q.to && q.to !== q.acct : !!q.cat);

  // Most-used categories first.
  const usage: Record<string, number> = {};
  data.txns.forEach((t) => { if (t.cat) usage[t.cat] = (usage[t.cat] || 0) + 1; });
  const byUse = (list: Category[]) => list.slice().sort((x, y) => (usage[y.id] || 0) - (usage[x.id] || 0));
  const cats = q.mode === 'income' ? byUse(data.incomeCats) : byUse(d.activeCats);
  // Show the 4 most-used categories; the rest open with "More categories".
  // A chosen category from further down takes the 4th spot so it stays visible when collapsed.
  const FIRST = 4;
  const showAll = moreCats;
  const chosenAt = q.cat ? cats.findIndex((c) => c.id === q.cat) : -1;
  const shownCats = showAll ? cats : chosenAt >= FIRST ? [...cats.slice(0, FIRST - 1), cats[chosenAt]] : cats.slice(0, FIRST);

  // Note suggestions: past notes that match what's typed, most frequent first.
  const typed = q.note.trim().toLowerCase();
  const noteCount = new Map<string, number>();
  for (const t of data.txns) {
    if (t.type !== q.mode || !t.note) continue;
    if (q.cat && t.cat !== q.cat) continue;
    noteCount.set(t.note, (noteCount.get(t.note) || 0) + 1);
  }
  const suggestions = [...noteCount.entries()]
    .filter(([n]) => n.toLowerCase() !== typed && (!typed || n.toLowerCase().includes(typed)))
    .sort((x, y) => y[1] - x[1])
    .slice(0, 4)
    .map(([n]) => n);

  const catName = (id: string) => (q.mode === 'income' ? incomeCatOf(data, id).name : catLabel(catOf(data, id).name));
  const save = () => {
    if (!valid) return;
    const note = q.note.trim() || (q.mode === 'transfer' ? 'Transfer' : catName(q.cat!));
    const t: Omit<Txn, 'id' | 'seq'> = { type: q.mode, amount: amt, acct: q.acct, date: q.date, note };
    if (q.mode === 'transfer') t.to = q.to;
    else t.cat = q.cat!;
    const lastAcct = { lastAcct: q.acct };
    if (!edit && fee > 0) {
      // One commit for both, so a single Undo removes the transfer and its fee.
      app.commit(
        (x) => ({
          ...x,
          settings: { ...x.settings, ...lastAcct },
          seq: x.seq + 2,
          txns: x.txns.concat([
            { ...t, id: 'n' + x.seq, seq: x.seq },
            { type: 'expense', amount: fee, acct: q.acct, cat: OTHER_EXPENSE, date: q.date, note: 'Transfer admin fee', id: 'n' + (x.seq + 1), seq: x.seq + 1 },
          ]),
        }),
        'Transfer saved · ' + fmt(amt) + ' + ' + fmt(fee) + ' fee',
      );
    } else if (edit) {
      app.commit(
        (x) => ({ ...x, settings: { ...x.settings, ...lastAcct }, txns: x.txns.map((y) => (y.id === edit.id ? { ...t, id: y.id, seq: y.seq, auto: y.auto, ruleId: y.ruleId } : y)) }),
        'Changes saved',
      );
    } else {
      app.commit(
        (x) => ({ ...x, settings: { ...x.settings, ...lastAcct }, seq: x.seq + 1, txns: x.txns.concat([{ ...t, id: 'n' + x.seq, seq: x.seq }]) }),
        (q.mode === 'expense' ? 'Expense' : q.mode === 'income' ? 'Income' : 'Transfer') + ' saved · ' + fmt(amt),
      );
    }
    app.closeSheet();
  };

  /** The chosen account as one card; "Change" opens the full list below it. */
  const acctPicker = (which: 'acct' | 'to', sel: string, pick: (id: string) => void, disabled?: string) => {
    const cur = acctOf(data, sel);
    const rc = roleColor(cur.role);
    const open = picking === which;
    return (
      <div>
        <button aria-expanded={open} onClick={() => setPicking(open ? null : which)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, minHeight: 56, padding: '8px 14px 8px 10px', borderRadius: 14, border: `1.5px solid ${sel ? rc.c : 'var(--line)'}`, background: sel ? rc.soft : 'var(--surface)', color: 'var(--ink)', cursor: 'pointer', textAlign: 'left' }}>
          {sel ? <AcctBadge a={cur} size={32} radius={10} /> : null}
          <span style={{ flex: 1, minWidth: 0 }}>
            <span className="ellipsis" style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>{sel ? cur.name : 'Choose an account'}</span>
            {sel && <span style={{ display: 'block', fontSize: 12, color: rc.c, fontWeight: 600 }}>{cur.role} · {short(Math.max(0, d.bal(sel)))}</span>}
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 14, color: 'var(--ink2)' }}>
            {open ? 'Close' : 'Change'}
            <Icon name="chev-r" size={16} style={{ transform: open ? 'rotate(-90deg)' : 'rotate(90deg)' }} />
          </span>
        </button>
        {open && (
          <div className="card" role="listbox" aria-label="Accounts" style={{ marginTop: 6, borderRadius: 14, overflow: 'hidden' }}>
            {data.accounts.map((x, i) => {
              const on = x.id === sel;
              const dis = disabled === x.id;
              const xc = roleColor(x.role);
              return (
                <button key={x.id} role="option" aria-selected={on} disabled={dis} onClick={() => { pick(x.id); setPicking(null); }} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, minHeight: 52, padding: '8px 12px', border: 0, borderTop: i ? '1px solid var(--line)' : 'none', background: on ? xc.soft : 'none', color: 'var(--ink)', cursor: dis ? 'default' : 'pointer', opacity: dis ? 0.35 : 1, textAlign: 'left' }}>
                  <AcctBadge a={x} size={30} radius={9} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="ellipsis" style={{ display: 'block', fontSize: 14, fontWeight: 600 }}>{x.name}</span>
                    <span style={{ display: 'block', fontSize: 12, color: xc.c, fontWeight: 600 }}>{x.role} · {short(Math.max(0, d.bal(x.id)))}</span>
                  </span>
                  {on && <Icon name="check" size={18} style={{ color: xc.c }} />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  // Receipt scan from the top of the sheet: a photo, a gallery image, or the sample receipt.
  const scan = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) app.openSheet({ kind: 'scan', file: f });
  };

  const yd = addDays(today, -1);
  const dates: [string, string][] = [['Today', today], ['Yesterday', yd]];
  const otherDay = q.date !== today && q.date !== yd;
  const oc = chip(otherDay);

  const press = (k: string) => set({ digits: pressKey(q.digits, k) });
  // "=" folds the sum into a single number so you can keep going from the total.
  const equals = () => result != null && set({ digits: amt ? String(amt) : '' });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {!edit && (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <label className="row-btn" style={scanBtn}>
              <Icon name="scan" size={18} />
              Take a photo
              <input type="file" accept="image/*" capture="environment" onChange={scan} style={{ display: 'none' }} />
            </label>
            <label className="row-btn" style={scanBtn}>
              <Icon name="image" size={18} />
              From gallery
              <input type="file" accept="image/*" onChange={scan} style={{ display: 'none' }} />
            </label>
          </div>
          <button className="link" onClick={() => app.openSheet({ kind: 'scan', sample: true })} style={{ display: 'block', margin: '2px auto 0', minHeight: 36, fontSize: 13, textDecoration: 'underline' }}>
            No picture handy? Try a sample receipt
          </button>
        </div>
      )}
      <Seg font={14} value={q.mode} onChange={setMode} opts={[{ label: 'Expense', value: 'expense', icon: 'spend' }, { label: 'Income', value: 'income', icon: 'income' }, { label: 'Transfer', value: 'transfer', icon: 'transfer' }]} />
      <div>
        <div aria-live="polite" style={{ textAlign: 'center', fontSize: 42, fontWeight: 700, letterSpacing: '-.03em', color: amt ? 'var(--ink)' : 'var(--ink3)', padding: '2px 0' }}>{fmt(amt)}</div>
        {calc && (
          <div className="ellipsis" style={{ textAlign: 'center', fontSize: 14, color: result == null ? 'var(--expense)' : 'var(--ink2)' }}>
            {formatExpr(q.digits)} {result == null ? "· can't divide by zero" : '= ' + fmt(amt)}
          </div>
        )}
      </div>
      {q.mode !== 'transfer' && (
        <div role="radiogroup" aria-label="Category" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
          {shownCats.map((c) => {
            const on = c.id === q.cat;
            const inc = q.mode === 'income';
            return (
              <button key={c.id} role="radio" aria-checked={on} onClick={() => set({ cat: c.id })} style={{ minHeight: 64, border: `1.5px solid ${on ? 'var(--ink)' : 'var(--line)'}`, background: on ? 'var(--surface2)' : 'var(--surface)', borderRadius: 14, padding: '8px 4px', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                <span className="tile" style={{ width: 30, height: 30, borderRadius: 10, background: inc ? 'var(--income-soft)' : catBg(c.id), color: inc ? 'var(--income)' : catFg(c.id) }}>
                  {inc ? <Icon name={isIconName(c.icon) ? c.icon : 'income'} size={17} /> : <CatGlyph cat={c} size={17} />}
                </span>
                <span className="ellipsis" style={{ fontSize: 12, fontWeight: on ? 700 : 500, maxWidth: '100%' }}>{inc ? c.name : catLabel(c.name)}</span>
              </button>
            );
          })}
          {cats.length > FIRST && (
            <button aria-expanded={showAll} onClick={() => setMoreCats(!showAll)} className="row-btn" style={{ gridColumn: '1 / -1', minHeight: 44, borderRadius: 14, border: '1.5px dashed var(--line)', background: 'none', color: 'var(--ink2)', fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
              <Icon name="chev-r" size={16} style={{ transform: showAll ? 'rotate(-90deg)' : 'rotate(90deg)' }} />
              {showAll ? 'Fewer categories' : `More categories (${cats.length - FIRST})`}
            </button>
          )}
        </div>
      )}
      <div>
        <div style={{ fontSize: 12, color: 'var(--ink3)', marginBottom: 6 }}>{q.mode === 'transfer' ? 'From' : q.mode === 'income' ? 'Into account' : 'Paid from'}</div>
        {acctPicker('acct', q.acct, (id) => set({ acct: id, to: id === q.to ? data.accounts.find((x) => x.id !== id)?.id || '' : q.to }))}
      </div>
      {q.mode === 'transfer' && (
        <div>
          <div style={{ fontSize: 12, color: 'var(--ink3)', marginBottom: 6 }}>To</div>
          {acctPicker('to', q.to, (id) => set({ to: id }), q.acct)}
          {!edit && (
            <div style={{ marginTop: 10 }}>
              <label className="money-field" style={{ background: 'var(--bg)', minHeight: 44 }}>
                <span style={{ fontSize: 14 }}>Admin fee Rp</span>
                <input value={dig(feeDigits)} onChange={(e) => setFeeDigits(onlyDigits(e.target.value, 9))} inputMode="numeric" placeholder="0 (optional)" aria-label="Admin fee" style={{ padding: '10px 6px', fontSize: 15 }} />
              </label>
              {fee > 0 && <div style={{ fontSize: 12, color: 'var(--ink3)', marginTop: 4, lineHeight: 1.4 }}>Saved as a separate {fmt(fee)} expense from {a.name}, under Other.</div>}
            </div>
          )}
        </div>
      )}
      {q.mode === 'expense' && a.role === 'Savings' && amt > 0 && (
        <div style={{ background: roleColor(a.role).soft, borderRadius: 12, padding: '10px 12px', fontSize: 13, lineHeight: 1.4, display: 'flex', gap: 10 }}>
          <Icon name={roleIcon(a.role)} style={{ color: roleColor(a.role).c }} />
          <span>This will reduce your savings: <b>{a.name} {fmt(ab)} → {fmt(ab - amt)}</b></span>
        </div>
      )}
      {q.mode !== 'income' && amt > 0 && amt + fee > ab && (
        <div style={{ background: 'var(--warn-soft)', borderRadius: 12, padding: '10px 12px', fontSize: 13, lineHeight: 1.4, display: 'flex', gap: 10 }}>
          <Icon name="alert" style={{ color: 'var(--warn-ink)' }} />
          <span>This is more than your {a.name} balance ({fmt(ab)}){fee ? ' with the admin fee' : ''}. You can still save it.</span>
        </div>
      )}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        {dates.map(([label, dt]) => {
          const c = chip(q.date === dt);
          return <button key={dt} onClick={() => set({ date: dt })} style={{ flex: 'none', minHeight: 40, border: `1px solid ${c.border}`, background: c.bg, color: c.fg, borderRadius: 10, padding: '8px 10px', fontSize: 13, cursor: 'pointer' }}>{label}</button>;
        })}
        <label style={{ flex: 1, minWidth: 0, minHeight: 40, display: 'flex', alignItems: 'center', gap: 6, border: `1px solid ${oc.border}`, background: oc.bg, color: oc.fg, borderRadius: 10, padding: '0 10px', fontSize: 13, cursor: 'pointer' }}>
          <span style={{ whiteSpace: 'nowrap' }}>{otherDay ? 'Date' : 'Other day'}</span>
          <input type="date" value={q.date} max={today} aria-label="Pick a date" onChange={(e) => e.target.value && set({ date: e.target.value })} style={{ flex: 1, minWidth: 0, border: 0, background: 'none', color: 'inherit', padding: '7px 0', fontSize: 13, outline: 'none', colorScheme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light' }} />
        </label>
      </div>
      <div>
        <input
          ref={noteRef}
          value={q.note}
          onChange={(e) => set({ note: e.target.value })}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); noteRef.current?.blur(); } }}
          enterKeyHint="done"
          placeholder="Note (optional), e.g. lunch with team"
          aria-label="Note"
          style={{ width: '100%', border: '1px solid var(--line)', background: 'var(--bg)', borderRadius: 10, padding: '10px 12px', fontSize: 14, outline: 'none' }}
        />
        {suggestions.length > 0 && (
          <div className="hscroll" data-drag="1" aria-label="Note suggestions" style={{ gap: 6, marginTop: 6 }}>
            {suggestions.map((n) => (
              <button key={n} className="btn-soft" onClick={() => set({ note: n })} style={{ flex: 'none', minHeight: 34, borderRadius: 999, padding: '0 12px', fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap' }}>{n}</button>
            ))}
          </div>
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }} aria-label="Calculator">
        {['÷', '×', '−', '+', '='].map((k) => (
          <button key={k} aria-label={KEY_LABEL[k]} onClick={() => (k === '=' ? equals() : press(k))} style={{ height: 44, border: 0, borderRadius: 12, background: k === '=' ? 'var(--salary)' : 'var(--salary-soft)', color: k === '=' ? 'var(--on-accent)' : 'var(--salary)', fontSize: 22, fontWeight: 600, cursor: 'pointer' }}>
            {k}
          </button>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 6, marginTop: -6 }}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', '⌫'].map((k) => (
          <button key={k} aria-label={KEY_LABEL[k] || k} onClick={() => press(k)} style={{ height: 50, border: 0, borderRadius: 14, background: 'var(--surface2)', fontSize: 22, fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {k === '⌫' ? <Icon name="backspace" size={26} /> : k}
          </button>
        ))}
      </div>
      <button className="btn-ink" onClick={save} aria-disabled={!valid} style={{ height: 56, borderRadius: 18, fontWeight: 700, fontSize: 17, opacity: valid ? 1 : 0.4 }}>
        {edit ? 'Save changes' : q.mode === 'transfer' ? 'Save transfer' : !q.cat ? 'Pick a category' : q.mode === 'income' ? 'Save income' : 'Save expense'}
      </button>
    </div>
  );
}
