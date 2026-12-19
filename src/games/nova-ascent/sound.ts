import { BONUS_TIME, flybyRate, introMs } from './fusionTiming';
import { StudioAudioBank } from '../../core/studioAudio';
import type { OrbitCue } from './OrbitRewards';
import type { FusionFrame } from './fusion';
import type { RocketId } from '../triple-rocket/math';
import { startHeartbeatSuspenseRiser, type SuspenseRiserHandle } from '../../core/anticipation';
import {
  kickAudioContextSync,
  needsAudioContextResume,
  primeIosAudioSession,
  registerGlobalGestureUnlock,
} from '../aetherland/audio/iosUnlock';
import { prizeCues, type Award } from '../triple-rocket/presentation';

const samples = [
  'spin',
  'latch',
  'coin',
  'rune',
  'burst',
  'award',
  'roll',
  'rise',
  'halo',
  'corona',
  'solo',
  'duo',
  'triple',
  'drop',
  'wheel',
  'grand',
  'major',
  'undertow',
  'perihelion',
] as const;
type Sample = (typeof samples)[number];
type Voice = 'drop' | 'wheel' | 'grand' | 'major';

// The score is in D minor. Use its relative major for the bright, springy
// responses, tuning the D4 rune and D5 coin recordings to the same notes.
const pitch = (semitones: number) => 2 ** (semitones / 12);
const chargeNotes = [62, 65, 67, 69, 72, 74, 77, 79, 81, 84];
const victory = [65, 69, 72, 77];

class AscentBank extends StudioAudioBank<Sample> {
  constructor() {
    super(
      Object.fromEntries(samples.map((id) => [id, '/assets/nova-ascent/audio/' + id + '.mp3'])) as Record<
        Sample,
        string
      >,
    );
  }

  ready(ctx: AudioContext, key: Sample) {
    return this.loadClip(ctx, key);
  }
}

function route(c: AudioContext, target: AudioNode, level = 1) {
  const gain = c.createGain();
  gain.gain.value = level;
  gain.connect(target);
  return gain;
}

function ramp(bus: GainNode | undefined, to: number, fade = 0.024) {
  if (!bus) return;
  const now = bus.context.currentTime;
  bus.gain.cancelScheduledValues(now);
  bus.gain.setTargetAtTime(to, now, fade);
}

// A short, reusable breath of air for the engines. Filtering it in flight
// gives the hull a direction without pitching the soundtrack up in Turbo.
function exhaustAir(c: AudioContext) {
  const noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const channel = noise.getChannelData(0);
  let seed = 137;
  for (let i = 0; i < channel.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    channel[i] = seed / 0x80000000 - 1;
  }
  return noise;
}

// The music runs independently of render FPS. Flight, tension and celebration each
// have their own cancellable submix, including any samples still being decoded.
export class NovaSound {
  private bank = new AscentBank();
  private ctx?: AudioContext;
  private master?: GainNode;
  private music?: GainNode;
  private effects?: GainNode;
  private backing?: AudioBufferSourceNode;
  private backingGain?: GainNode;
  private flight?: GainNode;
  private flyby?: GainNode;
  private air?: AudioBuffer;
  private tension?: GainNode;
  private fanfare?: GainNode;
  private roll?: GainNode;
  private chime?: GainNode;
  private riser?: SuspenseRiserHandle;
  private unbind?: () => void;
  private trackRevision = 0;
  private voiceRevision = 0;
  private beatStart = 0;
  private inBonus = false;
  private called = false;
  muted = false;

  private unlock = () => {
    if (this.ctx && !document.hidden && needsAudioContextResume(this.ctx)) {
      primeIosAudioSession();
      void kickAudioContextSync(this.ctx)?.catch(() => {});
    }
  };

  private visibility = () => {
    if (document.hidden) void this.ctx?.suspend().catch(() => {});
    else this.unlock();
  };

  start() {
    if (this.ctx) return this.unlock();
    if (typeof AudioContext === 'undefined') return;
    primeIosAudioSession();
    const c = (this.ctx = new AudioContext());
    void kickAudioContextSync(c)?.catch(() => {});
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 6;
    limiter.ratio.value = 10;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.16;
    limiter.connect(c.destination);
    this.master = route(c, limiter, this.muted ? 0 : 0.86);
    this.effects = route(c, this.master);
    this.music = route(c, this.master, 0.32);
    this.bank.preloadAll(c);
    void this.changeTrack();
    this.unbind = registerGlobalGestureUnlock(this.unlock);
    document.addEventListener('visibilitychange', this.visibility);
    c.onstatechange = () => {
      if ((c.state as string) === 'interrupted') this.unlock();
    };
  }

