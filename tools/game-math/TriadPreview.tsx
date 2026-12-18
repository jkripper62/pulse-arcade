import { useEffect, useRef, useState } from 'react';
import { initialRun, sameInput, sameParams, type Input } from './model';
import { number } from './format';
import { TriadResults } from './TriadResults';
import type { PreviewData } from './preview';
import { message, request } from './api';
import { useJobProgress } from './useJobProgress';

const groups = [
  ['prism', 'PRISM · ตัวคูณม่วง'],
  ['boards', 'VORTEX · จำนวนกระดาน'],
  ['coin', 'VORTEX · มูลค่าเหรียญ'],
  ['echo', 'ECHO · จำนวนฟรีสปิน'],
  ['bonusPct', 'Hold & Win · เหรียญมูลค่าสูง'],
] as const;
const statuses = {
  running: 'กำลังจำลอง',
  paused: 'พักงานไว้',
  cancelled: 'ยกเลิกแล้ว',
  finished: 'เสร็จแล้ว',
  failed: 'หยุดระหว่างประมวลผล',
  outdated: 'งานจากรุ่นก่อน กรุณาเริ่มใหม่',
};

function setup(data: PreviewData): Input {
  const job = data.job;
  if (job && job.status !== 'outdated')
    return { bet: job.bet, spins: job.spins, seed: job.seed, params: job.params };
  return { ...initialRun, spins: data.archive.trial.totals.spins, bet: 10, params: data.defaults };
}

