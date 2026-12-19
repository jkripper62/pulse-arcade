import { useEffect, useState } from 'react';
import type { GameModuleProps } from '../../core/contracts';
import {
  BET_LEVELS,
  classifyRocketWinTier,
  type RocketId,
  JACKPOT_MULTS,
  ROCKET_IDS,
  getBuyPassCost,
  type RocketSymbolId,
} from '../triple-rocket/math';
import { GoldSpin } from './GoldSpin';
import { LionTheatre } from './LionTheatre';
import { Pageant } from './Pageant';
import { drumsMs, entranceMs } from './motion';
import { crystalChance } from '../nova-ascent/fusion';
import { Actor, ControlIcon, Icon, Lion, Trio, money, vars } from './Art';
import { useFestival } from './useFestival';
import './roar.css';
import { Paint, Lettering, Plaque, roleCopy } from './FestivalArt';
import './show.css';
import './festival.css';

type Play = ReturnType<typeof useFestival>;
type Panel = RocketId | 'info' | 'buy' | 'auto' | 'director' | null;
const rolling: RocketSymbolId[] = ['DRUM', 'K', 'A', 'FROG', 'Q', 'J', 'FAN', 'ENVELOPE', 'WILD'];

function Reels({ g }: { g: Play }) {
  return (
    <div className={'rr-reels' + (g.lines.length ? ' paying' : '') + (g.notice ? ' tease' : '')}>
      {g.grid.map((col, x) => (
        <div key={x} className={'rr-column' + (x >= g.stops ? ' rolling' : ' landed')}>
          {x >= g.stops ? (
            <div className="rr-strip" style={{ animationDelay: -x * 0.043 + 's' }}>
              {[...rolling, ...rolling].map((_, i) => (
                <div key={i}>
                  <Icon id={rolling[(i + 2 * x) % rolling.length]} />
                </div>
              ))}
            </div>
          ) : (
            col.map((id, y) => {
              const index = y * 5 + x;
              const value = g.round?.values[index];
              const paid = g.lines.some((l) => l.positions.some((p) => p.col === x && p.row === y));
              return (
                <div
                  key={y}
                  data-cell={index}
                  className={
                    'rr-cell' +
                    (g.phase === 'launch' &&
                    g.round?.flyEvents.some((e) => e.triggeredPop && e.col === x && e.row === y)
                      ? ' trigger'
                      : '') +
                    (paid ? ' paid' : '') +
                    (value ? ' bell' : '')
                  }
                >
                  <Icon id={id} />
                  {!!value && <b>{money(value / 100)}</b>}
                </div>
              );
            })
          )}
        </div>
      ))}
      {g.lines.length > 0 && (
        <svg viewBox="0 0 500 300" preserveAspectRatio="none" className="rr-line" aria-hidden="true">
          {g.lines.slice(-1).map((l) => (
            <polyline
              key={l.lineIndex}
              points={l.positions.map((p) => p.col * 100 + 50 + ',' + (p.row * 100 + 68)).join(' ')}
            />
          ))}
        </svg>
      )}
    </div>
  );
}