  toggle() {
    this.muted = !this.muted;
    if (this.muted) {
      this.stopVoice();
      this.stopChime();
      this.stopFlyby();
    }
    ramp(this.master, this.muted ? 0 : 0.86, 0.01);
    return this.muted;
  }

  set bonus(next: boolean) {
    if (this.inBonus === next) return;
    this.inBonus = next;
    void this.changeTrack();
  }

  private bedLevel() {
    return this.flight ? 0.045 : this.fanfare ? 0.28 : this.tension ? 0.46 : 1;
  }

  private async changeTrack() {
    const c = this.ctx;
    if (!c || !this.music) return;
    const revision = ++this.trackRevision;
    const next = this.inBonus ? 'perihelion' : 'undertow';
    const buffer = await this.bank.ready(c, next);
    if (!buffer || this.ctx !== c || revision !== this.trackRevision) return;
    ramp(this.backingGain, 0, 0.105);
    this.backing?.stop(c.currentTime + 0.56);
    this.beatStart = c.currentTime;
    this.backingGain = route(c, this.music, 0);
    this.backing = c.createBufferSource();
    this.backing.buffer = buffer;
    this.backing.loop = true;
    this.backing.loopEnd = Math.min(buffer.duration, (64 * 60) / (this.inBonus ? 144 : 96));
    this.backing.connect(this.backingGain);
    this.backing.start(this.beatStart);
    ramp(this.backingGain, this.bedLevel(), 0.12);
  }

  beat() {
    const phase = ((this.ctx?.currentTime ?? 0) - this.beatStart) % (60 / (this.inBonus ? 144 : 96));
    return Math.exp(-phase * 8);
  }

  private fx(key: Sample, volume: number, rate = 1, bus = this.effects, pan = 0, delaySec = 0, span?: number) {
    const c = this.ctx;
    if (!c || !bus || this.muted) return;
    const start = c.currentTime;
    const staged = bus === this.flyby;
    void this.bank.ready(c, key).then((buffer) => {
      const late = c.currentTime - start;
      if (staged && this.flyby !== bus) return;
      if (!buffer || this.muted || this.ctx !== c || late > delaySec + 0.24) return;
      let dest: AudioNode = bus;
      if (pan && c.createStereoPanner) {
        const panner = c.createStereoPanner();
        panner.pan.value = pan;
        panner.connect(bus);
        dest = panner;
      }
      this.bank.playSfx(c, dest, key, {
        volume,
        rate,
        delaySec: Math.max(0, delaySec - late),
        // The cinematic score spaces its own cues on the audio clock.
        cooldownMs: staged ? 0 : key === 'latch' ? 30 : 68,
        maxDurationSec: span,
      });
    });
  }

  private stopChime() {
    ramp(this.chime, 0, 0.004);
    this.chime = undefined;
  }

  // One oscillator per phrase. A separate gate fades the previous phrase
  // even when the next crystal lands before all of its notes have sounded.
  private sparkle(notes: readonly number[], volume: number, bus = this.effects) {
    const c = this.ctx;
    if (!c || !bus || this.muted) return;
    this.stopChime();
    const gate = (this.chime = route(c, bus));
    const envelope = route(c, gate, 0);
    const tone = c.createOscillator();
    tone.connect(envelope);
    const start = c.currentTime;
    const interval = 60 / (this.inBonus ? 144 : 96) / 8;
    const end = start + (notes.length - 1) * interval + 0.19;
    notes.forEach((note, i) => {
      const at = start + i * interval;
      const hz = 440 * pitch(note - 69);
      const release = i === notes.length - 1 ? end : at + interval;
      tone.frequency.setValueAtTime(hz * (i ? 0.94 : 0.62), at);
      tone.frequency.exponentialRampToValueAtTime(hz * (i ? 1 : 1.08), at + 0.017);
      tone.frequency.exponentialRampToValueAtTime(hz, at + 0.043);
      envelope.gain.setValueAtTime(0, at);
      envelope.gain.linearRampToValueAtTime(volume * Math.min(1, 900 / hz), at + 0.006);
      envelope.gain.exponentialRampToValueAtTime(0.007, release - 0.007);
      envelope.gain.linearRampToValueAtTime(0, release);
    });
    tone.onended = () => {
      if (this.chime === gate) this.chime = undefined;
      tone.disconnect();
      envelope.disconnect();
      gate.disconnect();
    };
    tone.start(start);
    tone.stop(end);
  }

