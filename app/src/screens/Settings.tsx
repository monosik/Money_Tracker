import { useRef, useState, type ReactNode } from 'react';
import { useApp } from '../ctx';
import { backupXlsx, download, restoreFile, RestoreError, transactionsCsv } from '../lib/backup';
import { cycleFor, dayDiff } from '../lib/dates';
import { fmt, uid } from '../lib/format';
import { catBg, catFg, OTHER_EXPENSE, OTHER_INCOME, type Category, type Settings as S, type ThemePref } from '../lib/model';
import { notifState, requestNotif, type NotifState } from '../lib/notify';
import { CatGlyph, divider, SectionLabel, shortName } from '../components/ui';
import { Icon, isIconName, type IconName } from '../components/Icon';

export const REMINDER_TIMES = ['19:00', '20:00', '21:00', '21:30', '22:00', '23:00'];

function Row({ label, icon, first, children }: { label: string; icon: IconName; first?: boolean; children: ReactNode }) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '12px 16px', borderTop: first ? 'none' : '1px solid var(--line)' }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Icon name={icon} style={{ color: 'var(--ink3)' }} />
        {label}
      </span>
      {children}
    </label>
  );
}

export function lastBackupInfo(lastBackup: string | null, today: string, hasTxns: boolean) {
  const lb = lastBackup ? dayDiff(lastBackup, today) : null;
  return {
    text: lb === null ? 'never' : lb === 0 ? 'today' : lb === 1 ? 'yesterday' : lb + ' days ago',
    stale: lb === null ? hasTxns : lb > 30,
    color: lb === null || lb > 30 ? 'var(--expense)' : 'var(--ink)',
  };
}

