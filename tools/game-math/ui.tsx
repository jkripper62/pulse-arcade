import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  initialRun,
  rtp,
  sameInput,
  sameParams,
  spinOptions,
  type Comparison,
  type Input,
  type Params,
  type Revision,
  type Workspace,
} from './model';
import { number, Results } from './Results';
import { TriadPreview } from './TriadPreview';
import './ui.css';

async function request<T>(path: string, data?: unknown): Promise<T> {
  const response = await fetch(
    '/api/' + path,
    data === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        },
  );
  if (response.status === 401) location.replace('/login');
  const json = await response.json();
  if (!response.ok) throw new Error(json.error);
  return json;
}

function message(error: unknown) {
  return error instanceof Error && !(error instanceof TypeError)
    ? error.message
    : 'เชื่อมต่อหลังบ้านไม่ได้ โปรดตรวจสอบเซิร์ฟเวอร์แล้วลองอีกครั้ง';
}

const icons = {
  pulse: 'M1 12h5l3-9 5 18 3-9h6',
  history: 'M3 11a9 9 0 1 1 2.5 7M3 5v6h6M12 7v5l3 2',
  exit: 'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5',
  reset: 'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  close: 'm5 5 14 14M5 19 19 5',
  save: 'M4 3h12l4 4v14H4ZM8 21v-8h8v8M8 3v5h7V3',
  play: 'M6 4v16l13-8Z',
  tune: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7Zm6 10h4v4h-4Z',
};
function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill={name === 'play' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  );
}

function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} aria-label={title} onCancel={close}>
      <div className="row">
        <h2>{title}</h2>
        <button aria-label="ปิด" onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

const inputOf = ({ params, spins, seed, bet }: Input): Input => ({ params, spins, seed, bet });
const initialInput = (w: Workspace): Input => ({
  params: w.profile.params,
  bet: w.profile.sample.bet,
  ...initialRun,
});
type Report = { input: Input; comparison: Comparison; id?: number };
type Saved = Workspace & { savedId: number };

