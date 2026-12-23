import { useState } from 'react';
import { useApp } from '../ctx';
import { dig, fmt, onlyDigits } from '../lib/format';
import { Bar, CatGlyph, catLabel, Label } from '../components/ui';
import { catBg, catFg } from '../lib/model';
import { Icon } from '../components/Icon';
import { homeData } from './homeData';

export function Home() {
  const app = useApp();
  const h = homeData(app);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const quickAdd = () => app.openSheet({ kind: 'qa' });
  const more = (label: string, go: () => void) => (
    <button className="link row-btn" onClick={go} style={{ gap: 2, padding: '4px 0' }}>
      {label}
      <Icon name="chev-r" size={16} />
    </button>
  );

  return (
    <div className="screen">
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', padding: '0 4px' }}>
        <div className="title">Home</div>
        <div className="label" style={{ gap: 6, fontSize: 13, fontWeight: 400, color: 'var(--ink3)' }}>
          <Icon name="calendar" size={16} />
          {app.d.cyc.label}
        </div>
      </div>

      <div style={{ background: h.hero.bg, color: 'var(--on-accent)', borderRadius: 24, padding: '20px 20px 18px' }}>
        <div style={{ opacity: 0.92 }}>
          <Label icon="briefcase" size={14}>Available this month</Label>
        </div>
        <div style={{ fontSize: 40, fontWeight: 700, letterSpacing: '-.03em', margin: '6px 0 2px' }}>{h.hero.availStr}</div>
        <div style={{ fontSize: 14, opacity: 0.92 }}>{h.hero.neg ? h.hero.sub : `${h.hero.daysLeft} days left · ${h.hero.dailyStr} per day`}</div>
      </div>

      {h.pending ? (
        <div style={{ position: 'relative', background: 'var(--savings-soft)', border: '1px solid var(--line)', borderRadius: 20, padding: 16 }}>
          <button className="icon-btn" aria-label="Skip this sweep" onClick={() => { setEditing(false); h.pending!.skip(); }} style={{ position: 'absolute', top: 6, right: 6, width: 40, height: 40 }}>
            <Icon name="x" size={18} />
          </button>
          <div style={{ marginBottom: 8, paddingRight: 36 }}>
            <Label icon="piggy" color="var(--savings)" size={13}>Month-end sweep · {h.pending.cycle}</Label>
          </div>
          <div style={{ fontWeight: 600, fontSize: 16, lineHeight: 1.35, marginBottom: 4 }}>Move {h.pending.amountStr} to {h.pending.toName}.</div>
          <div style={{ color: 'var(--ink2)', fontSize: 14, marginBottom: 12 }}>Did you transfer it in your bank app?</div>
          {editing && (
            <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
              <div className="money-field" style={{ flex: 1, background: 'var(--surface)', padding: '0 12px' }}>
                <span>Rp</span>
                <input value={dig(draft)} onChange={(e) => setDraft(onlyDigits(e.target.value))} inputMode="numeric" aria-label="Sweep amount" style={{ padding: '10px 6px', fontSize: 15 }} />
              </div>
              <button className="btn-ink" onClick={() => { const a = Number(draft); if (a) { h.pending!.setAmount(a); setEditing(false); } }} style={{ flex: 'none', minHeight: 44, whiteSpace: 'nowrap', borderRadius: 12, padding: '0 16px' }}>Update</button>
            </div>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" onClick={() => { setEditing(false); h.pending!.done(); }} style={{ flex: 1, height: 44, borderRadius: 12, background: 'var(--savings)', color: 'var(--on-accent)' }}>Done</button>
            <button className="btn-line" onClick={() => { setEditing(!editing); setDraft(String(app.data.pending!.amount)); }} style={{ flex: 1, height: 44, borderRadius: 12 }}>Edit amount</button>
          </div>
        </div>
      ) : h.showNothing ? (
        <div className="card" style={{ borderRadius: 20, padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontWeight: 600, marginBottom: 12 }}>
            <span className="tile" style={{ width: 36, height: 36, borderRadius: 11, background: 'var(--warn-soft)', color: 'var(--warn-ink)' }}>
              <Icon name="bell" />
            </span>
            Nothing logged today. Did you spend anything?
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn-ink row-btn" onClick={quickAdd} style={{ flex: 1, height: 44, borderRadius: 12 }}>
              <Icon name="plus" size={18} />
              Quick add
            </button>
            <button className="btn-line" onClick={h.onNoSpend} style={{ flex: 1, height: 44, borderRadius: 12 }}>Spent nothing</button>
          </div>
        </div>
      ) : h.recon ? (
        <div className="card" style={{ borderRadius: 20, padding: 16, display: 'flex', gap: 12, alignItems: 'center' }}>
          <span className="tile" style={{ width: 36, height: 36, borderRadius: 11, background: 'var(--warn-soft)', color: 'var(--warn-ink)' }}>
            <Icon name="alert" />
          </span>
          <div style={{ flex: 1, fontSize: 14, lineHeight: 1.4 }}>
            <b>{h.recon.name}</b> hasn't been checked in {h.recon.days} days. Compare it with your bank app.
          </div>
          <button className="btn-soft" onClick={h.recon.open} style={{ borderRadius: 12, padding: '0 14px', height: 40, whiteSpace: 'nowrap' }}>Reconcile</button>
        </div>
      ) : null}

      <div className="card" style={{ borderRadius: 24, padding: '4px 18px' }}>
        <button className="plain-row" onClick={() => app.go('accounts')} style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: '14px 0', textAlign: 'left' }}>
          <span className="tile" style={{ width: 36, height: 36, borderRadius: 11, background: 'var(--savings-soft)', color: 'var(--savings)' }}>
            <Icon name="piggy" />
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontWeight: 600 }}>Total savings</span>
            <span style={{ display: 'block', fontSize: 13, color: h.savSpentColor }}>{h.savSpentLine}</span>
          </span>
          <span style={{ fontWeight: 700, fontSize: 17 }}>{fmt(app.d.savTotal)}</span>
          <Icon name="chev-r" size={16} style={{ color: 'var(--ink3)' }} />
        </button>
        {h.hasInvest && (
          <button className="plain-row" onClick={() => app.go('reports')} style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: '14px 0', textAlign: 'left', borderTop: '1px solid var(--line)' }}>
            <span className="tile" style={{ width: 36, height: 36, borderRadius: 11, background: 'var(--invest-soft)', color: 'var(--invest)' }}>
              <Icon name="invest" />
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontWeight: 600 }}>Investments</span>
              <span style={{ display: 'block', fontSize: 13, color: h.invLine.color }}>{h.invLine.text}</span>
            </span>
            <span style={{ fontWeight: 700, fontSize: 17 }}>{fmt(app.d.invTotal)}</span>
            <Icon name="chev-r" size={16} style={{ color: 'var(--ink3)' }} />
          </button>
        )}
      </div>

      {h.budgetTop.length > 0 && (
      <div className="card" style={{ borderRadius: 24, padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div className="label" style={{ fontSize: 16, fontWeight: 700 }}>
              <Icon name="target" style={{ color: 'var(--salary)' }} />
              Budgets
            </div>
            {more('All budgets', () => app.go('budgets'))}
          </div>
          {(
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {h.budgetTop.map((b) => (
                <div key={b.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginBottom: 6 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 500 }}>
                      <span className="tile" style={{ width: 26, height: 26, borderRadius: 8, background: catBg(b.id), color: catFg(b.id) }}>
                        <CatGlyph cat={b} size={15} />
                      </span>
                      {catLabel(b.name)}
                    </span>
                    <span style={{ color: b.statusColor }}>{fmt(b.spent)} <span style={{ color: 'var(--ink3)' }}>/ {fmt(b.budget!)}</span></span>
                  </div>
                  <Bar pct={b.barPct} color={b.barColor} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