function Boards({ g, th }: { g: Play; th: boolean }) {
  const frame = g.frame!,
    r = g.round!;
  const striking = g.phase === 'strike';
  const hit = striking ? g.impact : undefined;
  return (
    <div className={'rr-boards rows' + frame.length}>
      {frame.map((b, i) => {
        const live = r.frames[r.cursor][i].left > 0;
        const playing = hit ? hit.board === i : live;
        const finished = !live && !b.grand;
        const count = b.cells.filter(Boolean).length;
        return (
          <div
            key={i}
            className={
              'rr-board' + (b.grand ? ' full' : finished ? ' done' : '') + (playing ? ' current' : '')
            }
          >
            <header>
              <span>
                {String.fromCharCode(65 + i)}　{count}/15
              </span>
              <b>
                <Plaque />
                {money(b.totalCents / 100)}
              </b>
              <span>
                {b.grand ? 'GRAND' : finished ? '✓' : th ? 'รีสปิน' : 'RESPINS'}{' '}
                <em data-aim={i + '-turns'}>{b.grand || finished ? '' : b.left}</em>
              </span>
            </header>
            <div className="rr-coins">
              {b.cells.map((coin, j) => {
                const boost = b.boosts.find((x) => x.index === j);
                const target = hit?.kind === 'boost' && hit.board === i && hit.index === j;
                const change = target || (striking && b.newCells.includes(j));
                return (
                  <div key={j} className={'rr-socket' + (target && g.phase === 'strike' ? ' aim' : '')}>
                    <div
                      data-aim={i + '-' + j}
                      className={
                        coin
                          ? 'rr-coin ' + coin.kind + (boost ? ' boosted' : '') + (change ? ' fresh' : '')
                          : ''
                      }
                    >
                      {coin && (
                        <>
                          {coin.kind !== 'cash' && <small>{coin.kind.toUpperCase()}</small>}
                          {boost && <strong>×{boost.mult}</strong>}
                          <b className={coin.cents >= 100000 ? 'compact' : ''}>{money(coin.cents / 100)}</b>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
              {g.phase === 'respin' && live && <GoldSpin board={i} turn={r.cursor} fast={g.fast} />}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TurnHint({ g, th }: { g: Play; th: boolean }) {
  const hit = g.impact;
  const live = g.frame!.filter((b) => b.left > 0).length;
  let info = th ? 'SPIN พร้อมกัน ' + live + ' กระดาน' : 'SPIN ' + live + (live === 1 ? ' BOARD' : ' BOARDS');
  if (g.phase === 'respin') info = th ? 'กำลังหมุน ' + live + ' กระดาน' : 'SPINNING';
  else if (g.phase === 'opening') info = th ? 'เปิดกระดานโบนัส' : 'BONUS BOARDS';
  else if (g.phase === 'tally' || g.phase === 'total') info = th ? 'รวมรางวัล' : 'TOTAL';
  else if (hit?.kind === 'boost') {
    const capped = hit.before * hit.mult > hit.after;
    info =
      money(hit.before / 100) +
      ' × ' +
      hit.mult +
      (capped ? (th ? ' จำกัดที่ ' : ' CAP ') : ' = ') +
      money(hit.after / 100);
  } else if (hit?.kind === 'refill') {
    info =
      String.fromCharCode(65 + hit.board) +
      (th ? ' · เติมเป็น ' + hit.turns + ' รีสปิน' : ' · REFILLED TO ' + hit.turns);
  } else if (g.phase === 'strike') info = th ? 'ตรวจผลทุกกระดาน' : 'BOARD RESULTS';
  return (
    <div className={'rr-turn' + (info.length > 20 ? ' long' : '')} aria-live="polite">
      {info}
    </div>
  );
}

function Confetti() {
  return (
    <div className="rr-confetti" aria-hidden="true">
      {Array.from({ length: 44 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((i * 37) % 101) + '%',
            animationDelay: -(i * 0.374) + 's',
            animationDuration: 2.1 + (i % 6) * 0.365 + 's',
          }}
        />
      ))}
    </div>
  );
}

export default function RoarRush({
  wallet,
  locale,
  onExitToHub,
  onLocaleChange,
  onOpenHistory,
}: GameModuleProps) {
  const th = locale === 'th';
  const g = useFestival(wallet, th);
  const [panel, setPanel] = useState<Panel>(null);
  const bonus = !!g.frame;
  const at = BET_LEVELS.findIndex((x) => x === g.bet);
  const blocked = g.busy || g.autoOn;
  const locked = blocked || bonus;
  const tier = classifyRocketWinTier(
    (bonus ? (g.round?.totalCents ?? 0) : (g.round?.baseCents ?? 0)) / 100,
    g.bet,
  );
  const title = tier === 'EUPHORIA' ? 'SUPER WIN' : tier === 'BIG' || tier === 'MEGA' ? tier + ' WIN' : 'WIN';
  const spin = g.busy ? (g.phase === 'spin' || g.phase === 'respin' ? 'STOP' : th ? 'ข้าม' : 'SKIP') : 'SPIN';
  const showPreview = () => {
    if (!locked) {
      g.setGrowth(0);
      g.setPreview(!g.preview);
    }
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPanel(null);
      if (import.meta.env.DEV && !locked && e.shiftKey && e.code === 'KeyD') setPanel('director');
      if (import.meta.env.DEV && !locked && e.shiftKey && e.code === 'KeyF') showPreview();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const openAuto = () => {
    if (bonus) {
      g.setAutoBonus(!g.autoOn);
      return;
    }
    if (g.autoOn) g.setAuto(0);
    else setPanel('auto');
  };
  const jackpot = (tier: 'MINI' | 'MINOR' | 'GRAND' | 'MAJOR') => (
    <div className={'rr-prize ' + tier}>
      <Plaque />
      <small>
        <Lettering text={tier} />
      </small>
      <b>{money(JACKPOT_MULTS[tier] * g.bet)}</b>
    </div>
  );
  return (
    <main
      className="rr-scene"
      lang={locale}
      onClickCapture={(e) => {
        if ((e.target as Element).closest('button:not(.rr-skip):not(.rr-spin)')) g.audio.ui();
      }}
    >
      <div
        className={'rr ' + g.phase + (bonus ? ' bonus' : '') + (g.fast ? ' turbo' : '')}
        ref={g.root}
        data-win={g.lines.length ? tier : undefined}
        style={vars({ '--launch': drumsMs(g.fast) + 'ms' })}
      >
        <Paint />
        <div className="rr-sky" />
        <div className="rr-petals" aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => (
            <i
              key={i}
              style={{
                left: i * 8.5 + '%',
                animationDelay: -i * 1.37 + 's',
                animationDuration: 6 + (i % 4) + 's',
              }}
            />
          ))}
        </div>
        {!bonus && (
          <>
            <nav>
              <button aria-label="Lobby" onClick={onExitToHub} disabled={blocked}>
                <ControlIcon name="back" />
              </button>
              <button onClick={() => onLocaleChange?.(th ? 'en' : 'th')}>{th ? 'EN' : 'ไทย'}</button>
              <span>
                {g.round?.demo ? (th ? 'ฉากซ้อม' : 'REHEARSAL') : th ? 'เครดิตทดลอง' : 'DEMO CREDITS'}
              </span>
              <button
                aria-label="History"
                disabled={blocked}
                onClick={() => {
                  onOpenHistory?.();
                }}
              >
                <ControlIcon name="history" />
              </button>
              <button aria-label="Sound" aria-pressed={!g.mute} onClick={g.toggleMute}>
                <ControlIcon name={g.mute ? 'mute' : 'sound'} />
              </button>
            </nav>
            <div className="rr-prizes">
              <div>
                {jackpot('MINI')}
                {jackpot('MINOR')}
              </div>
              {jackpot('GRAND')}
              {jackpot('MAJOR')}
            </div>
            <img className="rr-logo" src="/assets/roar-rush/logo.png" alt="Roar Rush" />
          </>
        )}
        <LionTheatre
          boards={g.round?.frames[0]?.length ?? 0}
          phase={g.phase}
          levels={g.levels}
          active={g.round?.active ?? []}
          stake={g.bet}
          bonus={bonus}
        />
        <Trio
          locked={blocked}
          onInfo={setPanel}
          boards={g.frame?.length}
          counts={g.counts}
          active={g.round?.active ?? []}
          levels={g.levels}
          bonus={bonus}
          th={th}
        />
        {bonus ? <Boards g={g} th={th} /> : <Reels g={g} />}
        <section className="rr-deck">
          <div className="rr-tools">
            <button disabled={blocked} onClick={() => setPanel('info')}>
              {th ? 'ⓘ กติกา' : 'ⓘ INFO'}
            </button>
            {bonus ? (
              <button aria-label="Sound" aria-pressed={!g.mute} onClick={g.toggleMute}>
                <ControlIcon name={g.mute ? 'mute' : 'sound'} />
                {g.round?.demo ? 'DEMO' : th ? 'เสียง' : 'SOUND'}
              </button>
            ) : import.meta.env.DEV ? (
              <button className="rr-preview" onClick={() => setPanel('director')} disabled={blocked}>
                {g.growth ? 'LV ' + g.growth + ' / 10' : g.preview ? 'LV 1 · 5 · MAX' : 'DIRECTOR'}
              </button>
            ) : (
              <span className="rr-max-help">{th ? 'MAX ไม่การันตีโบนัส' : 'MAX ≠ GUARANTEED'}</span>
            )}
            {bonus && <TurnHint g={g} th={th} />}
            <button aria-pressed={g.fast} disabled={g.busy} onClick={() => g.setFast(!g.fast)}>
              <ControlIcon name="bolt" /> TURBO
            </button>
          </div>
          <div className="rr-stats">
            <div>
              {th ? 'เครดิต' : 'CREDIT'}
              <b style={{ fontSize: g.balance >= 1e6 ? '4.1cqw' : undefined }}>{money(g.balance)}</b>
            </div>
            <div>
              {th ? 'เดิมพัน' : 'BET'}
              <b>{money(g.bet)}</b>
            </div>
            <div>
              {th ? 'รางวัล' : 'WIN'}
              <b aria-live="polite" style={{ fontSize: g.win >= 1e8 ? '4.2cqw' : undefined }}>
                {money(g.win / 100)}
              </b>
            </div>
          </div>
          <div className="rr-actions">
            <button disabled={locked} onClick={() => setPanel('buy')}>
              <Plaque />
              <span>{th ? 'ซื้อโบนัส' : 'BUY'}</span>
            </button>
            <button
              disabled={locked || at <= 0}
              aria-label="Bet down"
              onClick={() => g.setStake(BET_LEVELS[at - 1])}
            >
              −
            </button>
            <button
              className="rr-spin"
              aria-label={g.busy ? 'Skip' : g.autoOn ? 'Stop auto' : 'Spin'}
              onClick={() => {
                if (g.busy) g.skip();
                else if (g.autoOn) openAuto();
                else void g.play();
              }}
            >
              {g.autoOn && !g.busy ? 'STOP' : spin === 'SPIN' ? <Lettering text="SPIN" /> : spin}
            </button>
            <button
              disabled={locked || at === BET_LEVELS.length - 1}
              aria-label="Bet up"
              onClick={() => g.setStake(BET_LEVELS[at + 1])}
            >
              +
            </button>
            <button disabled={g.busy && !g.autoOn} aria-pressed={g.autoOn} onClick={openAuto}>
              <Plaque />
              <span>
                {g.autoOn ? (
                  bonus ? (
                    '■ AUTO'
                  ) : (
                    '■ ' + g.auto
                  )
                ) : (
                  <>
                    <ControlIcon name="history" />
                    AUTO
                  </>
                )}
              </span>
            </button>
          </div>
        </section>

        {g.phase === 'intro' && g.round && (
          <Pageant active={g.round.active} th={th} count={g.boardCount} duration={entranceMs(g.fast)} />
        )}
        {g.phase === 'intro' && (
          <div className="rr-leap rr-parade-fallback">
            {g.round?.active.map((id) => (
              <div key={id}>
                <Lion id={id} />
              </div>
            ))}
          </div>
        )}
        {g.phase !== 'intro' && g.notice && <div className="rr-alert">{g.notice}</div>}
        {!!g.lines.length && (
          <div key={g.win} className={'rr-combo ' + tier}>
            {g.lines.length === g.round?.winLines.length && tier !== 'COMBO' && <Confetti />}
            <strong>
              {g.combo > 1 ? (
                'COMBO ×' + g.combo
              ) : (
                <Lettering text={g.round?.winLines.length === 1 ? title : 'WIN'} />
              )}
            </strong>
            {g.combo > 1 && g.lines.length === g.round?.winLines.length && tier !== 'COMBO' && (
              <Lettering text={title} />
            )}
            <b>{money(g.win / 100)}</b>
          </div>
        )}
        {g.phase === 'total' && (
          <div className="rr-total">
            <div className="rr-sun" />
            <Confetti />
            <div className="rr-leap">
              {g.round!.active.map((id, i) => (
                <div key={id} style={vars({ '--stagger': i * 0.086 + 's' })}>
                  <Lion id={id} />
                </div>
              ))}
            </div>
            <strong>
              <Lettering text={tier === 'COMBO' ? 'TOTAL WIN' : title} />
            </strong>
            <b>{money(g.win / 100)}</b>
            {g.frame && (
              <div className="rr-payouts">
                {g.frame.map((board, i) => (
                  <small key={i}>
                    {th ? 'กระดาน' : 'BOARD'} {i + 1}
                    <b>{money(board.totalCents / 100)}</b>
                  </small>
                ))}
              </div>
            )}
            {g.frame?.some((b) => b.grand) && <span>GRAND ×{g.frame.filter((b) => b.grand).length}</span>}
          </div>
        )}
        <Actor id="green" />
        <Actor id="purple" />
        {g.busy && <button className="rr-skip" aria-label="Skip animation" onClick={g.skip} />}
        {(panel || g.error) && (
          <div
            className="rr-shade"
            onClick={() => {
              setPanel(null);
              g.setError('');
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              className="rr-panel"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                className="rr-close"
                aria-label="Close"
                onClick={() => {
                  setPanel(null);
                  g.setError('');
                }}
              >
                ×
              </button>
              {g.error ? (
                <>
                  <h2>{g.error}</h2>
                  {g.balance < g.bet && !bonus ? (
                    <button
                      onClick={async () => {
                        await wallet.topUpDemo();
                        g.setError('');
                      }}
                    >
                      {th ? 'เติมเครดิตทดลอง' : 'Add demo credits'}
                    </button>
                  ) : (
                    <button onClick={() => location.reload()}>{th ? 'โหลดใหม่' : 'Reload'}</button>
                  )}
                </>
              ) : (
                <>
                  {(panel === 'purple' || panel === 'red' || panel === 'green') && (
                    <div className={'rr-about ' + panel}>
                      <Lion id={panel} />
                      <h2>{roleCopy(panel, th).title}</h2>
                      <strong>{roleCopy(panel, th).value}</strong>
                      <p>{roleCopy(panel, th).detail}</p>
                      <p>
                        {th
                          ? 'MAX เพิ่มโอกาส แต่ไม่การันตีเปิดโบนัส'
                          : 'MAX improves the chance without guaranteeing a bonus.'}
                      </p>
                      <button onClick={() => setPanel('info')}>{th ? 'ดูกติกาทั้งหมด' : 'ALL RULES'}</button>
                    </div>
                  )}
                  {panel === 'info' && (
                    <>
                      <h2>{th ? 'วิธีเล่น' : 'HOW TO PLAY'}</h2>
                      <p>
                        {th
                          ? 'เครดิตทดลอง · 25 ไลน์ ชนะจากซ้ายไปขวา WILD แทนสัญลักษณ์จ่ายรางวัล กระดิ่งมีมูลค่าเมื่อเปิดโบนัสเท่านั้น'
                          : 'Demo credits · 25 lines pay left to right. WILD replaces paying symbols. Bells seed coins only in a bonus.'}
                      </p>
                      <p>
                        {th
                          ? 'กระดิ่งสุ่มแยกตามสี โอกาส 1–3% ต่อชิ้น สะสมแยกตามเดิมพัน รีเซ็ตเฉพาะสีที่ทำงาน'
                          : 'Each matching bell rolls independently at 1–3%. Progress is separate per bet. Only activated colors reset.'}
                      </p>
                      <strong>{th ? 'MAX ไม่การันตีเปิดโบนัส' : 'MAX does not guarantee a bonus'}</strong>
                      {ROCKET_IDS.map((id, i) => (
                        <div key={id} className="rr-rule">
                          <Lion id={id} />
                          <div>
                            {
                              [
                                th ? 'คูณเหรียญ ×2 ×3 ×4' : 'Coin ×2 ×3 ×4',
                                th ? 'เปิด 1–3 กระดาน' : 'Open 1–3 boards',
                                th ? 'เพิ่มเป็น 4 รีสปิน' : 'Increase to 4 respins',
                              ][i]
                            }
                            <br />
                            {g.counts[i]} {th ? 'ชิ้น' : 'bells'} ·{' '}
                            {(100 * crystalChance(g.counts[i] + 1)).toFixed(2)}% {th ? 'ชิ้นถัดไป' : 'next'}
                          </div>
                        </div>
                      ))}
                      <p>
                        {th
                          ? 'กด SPIN ครั้งเดียว ทุกกระดานที่มีรีสปินเหลือจะหมุนพร้อมกัน เริ่มที่ 3 ครั้ง หรือ 4 ครั้งเมื่อสิงโตเขียวทำงาน เหรียญใหม่เติมรอบเฉพาะกระดานนั้น สิงโตเขียวและม่วงจะทำงานอัตโนมัติตามผลที่ได้ ครบ 15 ช่องรับ GRAND เพิ่มครั้งเดียวต่อกระดาน'
                          : 'Press SPIN once to respin all live boards together. Start with 3 respins, or 4 with green. A new coin refills its board only. Green refills and purple multipliers happen automatically when awarded. Fill 15 spaces for one extra GRAND per board.'}
                      </p>
                    </>
                  )}
                  {panel === 'buy' && (
                    <>
                      <h2>{th ? 'ซื้อโบนัส' : 'BUY BONUS'}</h2>
                      <p>
                        {th
                          ? 'ใช้เครดิตทดลอง เก็บกระดิ่งสะสมไว้ครบ'
                          : 'Uses demo credits. Your bell counts stay intact.'}
                      </p>
                      {(['SINGLE_ROCKET', 'TRIPLE_POP'] as const).map((buy, i) => {
                        const cost = getBuyPassCost(g.bet, buy);
                        return (
                          <button
                            key={buy}
                            disabled={cost > g.balance}
                            onClick={() => {
                              setPanel(null);
                              void g.play({ buy });
                            }}
                          >
                            {i
                              ? th
                                ? '3 สี · 3 กระดาน · 3 เหรียญต่อกระดาน'
                                : '3 powers · 3 boards · 3 coins each'
                              : th
                                ? 'สุ่ม 1 สี · 1 เหรียญต่อกระดาน'
                                : '1 random power · 1 coin per board'}
                            <br />
                            {i ? '200×' : '80×'} · {money(cost)}
                          </button>
                        );
                      })}
                    </>
                  )}
                  {panel === 'auto' && (
                    <>
                      <h2>AUTO SPIN</h2>
                      {[10, 25, 50].map((n) => (
                        <button
                          key={n}
                          onClick={() => {
                            setPanel(null);
                            g.setAuto(n);
                          }}
                        >
                          {n} {th ? 'รอบ' : 'spins'}
                        </button>
                      ))}
                    </>
                  )}
                  {import.meta.env.DEV && panel === 'director' && (
                    <>
                      <h2>DIRECTOR</h2>
                      <p>{th ? 'ฉากซ้อม ไม่หักหรือเพิ่มเครดิต' : 'Rehearsal only · No balance changes'}</p>
                      <button
                        onClick={() => {
                          showPreview();
                          setPanel(null);
                        }}
                      >
                        {g.preview ? 'RESET' : 'LV 1 / 5 / MAX'}
                      </button>
                      <button
                        onClick={() => {
                          g.setPreview(false);
                          g.setGrowth(g.growth ? 0 : 1);
                          setPanel(null);
                        }}
                      >
                        {g.growth ? 'RESET GROWTH' : 'GROW 1 → 10'}
                      </button>
                      <button
                        onClick={() => {
                          setPanel(null);
                          void g.play({
                            fixture: {
                              active: [],
                              grid: [
                                ['A', 'WILD', 'Q'],
                                ['A', 'J', 'FROG'],
                                ['A', 'J', 'FROG'],
                                ['J', 'K', 'Q'],
                                ['A', 'FROG', 'A'],
                              ],
                            },
                          });
                        }}
                      >
                        COMBO
                      </button>
                      <button
                        onClick={() => {
                          setPanel(null);
                          void g.play({ fixture: { active: [...ROCKET_IDS], boards: 2 } });
                        }}
                      >
                        TWO BOARDS
                      </button>
                      {[false, true].map((grand) => (
                        <button
                          key={String(grand)}
                          onClick={() => {
                            setPanel(null);
                            void g.play({ fixture: { active: [...ROCKET_IDS], boards: 3, grand } });
                          }}
                        >
                          {grand ? 'TRIPLE GRAND' : 'TRIPLE ROAR'}
                        </button>
                      ))}
                      {ROCKET_IDS.map((id) => (
                        <button
                          key={id}
                          onClick={() => {
                            setPanel(null);
                            void g.play({ fixture: { active: [id], boards: 2 } });
                          }}
                        >
                          {id.toUpperCase()}
                        </button>
                      ))}
                    </>
                  )}
                </>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
