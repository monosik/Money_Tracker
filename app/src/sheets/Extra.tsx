import { useEffect, useState, type ChangeEvent } from 'react';
import { useApp } from '../ctx';
import { dig, fmt, onlyDigits } from '../lib/format';
import { acctOf, catOf, deleteAccount, deleteCategory, incomeCatOf, latestAcct, OTHER_EXPENSE, OTHER_INCOME, type AcctType, type Txn } from '../lib/model';
import { AcctBadge, catLabel, chipStyle, Seg, typeIcon } from '../components/ui';
import { Icon, INCOME_ICONS, isIconName } from '../components/Icon';

const title = { fontSize: 20, fontWeight: 700 } as const;
const field = { border: '1px solid var(--line)', background: 'var(--bg)', borderRadius: 12, padding: '11px 10px', minWidth: 0 } as const;

/**
 * Receipt scan, demo only. A real version needs OCR or an AI vision service behind a server
 * that keeps its key private, so nothing here reads the photo: it shows example lines the
 * user can review, edit and save, which is the flow a real scanner would feed.
 */
export function ScanSheet({ file, sample }: { file?: File; sample?: boolean }) {
  const app = useApp();
  const { data, today } = app;
  const [photo, setPhoto] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [acct, setAcct] = useState(latestAcct(data) || data.accounts[0]?.id || '');
  const [items, setItems] = useState<{ on: boolean; type: 'expense' | 'income'; digits: string; cat: string; note: string }[]>([]);

  // Simulated reading: example lines, clearly marked as such.
  const read = (f: File | null) => {
    setPhoto(f ? URL.createObjectURL(f) : null);
    setReading(true);
    setItems([]);
    setTimeout(() => {
      const food = data.cats.find((c) => /food/i.test(c.name))?.id || OTHER_EXPENSE;
      const shop = data.cats.find((c) => /shop|household/i.test(c.name))?.id || OTHER_EXPENSE;
      setItems([
        { on: true, type: 'expense', digits: '45000', cat: food, note: 'Lunch' },
        { on: true, type: 'expense', digits: '28500', cat: shop, note: 'Groceries' },
        { on: true, type: 'income', digits: '15000', cat: OTHER_INCOME, note: 'Refund' },
      ]);
      setReading(false);
    }, 700);
  };
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) read(f);
  };
  // Opened from Quick Add with a photo or the sample receipt: start reading straight away.
  useEffect(() => {
    if (file || sample) read(file || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const setItem = (i: number, p: Partial<(typeof items)[number]>) => setItems(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const chosen = items.filter((x) => x.on && Number(x.digits) > 0);

  const save = () => {
    if (!chosen.length) return;
    app.commit(
      (x) => ({
        ...x,
        seq: x.seq + chosen.length,
        txns: x.txns.concat(chosen.map((it, k) => ({ id: 'n' + (x.seq + k), seq: x.seq + k, type: it.type, amount: Number(it.digits), acct, cat: it.cat, date: today, note: it.note.trim() || (it.type === 'income' ? incomeCatOf(x, it.cat).name : catLabel(catOf(x, it.cat).name)) }))),
      }),
      `${chosen.length} transaction${chosen.length > 1 ? 's' : ''} saved from receipt`,
    );
    app.closeSheet();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={title}>Scan a receipt</div>
      <div style={{ background: 'var(--warn-soft)', borderRadius: 12, padding: '10px 12px', fontSize: 13, lineHeight: 1.45, display: 'flex', gap: 10 }}>
        <Icon name="alert" style={{ color: 'var(--warn-ink)' }} />
        <span><b>Demo.</b> {sample && !photo ? 'This is a sample receipt.' : "The photo isn't read yet: the lines below are examples."} Review them and keep only what's right.</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <label className="btn-line row-btn" style={{ height: 48, borderRadius: 14 }}>
          <Icon name="camera" size={18} />
          Take photo
          <input type="file" accept="image/*" capture="environment" onChange={pick} style={{ display: 'none' }} />
        </label>
        <label className="btn-line row-btn" style={{ height: 48, borderRadius: 14 }}>
          <Icon name="image" size={18} />
          From gallery
          <input type="file" accept="image/*" onChange={pick} style={{ display: 'none' }} />
        </label>
      </div>
      {photo && <img src={photo} alt="Receipt photo" style={{ maxHeight: 160, objectFit: 'contain', borderRadius: 12, background: 'var(--surface2)' }} />}
      {reading && <div style={{ fontSize: 14, color: 'var(--ink2)' }}>Reading receipt…</div>}
      {items.length > 0 && (
        <>
          <select aria-label="Account" value={acct} onChange={(e) => setAcct(e.target.value)} style={field}>
            {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          {items.map((it, i) => {
            const list = it.type === 'income' ? data.incomeCats : data.cats;
            return (
              <div key={i} className="card" style={{ borderRadius: 14, padding: 10, display: 'flex', flexDirection: 'column', gap: 8, opacity: it.on ? 1 : 0.5 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input type="checkbox" checked={it.on} onChange={(e) => setItem(i, { on: e.target.checked })} aria-label="Keep this line" style={{ width: 22, height: 22 }} />
                  <div style={{ flex: 1 }}>
                    <Seg font={13} value={it.type} onChange={(t) => setItem(i, { type: t, cat: t === 'income' ? OTHER_INCOME : OTHER_EXPENSE })} opts={[{ label: 'Expense', value: 'expense' }, { label: 'Income', value: 'income' }]} />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8 }}>
                  <div className="money-field" style={{ background: 'var(--bg)', padding: '0 10px', minWidth: 0 }}>
                    <span>Rp</span>
                    <input value={dig(it.digits)} onChange={(e) => setItem(i, { digits: onlyDigits(e.target.value) })} inputMode="numeric" aria-label="Amount" style={{ padding: '10px 4px' }} />
                  </div>
                  <select aria-label="Category" value={it.cat} onChange={(e) => setItem(i, { cat: e.target.value })} style={{ ...field, width: '100%' }}>
                    {list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <input className="text-field" value={it.note} onChange={(e) => setItem(i, { note: e.target.value })} placeholder="Note" aria-label="Note" style={{ padding: '10px 12px' }} />
              </div>
            );
          })}
          <button className="btn-ink" onClick={save} aria-disabled={!chosen.length} style={{ height: 52, borderRadius: 14, opacity: chosen.length ? 1 : 0.4 }}>
            Save {chosen.length} transaction{chosen.length === 1 ? '' : 's'}
          </button>
        </>
      )}
    </div>
  );
}

/** Turns an Untracked difference into a real expense or income once the user remembers what it was. */
export function DetailsSheet({ txn }: { txn: Txn }) {
  const app = useApp();
  const { data } = app;
  const out = txn.amount < 0;
  const list = out ? data.cats : data.incomeCats;
  const [cat, setCat] = useState(out ? OTHER_EXPENSE : OTHER_INCOME);
  const [note, setNote] = useState('');
  const save = () => {
    const name = out ? catLabel(catOf(data, cat).name) : incomeCatOf(data, cat).name;
    app.commit(
      (x) => ({ ...x, txns: x.txns.map((t) => (t.id === txn.id ? { ...t, type: out ? 'expense' : 'income', amount: Math.abs(txn.amount), cat, note: note.trim() || name } : t)) }),
      'Details added',
    );
    app.closeSheet();
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={title}>Add details</div>
      <div style={{ fontSize: 14, color: 'var(--ink2)', lineHeight: 1.45 }}>
        {fmt(Math.abs(txn.amount))} {out ? 'left' : 'came into'} {acctOf(data, txn.acct).name} without being logged. If you remember what it was, record it as {out ? 'an expense' : 'income'}.
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {list.map((c) => (
          <button key={c.id} onClick={() => setCat(c.id)} aria-pressed={cat === c.id} style={chipStyle(cat === c.id, { minHeight: 40, borderRadius: 999, padding: '0 14px', fontSize: 14 })}>
            {out ? c.name : c.name}
          </button>
        ))}
      </div>
      <input className="text-field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was it? e.g. parking" aria-label="Note" />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <button className="btn-line" onClick={app.closeSheet} style={{ height: 50, borderRadius: 14 }}>Keep as Untracked</button>
        <button className="btn-ink" onClick={save} style={{ height: 50, borderRadius: 14 }}>Save as {out ? 'expense' : 'income'}</button>
      </div>
    </div>
  );
}

/** Rename an account, change its type, set or remove its logo, or delete it. */
export function AcctEditSheet({ acct, del: askDelete }: { acct: string; del?: boolean }) {
  const app = useApp();
  const { data } = app;
  const a = acctOf(data, acct);
  const [name, setName] = useState(a.name);
  const [type, setType] = useState<AcctType>(a.type);
  const lastSalary = a.role === 'Salary' && data.accounts.filter((x) => x.role === 'Salary').length <= 1;
  const [confirm, setConfirm] = useState(!!askDelete && !lastSalary);
  const count = data.txns.filter((t) => t.acct === acct || t.to === acct).length;

  const save = () => {
    const n = name.trim();
    if (!n) return;
    app.commit((x) => ({ ...x, accounts: x.accounts.map((y) => (y.id === acct ? { ...y, name: n, type } : y)) }));
    app.closeSheet();
    app.toast('Account updated');
  };
  const del = () => {
    app.commit((x) => deleteAccount(x, acct), `${a.name} deleted`);
    app.go('accounts');
  };

  if (askDelete && lastSalary)
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={title}>Can't delete {a.name}</div>
        <div style={{ fontSize: 14, color: 'var(--ink2)', lineHeight: 1.5 }}>It's your only Salary account, and the app needs at least one. Add another Salary account first, or change this one's name instead.</div>
        <button className="btn-ink" onClick={app.closeSheet} style={{ height: 50, borderRadius: 14 }}>OK</button>
      </div>
    );

  if (confirm)
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={title}>Delete {a.name}?</div>
        <div style={{ fontSize: 14, color: 'var(--ink2)', lineHeight: 1.5 }}>
          This removes the account and its {count} transaction{count === 1 ? '' : 's'}. You can undo it right after.
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button className="btn-line" onClick={() => (askDelete ? app.closeSheet() : setConfirm(false))} style={{ height: 50, borderRadius: 14 }}>Cancel</button>
          <button className="btn" onClick={del} style={{ height: 50, borderRadius: 14, background: 'var(--expense)', color: 'var(--on-accent)' }}>Delete account</button>
        </div>
      </div>
    );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={title}>Edit account</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <AcctBadge a={a} size={52} radius={16} />
        <div style={{ fontSize: 13, color: 'var(--ink2)', lineHeight: 1.45 }}>Tap the badge on the account page to add your own logo.</div>
      </div>
      <input className="text-field" value={name} onChange={(e) => setName(e.target.value)} aria-label="Account name" />
      {a.role !== 'Investment' && (
        <div style={{ display: 'flex', gap: 6 }}>
          {(['Bank', 'E-wallet', 'Cash'] as const).map((x) => (
            <button key={x} onClick={() => setType(x)} style={chipStyle(type === x, { flex: 1, minHeight: 44, borderRadius: 10, fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 })}>
              <Icon name={typeIcon(x)} size={17} />
              {x}
            </button>
          ))}
        </div>
      )}
      {a.logo && (
        <button className="btn-line row-btn" onClick={() => app.commit((x) => ({ ...x, accounts: x.accounts.map((y) => (y.id === acct ? { ...y, logo: undefined } : y)) }))} style={{ height: 44, borderRadius: 12 }}>
          <Icon name="x" size={16} />
          Remove logo
        </button>
      )}
      <button className="btn-ink" onClick={save} aria-disabled={!name.trim()} style={{ height: 50, borderRadius: 14, opacity: name.trim() ? 1 : 0.4 }}>Save</button>
      {lastSalary ? (
        <div style={{ fontSize: 13, color: 'var(--ink3)', lineHeight: 1.45 }}>This is your only Salary account, so it can't be deleted.</div>
      ) : (
        <button className="row-btn" onClick={() => setConfirm(true)} style={{ height: 46, borderRadius: 14, border: '1px solid var(--line)', background: 'none', color: 'var(--expense)', fontWeight: 600, cursor: 'pointer' }}>
          <Icon name="trash" size={18} />
          Delete account
        </button>
      )}
    </div>
  );
}

export function CatDeleteSheet({ cat, id }: { cat: 'expense' | 'income'; id: string }) {
  const app = useApp();
  const { data } = app;
  const c = cat === 'expense' ? catOf(data, id) : incomeCatOf(data, id);
  const count = data.txns.filter((t) => t.type === cat && t.cat === id).length;
  const del = () => {
    app.commit((x) => deleteCategory(x, cat, id), `${c.name} deleted`);
    app.closeSheet();
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={title}>Delete {c.name}?</div>
      <div style={{ fontSize: 14, color: 'var(--ink2)', lineHeight: 1.5 }}>
        {count ? `Its ${count} transaction${count === 1 ? '' : 's'} will move to Other.` : 'No transactions use it.'} {cat === 'expense' && c.budget ? 'Its budget is removed too.' : ''}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <button className="btn-line" onClick={app.closeSheet} style={{ height: 50, borderRadius: 14 }}>Cancel</button>
        <button className="btn" onClick={del} style={{ height: 50, borderRadius: 14, background: 'var(--expense)', color: 'var(--on-accent)' }}>Delete</button>
      </div>
    </div>
  );
}

export function IconPickSheet({ id }: { id: string }) {
  const app = useApp();
  const c = incomeCatOf(app.data, id);
  const pick = (icon: string) => {
    app.commit((x) => ({ ...x, incomeCats: x.incomeCats.map((y) => (y.id === id ? { ...y, icon } : y)) }));
    app.closeSheet();
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={title}>Icon for {c.name}</div>
      <div role="radiogroup" aria-label="Icons" style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 8 }}>
        {INCOME_ICONS.map((n) => {
          const on = (isIconName(c.icon) ? c.icon : 'income') === n;
          return (
            <button key={n} role="radio" aria-checked={on} aria-label={n} onClick={() => pick(n)} style={{ aspectRatio: '1', minHeight: 44, borderRadius: 12, border: `1.5px solid ${on ? 'var(--income)' : 'var(--line)'}`, background: on ? 'var(--income-soft)' : 'var(--surface)', color: on ? 'var(--income)' : 'var(--ink2)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={n} size={22} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
