import { BONUS_TIME, flybyRate, introMs, respinMs } from './fusionTiming';
import { memo, useId, useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';
import { fmt, reduceMotion, type Director } from './director';
import type { FusionCoin } from './fusion';
import { dockPose } from './formation';
import { Mint, StrikeBurst } from './FusionArt';
import { FusionIntro } from './FusionIntro';
import type { FusionScene } from './useFusion';
import './fusionStage.css';
import './fusionEcho.css';

type Props = FusionScene & {
  dir: Director;
  th: boolean;
  skip: () => void;
};

const powerLabel = { purple: 'PRISM', red: 'VORTEX', green: 'ECHO' };
const money = (cents: number) => fmt(cents / 100);

function Fleet({ round, th }: Pick<Props, 'round' | 'th'>) {
  const boards = round.frames[0].length;
  const power = {
    purple: '×2 ×3 ×4',
    red: boards + (th ? ' กระดาน' : boards > 1 ? ' BOARDS' : ' BOARD'),
    green: th ? '4 รีสปิน' : '4 RESPINS',
  };
  return (
    <div className="nf-fleet">
      {boards === 1 && (
        <img className="nf-logo" src="/assets/nova-ascent/blast-logo.webp?v=moon1" alt="To The Moon" />
      )}
      <div className="nf-formation">
        {round.active.map((id) => (
          <div key={id} data-ship={id}>
            <div className="nf-dock" aria-hidden="true" />
            <div className="nf-plaque">
              <b>{powerLabel[id]}</b>
              <span>{power[id]}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const Coin = memo(function Coin({
  coin,
  mint,
  charged,
}: {
  coin: FusionCoin;
  mint: string;
  charged: boolean;
}) {
  const prize = coin.kind !== 'cash';
  const face = prize ? 'prize' : charged ? 'charged' : 'cash';
  const text = money(coin.cents);
  const size = Math.min(prize ? 32 : 43, 154 / Math.max(1, text.length - (text.includes(',') ? 0.55 : 0)));
  return (
    <div className="nf-coin" data-face={face}>
      <svg aria-hidden="true">
        <use href={'#' + mint + 'coin-' + face} width="100%" height="100%" />
      </svg>
      {prize && <small>{coin.kind.toUpperCase()}</small>}
      <b style={{ fontSize: 'min(' + size + 'cqh, ' + size * 0.83 + 'cqw)' }}>{text}</b>
    </div>
  );
});

function Burst() {
  return (
    <div className="nf-burst" aria-hidden="true">
      {[0, 72, 144, 216, 288].map((angle) => (
        <i key={angle} style={{ rotate: angle + 'deg' }} />
      ))}
    </div>
  );
}

export function FusionStage({ round, index, phase, collected, th, turbo, skip, dir, pass, strikes }: Props) {
  const mint = useId();
  const stage = useRef<HTMLElement>(null);
  const boards = round.frames[index];
  const impact = phase === 'impact';
  const target = pass?.ship === 'purple' ? pass.hits[strikes] : undefined;
  const green = pass?.ship === 'green' ? pass : undefined;
  const entering = phase === 'intro';
  // Size the 3D formation from the actual free space above each plaque. The
  // intro clock belongs to the existing medal animation, including Turbo.
  useLayoutEffect(() => {
    const root = stage.current;
    if (!root) return;
    const slots = Array.from(root.querySelectorAll('.nf-dock'));
    const intro = root.querySelector('.ni-scene')?.getAnimations()[0];
    const measure = () => {
      const rect = root.getBoundingClientRect();
      dir.formation = {
        width: rect.width,
        height: rect.height,
        intro,
        docks: slots.map((slot, i) => {
          const box = slot.getBoundingClientRect();
          return {
            id: round.active[i],
            x: box.x - rect.x + box.width / 2,
            bottom: box.bottom - rect.y,
            width: box.width,
            height: box.height,
          };
        }),
      };
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    for (const slot of slots) observer.observe(slot);
    return () => {
      observer.disconnect();
      dir.formation = undefined;
    };
  }, [dir, round, entering]);
  // Stable cell bounds, independent of the coin's squash and the ship's bank.
  useLayoutEffect(() => {
    const root = stage.current;
    if (!root || !pass || reduceMotion()) return;
    const measure = () => {
      const rect = root.getBoundingClientRect();
      const centre = (el: Element) => {
        const box = el.getBoundingClientRect();
        return { x: box.x - rect.x + box.width / 2, y: box.y - rect.y + box.height / 2 };
      };
      const boards = root.querySelectorAll('.nf-board');
      const targets = pass.hits.map((hit) =>
        centre(
          'index' in hit
            ? boards[hit.board].querySelectorAll('.nf-cell')[hit.index]
            : boards[hit.board].querySelector('header [role=status] b')!,
        ),
      );
      const dock = dir.formation?.docks.find((d) => d.id === pass.ship);
      if (!dock) return;
      const source = dockPose(dock, 0, 0);
      dir.swoop = { pass, width: rect.width, height: rect.height, source, targets };
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => {
      observer.disconnect();
      dir.swoop = undefined;
    };
  }, [dir, pass]);
  const echo = round.active.includes('green');
  const charged = useMemo(() => {
    const slots = boards.map(() => new Set<number>());
    for (let f = 1; f <= (pass ? index - 1 : index); f++) {
      round.frames[f].forEach((board, b) => {
        for (const boost of board.boosts) slots[b].add(boost.index);
      });
    }
    return slots;
  }, [round, index, boards, pass]);
  let order = 0;

  // A collected coin leaves a star travelling to the existing WIN counter.
  // This is visual only. Neither skip nor dropping a frame affects the ledger.
  useLayoutEffect(() => {
    if (phase !== 'collect' || !collected || reduceMotion()) return;
    const root = stage.current;
    const coin = root?.querySelector('[data-sequence="' + collected + '"]');
    const meter = root?.parentElement?.querySelector('[data-orbit-win]');
    if (!coin || !meter || !root) return;
    const a = coin.getBoundingClientRect(),
      b = meter.getBoundingClientRect();
    const origin = root.getBoundingClientRect();
    const x = a.x + a.width / 2,
      y = a.y + a.height / 2;
    const dx = b.x + b.width / 2 - x,
      dy = b.y + b.height / 2 - y;
    const star = document.createElement('i');
    star.className = 'nf-take';
    star.style.left = x - origin.x + 'px';
    star.style.top = y - origin.y + 'px';
    root.appendChild(star);
    const flight = star.animate(
      [
        { transform: 'translate(-50%,-50%) scale(.5)' },
        {
          transform:
            'translate(' + (dx * 0.4 - 20) + 'px,' + (dy * 0.18 - 30) + 'px) rotate(88deg) scale(1.25)',
          offset: 0.35,
        },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(250deg) scale(.3)', opacity: 0 },
      ],
      { duration: BONUS_TIME * (turbo ? 170 : 350), easing: 'ease-in' },
    );
    flight.onfinish = () => star.remove();
  }, [phase, collected, turbo]);

  return (
    <section
      ref={stage}
      className="nf-stage"
      data-boards={boards.length}
      data-phase={phase}
      data-draw={phase === 'intro' && round.buy !== 'TRIPLE_POP'}
      data-firing={pass?.ship}
      data-aiming={!!target}
      data-turbo={turbo}
      style={
        {
          // Turbo can change mid-flight. Finish the current hits on the ship's audio clock.
          '--nf-fx': pass?.rate ?? flybyRate(turbo),
          '--nf-intro-rate': introMs(turbo) / 3200,
          '--ni-duration': introMs(turbo) + 'ms',
          '--nf-speed': respinMs(turbo) + 'ms',
        } as CSSProperties
      }
      aria-label={th ? 'โบนัสล็อกเหรียญ' : 'Hold & Win'}
    >
      <Mint prefix={mint} />
      <div className="nf-sky" aria-hidden="true">
        {Array.from({ length: 16 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 37) % 101) + '%',
              animationDelay: -i * 0.47 * BONUS_TIME + 's',
              animationDuration: BONUS_TIME * (3 + (i % 4)) + 's',
            }}
          />
        ))}
      </div>
      <Fleet round={round} th={th} />
      <div className="nf-boards">
        {boards.map((board, b) => {
          const id = 'ABC'[b];
          const stopped = !board.left;
          const locked = board.cells.filter(Boolean).length;
          const spinning = phase === 'spin' && !stopped;
          const refill = impact && board.newCells.length > 0 && !stopped;
          const previous = round.frames[index - 1]?.[b];
          const grand = board.grand && !previous?.grand;
          const pending = green
            ? board.boosts
            : pass?.ship === 'purple'
              ? pass.hits.slice(strikes).filter((hit) => hit.board === b)
              : [];
          const charging = green?.hits[strikes]?.board === b;
          const waiting =
            (phase === 'intro' && echo && !reduceMotion()) ||
            green?.hits.slice(strikes).some((hit) => hit.board === b);
          const boosted = echo && refill && !waiting;
          const displayedLeft = waiting ? (previous ? previous.left - 1 : board.left - 1) : board.left;
          const coins = pending.length
            ? board.cells.map((coin, pos) =>
                pending.some((hit) => hit.index === pos) ? previous.cells[pos] : coin,
              )
            : board.cells;
          const delayed = !!pass && grand;
          const shown =
            delayed || pending.length ? coins.reduce((sum, c) => sum + (c?.cents ?? 0), 0) : board.totalCents;
          return (
            <article
              className="nf-board"
              key={b}
              data-board={id}
              data-done={stopped}
              data-roll={spinning}
              data-grand={board.grand && !delayed}
              data-reset={refill && !echo}
              data-low={board.left === 1}
              style={{ '--board': b } as CSSProperties}
            >
              <header>
                <span>
                  <b>{id}</b> {locked}/15
                </span>
                <strong>
                  <i aria-hidden="true" />
                  {money(shown)}
                </strong>
                <span role="status" key={index} data-echo={boosted} data-charging={charging}>
                  {board.grand && !delayed ? (
                    'GRAND'
                  ) : stopped ? (
                    th ? (
                      'จบแล้ว'
                    ) : (
                      'DONE'
                    )
                  ) : (
                    <>
                      {th ? 'รีสปิน' : 'RESPINS'}{' '}
                      <b>
                        {displayedLeft}
                        {boosted && (
                          <>
                            <StrikeBurst />
                            <i className="nf-recharge" aria-hidden="true">
                              <strong>{board.left}</strong>
                            </i>
                          </>
                        )}
                      </b>
                    </>
                  )}
                </span>
              </header>
              <div className="nf-frame">
                <div className="nf-reels">
                  {coins.map((coin, pos) => {
                    const nr = coin ? ++order : undefined;
                    const boost =
                      impact &&
                      !pending.some((hit) => hit.index === pos) &&
                      board.boosts.find((hit) => hit.index === pos);
                    const hit = impact && index > 0 && board.newCells.includes(pos);
                    return (
                      <div
                        key={pos}
                        className="nf-cell"
                        data-sequence={nr}
                        data-prism={!!boost}
                        data-aim={target?.board === b && target.index === pos}
                        data-land={hit}
                        data-occupied={!!coin}
                        data-collected={phase === 'collect' && nr !== undefined && nr <= collected}
                        style={{ '--col': pos % 5 } as CSSProperties}
                      >
                        {coin ? (
                          <Coin coin={coin} mint={mint} charged={!!boost || charged[b].has(pos)} />
                        ) : spinning ? (
                          <i className="nf-coin-trail" />
                        ) : null}
                        {boost && <strong className="nf-multi">×{boost.mult}</strong>}
                        {boost ? <StrikeBurst /> : hit && <Burst />}
                      </div>
                    );
                  })}
                </div>
                {grand && !delayed && (impact || phase === 'intro') && (
                  <div className="nf-jackpot">
                    <strong>GRAND</strong>
                    <b>
                      +
                      {money(
                        board.totalCents - board.cells.reduce((sum, coin) => sum + (coin?.cents ?? 0), 0),
                      )}
                    </b>
                    <Burst />
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {phase === 'intro' && <FusionIntro round={round} th={th} turbo={turbo} />}
      {phase !== 'ready' && (
        <button
          type="button"
          aria-label={th ? 'ข้ามเอฟเฟกต์' : 'Skip effects'}
          className="nf-skip"
          onClick={skip}
        />
      )}
    </section>
  );
}