  spin() {
    this.fx('spin', 0.32, this.inBonus ? 1.19 : 1.06);
    this.sparkle([57, 62], 0.072);
  }

  stopReel(column: number) {
    this.fx('latch', 0.35 + column * 0.017, 0.96 + column * 0.055, this.effects, (column - 2) * 0.24);
  }

  charge(index: number, thrust = 0, ignition = false) {
    const pan = (index - 1) * 0.39;
    const note = chargeNotes[Math.round(thrust * 9)] ?? 62;
    this.sparkle(ignition ? [74, 77, 81, 86] : [note], 0.113);
    this.fx('rune', 0.32, ignition ? 2 : pitch(note > 74 ? note - 74 : note - 62), this.effects, pan);
    if (ignition) {
      this.fx('burst', 0.37, 1.09, this.effects, pan, 0.034);
      this.fx('spin', 0.18, 1.24, this.effects, pan, 0.095);
    } else if (thrust > 0)
      this.fx('burst', 0.04 + 0.13 * thrust, 1.1 + 0.24 * thrust, this.effects, pan, 0.058);
  }

  line(step: number, finish: boolean) {
    const note = victory[step] ?? 77;
    const pan = [0, -0.3, 0.3, 0][step] ?? 0;
    // Keep the crystal ping one octave over the rounder synth response.
    this.fx('coin', 0.26 + step * 0.021, pitch(note + 12 - 74), this.effects, pan);
    this.sparkle(finish ? [note, 81, 84] : [note], 0.106);
    if (finish) this.fx('burst', 0.21, 1.17, this.effects, 0, 0.068);
  }

  lock(count: number) {
    this.fx('coin', 0.55, [0.75, 0.84, 1, 1.125][count % 4]);
  }

  stopFlyby() {
    if (!this.flyby) return;
    ramp(this.flyby, 0, 0.004);
    this.flyby = undefined;
    ramp(this.backingGain, this.bedLevel(), 0.06);
  }

  // All samples and generated layers share one cancellable bus. The impact
  // clock starts anew at each actual contact, even on a slow device.
  private passage(scale: number, duckMs: number) {
    const c = this.ctx;
    if (!c || !this.effects || this.muted) return;
    const bus = (this.flyby ??= route(c, this.effects));
    const zero = c.currentTime;
    const seconds = (ms: number) => (ms * scale) / 1000;
    ramp(this.backingGain, 0.45, 0.033);
    this.backingGain?.gain.setTargetAtTime(this.bedLevel(), zero + seconds(duckMs), 0.09);
    const sample = (ms: number, key: Sample, volume: number, rate: number, span: number, pan = 0) =>
      this.fx(key, volume, rate, bus, pan, seconds(ms), seconds(span));
    const layer = (
      ms: number,
      length: number,
      from: number,
      to: number,
      volume: number,
      pan = 0,
      travel?: number,
    ) => {
      const start = zero + seconds(ms);
      const span = seconds(length);
      const end = start + span;
      const envelope = c.createGain();
      const image = c.createStereoPanner?.();
      if (image) {
        image.pan.setValueAtTime(pan, start);
        if (travel !== undefined) image.pan.linearRampToValueAtTime(travel, end);
        envelope.connect(image);
        image.connect(bus);
      } else envelope.connect(bus);

      let source: AudioScheduledSourceNode;
      let filter: BiquadFilterNode | undefined;
      let frequency: AudioParam;
      if (travel !== undefined) {
        const noise = c.createBufferSource();
        noise.buffer = (this.air ??= exhaustAir(c));
        filter = c.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.value = 0.98;
        frequency = filter.frequency;
        noise.connect(filter);
        filter.connect(envelope);
        source = noise;
      } else {
        const tone = c.createOscillator();
        frequency = tone.frequency;
        tone.connect(envelope);
        source = tone;
      }
      const rush = travel !== undefined;
      frequency.setValueAtTime(from, start);
      frequency.exponentialRampToValueAtTime(to, start + span * (rush ? 0.9 : 0.38));
      const peak = start + (rush ? span * 0.46 : Math.min(0.005, span * 0.1));
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(volume, peak);
      if (!rush) envelope.gain.exponentialRampToValueAtTime(0.002, end - 0.004);
      envelope.gain.linearRampToValueAtTime(0, end);
      source.onended = () => {
        source.disconnect();
        filter?.disconnect();
        envelope.disconnect();
        image?.disconnect();
      };
      source.start(start);
      source.stop(end);
    };
    return { sample, layer };
  }

