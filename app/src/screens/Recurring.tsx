import { useApp } from '../ctx';
import { dayDiff, nice } from '../lib/dates';
import { fmt } from '../lib/format';
import { acctOf, catBg, catFg, catOf, incomeCatOf, type Rule } from '../lib/model';
import { CatGlyph, divider } from '../components/ui';
import { Icon, isIconName } from '../components/Icon';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const freqLabel = (r: Pick<Rule, 'freq' | 'day'>) =>
  r.freq === 'daily' ? 'Every day' : r.freq === 'weekly' ? 'Every ' + WEEKDAYS[r.day] : 'Day ' + r.day;

export function Recurring() {
  const app = useApp();
  const { data, today } = app;
  const toggle = (id: string) =>
    app.commit((x) => ({ ...x, recurring: x.recurring.map((r) => (r.id === id ? { ...r, paused: !r.paused } : r)) }));

  return (
    <div className="screen">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px' }}>
        <div className="title">Recurring</div>
        <button className="btn-line row-btn" onClick={() => app.openSheet({ kind: 'rule', rule: null })} style={{ borderRadius: 10, height: 44, padding: '0 14px' }}><Icon name="plus" size={16} />New rule</button>
      </div>
      <div className="card" style={{ borderRadius: 20, overflow: 'hidden' }}>
        {data.recurring.map((r, i) => {
          const acct = acctOf(data, r.acct).name;
          const where = r.type === 'transfer' ? `${acct} → ${acctOf(data, r.to).name}` : acct;
          const meta = r.paused ? 'Paused · ' + where : `${freqLabel(r)} · next ${nice(r.nextDue)} (in ${dayDiff(today, r.nextDue)}d) · ${where}`;
          const edit = () => app.openSheet({ kind: 'rule', rule: r });
          return (
            <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderTop: divider(i), opacity: r.paused ? 0.55 : 1 }}>
              <span className="tile" style={{ width: 38, height: 38, borderRadius: 12, ...(r.type === 'transfer' ? { background: 'var(--surface2)', color: 'var(--ink2)' } : r.type === 'income' ? { background: 'var(--income-soft)', color: 'var(--income)' } : { background: catBg(r.cat || 'other'), color: catFg(r.cat || 'other') }) }}>
                {r.type === 'transfer' ? <Icon name="transfer" /> : r.type === 'income' ? <Icon name={(() => { const ic = incomeCatOf(data, r.cat || undefined).icon; return isIconName(ic) ? ic : 'income'; })()} /> : <CatGlyph cat={catOf(data, r.cat || 'other')} />}
              </span>
              <div role="button" tabIndex={0} onClick={edit} onKeyDown={(e) => e.key === 'Enter' && edit()} style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontWeight: 600 }}>{r.name}</span>
                  <span style={{ fontWeight: 600, color: r.type === 'income' ? 'var(--income)' : r.type === 'transfer' ? 'var(--ink2)' : 'var(--ink)' }}>{(r.type === 'income' ? '+' : r.type === 'transfer' ? '' : '−') + fmt(r.amount)}</span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--ink3)', marginTop: 2 }}>{meta}</div>
              </div>
              <button role="switch" aria-checked={!r.paused} aria-label={(r.paused ? 'Resume ' : 'Pause ') + r.name} onClick={() => toggle(r.id)} style={{ flex: 'none', width: 46, height: 28, borderRadius: 14, border: 0, background: r.paused ? 'var(--line)' : 'var(--income)', position: 'relative', cursor: 'pointer', padding: 0 }}>
                <span style={{ position: 'absolute', top: 3, left: r.paused ? 3 : 21, width: 22, height: 22, borderRadius: '50%', background: 'var(--surface)', boxShadow: '0 1px 2px oklch(0 0 0 / .25)', display: 'block', transition: 'left .2s' }} />
              </button>
            </div>
          );
        })}
        {!data.recurring.length && (
          <div style={{ padding: '22px 16px', color: 'var(--ink2)', fontSize: 14, lineHeight: 1.45 }}>
            No recurring rules. Add bills and subscriptions so they log themselves and count against this month's available money.
          </div>
        )}
      </div>
      <div style={{ fontSize: 13, color: 'var(--ink3)', padding: '0 4px', lineHeight: 1.45 }}>Each rule logs itself on its due day. Those entries show in Transactions and on the account's page, marked with a repeat icon.</div>
    </div>
  );
}
