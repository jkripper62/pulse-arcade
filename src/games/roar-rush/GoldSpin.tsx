import { useLayoutEffect, useRef } from 'react';
import { respinMs } from '../nova-ascent/fusionTiming';

const TAU = 2 * Math.PI;
const STEPS = 40;
const TILE = 144;
let strip: HTMLCanvasElement | undefined;

// One shared turntable. The cap has a paw seal, never a value or a prize tier.
function coinStrip() {
  if (strip) return strip;
  const sheet = document.createElement('canvas');
  sheet.width = TILE * 8;
  sheet.height = TILE * 5;
  const c = sheet.getContext('2d')!;
  const disc = (x: number, y: number, w: number, h: number, color: string | CanvasGradient) => {
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, TAU);
    c.fillStyle = color;
    c.fill();
  };
  for (let i = 0; i < STEPS; i++) {
    const angle = (i * Math.PI) / STEPS,
      cos = Math.cos(angle);
    const radius = 60 * Math.abs(cos),
      offset = 8 * Math.sin(angle) * Math.sign(cos);
    c.save();
    c.translate(((i % 8) + 0.5) * TILE, (Math.floor(i / 8) + 0.5) * TILE);
    c.rotate(-0.1 + 0.08 * Math.sin(angle * 2));
    // Draw the milled edge as the silhouette of a cylinder between its caps.
    c.beginPath();
    c.ellipse(Math.abs(offset), 0, radius, 60, 0, -Math.PI / 2, Math.PI / 2);
    c.ellipse(-Math.abs(offset), 0, radius, 60, 0, Math.PI / 2, 1.5 * Math.PI);
    c.closePath();
    const rim = c.createLinearGradient(0, -60, 0, 60);
    ['#fff292', '#f68b09', '#ffe762', '#fff9de', '#f49c14', '#b54a04', '#742608'].forEach((v, j) =>
      rim.addColorStop(j / 6, v),
    );
    c.fillStyle = rim;
    c.fill();
    c.strokeStyle = '#852c04';
    c.lineWidth = 3;
    c.stroke();
    c.save();
    c.clip();
    c.fillStyle = 'rgba(120,43,0,.5)';
    for (let j = 1; j < 21; j++) c.fillRect(-70, -60 * Math.cos((Math.PI * j) / 21), 140, 2);
    c.restore();
    if (radius > 1) {
      c.translate(offset, 0);
      c.scale(Math.abs(cos), 1);
      const ring = c.createLinearGradient(0, -58, 0, 58);
      ['#ffffdb', '#ffd222', '#ff8e02', '#fff192', '#ffb10d'].forEach((v, j) => ring.addColorStop(j / 4, v));
      disc(0, 0, 60, 60, ring);
      disc(0, 1, 52, 52, '#af4202');
      disc(0, 3, 49, 49, '#ffe979');
      const face = c.createRadialGradient(-12, 14, 1, 0, 2, 56);
      face.addColorStop(0, '#ffdf46');
      face.addColorStop(0.79, '#ffac08');
      face.addColorStop(1, '#e77907');
      disc(0, 0, 48, 48, face);
      for (const dy of [4, 0]) {
        const ink = dy ? '#ad4400' : '#fffaad';
        disc(0, 11 + dy, 23, 16, ink);
        disc(-24, -8 + dy, 8, 10, ink);
        disc(24, -8 + dy, 8, 10, ink);
        disc(-9, -20 + dy, 8, 11, ink);
        disc(9, -20 + dy, 8, 11, ink);
      }
      c.beginPath();
      c.arc(0, 0, 59, 0, TAU);
      c.clip();
      const x = ((i / STEPS + 0.39) % 1) * 240 - 120;
      const reflection = c.createLinearGradient(x - 28, -12, x + 28, 12);
      reflection.addColorStop(0, '#fff0');
      reflection.addColorStop(0.5, '#ffffe6b0');
      reflection.addColorStop(1, '#fff0');
      c.fillStyle = reflection;
      c.fillRect(-62, -62, 124, 124);
    }
    c.restore();
  }
  return (strip = sheet);
}

// The seed only offsets the choreography. No future board is read.
export function tumble(index: number, board: number, turn: number, progress: number, fast: boolean) {
  const seed =
    ((index + 1) * (index + 8) * 17 + board * 23 + turn * 17 + index * (board * 7 + turn * 11)) % 47;
  const start = (index % 5) * 0.024 + (seed % 5) * 0.009;
  const end = 0.86 + 0.03 * (index % 5) + 0.004 * (seed % 6);
  const u = Math.min(1, Math.max(0, (progress - start) / (end - start)));
  const travel = 1 - (1 - u) ** 1.37;
  const revs = (fast ? 1 : 2) + (seed % 3) * 0.5;
  return {
    face: Math.round((((seed / 47) * (1 - travel) + revs * 2 * travel) % 1) * STEPS) % STEPS,
    size: Math.min(1, u * 7, (1 - u) * 10),
    height: Math.sin(u * Math.PI * 2 + 0.16 * seed) * 0.054,
  };
}

export function GoldSpin({ board, turn, fast }: { board: number; turn: number; fast: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const grid = canvas.parentElement!;
    const tiles = coinStrip(),
      duration = respinMs(fast);
    const slots = Array.from(grid.querySelectorAll<HTMLElement>('.rr-socket'));
    function measure() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(grid.clientWidth * dpr);
      canvas.height = Math.round(grid.clientHeight * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      return slots.flatMap((slot, index) =>
        slot.querySelector('.rr-coin')
          ? []
          : [
              {
                index,
                x: slot.offsetLeft + slot.offsetWidth / 2,
                y: slot.offsetTop + slot.offsetHeight / 2,
                h: Math.min(slot.offsetWidth * 0.89, slot.offsetHeight * 0.96),
              },
            ],
      );
    }
    let cells = measure();
    const resize = new ResizeObserver(() => {
      cells = measure();
    });
    resize.observe(grid);
    let id = 0;
    const start = performance.now();
    function draw(now: number) {
      const p = Math.min(1, Math.max(0, (now - start) / duration));
      ctx!.clearRect(0, 0, canvas.width, canvas.height);
      for (const { index, x, y, h } of cells) {
        const a = tumble(index, board, turn, p, fast);
        if (a.size <= 0) continue;
        const size = h * a.size * 1.08;
        ctx!.drawImage(
          tiles,
          (a.face % 8) * TILE,
          Math.floor(a.face / 8) * TILE,
          TILE,
          TILE,
          x - size / 2,
          y + h * a.height - size / 2,
          size,
          size,
        );
      }
      if (p < 1) id = requestAnimationFrame(draw);
    }
    draw(start);
    return () => {
      cancelAnimationFrame(id);
      resize.disconnect();
    };
  }, [board, turn, fast]);
  return <canvas className="rr-toss" aria-hidden="true" ref={ref} />;
}