  openBoards(ids: RocketId[], boards: number, guaranteed: boolean, turbo = false, still = false) {
    this.stopFlyby();
    const score = this.passage(still ? 1 : introMs(turbo) / 3200, still ? 200 : 2820);
    if (!score) return;
    const { layer, sample } = score;
    const number = 587.33 * pitch([0, 3, 7][boards - 1] ?? 0);
    if (still) {
      layer(0, 290, number, number, 0.12);
      sample(0, 'coin', 0.28, number / 587.33, 300);
      return;
    }

    // Warp, then one tuned intake for each arriving ship.
    layer(0, 410, 190, 2850, 0.38, -0.43, 0.42);
    layer(0, 435, 158, 55, 0.23);
    ids.forEach((id, i) => {
      const at = 300 + i * 140;
      const pan = id === 'purple' ? -0.62 : id === 'red' ? 0 : 0.62;
      const note = [293.66, 440, 587.33][i];
      layer(at, 210, 2800, 360, 0.38, pan, pan * 0.36);
      layer(at + 40, 230, note * 1.03, note, 0.148, pan);
    });
    // The title bounces up before the heavier medal lands.
    layer(750, 245, 165, 294, 0.23);
    sample(750, 'latch', 0.34, 1.42, 180);
    layer(990, 550, 196, 49, 0.37);
    sample(990, 'burst', 0.42, 1.17, 510);
    sample(1000, 'rune', 0.3, 1, 450);
    if (ids.includes('red') && !guaranteed) {
      // Eight teeth cross the pointer before the board count locks.
      [1060, 1115, 1180, 1255, 1340, 1450, 1590, 1760].forEach((ms, i) => {
        layer(ms, 68, 1150 + 75 * i, 590 + 60 * i, 0.094);
        sample(ms, 'latch', 0.175, 1.55 - 0.07 * i, 100);
      });
    } else {
      // Sustained intake under a fixed count, with no spinning dial cue.
      layer(1190, 690, 230, 2690, 0.22, 0.34, -0.32);
      layer(1370, 485, 440, 440, 0.105, -0.18);
      layer(1560, 345, 523.25, 523.25, 0.086, 0.18);
    }
    layer(1880, 490, 180, 73, 0.3);
    layer(1880, 540, number, number, 0.14);
    sample(1880, 'halo', 0.38, 1, 840);
    sample(1895, 'coin', 0.31, number / 587.33, 690);
    layer(2610, 300, 320, 4050, 0.3, -0.36, 0.35);
    layer(2760, 335, 132, 73, 0.22);
    sample(2760, 'latch', 0.43, 0.85, 300);
  }

  prismLaunch(turbo: boolean) {
    this.stopFlyby();
    const score = this.passage(flybyRate(turbo), 920);
    if (!score) return;
    const { layer, sample } = score;
    // The turbine catches, crosses the screen and sheds its high end.
    layer(0, 360, 175, 65, 0.26, -0.28);
    sample(0, 'rune', 0.22, 1.5, 560, -0.43);
    layer(0, 490, 230, 1950, 0.47, -0.62, -0.18);
    layer(255, 620, 2530, 240, 0.35, -0.18, 0.46);
    layer(410, 460, 110, 73, 0.19, 0.18);
    layer(695, 225, 640, 3800, 0.27, 0.46, 0);
  }

