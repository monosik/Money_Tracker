import { useEffect, useState } from 'react';
import { useApp, type Screen } from '../ctx';
import { firstDue, nice, parse, type Freq } from '../lib/dates';
import { dig, fmt, onlyDigits, ordinal, uid } from '../lib/format';
import { acctOf, emptyData, INTEREST, type Rule } from '../lib/model';
import { Seg } from '../components/ui';
import { Icon, type IconName } from '../components/Icon';
import { AccountForm } from '../screens/Onboarding';
import { QuickAdd } from './QuickAdd';
import { AcctEditSheet, CatDeleteSheet, DetailsSheet, IconPickSheet, ScanSheet } from './Extra';

export function SheetHost() {
  const app = useApp();
  const s = app.sheet;
  useEffect(() => {
    if (!s) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && app.closeSheet();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [s, app]);
  if (!s) return null;
  return (
    <>
      <div className="scrim" onClick={app.closeSheet} />
      <div className="sheet" role="dialog" aria-modal="true">
        <div className="sheet-top">
          <div className="grabber" />
          <button className="sheet-x" onClick={app.closeSheet} aria-label="Close">
            <Icon name="x" />
          </button>
        </div>
        {s.kind === 'qa' && <QuickAdd edit={s.edit} preset={s.preset} />}
        {s.kind === 'scan' && <ScanSheet file={s.file} sample={s.sample} />}
        {s.kind === 'details' && <DetailsSheet txn={s.txn} />}
        {s.kind === 'acctEdit' && <AcctEditSheet acct={s.acct} del={s.del} />}
        {s.kind === 'catDelete' && <CatDeleteSheet cat={s.cat} id={s.id} />}
        {s.kind === 'iconPick' && <IconPickSheet id={s.id} />}
        {s.kind === 'more' && <More />}
        {s.kind === 'recon' && <Reconcile acct={s.acct} />}
        {s.kind === 'rule' && <RuleSheet rule={s.rule} />}
        {s.kind === 'account' && <AddAccount />}
        {s.kind === 'reset' && <ConfirmReset />}
      </div>
    </>
  );
}

function More() {
  const app = useApp();
  const items: [string, Screen, IconName][] = [['Budgets', 'budgets', 'target'], ['Recurring', 'recurring', 'repeat'], ['Settings', 'settings', 'sliders']];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 6 }}>
      {items.map(([label, id, icon]) => (
        <button key={id} onClick={() => app.go(id)} style={{ display: 'flex', alignItems: 'center', gap: 14, height: 64, padding: '0 16px', borderRadius: 16, border: '1px solid var(--line)', background: 'var(--bg)', fontSize: 16, fontWeight: 600, cursor: 'pointer', textAlign: 'left' }}>
          <span className="tile" style={{ width: 38, height: 38, borderRadius: 12, background: 'var(--salary-soft)', color: 'var(--salary)' }}>
            <Icon name={icon} />
          </span>
          <span style={{ flex: 1 }}>{label}</span>
          <Icon name="chev-r" size={18} style={{ color: 'var(--ink3)' }} />
        </button>
      ))}
    </div>
  );
}

