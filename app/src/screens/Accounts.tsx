import { useState } from 'react';
import { useApp } from '../ctx';
import { targetPct } from '../lib/derive';
import { addDays, cycleFor, dayDiff } from '../lib/dates';
import { dig, fmt, onlyDigits } from '../lib/format';
import { balanceOf, INTEREST, type Account, type Role } from '../lib/model';
import { AcctBadge, Bar, changeLabel, divider, Label, roleColor, roleIcon, Seg } from '../components/ui';
import { Icon, type IconName } from '../components/Icon';
import { logoFromFile } from '../lib/logo';
import { deco, TxnIcon } from '../components/txn';

const checked = (a: Account, today: string) => {
  const n = dayDiff(a.lastRec || today, today);
  return n === 0 ? 'today' : n + 'd ago';
};

export function Accounts() {
  const app = useApp();
  const { d, today } = app;
  const open = (a: Account) => app.go('acct', { acctId: a.id });
  const badge = (a: Account) => <AcctBadge a={a} size={40} radius={12} />;
  const group = (role: Role, label: string) => <Label icon={roleIcon(role)} color={roleColor(role).c} size={14}>{label}</Label>;

  return (
    <div className="screen">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px' }}>
        <div className="title">Accounts</div>
        <button className="btn-line row-btn" onClick={() => app.openSheet({ kind: 'account' })} style={{ borderRadius: 10, height: 44, padding: '0 14px' }}><Icon name="plus" size={16} />Add account</button>
      </div>
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 4px', fontSize: 13 }}>
          {group('Salary', 'Salary')}
          <span style={{ color: 'var(--ink2)' }}>{fmt(d.salBal)}</span>
        </div>
        <div className="card" style={{ borderRadius: 18, overflow: 'hidden' }}>
          {d.salA.map((a, i) => {
            const b = d.bal(a.id);
            return (
              <div key={a.id} role="button" tabIndex={0} onClick={() => open(a)} onKeyDown={(e) => e.key === 'Enter' && open(a)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 14, borderTop: divider(i), cursor: 'pointer' }}>
                {badge(a)}
                <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 600 }}>{a.name}</div><div style={{ fontSize: 13, color: 'var(--ink3)' }}>{a.type} · checked {checked(a, today)}</div></div>
                <div style={{ fontWeight: 600, color: b < 0 ? 'var(--expense)' : 'var(--ink)' }}>{fmt(b)}</div>
              </div>
            );
          })}
        </div>
      </div>
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 4px', fontSize: 13 }}>
          {group('Savings', 'Savings')}
          <span style={{ color: 'var(--ink2)' }}>{fmt(d.savTotal)}</span>
        </div>
        <div className="card" style={{ borderRadius: 18, overflow: 'hidden' }}>
          {d.savA.map((a, i) => {
            const b = d.bal(a.id);
            const pct = targetPct(b, a.target);
            return (
              <div key={a.id} role="button" tabIndex={0} onClick={() => open(a)} onKeyDown={(e) => e.key === 'Enter' && open(a)} style={{ padding: 14, borderTop: divider(i), cursor: 'pointer' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  {badge(a)}
                  <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 600 }}>{a.name}</div><div style={{ fontSize: 13, color: 'var(--ink3)' }}>{a.type} · checked {checked(a, today)}</div></div>
                  <div style={{ fontWeight: 600 }}>{fmt(b)}</div>
                </div>
                {a.target && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '10px 0 0 52px' }}>
                    <Bar pct={pct} color="var(--savings)" h={6} style={{ flex: 1 }} />
                    <span style={{ fontSize: 12, color: 'var(--ink3)' }}>{pct}% of {fmt(a.target)}</span>
                  </div>
                )}
              </div>
            );
          })}
          {!d.savA.length && <div style={{ padding: '18px 16px', fontSize: 14, color: 'var(--ink2)', lineHeight: 1.45 }}>No savings accounts yet. Add one to track it separately from your salary.</div>}
        </div>
      </div>
      {d.invA.length > 0 && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 4px', fontSize: 13 }}>
            {group('Investment', 'Investments')}
            <span style={{ color: 'var(--ink2)' }}>{fmt(d.invTotal)}</span>
          </div>
          <div className="card" style={{ borderRadius: 18, overflow: 'hidden' }}>
            {d.invA.map((a, i) => {
              const g = d.growthOf(a.id);
              const ch = changeLabel(g.gain, g.startValue, fmt);
              return (
                <div key={a.id} role="button" tabIndex={0} onClick={() => open(a)} onKeyDown={(e) => e.key === 'Enter' && open(a)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 14, borderTop: divider(i), cursor: 'pointer' }}>
                  {badge(a)}
                  <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 600 }}>{a.name}</div><div style={{ fontSize: 13, color: 'var(--ink3)' }}>{a.type} · updated {checked(a, today)}</div></div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 600 }}>{fmt(d.bal(a.id))}</div>
                    {g.gain !== 0 && <div style={{ fontSize: 12, color: ch.color }}>{ch.text}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

const smallSelect = { minWidth: 0, minHeight: 44, border: '1px solid var(--line)', background: 'var(--surface)', borderRadius: 12, padding: '6px 10px', fontSize: 14 } as const;
const arrowBtn = (off: boolean) => ({ width: 44, height: 44, border: 0, background: 'none', cursor: off ? 'default' : 'pointer', opacity: off ? 0.25 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }) as const;

export function AccountDetail() {
  const app = useApp();
  const { data, d, today } = app;
  const [targetDraft, setTargetDraft] = useState('');
  const [off, setOff] = useState<'all' | number>(0);
  const [catF, setCatF] = useState('all');
  const da = data.accounts.find((a) => a.id === app.acctId);
  if (!da) return null;

  const onLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const logo = await logoFromFile(f);
      app.commit((x) => ({ ...x, accounts: x.accounts.map((a) => (a.id === da.id ? { ...a, logo } : a)) }));
      app.toast('Logo updated');
    } catch (err) {
      app.toast((err as Error).message);
    }
  };

  const b = d.bal(da.id);
  const isSav = da.role === 'Savings';
  const isInv = da.role === 'Investment';
  const rc = roleColor(da.role);
  const interest = d.interestOf(da.id);
  const allGain = data.txns.filter((t) => t.type === 'value' && t.acct === da.id).reduce((s, t) => s + t.amount, 0);
  const history = isInv
    ? Array.from({ length: 6 }, (_, i) => {
        const c = cycleFor(today, data.settings.payday, -i);
        const gain = data.txns.filter((t) => t.type === 'value' && t.acct === da.id && t.date >= c.s && t.date <= c.e).reduce((s, t) => s + t.amount, 0);
        const start = balanceOf(data, da.id, addDays(c.s, -1));
        return { label: c.label, value: balanceOf(data, da.id, c.e), ch: changeLabel(gain, start, fmt), gain };
      })
    : [];
  const pct = targetPct(b, da.target);
  const sp = isSav ? d.savSpentOf(da.id) : 0;
  const mine = d.sorted.filter((t) => t.acct === da.id || t.to === da.id);
  const months = Array.from({ length: 12 }, (_, i) => cycleFor(today, data.settings.payday, -i));
  const range = off === 'all' ? null : months[-off];
  const items = mine
    .filter((t) => (!range || (t.date >= range.s && t.date <= range.e)) && (catF === 'all' || t.cat === catF))
    .map((t) => deco(data, t, da.id));
  const usedCats = new Set(mine.map((t) => t.cat).filter(Boolean));
  const lr = dayDiff(da.lastRec || today, today);
  const salaryCount = data.accounts.filter((a) => a.role === 'Salary').length;
  // Opens Quick Add with this account preselected; for an investment, a transfer into it (a contribution).
  const addTxn = () => app.openSheet({ kind: 'qa', preset: isInv ? { mode: 'transfer', to: da.id } : { mode: 'expense', acct: da.id } });
  const roleOpts: { label: string; value: Role; icon: IconName }[] = [
    { label: 'Salary', value: 'Salary', icon: 'briefcase' },
    { label: 'Savings', value: 'Savings', icon: 'piggy' },
    { label: 'Investment', value: 'Investment', icon: 'invest' },
  ];
  const setRole = (role: Role) => {
    if (role === da.role) return;
    if (da.role === 'Salary' && salaryCount <= 1) return app.toast('Keep at least one Salary account. Add another one first.');
    app.commit((x) => {
      // Investment accounts carry the Investment type; leaving that role makes it a Bank account.
      const type = role === 'Investment' ? ('Investment' as const) : da.type === 'Investment' ? ('Bank' as const) : da.type;
      const accounts = x.accounts.map((a) => (a.id === da.id ? { ...a, role, type } : a));
      // The leftover sweep must point at a Savings account.
      const defSav = x.settings.defSav === da.id && role !== 'Savings' ? accounts.find((a) => a.role === 'Savings')?.id || null : x.settings.defSav;
      return { ...x, accounts, settings: { ...x.settings, defSav } };
    });
    app.toast(`${da.name} is now a ${role} account`);
  };
  const saveTarget = () => {
    const tg = Number(targetDraft);
    if (!tg) return;
    app.commit((x) => ({ ...x, accounts: x.accounts.map((a) => (a.id === da.id ? { ...a, target: tg } : a)) }));
    setTargetDraft('');
  };

  return (
    <div className="screen" style={{ paddingTop: 4 }}>
      <button className="link" onClick={() => app.go('accounts')} style={{ alignSelf: 'flex-start', fontSize: 15, minHeight: 44, padding: '0 4px', display: 'flex', alignItems: 'center', gap: 2 }}><Icon name="chev-l" />Accounts</button>
      <div className="card" style={{ borderRadius: 24, padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <label title="Add your own logo" style={{ position: 'relative', cursor: 'pointer', flex: 'none' }}>
            <AcctBadge a={da} size={52} radius={16} />
            <span className="tile" style={{ position: 'absolute', right: -6, bottom: -6, width: 24, height: 24, borderRadius: '50%', background: 'var(--surface)', border: '1px solid var(--line)', color: 'var(--ink2)' }}>
              <Icon name="camera" size={13} />
            </span>
            <input type="file" accept="image/*" onChange={onLogo} aria-label={`Add a logo for ${da.name}`} style={{ position: 'absolute', inset: 0, opacity: 0, width: '100%', height: '100%', cursor: 'pointer' }} />
          </label>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{da.name}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, marginTop: 2 }}>
              <span style={{ fontWeight: 600, color: rc.c }}>{da.role}</span>
              <span style={{ color: 'var(--ink3)' }}>· {da.type}</span>
            </div>
          </div>
        </div>
        <div style={{ marginTop: 16 }}>
          <Seg font={14} value={da.role} onChange={setRole} opts={roleOpts} />
        </div>
        <div style={{ fontSize: 36, fontWeight: 700, letterSpacing: '-.03em', margin: '16px 0 4px', color: b < 0 ? 'var(--expense)' : undefined }}>{fmt(b)}</div>
        {isSav && da.target && (
          <>
            <Bar pct={pct} color="var(--savings)" style={{ marginTop: 10 }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--ink3)', marginTop: 6 }}>
              <span>{pct}% of {fmt(da.target)}</span>
              <span>{fmt(Math.max(0, da.target - b))} to go</span>
            </div>
          </>
        )}
        {isSav && !da.target && (
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <div className="money-field" style={{ flex: 1, background: 'var(--bg)', padding: '0 12px' }}>
              <span style={{ fontSize: 14 }}>Target Rp</span>
              <input value={dig(targetDraft)} onChange={(e) => setTargetDraft(onlyDigits(e.target.value))} inputMode="numeric" placeholder="20.000.000" aria-label="Savings target" style={{ padding: '10px 6px' }} />
            </div>
            <button className="btn" onClick={saveTarget} style={{ flex: 'none', minHeight: 44, whiteSpace: 'nowrap', borderRadius: 12, padding: '0 14px', background: 'var(--savings)', color: 'var(--on-accent)' }}>Set target</button>
          </div>
        )}
        {sp > 0 && <div style={{ marginTop: 12, fontSize: 14, color: 'var(--expense)' }}>−{fmt(sp)} spent from savings this cycle</div>}
        {isSav && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 12 }}>
            <span style={{ fontSize: 14, color: interest.year ? 'var(--income)' : 'var(--ink3)' }}>
              {interest.year ? `+${fmt(interest.year)} interest this year` : 'No interest logged this year'}
              {interest.cycle > 0 && <span style={{ color: 'var(--ink3)' }}> · +{fmt(interest.cycle)} this cycle</span>}
            </span>
            <button className="btn-soft" onClick={() => app.openSheet({ kind: 'qa', preset: { mode: 'income', cat: INTEREST, acct: da.id } })} style={{ borderRadius: 10, height: 34, padding: '0 12px', whiteSpace: 'nowrap', fontSize: 13 }}>+ Log interest</button>
          </div>
        )}
        {isInv && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 12 }}>
            <div><div style={{ fontSize: 12, color: 'var(--ink3)' }}>This cycle</div><div style={{ fontWeight: 600, color: history[0].ch.color }}>{history[0].gain ? history[0].ch.text : 'No change'}</div></div>
            <div><div style={{ fontSize: 12, color: 'var(--ink3)' }}>All-time growth</div><div style={{ fontWeight: 600, color: changeLabel(allGain, 0, fmt).color }}>{(allGain > 0 ? '+' : '') + fmt(allGain)}</div></div>
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
          <span style={{ fontSize: 13, color: 'var(--ink3)', lineHeight: 1.4 }}>Last {isInv ? 'updated' : 'reconciled'} {lr === 0 ? 'today' : lr === 1 ? 'yesterday' : lr + ' days ago'}</span>
          <button className="btn-ink" onClick={() => app.openSheet({ kind: 'recon', acct: da.id })} style={{ flex: 'none', borderRadius: 12, height: 46, padding: '0 18px', display: 'flex', alignItems: 'center', gap: 8 }}><Icon name={isInv ? 'trend-up' : 'scale'} size={18} />{isInv ? 'Update value' : 'Reconcile'}</button>
        </div>
        <button className="btn-soft row-btn" onClick={addTxn} style={{ width: '100%', height: 46, borderRadius: 12, marginTop: 14 }}>
          <Icon name="plus" size={17} />
          {isInv ? 'Add money to ' + da.name : 'Add transaction'}
        </button>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
          <button className="btn-line row-btn" onClick={() => app.openSheet({ kind: 'acctEdit', acct: da.id })} style={{ height: 46, borderRadius: 12 }}><Icon name="pencil" size={17} />Edit</button>
          <button className="btn-line row-btn" onClick={() => app.openSheet({ kind: 'acctEdit', acct: da.id, del: true })} style={{ height: 46, borderRadius: 12, color: 'var(--expense)' }}><Icon name="trash" size={17} />Delete</button>
        </div>
      </div>
      {isInv && (
        <>
          <div style={{ fontWeight: 600, padding: '0 4px' }}>Growth by month</div>
          <div className="card" style={{ borderRadius: 18, overflow: 'hidden' }}>
            {history.map((h, i) => (
              <div key={h.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '12px 14px', borderTop: divider(i), fontSize: 14 }}>
                <span style={{ color: 'var(--ink2)' }}>{h.label}</span>
                <span style={{ textAlign: 'right' }}>
                  <span style={{ fontWeight: 600 }}>{fmt(h.value)}</span>
                  <span style={{ display: 'block', fontSize: 12, color: h.ch.color }}>{h.gain ? h.ch.text : 'No change'}</span>
                </span>
              </div>
            ))}
          </div>
        </>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 4px' }}>
        <div style={{ fontWeight: 700, fontSize: 17, flex: 1 }}>Transactions</div>
        <select aria-label="Category" value={catF} onChange={(e) => setCatF(e.target.value)} style={{ ...smallSelect, maxWidth: 170 }}>
          <option value="all">All categories</option>
          {[...data.cats, ...data.incomeCats].filter((c) => usedCats.has(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <div className="card" style={{ display: 'flex', alignItems: 'center', borderRadius: 16, padding: 4 }}>
        <button aria-label="Previous month" disabled={off === 'all' || off <= -(months.length - 1)} onClick={() => off !== 'all' && setOff(off - 1)} style={arrowBtn(off === 'all' || off <= -(months.length - 1))}>
          <Icon name="chev-l" />
        </button>
        <label style={{ flex: 1, minWidth: 0, position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer', padding: '6px 0' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 16 }}>
            {range ? range.label : 'All months'}
            <Icon name="chev-r" size={16} style={{ transform: 'rotate(90deg)', color: 'var(--ink2)' }} />
          </span>
          <span style={{ fontSize: 13, color: 'var(--ink3)' }}>{off === 'all' ? `${mine.length} transaction${mine.length === 1 ? '' : 's'}` : off === 0 ? 'This month' : off === -1 ? 'Last month' : `${-off} months ago`}</span>
          <select aria-label="Month" value={String(off)} onChange={(e) => setOff(e.target.value === 'all' ? 'all' : Number(e.target.value))} style={{ position: 'absolute', inset: 0, opacity: 0, width: '100%', cursor: 'pointer' }}>
            {months.map((c, i) => <option key={c.s} value={-i}>{c.label}</option>)}
            <option value="all">All months</option>
          </select>
        </label>
        <button aria-label="Next month" disabled={off === 'all' || off >= 0} onClick={() => off !== 'all' && setOff(off + 1)} style={arrowBtn(off === 'all' || off >= 0)}>
          <Icon name="chev-r" />
        </button>
      </div>
      <div className="card" style={{ borderRadius: 18, overflow: 'hidden' }}>
        {items.map((t, i) => (
          <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderTop: divider(i) }}>
            <TxnIcon v={t} size={36} radius={11} showAuto={false} />
            <div style={{ flex: 1, minWidth: 0 }}><div className="ellipsis" style={{ fontWeight: 500 }}>{t.title}</div><div style={{ fontSize: 13, color: 'var(--ink3)' }}>{t.dateStr}</div></div>
            <div style={{ fontWeight: 600, color: t.amtColor, whiteSpace: 'nowrap' }}>{t.amtStr}</div>
          </div>
        ))}
        {!items.length && <div style={{ padding: '22px 16px', color: 'var(--ink2)', fontSize: 14 }}>{mine.length ? 'No transactions match these filters.' : 'No transactions on this account yet.'}</div>}
      </div>
    </div>
  );
}