  prismStrike(mult: number, board: number, last: boolean, turbo: boolean) {
    const score = this.passage(flybyRate(turbo), last ? 390 : 330);
    if (!score) return;
    const { layer, sample } = score;
    const pan = (board - 1) * 0.36;
    const note = 587.33 * pitch(mult === 4 ? 7 : mult === 3 ? 3 : 0);
    // The three multiplier values form D–F–A. A short, inharmonic attack
    // and a softer octave give the coin a glassy ring over the hull thump.
    layer(0, 78, 268, 76, last ? 0.43 : 0.32, pan);
    layer(7, 205, 113, 55, 0.21, pan);
    layer(0, 105, note * 2.67, note * 2.67, 0.082, pan);
    layer(18, last ? 460 : 330, note, note, 0.148, pan);
    layer(9, last ? 375 : 190, note / 2, note / 2, 0.097, pan);
    layer(24, 250, note * 2.01, note * 2, 0.07, -pan);
    layer(0, 48, 4850, 1240, 0.28, pan, pan * 0.6);
    sample(0, 'latch', 0.31, 1.26, 160, pan);
    if (last) {
      sample(24, 'coin', 0.3, 1.5, 490, pan);
      layer(64, 355, 1174.66, 1174.66, 0.092, -pan);
    }
  }

  echoLaunch(turbo: boolean) {
    this.stopFlyby();
    const score = this.passage(flybyRate(turbo), 760);
    if (!score) return;
    const { layer } = score;
    // ECHO enters from the right. Two staggered engine pulses give the
    // rising wind a distinct double beat before the first counter fills.
    layer(0, 290, 146.83, 73.42, 0.23, 0.5);
    layer(130, 310, 220, 110, 0.19, 0.22);
    layer(0, 495, 185, 2330, 0.44, 0.72, -0.34);
    layer(290, 460, 450, 3460, 0.25, -0.34, 0.14);
    layer(390, 310, 282, 293.66, 0.095, -0.25);
    layer(530, 220, 424, 440, 0.095, 0.12);
  }

  echoStrike(board: number, last: boolean, turbo: boolean) {
    const score = this.passage(flybyRate(turbo), last ? 450 : 360);
    if (!score) return;
    const { layer, sample } = score;
    const pan = (board - 1) * 0.32;
    const note = 349.23 * pitch([0, 4, 7][board] ?? 0);
    // The refill answers a rounded impact with a rising fifth, then an
    // octave. Keep the response inside the gap to the following board.
    layer(0, 108, 217, 69, 0.32, pan);
    layer(9, 192, 102, 57, 0.17, pan);
    sample(0, 'latch', 0.24, 0.94, 120, pan);
    layer(21, 199, note * 0.74, note, 0.143, pan);
    layer(71, 240, note * 1.47, note * 1.5, 0.11, pan * 0.5);
    layer(141, last ? 365 : 197, note * 2, note * 2, 0.091, -pan);
    layer(0, 198, 1800, 4400, 0.13, pan, -pan);
    if (last) sample(70, 'halo', 0.21, 1.34, 450, pan);
  }

  boardImpact(frame: FusionFrame, grand: number, echo: boolean, turbo: boolean) {
    const locks = frame.reduce((sum, b) => sum + b.newCells.length, 0);
    const speed = BONUS_TIME * (turbo ? 0.4 : 1);
    // During a flyover the caller defers the refill cue to echoStrike.
    this.fx('latch', locks ? 0.33 : 0.18, locks ? 1.1 : 0.83);
    if (locks) {
      this.fx('coin', 0.42, pitch(Math.min(locks, 6) - 2), this.effects, -0.08, 0.035 * BONUS_TIME);
      if (echo) this.fx('halo', 0.18, 1.64, this.effects, 0.47, 0.1 * speed);
    }
    if (grand) this.boardGrand();
  }

  boardGrand() {
    this.fx('award', 0.55, 1.05);
    this.sparkle([50, 57, 65, 69, 74, 81, 86], 0.14);
  }

  payout() {
    this.fx('award', 0.45);
    this.sparkle([69, 74, 81], 0.1);
  }
  boom() {
    this.fx('burst', 0.51, 1.12);
  }
  wheelLaunch() {
    this.fx('spin', 0.45, 1.06);
    this.fx('burst', 0.36, 1.09);
  }