function Reconcile({ acct }: { acct: string }) {
  const app = useApp();
  const { data, today } = app;
  const [digits, setDigits] = useState('');
  const a = acctOf(data, acct);
  const inv = a.role === 'Investment';
  const sav = a.role === 'Savings';
  const app_ = app.d.bal(acct);
  const has = digits !== '';
  const real = Number(digits) || 0;
  const diff = real - app_;
  const markChecked = (x: typeof data) => x.accounts.map((y) => (y.id === acct ? { ...y, lastRec: today } : y));
  const addTxn = (t: { type: 'adjust' | 'value' | 'income'; note: string; cat?: string }, msg: string) => {
    app.commit((x) => ({ ...x, txns: x.txns.concat([{ id: 'n' + x.seq, seq: x.seq, amount: diff, acct, date: today, ...t }]), seq: x.seq + 1, accounts: markChecked(x) }), msg);
    app.closeSheet();
  };

  const record = () => addTxn({ type: 'adjust', note: 'Untracked' }, `Recorded ${fmt(Math.abs(diff))} as Untracked`);
  const recordInterest = () => addTxn({ type: 'income', cat: INTEREST, note: 'Interest' }, `Recorded ${fmt(diff)} interest`);
  const recordValue = () => addTxn({ type: 'value', note: 'Value update' }, `${a.name} ${diff > 0 ? 'grew' : 'fell'} ${fmt(Math.abs(diff))}`);
  const find = () => app.go('txns', { filters: { type: 'all', acct, cat: 'all', off: 0, q: '' } });
  const markOk = () => {
    app.commit((x) => ({ ...x, accounts: markChecked(x) }));
    app.closeSheet();
    app.toast(a.name + ' checked');
  };

  const explain = !has
    ? inv
      ? 'The change is your gain or loss since you last updated it. Money you put in or took out should be logged as a transfer.'
      : 'The difference is money you spent or received without logging it.'
    : diff === 0
      ? 'Everything matches. Nice.'
      : inv
        ? `${a.name} ${diff > 0 ? 'grew' : 'fell'} ${fmt(Math.abs(diff))}. This is recorded as market ${diff > 0 ? 'growth' : 'loss'}, not as spending.`
        : diff < 0
          ? `${fmt(-diff)} left the account without being logged. Record it as Untracked, or look for the missing entries yourself.`
          : sav
            ? `${fmt(diff)} more than expected. If your bank paid interest, record it as interest. Otherwise record it as Untracked income, or find the missing entry.`
            : `${fmt(diff)} more than expected. Record it as Untracked income, or find the missing entry.`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ fontSize: 20, fontWeight: 700 }}>{inv ? 'Update value · ' : 'Reconcile '}{a.name}</div>
      <div style={{ fontSize: 14, color: 'var(--ink2)' }}>{inv ? 'Enter the current value from your investment app.' : 'Enter the real balance from your bank app.'}</div>
      <div className="money-field" style={{ border: '1.5px solid var(--ink)', background: 'var(--bg)', borderRadius: 14 }}>
        <span style={{ fontSize: 18 }}>Rp</span>
        <input autoFocus value={dig(digits)} onChange={(e) => setDigits(onlyDigits(e.target.value, 13))} inputMode="numeric" placeholder="0" aria-label={inv ? 'Current value' : 'Real balance'} style={{ padding: '14px 8px', fontSize: 22, fontWeight: 600 }} />
      </div>
      <div style={{ background: 'var(--surface2)', borderRadius: 14, padding: 14, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--ink2)' }}>{inv ? 'Value in app' : 'Balance in app'}</span><span>{fmt(app_)}</span></div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--ink2)' }}>{inv ? 'Current value' : 'Real balance'}</span><span>{has ? fmt(real) : '—'}</span></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--line)', paddingTop: 8, fontWeight: 700 }}>
          <span>{inv ? 'Change' : 'Difference'}</span>
          <span style={{ color: !has || diff === 0 ? 'var(--ink)' : diff < 0 ? 'var(--expense)' : 'var(--income)' }}>{has ? (diff > 0 ? '+' : '') + fmt(diff) : '—'}</span>
        </div>
      </div>
      <div style={{ fontSize: 13, color: 'var(--ink2)', lineHeight: 1.45 }}>{explain}</div>
      {has && diff !== 0 && inv && (
        <button className="btn" onClick={recordValue} style={{ height: 50, borderRadius: 14, background: 'var(--invest)', color: 'var(--on-accent)' }}>{diff > 0 ? 'Record growth' : 'Record loss'}</button>
      )}
      {has && diff > 0 && sav && (
        <button className="btn" onClick={recordInterest} style={{ height: 50, borderRadius: 14, background: 'var(--savings)', color: 'var(--on-accent)' }}>Record as interest</button>
      )}
      {has && diff !== 0 && !inv && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button className="btn-line" onClick={find} style={{ height: 50, borderRadius: 14 }}>Skip, I'll find it</button>
          <button className={sav && diff > 0 ? 'btn-line' : 'btn-ink'} onClick={record} style={{ height: 50, borderRadius: 14 }}>Record as Untracked</button>
        </div>
      )}
      {has && diff === 0 && (
        <button className="btn" onClick={markOk} style={{ height: 50, borderRadius: 14, background: 'var(--income)', color: 'var(--on-accent)' }}>{inv ? 'Value unchanged · Mark as checked' : 'Balances match · Mark as checked'}</button>
      )}
    </div>
  );
}

