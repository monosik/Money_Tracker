import { useMemo, useRef, useState } from 'react';
import { useApp } from '../ctx';
import { fmt, short } from '../lib/format';
import { catBg, catChart, catFg, catOf, incomeCatOf } from '../lib/model';
import { lastCycles } from '../lib/reports';
import { Bar, CatGlyph, catLabel, changeLabel, Seg } from '../components/ui';
import { Icon, isIconName } from '../components/Icon';

const N = 6;

export function Reports() {
  const app = useApp();
  const { data, today } = app;
  const [off, setOff] = useState(0);
  const all = useMemo(() => lastCycles(data, today, N), [data, today]);
  const sel = N - 1 + off;
  const R = all[sel];

  let acc = 0;
  const stops = R.byCat.map((x) => {
    const p = R.total ? (x.a / R.total) * 100 : 0;
    const s = `${catChart(x.id)} ${acc}% ${acc + p}%`;
    acc += p;
    return s;
  });
  const maxB = Math.max(1, ...all.map((c) => c.total));
  const points = (line: number[]) => {
    const lmin = Math.min(...line);
    const lmax = Math.max(...line);
    return line.map((x, i) => `${((i * 300) / (line.length - 1)).toFixed(1)},${(92 - (lmax === lmin ? 0.5 : (x - lmin) / (lmax - lmin)) * 80).toFixed(1)}`).join(' ');
  };
  const linePts = points(all.map((c) => c.savings));
  const invPts = points(all.map((c) => c.invValue));
  const hasInv = app.d.invA.length > 0;
  const invAll = all.reduce((s, c) => s + c.invGain, 0);
  const salPct = R.total ? Math.round(((R.total - R.fromSav) / R.total) * 100) : 100;
  const canPrev = off > -(N - 1);
  const canNext = off < 0;

  return (
    <div className="screen">
      <div className="title" style={{ padding: '0 4px' }}>Reports</div>
      <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderRadius: 14, padding: 4 }}>
        <button aria-label="Previous cycle" disabled={!canPrev} onClick={() => setOff(off - 1)} style={{ width: 44, height: 40, border: 0, background: 'none', cursor: canPrev ? 'pointer' : 'default', opacity: canPrev ? 1 : 0.25, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="chev-l" /></button>
        <span style={{ fontWeight: 600 }}>{R.cyc.label}</span>
        <button aria-label="Next cycle" disabled={!canNext} onClick={() => setOff(off + 1)} style={{ width: 44, height: 40, border: 0, background: 'none', cursor: canNext ? 'pointer' : 'default', opacity: canNext ? 1 : 0.25, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="chev-r" /></button>
      </div>

      {R.total === 0 ? (
        <div style={{ textAlign: 'center', padding: '50px 20px', color: 'var(--ink2)', lineHeight: 1.5 }}>No spending recorded in this cycle yet.</div>
      ) : (
        <>
          <div className="card" style={{ borderRadius: 22, padding: 18 }}>
            <div style={{ fontWeight: 600, marginBottom: 14 }}>Spending by category</div>
            <div style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
              <div role="img" aria-label="Spending by category" style={{ width: 132, height: 132, flex: 'none', borderRadius: '50%', background: `conic-gradient(${stops.join(',')})`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ width: 88, height: 88, borderRadius: '50%', background: 'var(--surface)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  <span style={{ fontSize: 11, color: 'var(--ink3)' }}>Total</span>
                  <span style={{ fontWeight: 700, fontSize: 15 }}>{short(R.total)}</span>
                </div>
              </div>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 7, minWidth: 0 }}>
                {R.byCat.map((x) => (
                  <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: catChart(x.id), flex: 'none', display: 'block' }} />
                    <span className="ellipsis" style={{ flex: 1, color: 'var(--ink2)' }}>{catOf(data, x.id).name}</span>
                    <span style={{ fontWeight: 600 }}>{Math.round((x.a / R.total) * 100)}%</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="card" style={{ borderRadius: 20, padding: 16 }}>
              <div className="label" style={{ gap: 6, fontSize: 13, fontWeight: 400, color: 'var(--ink3)' }}><Icon name="spend" size={16} />Total spent</div>
              <div style={{ fontSize: 19, fontWeight: 700, marginTop: 4 }}>{fmt(R.total)}</div>
            </div>
            <div style={{ background: 'var(--surface)', border: '1.5px dashed var(--ink3)', borderRadius: 20, padding: 16 }}>
              <div className="label" style={{ gap: 6, fontSize: 13, fontWeight: 400, color: 'var(--ink3)' }}><Icon name="help" size={16} />Unlogged spending</div>
              <div style={{ fontSize: 19, fontWeight: 700, marginTop: 4 }}>{fmt(R.untracked)}</div>
            </div>
          </div>
          <div className="card" style={{ borderRadius: 22, padding: 18 }}>
            <div style={{ fontWeight: 600, marginBottom: 12 }}>Paid from salary vs savings</div>
            <div style={{ display: 'flex', height: 12, borderRadius: 6, overflow: 'hidden', gap: 2 }}>
              <div style={{ width: salPct + '%', background: 'var(--salary)' }} />
              <div style={{ flex: 1, background: 'var(--savings)' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, fontSize: 13 }}>
              <div><div className="label" style={{ gap: 6, fontSize: 13, color: 'var(--salary)' }}><Icon name="briefcase" size={16} />Salary</div><div>{fmt(R.total - R.fromSav)}</div></div>
              <div style={{ textAlign: 'right' }}><div className="label" style={{ gap: 6, fontSize: 13, justifyContent: 'flex-end', color: 'var(--savings)' }}><Icon name="piggy" size={16} />Savings</div><div>{fmt(R.fromSav)}</div></div>
            </div>
          </div>
        </>
      )}
      {(R.total > 0 || R.incomeTotal > 0) && <SpentIncomeCard spent={R.byCat} spentTotal={R.total} income={R.incomeBy} incomeTotal={R.incomeTotal} key={R.cyc.s} />}

      <div className="card" style={{ borderRadius: 22, padding: 18 }}>
        <div style={{ fontWeight: 600, marginBottom: 14 }}>Spending, last 6 cycles</div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 130 }}>
          {all.map((c, i) => (
            <div key={c.cyc.s} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, height: '100%', justifyContent: 'flex-end' }}>
              <span style={{ fontSize: 10, color: 'var(--ink3)' }}>{short(c.total)}</span>
              <div style={{ width: '100%', height: Math.max(2, Math.round((c.total / maxB) * 100 * 0.82)) + '%', background: i === sel ? 'var(--salary)' : 'var(--surface2)', borderRadius: '6px 6px 3px 3px' }} />
              <span style={{ fontSize: 11, color: 'var(--ink2)' }}>{c.cyc.bar}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="card" style={{ borderRadius: 22, padding: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
          <span style={{ fontWeight: 600 }}>Savings growth</span>
          <span style={{ fontSize: 14, color: 'var(--savings)', fontWeight: 600 }}>{fmt(app.d.savTotal)}</span>
        </div>
        <svg viewBox="0 0 300 100" role="img" aria-label="Savings balance at the end of each cycle" style={{ width: '100%', height: 110, display: 'block', overflow: 'visible' }}>
          <polyline points={linePts} fill="none" stroke="var(--savings)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--ink3)', marginTop: 6 }}>
          {all.map((c) => <span key={c.cyc.s}>{c.cyc.bar}</span>)}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--line)', fontSize: 14 }}>
          <span style={{ color: 'var(--ink2)' }}>Interest earned · {R.cyc.label}</span>
          <span style={{ fontWeight: 600, color: R.interest ? 'var(--income)' : 'var(--ink3)' }}>{R.interest ? '+' + fmt(R.interest) : fmt(0)}</span>
        </div>
      </div>
      {hasInv && (
        <div className="card" style={{ borderRadius: 22, padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
            <span style={{ fontWeight: 600 }}>Investment growth</span>
            <span style={{ fontSize: 14, color: 'var(--invest)', fontWeight: 600 }}>{fmt(app.d.invTotal)}</span>
          </div>
          <div style={{ fontSize: 13, color: changeLabel(invAll, 0, fmt).color, marginBottom: 10 }}>{(invAll > 0 ? '+' : '') + fmt(invAll)} market change over 6 cycles</div>
          <svg viewBox="0 0 300 100" role="img" aria-label="Investment value at the end of each cycle" style={{ width: '100%', height: 110, display: 'block', overflow: 'visible' }}>
            <polyline points={invPts} fill="none" stroke="var(--invest)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${N},1fr)`, marginTop: 6, textAlign: 'center' }}>
            {all.map((c, i) => (
              <div key={c.cyc.s} style={{ textAlign: i === 0 ? 'left' : i === N - 1 ? 'right' : 'center' }}>
                <div style={{ fontSize: 11, color: 'var(--ink3)' }}>{c.cyc.bar}</div>
                <div style={{ fontSize: 10, fontWeight: 600, color: changeLabel(c.invGain, 0, short).color }}>{c.invGain ? (c.invGain > 0 ? '+' : '−') + short(Math.abs(c.invGain)) : '–'}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

type Row = { id: string; a: number };

/** One card, two tabs: where money went and where it came from. Swipe sideways to switch tabs. */
function SpentIncomeCard({ spent, spentTotal, income, incomeTotal }: { spent: Row[]; spentTotal: number; income: Row[]; incomeTotal: number }) {
  const { data } = useApp();
  const [tab, setTab] = useState<'spent' | 'income'>('spent');
  const [all, setAll] = useState(false);
  const sx = useRef<number | null>(null);
  const rows = tab === 'spent' ? spent : income;
  const total = tab === 'spent' ? spentTotal : incomeTotal;
  const shown = all ? rows : rows.slice(0, 3);
  const swap = (t: 'spent' | 'income') => { setTab(t); setAll(false); };
  return (
    <div
      className="card"
      style={{ borderRadius: 22, padding: 18, touchAction: 'pan-y' }}
      onPointerDown={(e) => { sx.current = e.clientX; }}
      onPointerUp={(e) => {
        if (sx.current == null) return;
        const dx = e.clientX - sx.current;
        sx.current = null;
        if (dx < -40) swap('income');
        else if (dx > 40) swap('spent');
      }}
    >
      <Seg font={14} value={tab} onChange={swap} opts={[{ label: 'Spent', value: 'spent', icon: 'spend' }, { label: 'Income', value: 'income', icon: 'income' }]} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', margin: '14px 0 4px' }}>
        <span style={{ fontSize: 13, color: 'var(--ink3)' }}>{tab === 'spent' ? 'Total spent' : 'Total income'}</span>
        <span style={{ fontWeight: 700, color: tab === 'spent' ? 'var(--expense)' : 'var(--income)' }}>{fmt(total)}</span>
      </div>
      {shown.map((r, i) => {
        const inc = tab === 'income';
        const c = inc ? incomeCatOf(data, r.id) : catOf(data, r.id);
        const pct = total ? Math.round((r.a / total) * 100) : 0;
        return (
          <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: i ? '1px solid var(--line)' : 'none' }}>
            <span className="tile" style={{ width: 34, height: 34, borderRadius: 11, background: inc ? 'var(--income-soft)' : catBg(c.id), color: inc ? 'var(--income)' : catFg(c.id) }}>
              {inc ? <Icon name={isIconName(c.icon) ? c.icon : 'income'} size={18} /> : <CatGlyph cat={c} size={18} />}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="ellipsis" style={{ fontWeight: 500 }}>{inc ? c.name : catLabel(c.name)}</div>
              <Bar pct={pct} color={inc ? 'var(--income)' : catChart(c.id)} h={6} style={{ marginTop: 6 }} />
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontWeight: 600 }}>{fmt(r.a)}</div>
              <div style={{ fontSize: 12, color: 'var(--ink3)' }}>{pct}%</div>
            </div>
          </div>
        );
      })}
      {!rows.length && <div style={{ padding: '14px 0 4px', fontSize: 14, color: 'var(--ink2)' }}>{tab === 'spent' ? 'No spending' : 'No income'} recorded in this cycle.</div>}
      {rows.length > 3 && (
        <button className="link row-btn" onClick={() => setAll(!all)} style={{ width: '100%', minHeight: 44, marginTop: 4, fontWeight: 600, gap: 4 }}>
          {all ? 'Show less' : `Show all ${rows.length}`}
          <Icon name={all ? 'chev-l' : 'chev-r'} size={16} style={{ transform: 'rotate(90deg)' }} />
        </button>
      )}
    </div>
  );
}