function Studio({ initial, switchGame }: { initial: Workspace; switchGame: (id: string) => void }) {
  const [w, setWorkspace] = useState(initial);
  const [input, setInput] = useState(() => initialInput(initial));
  const [report, setReport] = useState<Report>();
  const [modal, setModal] = useState<'history' | 'apply'>();
  const [busy, setBusy] = useState('baseline');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const { profile, fields, fingerprint } = w;
  const { params } = input;
  const gameTitle = w.games.find((row) => row.id === w.game)!.title;
  const path = 'games/' + w.game + '/';
  const changed = fields.filter((f) => params[f.key] !== profile.params[f.key]);
  const stale = !report || !sameInput(report.input, input);
  const canApply = !stale && !!report?.id && !!changed.length && !!report.comparison.trial.entries;
  const valid =
    Number.isInteger(input.seed) &&
    input.seed >= 0 &&
    input.seed <= 0xffffffff &&
    fields.every(({ key, min, max, step }) => {
      const n = params[key];
      return n >= min && n <= max && Math.abs((n - min) / step - Math.round((n - min) / step)) < 1e-7;
    });
  const close = () => setModal(undefined);
  const edit = (next: Partial<Input>) => {
    setInput({ ...input, ...next });
    setNotice('');
    setError('');
  };

  useEffect(() => {
    let active = true;
    const latest = w.history.find((r) => r.current);
    if (latest?.kind === 'draft') {
      setInput(inputOf(latest));
      setNotice('เปิดร่างล่าสุด #' + latest.id + ' แล้ว');
    }
    const previous = w.history.find((r) => r.current && r.kind === 'run' && r.comparison);
    if (previous?.comparison) {
      if (latest?.kind !== 'draft') setInput(inputOf(previous));
      setReport({ id: previous.id, comparison: previous.comparison, input: inputOf(previous) });
      setBusy('');
    } else {
      setBusy('baseline');
      request<Comparison>(path + 'baseline', { fingerprint })
        .then((comparison) => {
          if (active) setReport({ input: initialInput(w), comparison });
        })
        .catch((e) => {
          if (active) setError(message(e));
        })
        .finally(() => {
          if (active) setBusy('');
        });
    }
    return () => {
      active = false;
    };
  }, [fingerprint]);

  async function submit(action: 'draft' | 'simulate' | 'approve') {
    if (busy || !valid || (action === 'approve' && !canApply)) return;
    setBusy(action);
    setError('');
    setNotice('');
    close();
    try {
      const updated = await request<Saved>(
        path + action,
        action === 'approve' ? { fingerprint, id: report?.id } : { fingerprint, input },
      );
      setWorkspace(updated);
      if (action === 'simulate') {
        const run = updated.history.find((item) => item.id === updated.savedId)!;
        setReport({ input, comparison: run.comparison!, id: run.id });
        if (window.matchMedia('(max-width: 900px)').matches)
          document.getElementById('results')?.scrollIntoView();
      } else if (action === 'draft') {
        setNotice('บันทึกร่าง #' + updated.savedId + ' ในประวัติแล้ว');
      } else {
        setInput(initialInput(updated));
        setReport(undefined);
        setNotice('บันทึกชุด v' + updated.profile.version + ' สำหรับบิลด์ถัดไปแล้ว เว็บที่เผยแพร่ยังใช้ชุดเดิม');
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy('');
    }
  }

  function restore(revision: Revision, previous?: Params) {
    const next = inputOf(revision);
    if (previous) next.params = previous;
    edit(next);
    if (revision.kind === 'run' && revision.current && revision.comparison) {
      setReport({ input: next, comparison: revision.comparison, id: revision.id });
    }
    setNotice(
      'โหลดชุด #' + revision.id + ' แล้ว' + (previous || !revision.current ? ' กรุณาจำลองอีกครั้งก่อนยืนยัน' : ''),
    );
    close();
  }

  return (
    <>
      <header>
        <div className="wrap row">
          <strong className="brand">
            <Icon name="pulse" /> PULSE ARCADE
          </strong>
          <nav>
            <button disabled={!!busy} onClick={() => setModal('history')}>
              <Icon name="history" />
              ประวัติ
            </button>
            <button
              onClick={() =>
                request('logout', {})
                  .then(() => location.replace('/login'))
                  .catch((e) => setError(message(e)))
              }
            >
              <Icon name="exit" />
              ออกจากระบบ
            </button>
          </nav>
        </div>
      </header>
      <main className="wrap">
        <div className="heading row">
          <h1>Game Math Simulator</h1>
          {w.game === 'nova-ascent' ? (
            <button className="outline" disabled={!!busy} onClick={() => (location.hash = 'triad')}>
              เปรียบเทียบ V1 กับ V2 · สามสี
            </button>
          ) : (
            <span className="private">หลังบ้าน · เครดิตทดลอง</span>
          )}
        </div>
        <div className="toolbar">
          <div className="game">
            {w.game === 'nova-ascent' && <img src="/cover.jpg" width="116" height="66" alt="" />}
            <div>
              {w.games.length > 1 ? (
                <select
                  aria-label="เลือกเกม"
                  disabled={!!busy}
                  value={w.game}
                  onChange={(e) => switchGame(e.target.value)}
                >
                  {w.games.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title}
                    </option>
                  ))}
                </select>
              ) : (
                <strong>{gameTitle}</strong>
              )}
              <small>
                v{profile.version} · RTP {number(profile.sample.rtpPct, 2)}% จาก{' '}
                {number(profile.sample.spins)} รอบ
              </small>
            </div>
          </div>
          <label>
            จำนวนรอบ
            <select value={input.spins} disabled={!!busy} onChange={(e) => edit({ spins: +e.target.value })}>
              {spinOptions.map((n) => (
                <option key={n} value={n}>
                  {number(n)}
                </option>
              ))}
            </select>
          </label>
          <label>
            เดิมพัน
            <select value={input.bet} disabled={!!busy} onChange={(e) => edit({ bet: +e.target.value })}>
              {w.bets.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label title="ใช้ตัวเลขเดิมเพื่อทำซ้ำการจำลอง">
            ค่าเริ่มสุ่ม (Seed)
            <input
              type="number"
              min="0"
              step="1"
              max="4294967295"
              required
              value={Number.isFinite(input.seed) ? input.seed : ''}
              disabled={!!busy}
              onChange={(e) => edit({ seed: e.target.valueAsNumber })}
            />
          </label>
          <button className="primary run" disabled={!!busy || !valid} onClick={() => submit('simulate')}>
            <Icon name="play" />
            {busy === 'simulate' || busy === 'baseline' ? 'กำลังจำลอง…' : 'จำลองผล'}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
        <div className="bench">
          <section className="panel settings">
            <div className="row">
              <h2>
                <Icon name="tune" />
                ชุดทดลอง
              </h2>
              <button disabled={!!busy || !changed.length} onClick={() => edit({ params: profile.params })}>
                <Icon name="reset" />
                คืนค่าเดิม
              </button>
            </div>
            <small>100% คือค่าต้นแบบ ดูอัตราที่เกิดขึ้นจริงในผลจำลอง</small>
            {fields.map((f) => {
              const v = params[f.key];
              const controls = { min: f.min, max: f.max, step: f.step, disabled: !!busy };
              const change = (value: number) => edit({ params: { ...params, [f.key]: value } });
              return (
                <div className={'field' + (profile.params[f.key] !== v ? ' modified' : '')} key={f.key}>
                  <div className="row">
                    <label htmlFor={f.key}>{f.label}</label>
                    <div className="value">
                      <input
                        type="number"
                        id={f.key}
                        {...controls}
                        required
                        value={Number.isFinite(v) ? v : ''}
                        aria-describedby={f.key + '-hint'}
                        onChange={(e) => change(e.target.valueAsNumber)}
                      />
                      <span>{f.unit}</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    aria-label={f.label + ' แบบเลื่อน'}
                    {...controls}
                    value={Number.isFinite(v) ? v : f.min}
                    onChange={(e) => change(e.target.valueAsNumber)}
                    style={{
                      backgroundSize:
                        Math.max(0, Math.min(100, (100 * (v - f.min)) / (f.max - f.min))) + '% 4px, 100% 4px',
                    }}
                  />
                  <small id={f.key + '-hint'}>{f.hint}</small>
                </div>
              );
            })}
            <div className="row secondary">
              <button
                disabled={!!busy || sameParams(w.defaults, params)}
                onClick={() => edit({ params: w.defaults })}
              >
                ใช้ค่าต้นแบบ
              </button>
              <button className="outline" disabled={!!busy || !valid} onClick={() => submit('draft')}>
                <Icon name="save" />
                บันทึกร่าง
              </button>
            </div>
            {!valid && <p role="alert">ตรวจช่วงค่าและทศนิยมในช่องที่ทำเครื่องหมายไว้</p>}
            <button
              className="primary run mobileRun"
              disabled={!!busy || !valid}
              onClick={() => submit('simulate')}
            >
              <Icon name="play" />
              {busy ? 'กำลังประมวลผล…' : 'จำลองผล'}
            </button>
          </section>
          <div className="analysis">
            <Results
              comparison={report?.comparison}
              stale={stale}
              busy={busy === 'simulate' || busy === 'baseline'}
            />
            <div className="approve row">
              <small>
                {canApply ? 'เปลี่ยน ' + changed.length + ' ค่าใน ' + gameTitle : 'จำลองค่าที่เปลี่ยนก่อนยืนยัน'}
                <br />
                เว็บที่เผยแพร่จะยังใช้ชุดเดิม
              </small>
              <button disabled={!!busy || !canApply} className="outline" onClick={() => setModal('apply')}>
                ใช้ในบิลด์ถัดไป
              </button>
            </div>
          </div>
        </div>
        <footer>
          ชุดเดิม v{profile.version} อ้างอิง {number(profile.sample.spins)} รอบที่เดิมพัน {profile.sample.bet} เครดิต ·
          ผลด้านบนมาจากจำนวนรอบและค่าเริ่มสุ่มที่เลือก
        </footer>
      </main>
      {modal === 'history' && (
        <Modal title={'ประวัติ ' + gameTitle} close={close}>
          {w.history.length === 0 && <p>เมื่อบันทึกร่างหรือจำลองผล ชุดค่าจะปรากฏที่นี่</p>}
          {w.history.map((item) => (
            <div className="revision" key={item.id}>
              <div className="row">
                <strong>
                  #{item.id}{' '}
                  {item.kind === 'draft' ? 'ร่าง' : item.kind === 'approved' ? 'อนุมัติแล้ว' : 'ผลจำลอง'} · v
                  {item.version}
                </strong>
                <small>{new Date(item.at).toLocaleString('th-TH')}</small>
              </div>
              <p>
                {number(item.spins)} รอบ · เดิมพัน {item.bet} · Seed {item.seed}
                {item.comparison && ' · RTP ' + number(rtp(item.comparison.trial), 2) + '%'}
              </p>
              <small>{fields.map((f) => f.label + ' ' + item.params[f.key] + f.unit).join(' · ')}</small>
              <div className="actions">
                {item.previous && <button onClick={() => restore(item, item.previous)}>โหลดค่าก่อนอนุมัติ</button>}
                <button className="outline" onClick={() => restore(item)}>
                  โหลดชุดนี้
                </button>
              </div>
            </div>
          ))}
        </Modal>
      )}
      {modal === 'apply' && report && (
        <Modal title={'ยืนยันชุด v' + (profile.version + 1)} close={close}>
          <p>
            {gameTitle} · ผลจำลอง #{report.id} จาก {number(input.spins)} รอบ · RTP{' '}
            {number(rtp(report.comparison.trial), 2)}%
          </p>
          {changed.map((f) => (
            <div className="row change" key={f.key}>
              {f.label}
              <strong>
                {profile.params[f.key]}% → {params[f.key]}%
              </strong>
            </div>
          ))}
          <p>บันทึกชุดที่อนุมัติสำหรับบิลด์ถัดไป เว็บที่เผยแพร่และรอบที่กำลังเล่นจะยังใช้ชุดเดิม</p>
          <div className="actions">
            <button onClick={close}>ยกเลิก</button>
            <button className="primary" onClick={() => submit('approve')}>
              ยืนยันใช้ชุดนี้
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

function ClassicApp() {
  const [data, setData] = useState<Workspace>();
  const [error, setError] = useState('');
  const load = (id?: string) => {
    setError('');
    request<Workspace>(id ? 'games/' + id : 'workspace')
      .then(setData)
      .catch((e) => setError(message(e)));
  };
  useEffect(() => {
    load();
  }, []);
  if (error)
    return (
      <main className="wrap">
        <p role="alert">{error}</p>
        <button onClick={() => load()}>ลองอีกครั้ง</button>
      </main>
    );
  return data ? (
    <Studio initial={data} key={data.game} switchGame={load} />
  ) : (
    <p className="wrap">กำลังโหลด…</p>
  );
}

function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => {
      setHash(location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return hash === '#triad' ? <TriadPreview request={request} message={message} /> : <ClassicApp />;
}

createRoot(document.getElementById('root')!).render(<App />);
