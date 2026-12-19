import { useEffect, useRef, type CSSProperties } from 'react';
import type { RocketId } from '../triple-rocket/math';
import { gatePhase, dancePhase, gateBeats } from './gateTiming';
import './pageant.css';

type Props = { active: readonly RocketId[]; count: number; th: boolean; duration: number };
const tau = Math.PI * 2;
const sparks = ['#fff6aa', '#ffbc22', '#ff5c66', '#ffeda9', '#ff83ca', '#84ffff'];

// Stage coordinates are in units of 1/400 of the cabinet width, even on short screens.
function Fireworks({ duration }: Pick<Props, 'duration'>) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let h = 800;
    function size() {
      if (!canvas.clientWidth) return;
      const dpr = Math.min(2, window.devicePixelRatio);
      canvas.width = Math.round(canvas.clientWidth * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      h = (400 * canvas.height) / canvas.width;
      const s = canvas.width / 400;
      ctx!.setTransform(s, 0, 0, s, 0, 0);
    }
    const observer = new ResizeObserver(() => {
      size();
      if (reduced.matches) paint(performance.now());
    });
    observer.observe(canvas);
    size();

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let start: number | undefined;
    function paint(now: number) {
      start ??= now;
      const t = reduced.matches ? 0.78 : gatePhase(Math.min(1, (now - start) / duration));
      const g = ctx!;
      g.clearRect(0, 0, 400, h);
      // Pollen spirals into the pearl, then streams out as a pair of gold comets.
      g.globalCompositeOperation = 'lighter';
      if (t < 0.37) {
        for (let i = 0; i < 70; i++) {
          const u = (1 - t / 0.37) * (0.2 + (i % 16) / 15);
          const a = i * 2.4 - u * 3;
          const r = 33 + u * 218;
          g.globalAlpha = Math.min(1, (1.33 - u) * 1.6);
          g.fillStyle = sparks[i % 3];
          g.beginPath();
          g.arc(200 + r * Math.cos(a), h * 0.47 + r * Math.sin(a), 1 + (i % 5) * 0.44, 0, tau);
          g.fill();
        }
      }
      g.lineCap = 'round';
      function burst(at: number, x: number, y: number, radius: number, color: number) {
        const u = (t - at) / 0.31;
        if (u < -0.25 || u >= 1) return;
        if (u < 0) {
          const k = -4 * u;
          g.strokeStyle = sparks[color];
          g.globalAlpha = 1;
          g.lineWidth = 3;
          g.beginPath();
          g.moveTo(x + (200 - x) * k, y + (0.47 * h - y) * k * k);
          g.lineTo(x + (200 - x) * (k + 0.16), y + (0.47 * h - y) * (k + 0.16) ** 2);
          g.stroke();
          return;
        }
        for (let i = 0; i < 60; i++) {
          const a = i * 2.4;
          const r = radius * (0.48 + (i % 8) * 0.075);
          const dx = Math.cos(a) * r;
          const dy = Math.sin(a) * r;
          const d = 1 - (1 - u) ** 3;
          const tail = Math.max(0, u - 0.079);
          const prev = 1 - (1 - tail) ** 3;
          g.globalAlpha = (1 - u * u) * (0.72 + 0.28 * Math.sin(i + u * 38));
          g.lineWidth = 2.7 - u * 1.8;
          g.strokeStyle = i % 3 ? sparks[color] : '#fff9b0';
          g.beginPath();
          g.moveTo(x + dx * prev, y + dy * prev + tail * tail * 75);
          g.lineTo(x + dx * d, y + dy * d + u * u * 75);
          g.stroke();
        }
      }
      const dance = dancePhase(t);
      if (dance > 0 && dance < 1) {
        for (const beat of gateBeats) {
          const u = (dance - beat) / 0.15;
          if (u <= 0 || u >= 1) continue;
          g.globalAlpha = 0.7 * (1 - u);
          g.strokeStyle = '#fff697';
          g.lineWidth = 4 * (1 - u);
          g.beginPath();
          g.ellipse(200, h * 0.47, 47 + 130 * u, 34 + 78 * u, -0.16, 0, tau);
          g.stroke();
          for (let i = 0; i < 20; i++) {
            const a = (i * tau) / 20 + u * 0.46;
            const radius = 50 + u * (108 + 14 * (i % 4));
            g.fillStyle = sparks[i % 3];
            g.beginPath();
            g.arc(200 + radius * Math.cos(a), h * 0.47 + radius * Math.sin(a), 3.6 * (1 - u), 0, tau);
            g.fill();
          }
        }
      }
      burst(0.36, 200, h * 0.47, 278, 1);
      burst(0.45, 65, h * 0.23, 136, 4);
      burst(0.49, 346, h * 0.2, 124, 5);
      burst(0.63, 190, h * 0.12, 180, 1);
      burst(0.76, 12, h * 0.15, 136, 5);
      burst(0.82, 395, h * 0.23, 168, 2);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      if (t > 0.4) {
        for (let i = 0; i < 84; i++) {
          const u = t - 0.4;
          const x = ((i * 137) % 412) + Math.sin(i + 13 * u) * 23;
          const y = ((i * 229) % 800) - 420 + u * (762 + (i % 7) * 72);
          g.save();
          g.translate(x, y);
          g.rotate(u * 7 + i * 1.7);
          g.fillStyle = sparks[i % 6];
          g.fillRect(-3, -4, 6 * Math.cos(i + 20 * u), 9);
          g.restore();
        }
      }
      if (t < 1 && !reduced.matches) frame = requestAnimationFrame(paint);
    }
    frame = requestAnimationFrame(paint);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [duration]);
  return <canvas className="rr-salute" aria-hidden ref={ref} />;
}