function RuleSheet({ rule }: { rule: Rule | null }) {
  const app = useApp();
  const { data, d, today } = app;
  const [r, setR] = useState(() => ({
    name: rule?.name || '',
    type: rule?.type || ('expense' as Rule['type']),
    digits: rule ? String(rule.amount) : '',
    acct: rule?.acct || (d.salA[0] || data.accounts[0])?.id || '',
    to: rule?.to || data.settings.defSav || d.savA[0]?.id || '',
    cat: rule?.cat || (rule?.type === 'expense' || !rule ? 'bills' : null),
    freq: (rule?.freq || 'monthly') as Freq,
    day: rule?.day ?? 1,
  }));
  const set = (p: Partial<typeof r>) => setR({ ...r, ...p });
  const isTr = r.type === 'transfer';
  const ok = (isTr || !!r.name.trim()) && !!Number(r.digits) && !!r.acct && (!isTr || (!!r.to && r.to !== r.acct));
  const sel = { border: '1px solid var(--line)', background: 'var(--bg)', borderRadius: 12, padding: '11px 10px', minWidth: 0 } as const;

  const save = () => {
    if (!ok) return;
    const base = {
      name: r.name.trim() || 'Auto-save',
      type: r.type,
      amount: Number(r.digits),
      acct: r.acct,
      to: isTr ? r.to : undefined,
      cat: r.type === 'expense' ? r.cat || 'other' : null,
      freq: r.freq,
      day: r.day,
    };
    app.commit((x) => ({
      ...x,
      recurring: rule
        ? x.recurring.map((y) => (y.id === rule.id ? { ...y, ...base, nextDue: y.day === r.day && (y.freq || 'monthly') === r.freq ? y.nextDue : firstDue(today, r.freq, r.day) } : y))
        : x.recurring.concat([{ id: uid('r'), ...base, paused: false, nextDue: firstDue(today, r.freq, r.day) }]),
    }));
    app.closeSheet();
  };
  const del = () => {
    app.commit((x) => ({ ...x, recurring: x.recurring.filter((y) => y.id !== rule!.id) }), 'Rule deleted');
    app.closeSheet();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ fontSize: 20, fontWeight: 700 }}>{rule ? 'Edit rule' : 'New recurring rule'}</div>
      <Seg value={r.type} onChange={(t) => set({ type: t, cat: t === 'expense' ? r.cat || 'bills' : null })} opts={[{ label: 'Expense', value: 'expense' }, { label: 'Income', value: 'income' }, { label: 'Transfer', value: 'transfer' }]} />
      <input className="text-field" value={r.name} onChange={(e) => set({ name: e.target.value })} placeholder={isTr ? 'Name (optional), e.g. Auto-save' : r.type === 'income' ? 'Name, e.g. Salary' : 'Name, e.g. Internet bill'} aria-label="Rule name" />
      <div className="money-field" style={{ background: 'var(--bg)' }}>
        <span>Rp</span>
        <input value={dig(r.digits)} onChange={(e) => set({ digits: onlyDigits(e.target.value) })} inputMode="numeric" placeholder="Amount" aria-label="Amount" style={{ padding: '12px 6px' }} />
      </div>
      {isTr ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)', alignItems: 'center', gap: 6 }}>
          <select aria-label="From account" value={r.acct} onChange={(e) => set({ acct: e.target.value })} style={sel}>
            {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <Icon name="chev-r" size={18} style={{ color: 'var(--ink3)' }} />
          <select aria-label="To account" value={r.to} onChange={(e) => set({ to: e.target.value })} style={sel}>
            {data.accounts.map((a) => <option key={a.id} value={a.id} disabled={a.id === r.acct}>{a.name}</option>)}
          </select>
        </div>
      ) : (
        <select aria-label="Account" value={r.acct} onChange={(e) => set({ acct: e.target.value })} style={sel}>
          {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      )}
      <div>
        <div style={{ fontSize: 12, color: 'var(--ink3)', marginBottom: 6 }}>Repeats</div>
        <Seg
          font={14}
          value={r.freq}
          onChange={(f) => set({ freq: f, day: f === 'weekly' ? parse(today).getDay() : f === 'monthly' ? Math.min(28, parse(today).getDate()) : 1 })}
          opts={[{ label: 'Every day', value: 'daily' }, { label: 'Every week', value: 'weekly' }, { label: 'Every month', value: 'monthly' }]}
        />
      </div>
      {r.freq === 'weekly' && (
        <select aria-label="Day of the week" value={String(r.day)} onChange={(e) => set({ day: Number(e.target.value) })} style={sel}>
          {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((w, i) => <option key={w} value={i}>Every {w}</option>)}
        </select>
      )}
      {r.freq === 'monthly' && (
        <select aria-label="Day of month" value={String(r.day)} onChange={(e) => set({ day: Number(e.target.value) })} style={sel}>
          {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>Every {ordinal(i + 1)}</option>)}
        </select>
      )}
      {r.type === 'expense' && (
        <select aria-label="Category" value={r.cat || 'other'} onChange={(e) => set({ cat: e.target.value })} style={sel}>
          {d.activeCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      )}
      <div style={{ fontSize: 13, color: 'var(--ink3)', lineHeight: 1.45 }}>
        Logged automatically {r.freq === 'daily' ? 'each day' : 'on the due date'}, first on {nice(rule && rule.day === r.day && (rule.freq || 'monthly') === r.freq ? rule.nextDue : firstDue(today, r.freq, r.day))}. {isTr ? "It's saved as a transfer, so it never counts as spending." : 'Each entry shows in Transactions with a repeat icon.'}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        {rule && <button onClick={del} style={{ height: 52, padding: '0 18px', borderRadius: 14, border: '1px solid var(--line)', background: 'none', color: 'var(--expense)', fontWeight: 600, cursor: 'pointer' }}>Delete</button>}
        <button className="btn-ink" onClick={save} aria-disabled={!ok} style={{ flex: 1, height: 52, borderRadius: 14, opacity: ok ? 1 : 0.4 }}>Save rule</button>
      </div>
    </div>
  );
}

