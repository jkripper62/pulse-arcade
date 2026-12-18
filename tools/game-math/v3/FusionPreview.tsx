import { useEffect, useState } from 'react';
import { sameInput } from '../model';
import { Results, num } from './Results';
import type { Experiment } from './settings';
import type { Mode } from './meter';
import type { FusionView, Study } from './service';

import { message, request } from '../api';
import { useJobProgress } from '../useJobProgress';

const modes: Mode[] = ['base', 'SINGLE_ROCKET', 'TRIPLE_POP'];
const names = [
  'ผลการจำลอง',
  'ไลน์และคอมโบ',
  'ระดับจรวด',
  'PRISM · ตัวคูณ',
  'VORTEX · กระดาน',
  'ECHO · รีสปิน',
  'เหรียญและแจ็กพอต',
  'ซื้อโบนัส',
];
const status = {
  running: 'กำลังจำลอง',
  paused: 'พักงาน',
  finished: 'เสร็จแล้ว',
  cancelled: 'ยกเลิก',
  failed: 'หยุดชั่วคราว',
  outdated: 'งานรุ่นก่อน',
};
function snapshot({ mode, bet, seed, params, spins }: Experiment) {
  return { mode, bet, seed, params, spins };
}
function initial(v: FusionView, mode: Mode): Experiment {
  return {
    mode,
    bet: v.archive.bet,
    params: v.defaults,
    seed: v.archive[mode].seed,
    spins: v.archive[mode].totals.spins,
  };
}
function jobTitle(j: Study) {
  return (
    new Date(j.at).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' }) +
    ' · ' +
    num(j.spins) +
    ' รอบ · ' +
    status[j.status]
  );
}
const decimal = (x: number) => (Number.isFinite(x) ? Number(x.toFixed(6)) : '');
export default function FusionPreview() {
  const [data, setData] = useState<FusionView>();
  const [input, setInput] = useState<Experiment>();
  const [section, setSection] = useState(0);
  const [selection, select] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let live = true;
    request<FusionView>('fusion')
      .then((v) => {
        if (!live) return;
        const job = v.job;
        if (job && ['running', 'paused', 'failed', 'finished'].includes(job.status)) {
          setInput(snapshot(job));
          select(job.id);
        } else setInput(initial(v, 'base'));
        setData(v);
      })
      .catch((e) => {
        if (live) setError(message(e));
      });
    return () => {
      live = false;
    };
  }, []);
  const running = data?.job?.status === 'running';
  const completed = useJobProgress<FusionView>(
    'fusion',
    data?.job?.status === 'running' ? data.job.id : undefined,
    data?.job?.current.spins ?? 0,
    busy,
    setData,
    setError,
  );
  if (!input || !data)
    return (
      <div className="wrap">
        <p role={error ? 'alert' : 'status'}>{error || 'กำลังโหลดผล Fusion V3…'}</p>
        {error && <button onClick={() => location.reload()}>ลองอีกครั้ง</button>}
      </div>
    );
  const { job, groups, defaults, archive } = data;
  const { params, mode } = input;
  const modeName = (m: Mode) =>
    m === 'base'
      ? 'สปินปกติ'
      : m === 'SINGLE_ROCKET'
        ? 'ซื้อ ' + defaults.SINGLE_ROCKETCost + '×'
        : 'ซื้อ ' + defaults.TRIPLE_POPCost + '×';
  const locked = running || job?.status === 'paused';
  const pending = locked || job?.status === 'failed';
  const studies = [
    ...(job && job.status !== 'outdated' ? [job] : []),
    ...data.history.filter((h) => h.id !== job?.id),
  ];
  const options = studies.filter((j) => j.mode === mode);
  const chosen = options.find((j) => j.id === selection);
  const baseline = initial(data, mode);
  const config = chosen ? snapshot(chosen) : baseline;
  const current = chosen?.current ?? archive[mode].totals;
  const changed = Object.keys(defaults).filter((k) => params[k] !== defaults[k]);
  const invalid =
    !Number.isInteger(input.seed) ||
    input.seed < 0 ||
    input.seed > 0xffffffff ||
    groups.some((g) =>
      g.rows.some((r) =>
        r.fields.some(
          (f) =>
            !Number.isFinite(params[f.key]) ||
            params[f.key] < f.min ||
            params[f.key] > f.max ||
            (f.integer && !Number.isInteger(params[f.key])),
        ),
      ),
    );
  const edit = (patch: Partial<Experiment>) => {
    setInput({ ...input, ...patch });
    setNotice('');
    setError('');
  };
  const changeMode = (m: Mode) => {
    if (m === mode) return;
    edit({ ...initial(data, m), params, bet: input.bet });
    select('');
  };
  const show = (id: string) => {
    select(id);
    const result = studies.find((j) => j.id === id);
    if (result) setInput(snapshot(result));
    else setInput(baseline);
    setSection(0);
    setNotice('');
    setError('');
  };
  async function command(action: 'start' | 'pause' | 'resume' | 'cancel' | 'draft' | 'logout') {
    if (action === 'cancel' && !confirm('ยกเลิกการจำลองที่กำลังทำอยู่หรือไม่?')) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (action === 'logout') {
        await request('logout', {});
        location.replace('/login');
        return;
      }
      const v = await request<FusionView>(
        'fusion/' + action,
        action === 'start' || action === 'draft' ? input : { id: job?.id },
      );
      setData(v);
      if (action === 'draft') setNotice('บันทึกร่างใน Preview แล้ว');
      else if (v.job) {
        select(v.job.id);
        setSection(0);
        setInput(snapshot(v.job));
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="fusion">
      <header>
        <div className="wrap row">
          <div className="brand">
            <svg
              viewBox="0 0 32 32"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M2 17h6l4-11 7 20 4-11 2 2h5" />
            </svg>
            PULSE ARCADE
          </div>
          <nav aria-label="รุ่นเครื่องมือ">
            <a href="#v2">V1 / V2</a>
            <a href="#classic">Classic</a>
            <button disabled={busy} onClick={() => command('logout')}>
              ออกจากระบบ
            </button>
          </nav>
        </div>
      </header>
      <main className="wrap">
        <div className="v3-head">
          <img src="/cover.jpg" alt="" width="128" height="72" />
          <div>
            <small>
              GAME MATH SIMULATOR <span>· ADMIN PREVIEW</span>
            </small>
            <h1>
              To The Moon <span>Fusion V3</span>
            </h1>
          </div>
          <div className="v3-modes" role="group" aria-label="โหมดจำลอง">
            {modes.map((m) => (
              <button
                key={m}
                disabled={busy || locked}
                onClick={() => changeMode(m)}
                aria-pressed={mode === m}
              >
                {modeName(m)}
              </button>
            ))}
          </div>
        </div>
        <div className="v3-tools">
          <label>
            จำนวน{mode === 'base' ? 'สปิน' : 'ครั้งที่ซื้อ'}
            <select
              disabled={busy || locked}
              value={input.spins}
              onChange={(e) => edit({ spins: +e.target.value })}
            >
              {(mode === 'base' ? data.sizes.base : data.sizes.buy).map((n) => (
                <option value={n} key={n}>
                  {num(n)}
                </option>
              ))}
            </select>
          </label>
          <label>
            เดิมพัน (เครดิต)
            <select
              disabled={busy || locked}
              value={input.bet}
              onChange={(e) => edit({ bet: +e.target.value })}
            >
              {data.bets.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </label>
          <label>
            Seed
            <input
              type="number"
              min="0"
              max="4294967295"
              value={decimal(input.seed)}
              disabled={busy || locked}
              onChange={(e) => edit({ seed: e.target.valueAsNumber })}
            />
          </label>
          <button disabled={busy || locked || invalid} className="outline" onClick={() => command('draft')}>
            บันทึกร่าง
          </button>
          <button disabled={busy || locked || invalid} className="primary" onClick={() => command('start')}>
            จำลองเปรียบเทียบ
          </button>
        </div>
        <div className="v3-footnote">
          <span>เครดิตทดลองเท่านั้น · การแก้ค่าและจำลองไม่มีผลต่อเกมจริง</span>
          <span>
            {invalid ? 'กรุณาตรวจค่าที่กรอก' : mode === 'base' ? 'ต้นทุนต่อสปิน ' : 'ราคาทดลองต่อครั้ง '}
            {!invalid && num(mode === 'base' ? input.bet : input.bet * params[mode + 'Cost'])}
            {!invalid && ' เครดิต'}
          </span>
        </div>
        {error && <p role="alert">{error}</p>}
        {notice && (
          <p role="status" className="notice">
            {notice}
          </p>
        )}
        {job && pending && (
          <div className="v3-progress">
            <div className="row">
              <div>
                <strong>
                  {status[job.status]} · {modeName(job.mode)}
                </strong>
                <small>
                  {num(completed)} / {num(job.spins)} รอบ · {num((completed * 100) / job.spins, 2)}%
                </small>
              </div>
              <div className="actions">
                <button
                  disabled={busy}
                  className="outline"
                  onClick={() => command(running ? 'pause' : 'resume')}
                >
                  {running ? 'พัก' : 'ทำต่อ'}
                </button>
                <button disabled={busy} onClick={() => command('cancel')}>
                  ยกเลิก
                </button>
              </div>
            </div>
            <progress aria-label="ความคืบหน้า" max={job.spins} value={completed} />
            {job.error && <p role="alert">{job.error}</p>}
            <small>ปิดหน้าได้ ระบบบันทึกทั้งสองชุดพร้อมกันบนเซิร์ฟเวอร์</small>
          </div>
        )}
        <div className="v3-work">
          <aside>
            <nav aria-label="หมวดการจำลอง">
              {names.map((name, i) => {
                const dirty = groups.some(
                  (g) => g.section === i && g.rows.some((r) => r.fields.some((f) => changed.includes(f.key))),
                );
                return (
                  <button key={name} aria-pressed={section === i} onClick={() => setSection(i)}>
                    <span>
                      {i ? (
                        '0' + i
                      ) : (
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 14 14"
                          fill="currentColor"
                          aria-hidden="true"
                        >
                          <path d="M1 8h3v5H1zM6 1h3v12H6zM11 5h3v8h-3z" />
                        </svg>
                      )}
                    </span>
                    {name}
                    {dirty && <b aria-label="แก้ไขแล้ว">•</b>}
                  </button>
                );
              })}
            </nav>
            <div className="v3-edits">
              <small>
                แก้ไข {changed.length} จาก {Object.keys(defaults).length} ค่า
              </small>
              <button disabled={!changed.length || locked || busy} onClick={() => edit({ params: defaults })}>
                คืนค่าปัจจุบัน
              </button>
              <button
                disabled={!data.draft || locked || busy}
                onClick={() => {
                  if (data.draft) {
                    edit(snapshot(data.draft));
                    select('');
                    setNotice('เปิดร่างที่บันทึกล่าสุดแล้ว');
                  }
                }}
              >
                เปิดร่างล่าสุด
              </button>
            </div>
          </aside>
          <section className="v3-pane">
            {section === 0 ? (
              <>
                <div className="v3-title">
                  <h2>{chosen ? 'เทียบค่าปัจจุบันกับค่าทดลอง' : 'ผลจำลองอ้างอิง'}</h2>
                  <select
                    aria-label="ชุดผลและประวัติ"
                    disabled={busy || !!locked}
                    value={chosen?.id ?? ''}
                    onChange={(e) => show(e.target.value)}
                  >
                    <option value="">ค่าปัจจุบัน · {num(baseline.spins)} รอบ</option>
                    {options.map((j) => (
                      <option key={j.id} value={j.id}>
                        {jobTitle(j)}
                      </option>
                    ))}
                  </select>
                </div>
                <small>
                  {modeName(mode)} · {num(chosen?.status === 'running' ? completed : current.spins)} รอบ · เดิมพัน {config.bet} · Seed {config.seed}
                  {chosen && ' · ' + status[chosen.status]}
                </small>
                {!sameInput(input, config) && (
                  <p className="v3-advisory">ผลที่เห็นเป็นชุดก่อนแก้ค่า กดจำลองเปรียบเทียบเพื่อดูผลใหม่</p>
                )}
                {chosen && chosen.status !== 'finished' && chosen.status !== 'running' && (
                  <p className="v3-advisory">ผลระหว่างทาง ยังจำลองไม่ครบจำนวนที่เลือก</p>
                )}
                {chosen?.status === 'running' ? (
                  <p role="status">ผลเปรียบเทียบจะอัปเดตเมื่อจำลองเสร็จ กดพักเพื่อดูผลระหว่างทาง</p>
                ) : (
                  <Results
                    key={mode}
                    current={current}
                    trial={chosen?.trial}
                    config={config}
                    revision={archive.revision}
                    engineHash={chosen?.engineHash ?? archive.engineHash}
                    blockSize={archive[mode].blockSize}
                  />
                )}
              </>
            ) : (
              <>
                <div className="v3-title">
                  <h2>{names[section]}</h2>
                  <button className="outline" onClick={() => setSection(0)}>
                    ดูผลจำลอง
                  </button>
                </div>
                {section === 7 && mode === 'base' && (
                  <p className="v3-advisory">เลือกโหมดซื้อด้านบนเพื่อวัดผลจากราคาซื้อและผลึกตั้งต้น</p>
                )}
                {mode !== 'base' && section < 3 && (
                  <p className="v3-advisory">ค่าหมวดนี้ใช้กับสปินปกติเท่านั้น การซื้อเปิดโบนัสทันที</p>
                )}
                {groups
                  .filter((g) => g.section === section)
                  .map((g) => (
                    <div className="v3-settings" key={g.title}>
                      <h3>{g.title}</h3>
                      <p>{g.hint}</p>
                      <div className="v3-scroll">
                        <table>
                          <thead>
                            <tr>
                              <th>รายการ</th>
                              {g.columns.map((c) => (
                                <th key={c}>{c}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {g.rows.map((r) => (
                              <tr key={r.name}>
                                <th>{r.name}</th>
                                {r.fields.map((f, i) => {
                                  const modified = changed.includes(f.key);
                                  const label = [g.title, r.name, g.columns[i]].join(' · ');
                                  return (
                                    <td key={f.key}>
                                      <input
                                        type="number"
                                        min={f.min}
                                        max={f.max}
                                        step={f.integer ? 1 : 'any'}
                                        disabled={busy || locked}
                                        value={decimal(params[f.key])}
                                        className={modified ? 'v3-modified' : ''}
                                        title={label + ' (' + f.min + ' – ' + f.max + ')'}
                                        aria-label={label}
                                        onChange={(e) =>
                                          edit({ params: { ...params, [f.key]: e.target.valueAsNumber } })
                                        }
                                      />
                                      {modified && (
                                        <button
                                          className="v3-original"
                                          disabled={busy || locked}
                                          aria-label={'คืนค่า ' + label}
                                          onClick={() =>
                                            edit({ params: { ...params, [f.key]: defaults[f.key] } })
                                          }
                                        >
                                          ↶ {decimal(defaults[f.key])}
                                        </button>
                                      )}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                <small>
                  แสดงทศนิยมสูงสุด 6 ตำแหน่ง ค่าที่ไม่ได้แก้ไขใช้ความละเอียดเดิม กดตัวเลขใต้ช่องที่แก้เพื่อคืนค่าเฉพาะช่อง
                </small>
              </>
            )}
          </section>
        </div>
        <footer>Game Math Simulator · To The Moon Fusion V3 · ประวัติ 8 งานล่าสุดใช้ร่วมกันใน Preview</footer>
      </main>
    </div>
  );
}