function FestivalGate() {
  return (
    <div className="rr-gate" aria-hidden>
      <svg viewBox="0 0 400 600" preserveAspectRatio="none">
        <defs>
          <linearGradient id="rr-brass" x2="0" y2="1">
            <stop stopColor="#fffadd" />
            <stop offset=".22" stopColor="#ffcd25" />
            <stop offset=".46" stopColor="#fff689" />
            <stop offset=".81" stopColor="#ef8515" />
            <stop offset="1" stopColor="#ffdb57" />
          </linearGradient>
          <linearGradient id="rr-lacquer">
            <stop stopColor="#831547" />
            <stop offset=".28" stopColor="#d21639" />
            <stop offset=".58" stopColor="#fe4931" />
            <stop offset=".92" stopColor="#c21130" />
            <stop offset="1" stopColor="#79072c" />
          </linearGradient>
          <g id="rr-gate-side" stroke="#63142e" strokeWidth="3" strokeLinejoin="round">
            <path d="M-30 0H200V600H-30Z" fill="url(#rr-lacquer)" />
            <path d="M-70 -101 Q27 -37 200 -69 V0 H-70 Z" fill="#004860" />
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((tile) => (
              <g key={tile} transform={'translate(' + (200 - tile * 22) + ' 0)'}>
                <path d="M-7 -50L-12 -4Q0 10 12 -4L7 -50Z" fill="#007f8f" stroke="#062f49" />
                <path d="M-3 -46L-4 -12" stroke="#54dcc5" strokeWidth="4" />
                <circle cy="-6" r="11" fill="url(#rr-brass)" />
                <circle cy="-6" r="5" fill="#a24e22" />
              </g>
            ))}
            <path d="M-50 -94Q49 -39 200 -72V-53Q49 -20 -50 -75Z" fill="url(#rr-brass)" />
            <path d="M-50 586H200V658H-50Z" fill="#7c1735" />
            <path d="M-50 586H200V597H-50Z M-50 631H200V642H-50Z" fill="url(#rr-brass)" />
            <path d="M-50 600H200V628H-50Z" fill="#00495a" />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <path
                key={i}
                transform={'translate(' + (180 - i * 38) + ' 614)'}
                d="M-11 0L0 -9L11 0L0 9Z"
                fill="url(#rr-brass)"
              />
            ))}
            <path d="M20 6H191V586H20Z M31 17V575H180V17Z" fill="url(#rr-brass)" fillRule="evenodd" />
            <path d="M-30 46H143V100H179V500H143V554H-30Z" fill="#ad0d2b" />
            <g fill="none" stroke="#f45227" strokeWidth="5">
              <path d="M0 61H130V111H166V486H130V540H0M0 79H110V131H149V465H110V521H0" />
              <path d="M21 92H96V145H59V112H75V127M21 507H96V454H59V487H75V471" />
            </g>
            <g fill="url(#rr-brass)">
              {[167, 218, 382, 433].map((y) => (
                <g key={y}>
                  {[46, 85, 124].map((x) => (
                    <circle key={x} cx={x} cy={y} r="7" />
                  ))}
                </g>
              ))}
              <path d="M201 187C190 222 150 214 144 242C105 245 100 276 71 300C100 324 105 355 144 358C150 386 190 378 201 413V397C186 374 153 373 154 348C118 348 117 320 88 300C117 280 118 252 154 252C153 227 186 226 201 203Z" />
              <path d="M200 211A89 89 0 0 0 200 389V370A70 70 0 0 1 200 230Z" />
            </g>
          </g>
        </defs>
        <use className="rr-door" href="#rr-gate-side" />
        <g transform="translate(400 0) scale(-1 1)">
          <use className="rr-door" href="#rr-gate-side" />
        </g>
      </svg>
    </div>
  );
}