export function Settings() {
  const app = useApp();
  const { data, d, today } = app;
  const st = data.settings;
  const [notif, setNotif] = useState<NotifState>(notifState());
  const [importError, setImportError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const setS = (p: Partial<S>) => app.commit((x) => ({ ...x, settings: { ...x.settings, ...p } }));
  const lb = lastBackupInfo(st.lastBackup, today, data.txns.length > 0);

  const exportXlsx = async () => {
    setBusy(true);
    try {
      download('money-tracker-' + today + '.xlsx', await backupXlsx(data, today), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      setS({ lastBackup: today });
      app.toast('Excel backup exported');
    } catch {
      app.toast("The Excel file couldn't be created. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const exportCSV = () => {
    download('money-tracker-' + today + '.csv', transactionsCsv(data), 'text/csv');
    app.toast('CSV exported');
  };
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setBusy(true);
    try {
      const next = await restoreFile(f);
      setImportError(null);
      app.commit(() => next, 'Backup restored · ' + next.txns.length + ' transactions');
    } catch (err) {
      setImportError(err instanceof RestoreError ? err.message : `"${f.name}" couldn't be read.`);
    } finally {
      setBusy(false);
    }
  };
  const askNotif = async () => {
    const s = await requestNotif();
    setNotif(s);
    if (s === 'granted') app.toast('Notifications allowed');
  };

  return (
    <div className="screen">
      <div className="title" style={{ padding: '0 4px' }}>Settings</div>
      {lb.stale && (
        <div style={{ background: 'var(--warn-soft)', border: '1px solid var(--line)', borderRadius: 18, padding: '14px 16px', fontSize: 14, lineHeight: 1.45, display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <Icon name="alert" style={{ color: 'var(--warn-ink)', marginTop: 1 }} />
          <span><b>Last backup: {lb.text}.</b> {st.lastBackup ? "It's been over 30 days." : ''} Export a backup so you don't lose your data.</span>
        </div>
      )}

      <SectionLabel icon="calendar">Cycle</SectionLabel>
      <div className="card" style={{ borderRadius: 18 }}>
        <Row label="Payday" icon="calendar" first>
          <select className="select" value={String(st.payday)} onChange={(e) => { const p = Number(e.target.value); setS({ payday: p, lastCycleStart: cycleFor(today, p).s }); }}>
            {Array.from({ length: 28 }, (_, i) => <option key={i} value={i + 1}>Day {i + 1}</option>)}
          </select>
        </Row>
        <Row label="Leftover to" icon="piggy">
          <select className="select" value={st.defSav || ''} onChange={(e) => setS({ defSav: e.target.value || null })} style={{ maxWidth: 170 }}>
            {d.savA.length ? d.savA.map((a) => <option key={a.id} value={a.id}>{shortName(a.name)}</option>) : <option value="">No savings account</option>}
          </select>
        </Row>
        <Row label="Daily reminder" icon="bell">
          <select className="select" value={st.reminder || 'off'} onChange={(e) => setS({ reminder: e.target.value === 'off' ? null : e.target.value })}>
            <option value="off">Off</option>
            {REMINDER_TIMES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </Row>
        {notif === 'granted' ? (
          <div style={{ padding: '12px 16px', borderTop: '1px solid var(--line)', fontSize: 13, color: 'var(--income)' }}>
            Notifications on · {st.reminder ? 'reminder at ' + st.reminder : 'reminder off'}
          </div>
        ) : (
          <div style={{ padding: '12px 16px 14px', borderTop: '1px solid var(--line)', fontSize: 13, color: 'var(--ink2)', lineHeight: 1.45 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, color: 'var(--ink)', marginBottom: 4 }}>
              <Icon name={notif === 'default' ? 'bell' : 'alert'} size={18} style={{ color: 'var(--warn-ink)' }} />
              {notif === 'default' ? 'Notifications are off' : 'Notifications are blocked'}
            </div>
            {notif === 'default'
              ? 'Allow notifications to get the daily reminder on your lock screen. Until then, reminders appear as a banner inside the app.'
              : notif === 'unsupported'
                ? "This browser can't show notifications. Reminders will appear as a banner inside the app instead. Install the app to your home screen to get them on your lock screen."
                : 'Reminders will appear as a banner inside the app instead. To get them on your lock screen, allow notifications for this site in your browser settings, and install the app to your home screen.'}
            <div>
              <button className="btn-soft" onClick={notif === 'default' ? askNotif : () => setNotif(notifState())} style={{ marginTop: 10, borderRadius: 10, height: 36, padding: '0 12px' }}>
                {notif === 'default' ? 'Allow notifications' : 'Check again'}
              </button>
            </div>
          </div>
        )}
      </div>

      <SectionLabel icon="sliders">Appearance</SectionLabel>
      <div className="card" style={{ borderRadius: 18 }}>
        <Row label="Theme" icon="sliders" first>
          <select className="select" value={st.theme} onChange={(e) => setS({ theme: e.target.value as ThemePref })}>
            <option value="system">Match device</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </Row>
      </div>

      <SectionLabel icon="tag">Expense categories</SectionLabel>
      <CategoryList kind="expense" list={data.cats} />
      <SectionLabel icon="income">Income categories</SectionLabel>
      <CategoryList kind="income" list={data.incomeCats} />

      <SectionLabel icon="lock">Data stored on this device</SectionLabel>
      <div className="card" style={{ borderRadius: 18, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 14, color: 'var(--ink2)' }}>Last backup: <b style={{ color: lb.color }}>{lb.text}</b></div>
        <button className="btn-ink row-btn" onClick={exportXlsx} aria-disabled={busy} style={{ height: 48, borderRadius: 14, gap: 8, opacity: busy ? 0.6 : 1 }}><Icon name="download" size={18} />Export Excel backup</button>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button className="btn-line row-btn" onClick={exportCSV} style={{ height: 46, borderRadius: 14 }}><Icon name="download" size={16} />Export CSV</button>
          <button className="btn-line row-btn" onClick={() => { setImportError(null); fileRef.current?.click(); }} aria-disabled={busy} style={{ height: 46, borderRadius: 14 }}><Icon name="upload" size={16} />Restore</button>
        </div>
        <div style={{ fontSize: 12, color: 'var(--ink3)', lineHeight: 1.45 }}>Restore uses the Excel backup and replaces everything on this device. A CSV is for reading in a spreadsheet only.</div>
        <input type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" ref={fileRef} onChange={onFile} style={{ display: 'none' }} />
        {importError && (
          <div role="alert" style={{ background: 'var(--expense-soft)', borderRadius: 12, padding: '12px 14px', fontSize: 13, lineHeight: 1.45 }}>
            <b>Restore failed.</b> {importError} Nothing was changed.
          </div>
        )}
        <button onClick={() => app.openSheet({ kind: 'reset' })} style={{ height: 46, borderRadius: 14, border: '1px solid var(--line)', background: 'none', color: 'var(--expense)', fontWeight: 600, cursor: 'pointer', marginTop: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Icon name="trash" size={18} />
          Reset all data
        </button>
      </div>

      {data.sweeps.length > 0 && (
        <>
          <SectionLabel icon="piggy">Sweep history</SectionLabel>
          <div className="card" style={{ borderRadius: 18, overflow: 'hidden' }}>
            {data.sweeps.slice().reverse().map((s, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 16px', borderTop: divider(i), fontSize: 14 }}>
                <span>{s.cycle} · <span style={{ color: 'var(--ink3)' }}>{s.status}</span></span>
                <span style={{ fontWeight: 600 }}>{fmt(s.amount)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Expense or income categories: pencil renames, trash deletes (with confirmation), income ones also pick an icon. */
function CategoryList({ kind, list }: { kind: 'expense' | 'income'; list: Category[] }) {
  const app = useApp();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [newName, setNewName] = useState('');
  const key = kind === 'expense' ? 'cats' : 'incomeCats';
  const other = kind === 'expense' ? OTHER_EXPENSE : OTHER_INCOME;
  const rename = (id: string) => {
    const n = draft.trim();
    if (n) app.commit((x) => ({ ...x, [key]: x[key].map((y) => (y.id === id ? { ...y, name: n } : y)) }));
    setEditing(null);
  };
  const add = () => {
    const n = newName.trim();
    if (!n) return;
    const c: Category = kind === 'expense' ? { id: uid('c'), name: n, budget: null } : { id: uid('in_'), name: n, budget: null, icon: 'income' };
    app.commit((x) => ({ ...x, [key]: x[key].concat([c]) }));
    setNewName('');
  };
  const iconBtn = { width: 44, height: 44, border: 0, background: 'none', color: 'var(--ink2)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 10, flex: 'none' } as const;
  return (
    <div className="card" style={{ borderRadius: 18, overflow: 'hidden' }}>
      {list.map((c, i) => {
        const inc = kind === 'income';
        const tile = (
          <span className="tile" style={{ width: 32, height: 32, borderRadius: 10, background: inc ? 'var(--income-soft)' : catBg(c.id), color: inc ? 'var(--income)' : catFg(c.id) }}>
            {inc ? <Icon name={isIconName(c.icon) ? c.icon : 'income'} size={18} /> : <CatGlyph cat={c} size={17} />}
          </span>
        );
        return (
          <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 4px 4px 14px', minHeight: 52, borderTop: divider(i) }}>
            {inc ? (
              <button onClick={() => app.openSheet({ kind: 'iconPick', id: c.id })} aria-label={`Change icon for ${c.name}`} style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer', display: 'flex' }}>{tile}</button>
            ) : tile}
            {editing === c.id ? (
              <input
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') rename(c.id); if (e.key === 'Escape') setEditing(null); }}
                onBlur={() => rename(c.id)}
                aria-label="Category name"
                style={{ flex: 1, minWidth: 0, border: '1px solid var(--line)', background: 'var(--bg)', borderRadius: 10, padding: '8px 10px', outline: 'none' }}
              />
            ) : (
              <span style={{ flex: 1, minWidth: 0 }} className="ellipsis">{c.name}</span>
            )}
            <button onClick={() => { setEditing(c.id); setDraft(c.name); }} aria-label={`Rename ${c.name}`} style={iconBtn}>
              <Icon name="pencil" size={18} />
            </button>
            {c.id === other ? (
              <span style={{ ...iconBtn, cursor: 'default' }} title="Other can't be deleted" />
            ) : (
              <button onClick={() => app.openSheet({ kind: 'catDelete', cat: kind, id: c.id })} aria-label={`Delete ${c.name}`} style={{ ...iconBtn, color: 'var(--expense)' }}>
                <Icon name="trash" size={18} />
              </button>
            )}
          </div>
        );
      })}
      <div style={{ display: 'flex', gap: 8, padding: '8px 8px 8px 16px', borderTop: '1px solid var(--line)' }}>
        <input value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder={kind === 'expense' ? 'New expense category' : 'New income category'} aria-label={kind === 'expense' ? 'New expense category' : 'New income category'} style={{ flex: 1, minWidth: 0, border: 0, background: 'none', outline: 'none' }} />
        <button className="btn-soft row-btn" onClick={add} style={{ borderRadius: 10, height: 40, padding: '0 14px' }}><Icon name="plus" size={16} />Add</button>
      </div>
    </div>
  );
}