function AddAccount() {
  const app = useApp();
  const { today } = app;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ fontSize: 20, fontWeight: 700 }}>Add account</div>
      <AccountForm
        withTarget
        defaultRole="Savings"
        onAdd={(a) => {
          app.commit((x) => ({
            ...x,
            accounts: x.accounts.concat([{ id: a.id, name: a.name, type: a.type, role: a.role, start: a.bal, target: a.target, lastRec: today }]),
            settings: a.role === 'Savings' && !x.settings.defSav ? { ...x.settings, defSav: a.id } : x.settings,
          }));
          app.closeSheet();
          app.toast(a.name + ' added');
        }}
      />
    </div>
  );
}

function ConfirmReset() {
  const app = useApp();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ fontSize: 20, fontWeight: 700 }}>Reset all data?</div>
      <div style={{ fontSize: 14, color: 'var(--ink2)', lineHeight: 1.5 }}>This deletes every account, transaction and setting on this device. It can't be undone. Export a backup first if you might need it.</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 6 }}>
        <button className="btn-line" onClick={app.closeSheet} style={{ height: 50, borderRadius: 14 }}>Cancel</button>
        <button className="btn" onClick={() => { app.commit(() => emptyData()); app.go('onboarding'); }} style={{ height: 50, borderRadius: 14, background: 'var(--expense)', color: 'var(--on-accent)' }}>Reset everything</button>
      </div>
    </div>
  );
}