function Crest({ count, th }: Pick<Props, 'count' | 'th'>) {
  return (
    <div className="rr-crest">
      <svg viewBox="0 0 400 238" aria-hidden>
        <defs>
          <linearGradient id="rr-enamel" x2="0" y2="1">
            <stop stopColor="#4beacb" />
            <stop offset=".38" stopColor="#038b91" />
            <stop offset="1" stopColor="#003359" />
          </linearGradient>
          <linearGradient id="rr-silk" x2="0" y2="1">
            <stop stopColor="#f41436" />
            <stop offset=".27" stopColor="#ff492d" />
            <stop offset=".47" stopColor="#e50f28" />
            <stop offset="1" stopColor="#990323" />
          </linearGradient>
          <g id="rr-plume" stroke="#7e260d" strokeWidth="3" strokeLinejoin="round">
            <path
              d="M158 82Q104 88 20 37Q28 77 59 94L30 85Q45 128 79 135L54 134Q69 157 157 164Z"
              fill="url(#rr-brass)"
            />
            <path
              d="M135 102Q86 94 42 63Q65 100 120 117M137 129Q90 127 56 109Q68 131 115 144"
              fill="url(#rr-enamel)"
              strokeWidth="2"
            />
            <path d="M137 66Q110 77 78 41Q89 75 121 83Z" fill="url(#rr-brass)" />
            <path d="M48 129L5 136L22 171L4 208L81 199L84 164Z" fill="url(#rr-brass)" />
            <path d="M47 135L14 141L29 172L15 201L67 195Z" fill="url(#rr-silk)" strokeWidth="1.6" />
          </g>
        </defs>
        <g stroke="#702512" strokeWidth="3" fill="url(#rr-brass)">
          <use href="#rr-plume" />
          <use href="#rr-plume" transform="translate(400 0) scale(-1 1)" />
          <circle cx="200" cy="101" r="88" />
          <circle cx="200" cy="101" r="80" fill="url(#rr-enamel)" />
          <circle
            cx="200"
            cy="101"
            r="72"
            fill="none"
            stroke="#b8ffda"
            strokeWidth="3"
            strokeDasharray="2 9"
          />
          <path d="M200 0L209 15L225 19L208 26L200 42L192 26L175 19L191 15Z" />
          <path d="M45 125Q200 98 355 125L365 192Q200 211 35 192Z" />
          <path d="M51 131Q200 107 349 131L357 186Q200 204 43 186Z" fill="url(#rr-silk)" />
          <path d="M60 135Q200 114 340 135" fill="none" stroke="#ff9767" />
          <path d="M200 220Q165 205 138 211Q155 202 178 203L200 211L222 203Q245 202 262 211Q235 205 200 220Z" />
        </g>
      </svg>
      <b key={count}>{count}</b>
      <strong>{th ? 'กระดานโบนัส' : count === 1 ? 'BONUS BOARD' : 'BONUS BOARDS'}</strong>
    </div>
  );
}

export function Pageant({ active, count, th, duration }: Props) {
  return (
    <div
      className="rr-pageant"
      style={{ '--page-time': duration + 'ms' } as CSSProperties}
      aria-live="polite"
    >
      <div className="rr-dusk" />
      <svg className="rr-sun-fan" viewBox="-400 -400 800 800" aria-hidden>
        {Array.from({ length: 20 }, (_, i) => (
          <path key={i} transform={'rotate(' + i * 18 + ')'} d="M0 0 L-27 -382 L34 -392Z" fill="#fffaca" />
        ))}
      </svg>
      <FestivalGate />
      <div className="rr-parade" aria-hidden>
        {[3, 97, 17, 86, 28, 64, 8, 91, 37, 74, 13, 80].map((x, i) => (
          <i
            key={x}
            style={
              {
                left: x + '%',
                top: ((i * 23) % 87) + 16 + '%',
                width: (i < 2 ? 15 : 4 + ((i * 5) % 8)) + 'cqw',
                '--drift': -(42 + ((i * 13) % 34)) + 'cqh',
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="rr-pearl" aria-hidden>
        <i />
      </div>
      <Fireworks duration={duration} />
      <div className="rr-ignition" />
      <img className="rr-festival-mark" src="/assets/roar-rush/logo.png" alt="ROAR RUSH" />
      <Crest count={count} th={th} />
      <div className="rr-blessings">
        {active.map((id) => (
          <span key={id} className={'rr-gift-' + id}>
            {id === 'purple'
              ? '×2 ×3 ×4'
              : id === 'red'
                ? th
                  ? 'เปิดกระดาน'
                  : 'BOARDS'
                : th
                  ? '4 รีสปิน'
                  : '4 RESPINS'}
          </span>
        ))}
      </div>
    </div>
  );
}