  // Short, sample-accurate voices follow the wheel's actual crossings.
  // A pitch glide and a moving stereo image track the flying multiplier.
  orbit(cue: OrbitCue, value = 0) {
    const c = this.ctx,
      bus = this.effects;
    if (!c || !bus || this.muted) return;
    const tone = (
      from: number,
      to: number,
      seconds: number,
      gain: number,
      pan = 0,
      endPan = pan,
      delay = 0,
    ) => {
      const at = c.currentTime + delay;
      const o = c.createOscillator();
      const g = c.createGain();
      const p = c.createStereoPanner?.();
      if (p) {
        p.pan.setValueAtTime(pan, at);
        p.pan.linearRampToValueAtTime(endPan, at + seconds);
        g.connect(p);
        p.connect(bus);
      } else g.connect(bus);
      o.frequency.setValueAtTime(from, at);
      o.frequency.exponentialRampToValueAtTime(to, at + seconds);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(gain, at + Math.min(0.008, seconds * 0.08));
      g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
      o.connect(g);
      o.start(at);
      o.stop(at + seconds + 0.01);
      o.onended = () => {
        o.disconnect();
        g.disconnect();
        p?.disconnect();
      };
    };
    switch (cue) {
      case 'prism':
        [587.33, 880, 1174.66, 2432].forEach((f, i) =>
          tone(f * 1.01, f, 0.62, 0.13 / (1 + i * 0.5), -0.42, -0.25, i * 0.052),
        );
        this.fx('rune', 0.29, 1.5, this.effects, -0.4);
        break;
      case 'flight':
        tone(232, 1340, 0.53, 0.15, -0.65, 0.52);
        tone(440, 1940, 0.45, 0.09, -0.5, 0.56, 0.052);
        this.fx('spin', 0.29, 1.44);
        break;
      case 'impact':
        tone(176, 44, 0.38, 0.34);
        this.fx('burst', 0.44, 0.86);
        this.sparkle([74, 81, 86], 0.112);
        break;
      case 'redSpin':
      case 'greenSpin':
        this.wheelLaunch();
        tone(64, cue === 'redSpin' ? 196 : 294, 0.65, 0.18);
        break;
      case 'redTick':
      case 'greenTick': {
        const red = cue === 'redTick';
        const f = (red ? 736 : 1174) * (value % 2 ? 1 : 1.125);
        tone(f, 0.65 * f, 0.064, 0.12, red ? -0.12 : 0.12);
        tone(f * 2.42, f * 1.8, 0.035, 0.055);
        this.fx('latch', 0.12, red ? 1.12 : 1.45);
        break;
      }
      case 'wheelWin':
        tone(132, 49, 0.4, 0.28);
        this.fx('halo', 0.45, 1.12);
        this.sparkle(victory, 0.115);
        break;
      case 'flip':
        tone(790, 232, 0.12, 0.11);
        this.fx('latch', 0.24, 1.26);
        break;
      case 'coin': {
        const note = chargeNotes[value % 9];
        const pan = ((value % 3) - 1) * 0.4;
        this.fx('coin', 0.34, pitch(note - 69), bus, pan);
        tone(880 * pitch(note - 69), 880 * pitch(note - 69), 0.32, 0.101, pan);
        break;
      }
      case 'warp':
        this.fx('rise', 0.35, 2.15);
        this.sparkle([62, 69, 74, 81, 86], 0.13);
        break;
      case 'summary':
        this.fx('award', 0.48);
        this.fx('halo', 0.26, 1.08, bus, 0, 0.12);
        this.sparkle([65, 69, 72, 77, 81, 84], 0.115);
        break;
    }
  }

  tick(progress: number) {
    this.fx('latch', 0.115 + 0.21 * progress ** 3, 1.18 - 0.35 * progress);
  }

  wheelResult(tier: string | undefined, delta: number) {
    this.fx('latch', 0.43, 0.96);
    if (delta <= 0) return;
    this.sparkle(victory, 0.11);
    if (tier === 'GRAND' || tier === 'MAJOR' || tier === 'SUPER') {
      this.fx('halo', 0.58);
      this.voice(tier === 'GRAND' ? 'grand' : 'major');
    } else this.fx('award', 0.51, tier ? 1.19 : 1);
  }

  suspense(duration: number) {
    this.resolve();
    const c = this.ctx;
    if (!c || !this.effects || this.muted || duration <= 0) return;
    this.tension = route(c, this.effects);
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 188;
    filter.connect(this.tension);
    this.riser = startHeartbeatSuspenseRiser(c, filter, duration, 86);
    ramp(this.backingGain, this.bedLevel(), 0.072);
    if (duration > 0.65) this.fx('rise', 0.25, Math.min(2.7, 3.2 / duration), this.tension);
  }

  resolve(hit?: boolean) {
    if (!this.tension) return;
    this.riser?.stop();
    this.riser = undefined;
    ramp(this.tension, 0);
    this.tension = undefined;
    ramp(this.backingGain, this.bedLevel(), 0.083);
    if (hit) this.fx('burst', 0.32, 1.12);
  }