export default function TriadPreview() {
  const [data, setData] = useState<PreviewData>();
  const [form, setForm] = useState<Input>();
  const [section, setSection] = useState('prism');
  const [historical, setHistorical] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const serial = useRef(0);
  const job = data?.job;
  async function load(action?: string) {
    const id = ++serial.current;
    if (action) setBusy(true);
    try {
      const next = await request<PreviewData>(
        action ? 'triad/' + action : 'triad',
        !action ? undefined : action === 'start' ? form : { id: job?.id },
      );
      if (id !== serial.current) return;
      setData(next);
      setError('');
      setForm((old) => old ?? setup(next));
      if (action) {
        setHistorical(false);
        if (action === 'start' && window.matchMedia('(max-width:900px)').matches)
          document.getElementById('triad-results')?.scrollIntoView();
      }
    } catch (e) {
      if (id === serial.current) setError(message(e));
    } finally {
      if (action) setBusy(false);
    }
  }
  useEffect(() => {
    void load();
    return () => {
      serial.current++;
    };
  }, []);
  const completed = useJobProgress<PreviewData>(
    'triad',
    job?.status === 'running' ? job.id : undefined,
    job?.v1.spins ?? 0,
    busy,
    setData,
    setError,
  );

  if (!data || !form)
    return (
      <main className="wrap">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button onClick={() => load()}>ลองอีกครั้ง</button>
          </>
        ) : (
          'กำลังโหลดผลจำลอง…'
        )}
      </main>
    );

  const { archive, fields, defaults } = data;
  const { params } = form;
  const edit = (changes: Partial<Input>) => setForm({ ...form, ...changes });
  const sum = (key: string) =>
    fields.filter((f) => f.key.startsWith(key)).reduce((n, f) => n + params[f.key], 0);
  const invalid = groups.find(
    ([key]) =>
      !(sum(key) > 0) ||
      fields.some(
        (f) =>
          f.key.startsWith(key) &&
          (!Number.isInteger(params[f.key]) || params[f.key] < f.min || params[f.key] > f.max),
      ),
  );
  const seedOk = Number.isInteger(form.seed) && form.seed >= 0 && form.seed <= 0xffffffff;
  const total = sum(section);
  const locked = job?.status === 'running' || job?.status === 'paused';
  const disabled = busy || locked;
  const showJob = job && !historical;
  const v1 = showJob ? job.v1 : archive.original.totals;
  const v2 = showJob ? job.v2 : archive.trial.totals;
  const target = showJob ? job : archive.trial;
  const stale = showJob && !sameInput(job, form);
  const start = (mobile: boolean) => (
    <button
      disabled={disabled || !!invalid || !seedOk}
      className={'primary run' + (mobile ? ' mobileRun' : '')}
      onClick={() => load('start')}
    >
      {busy ? 'กำลังส่ง…' : locked ? 'มีงานอยู่' : 'จำลองทั้งคู่'}
    </button>
  );

  return (
    <>
      <header>
        <div className="wrap row">
          <strong className="brand">PULSE ARCADE</strong>
          <nav>
            <button onClick={() => (location.hash = 'triad')}>Fusion V3</button>
            <button
              onClick={() =>
                request('logout', {})
                  .then(() => location.replace('/login'))
                  .catch((e) => setError(message(e)))
              }
            >
              ออกจากระบบ
            </button>
          </nav>
        </div>
      </header>
      <main className="wrap triad">
        <div className="row heading">
          <h1>To The Moon · V1 กับ V2</h1>
          <span className="private">ทดลองสำหรับแอดมินเท่านั้น · ไม่มีผลต่อเกมที่เผยแพร่</span>
        </div>
        <div className="toolbar">
          <div className="game">
            <img src="/cover.jpg" width="116" height="66" alt="" />
            <div>
              <strong>รางวัลสามสี</strong>
              <small>V2 · สะสมครบ 12 ผลึกต่อสี</small>
            </div>
          </div>
          <label>
            รอบต่อรุ่น
            <select disabled={disabled} value={form.spins} onChange={(e) => edit({ spins: +e.target.value })}>
              {data.sizes.map((n) => (
                <option key={n} value={n}>
                  {number(n)}
                </option>
              ))}
            </select>
          </label>
          <label>
            เดิมพัน
            <select disabled={disabled} value={form.bet} onChange={(e) => edit({ bet: +e.target.value })}>
              {data.bets.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            ค่าเริ่มสุ่ม (Seed)
            <input
              disabled={disabled}
              type="number"
              min={0}
              max={4294967295}
              step={1}
              required
              value={Number.isFinite(form.seed) ? form.seed : ''}
              onChange={(e) => edit({ seed: e.target.valueAsNumber })}
            />
          </label>
          {start(false)}
        </div>
        {error && (
          <div role="alert">
            {error} <button onClick={() => load()}>โหลดอีกครั้ง</button>
          </div>
        )}
        {job && (
          <div className="triad-progress">
            <div className="row">
              <span role="status">
                {statuses[job.status]} · {number(completed)} / {number(job.spins)} รอบต่อรุ่น
              </span>
              <div className="row">
                {job.status === 'running' && (
                  <button className="outline" disabled={busy} onClick={() => load('pause')}>
                    พัก
                  </button>
                )}
                {(job.status === 'paused' || job.status === 'failed') && (
                  <button className="outline" disabled={busy} onClick={() => load('resume')}>
                    ทำต่อ
                  </button>
                )}
                {locked && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm('ยกเลิกงานนี้หรือไม่? จะเริ่มงานเดิมต่อไม่ได้')) void load('cancel');
                    }}
                  >
                    ยกเลิก
                  </button>
                )}
              </div>
            </div>
            {locked && (
              <>
                <progress aria-label="ความคืบหน้า" max={job.spins} value={completed} />
                <small>กลับมาดูได้เมื่อเข้าสู่ระบบอีกครั้ง เซิร์ฟเวอร์บันทึกผลทุก 100,000 รอบ</small>
              </>
            )}
          </div>
        )}
        <div className="bench">
          <section className="panel settings">
            <div className="row">
              <h2>น้ำหนักรางวัล V2</h2>
              <button
                disabled={disabled || sameParams(params, defaults)}
                onClick={() => edit({ params: defaults })}
              >
                คืนค่าเดิม
              </button>
            </div>
            <label className="triad-category">
              ประเภทรางวัล
              <select value={section} onChange={(e) => setSection(e.target.value)}>
                {groups.map(([id, title]) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
            <small>
              {section === 'bonusPct'
                ? 'ปรับน้ำหนักเหรียญ 4–15 เท่า โดยคงโอกาสแจ็กพอตเดิม'
                : 'ใส่น้ำหนัก 0–1,000 ระบบคำนวณโอกาสเทียบกับผลรวมในกลุ่มนี้ ค่าน้ำหนัก 0 ปิดผลนั้น'}
            </small>
            <div className="triad-weights">
              {fields
                .filter((f) => f.key.startsWith(section))
                .map((f) => {
                  const val = params[f.key];
                  const set = (v: number) => edit({ params: { ...params, [f.key]: v } });
                  return (
                    <div className={'field' + (val === defaults[f.key] ? '' : ' modified')} key={f.key}>
                      <label htmlFor={f.key}>{f.label.split(' · ')[1]}</label>
                      <div className="value">
                        <input
                          type="number"
                          id={f.key}
                          disabled={disabled}
                          min={f.min}
                          max={f.max}
                          required
                          step={f.step}
                          value={Number.isFinite(val) ? val : ''}
                          onChange={(e) => set(e.target.valueAsNumber)}
                        />
                        {f.unit}
                      </div>
                      {f.unit !== '%' && (
                        <small>{total > 0 && val >= 0 ? number((val * 100) / total, 2) + '%' : '—'}</small>
                      )}
                    </div>
                  );
                })}
            </div>
            {invalid && <p role="alert">ตรวจช่วงค่าใน {invalid[1]} ต้องมีน้ำหนักมากกว่า 0 อย่างน้อยหนึ่งค่า</p>}
            {!seedOk && <p role="alert">ใช้ค่าเริ่มสุ่มเป็นจำนวนเต็ม 0–4,294,967,295</p>}
            {start(true)}
          </section>
          <section className="panel results" id="triad-results">
            <div className="row">
              <h2>{showJob ? 'ผลจำลองล่าสุด' : 'ผลอ้างอิง 100 ล้านรอบ'}</h2>
              {job && (
                <button className="outline" onClick={() => setHistorical(!historical)}>
                  {showJob ? 'ดูผลอ้างอิง' : 'ดูงานล่าสุด'}
                </button>
              )}
            </div>
            <small>
              {number(showJob ? completed : v1.spins)} รอบต่อรุ่น · เดิมพัน {target.bet} · Seed {target.seed} ·{' '}
              {showJob ? statuses[job.status] : 'อ่านอย่างเดียว'}
            </small>
            {stale && (
              <div className="triad-stale">
                ค่าที่กรอกต่างจากงานนี้{' '}
                <button disabled={disabled} onClick={() => setForm(setup(data))}>
                  โหลดค่าจากงาน
                </button>
              </div>
            )}
            {showJob && job.status === 'running' ? (
              <p role="status">ผลเปรียบเทียบจะอัปเดตเมื่อจำลองเสร็จ กดพักเพื่อดูผลระหว่างทาง</p>
            ) : v1.spins > 0 ? (
              <TriadResults v1={v1} v2={v2} bet={target.bet} />
            ) : (
              <p className="notice">ยังไม่มีผลที่บันทึกไว้</p>
            )}
            <details>
              <summary>วิธีจำลองและค่าที่ใช้</summary>
              <small>
                เริ่มสะสมใหม่ทุก {number(showJob ? data.blockSize : archive.trial.blockSize)} รอบต่อสาย
                ใช้จุดเริ่มสุ่มเดียวกันทั้งคู่ เล่นโบนัสให้จบทุกครั้ง ยอดจ่ายคำนวณเป็นหน่วยย่อยก่อนรวม
              </small>
              <small>เดิมพันรวมต่อรุ่น {number((showJob ? completed : v1.spins) * target.bet)} เครดิต</small>
              <small>V1 · ชุดอ้างอิงจากไฟล์เกม</small>
              <small>
                {Object.entries(showJob ? data.profile.params : archive.original.params)
                  .map(([key, value]) => key + ' ' + value)
                  .join(' · ')}
              </small>
              {groups.map(([id, title]) => (
                <p key={id}>
                  <strong>{title}</strong>
                  <small>
                    {fields
                      .filter((f) => f.key.startsWith(id))
                      .map(
                        (f) =>
                          f.label.split(' · ')[1] +
                          ' = ' +
                          (target.params as Record<string, number>)[f.key] +
                          f.unit,
                      )
                      .join(' · ')}
                  </small>
                </p>
              ))}
              {!showJob && (
                <>
                  <small>SHA-256 · V1 {archive.original.engineHash}</small>
                  <small>SHA-256 · V2 {archive.trial.engineHash}</small>
                </>
              )}
            </details>
          </section>
        </div>
        <footer>ผลจำลองจากเครดิตทดลอง · เก็บงานล่าสุดหนึ่งงานแยกจากผลอ้างอิงและประวัติอนุมัติ</footer>
      </main>
    </>
  );
}