  private stopVoice() {
    this.voiceRevision++;
    if (this.ctx) this.bank.stopVoice(this.ctx);
  }

  voice(key: Voice) {
    const c = this.ctx;
    if (!c || this.muted) return;
    const id = ++this.voiceRevision;
    const start = c.currentTime;
    void this.bank.ready(c, key).then((buffer) => {
      if (
        !buffer ||
        this.ctx !== c ||
        !this.master ||
        this.muted ||
        this.voiceRevision !== id ||
        c.currentTime - start > 0.52
      )
        return;
      this.bank.playVoice(c, this.master, key, {
        bgmGain: this.music,
        duckRatio: 0.38,
        volume: 0.88,
        cooldownMs: key === 'wheel' ? 8000 : 1600,
      });
    });
  }

  // Cue timings in the three takes line up with ignition at 10%, water at
  // 35%, and the return of treble and brass as the sky opens at 62.5%.
  drop(seconds: number, duration = 4, ships = 3, scale = 1) {
    const c = this.ctx;
    if (!c || !this.effects) return;
    if (seconds < 0) {
      if (!this.flight) return;
      ramp(this.flight, 0, 0.016);
      this.flight = undefined;
      this.stopVoice();
      ramp(this.backingGain, this.bedLevel(), 0.1);
      return;
    }
    if (!this.flight) {
      this.resolve();
      this.stopVoice();
      this.stopChime();
      const bus = (this.flight = route(c, this.effects, 0.72));
      ramp(this.backingGain, this.bedLevel(), 0.041);
      this.called = false;
      const start = c.currentTime - seconds;
      const key = ships === 1 ? 'solo' : ships === 2 ? 'duo' : 'triple';
      void this.bank.ready(c, key).then((buffer) => {
        if (!buffer || this.ctx !== c || this.flight !== bus) return;
        const offset = (c.currentTime - start) / scale;
        if (offset >= buffer.duration) return;
        const track = c.createBufferSource();
        track.playbackRate.value = 1 / scale;
        track.buffer = buffer;
        track.connect(bus);
        track.start(c.currentTime, offset);
      });
    }
    if (!this.called && ships === 3 && seconds >= duration * 0.6375 && seconds < duration - 0.95) {
      this.called = true;
      this.voice('drop');
    }
  }

  celebrate(award: Award, win: number, bet: number, durationMs?: number) {
    const c = this.ctx;
    if (!c || !this.effects) return;
    const { major, grand, quiet, duration } = prizeCues(award, win, bet);
    this.dismiss();
    if (quiet) {
      if (win > 0) this.fx('award', 0.35);
      return;
    }
    this.fanfare = route(c, this.effects);
    ramp(this.backingGain, this.bedLevel(), 0.06);
    this.fx(grand ? 'corona' : 'halo', major ? 0.61 : 0.42, 1, this.fanfare);
    this.sparkle(grand ? [70, 74, 77, 82] : victory, 0.111, this.fanfare);
    if (major) {
      this.voice(grand ? 'grand' : 'major');
      this.roll = route(c, this.fanfare);
      this.fx('roll', 0.34, 1, this.roll, 0, Math.max(0, (durationMs ?? duration) / 1000 - 0.89));
    }
  }

  finishCount(major: boolean) {
    if (!this.fanfare) return;
    ramp(this.roll, 0);
    this.roll = undefined;
    this.fx('award', 0.46, 1, this.fanfare);
    this.sparkle(major ? [69, 74, 81, 86] : [69, 74], 0.11, this.fanfare);
    if (major) this.fx('burst', 0.42, 1.1, this.fanfare);
  }

  dismiss() {
    this.stopVoice();
    this.stopChime();
    ramp(this.fanfare, 0);
    this.roll = undefined;
    this.fanfare = undefined;
    ramp(this.backingGain, this.bedLevel(), 0.14);
  }

  destroy() {
    document.removeEventListener('visibilitychange', this.visibility);
    this.unbind?.();
    this.resolve();
    this.stopFlyby();
    this.air = undefined;
    this.drop(-1);
    this.dismiss();
    this.backing?.stop();
    this.backing = undefined;
    this.backingGain = undefined;
    this.bank.dispose();
    if (this.ctx) {
      this.ctx.onstatechange = null;
      void this.ctx.close().catch(() => {});
      this.ctx = undefined;
    }
  }
}
