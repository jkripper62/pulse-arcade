import { StudioAudioBank } from '../../core/studioAudio';
import { startHeartbeatSuspenseRiser } from '../../core/anticipation';
import {
  kickAudioContextSync,
  primeIosAudioSession,
  registerGlobalGestureUnlock,
} from '../aetherland/audio/iosUnlock';

const path = '/assets/roar-rush/';
const keys = [
  'procession',
  'fireworks',
  'brassClash',
  'barrel',
  'landing',
  'jade',
  'gold2',
  'gold3',
  'gold4',
  'cape',
  'rollGold',
  'lock',
  'pluck',
  'stop',
  'lion',
  'crown',
  'voice',
] as const;
type Clip = (typeof keys)[number];
type Score = 'procession' | 'fireworks';
const clips = Object.fromEntries(keys.map((key) => [key, path + key + '.mp3'])) as Record<Clip, string>;
const scale = [0.5, 0.5625, 0.625, 0.75, 0.8333, 1, 1.125, 1.25, 1.5, 1.667];

class FestivalBank extends StudioAudioBank<Clip> {
  buffer(ctx: AudioContext, key: Clip) {
    return this.loadClip(ctx, key);
  }
}

export class FestivalSound {
  private bank = new FestivalBank(clips);
  private ctx?: AudioContext;
  private bus?: GainNode;
  private backing?: GainNode;
  private effects?: GainNode;
  private loop?: AudioBufferSourceNode;
  private loopGain?: GainNode;
  private spinning?: AudioBufferSourceNode;
  private theme: Score = 'procession';
  private revision = 0;
  private spinRevision = 0;
  private enabled = true;
  private ready = false;

  attach() {
    const enable = () => this.unlock();
    const volume = () => {
      if (!this.ctx || !this.bus) return;
      this.bus.gain.setTargetAtTime(this.enabled && !document.hidden ? 0.85 : 0, this.ctx.currentTime, 0.012);
      if (document.hidden) this.silenceVoice();
      else if (this.enabled) this.unlock();
    };
    document.addEventListener('visibilitychange', volume);
    const detach = registerGlobalGestureUnlock(enable, () => {
      if (this.ctx) enable();
    });
    return () => {
      detach();
      document.removeEventListener('visibilitychange', volume);
      this.revision++;
      this.stopSpin();
      this.loop?.stop();
      this.loop = undefined;
      this.loopGain = undefined;
      this.bank.dispose();
      void this.ctx?.close();
      this.ctx = undefined;
      this.ready = false;
    };
  }
  mute(muted: boolean) {
    this.enabled = !muted;
    if (muted) this.silenceVoice();
    else this.unlock();
    this.bus?.gain.setTargetAtTime(muted || document.hidden ? 0 : 0.85, this.ctx?.currentTime ?? 0, 0.01);
  }
  unlock() {
    if (!this.enabled || !window.AudioContext) return;
    if (!this.ctx) {
      primeIosAudioSession();
      const ctx = (this.ctx = new AudioContext());
      this.bus = ctx.createGain();
      this.bus.gain.value = 0.85;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -9;
      limiter.ratio.value = 5;
      limiter.knee.value = 8;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.14;
      this.bus.connect(limiter).connect(ctx.destination);
      this.backing = ctx.createGain();
      this.backing.gain.value = 0.49;
      this.backing.connect(this.bus);
      this.effects = ctx.createGain();
      this.effects.connect(this.bus);
      this.bank.preloadAll(ctx);
    }
    if (!this.ready || this.ctx.state !== 'running') void kickAudioContextSync(this.ctx);
    if (this.ready) return;
    this.ready = true;
    void this.crossfade();
  }
  bonus(active: boolean) {
    const name = active ? 'fireworks' : 'procession';
    if (this.theme === name) return;
    this.theme = name;
    void this.crossfade();
  }
  private async crossfade() {
    const ctx = this.ctx;
    if (!ctx || !this.backing) return;
    const ticket = ++this.revision;
    const buffer = await this.bank.buffer(ctx, this.theme);
    if (!buffer || ticket !== this.revision || ctx !== this.ctx) return;
    const now = ctx.currentTime;
    if (this.loop && this.loopGain) {
      this.loopGain.gain.cancelScheduledValues(now);
      this.loopGain.gain.setTargetAtTime(0, now, 0.09);
      this.loop.stop(now + 0.5);
    }
    const source = ctx.createBufferSource(),
      gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(1, now + 0.33);
    source.connect(gain).connect(this.backing);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.start(now);
    this.loop = source;
    this.loopGain = gain;
  }
  // One rolling sound for the whole board set. Never play 45 overlapping sources.
  async spin(ms: number) {
    const ctx = this.ctx,
      dest = this.effects;
    this.stopSpin();
    if (!ctx || !dest || !this.enabled) return;
    const ticket = this.spinRevision;
    const started = ctx.currentTime,
      seconds = ms / 1000;
    const buffer = await this.bank.buffer(ctx, 'rollGold');
    if (!buffer || ticket !== this.spinRevision || this.ctx !== ctx || !this.enabled) return;
    const now = ctx.currentTime,
      elapsed = now - started;
    if (elapsed > seconds - 0.07) return;
    const src = ctx.createBufferSource(),
      gain = ctx.createGain();
    src.buffer = buffer;
    const speed = Math.min(1.38, buffer.duration / seconds);
    src.playbackRate.value = speed;
    gain.gain.value = ms < 500 ? 0.27 : 0.46;
    gain.gain.setTargetAtTime(0, started + seconds - 0.07, 0.016);
    src.connect(gain).connect(dest);
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
      if (this.spinning === src) this.spinning = undefined;
    };
    this.spinning = src;
    src.start(now, buffer.duration - (seconds - elapsed) * speed);
  }
  stopSpin() {
    this.spinRevision++;
    this.spinning?.stop();
    this.spinning = undefined;
  }
  private duck() {
    if (!this.ctx || !this.loopGain) return;
    const now = this.ctx.currentTime,
      g = this.loopGain.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(0.45, now, 0.015);
    g.setTargetAtTime(1, now + 0.124, 0.14);
  }
  private sample(key: Clip, volume: number, rate = 1) {
    if (this.enabled && !document.hidden)
      this.bank.playSfx(this.ctx ?? null, this.effects ?? null, key, {
        volume,
        rate,
        cooldownMs: 32,
      });
  }
  drum(power = 1, rate = 1) {
    this.sample('barrel', power * 0.73, rate);
  }
  chime(i = 0) {
    this.sample('pluck', 0.29, scale[i % 10]);
  }
  stop(i: number) {
    this.sample('stop', 0.32, 1 + 0.06 * i);
  }
  rush() {
    this.sample('cape', 0.4, 1.32);
  }
  sweep() {
    this.sample('cape', 0.56, 0.95);
  }
  swoop(speed: number, first: boolean) {
    if (first) this.sample('lion', 0.25, 1.38);
    this.sample('cape', first ? 0.58 : 0.43, speed);
  }
  coin(i: number) {
    this.sample('lock', 0.22, 1 + ((i % 5) - 2) * 0.081);
  }
  toss() {
    this.sample('cape', 0.28, 1.72);
    this.sample('pluck', 0.17, 0.75);
  }
  bite() {
    this.sample('stop', 0.53, 1.04);
    this.sample('lock', 0.32, 1.28);
  }
  gulp() {
    this.sample('barrel', 0.34, 1.73);
  }
  landed() {
    this.sample('lock', 0.56);
  }
  impact(kind: 'purple' | 'green' | 'red', count = 0, hop = 0) {
    this.duck();
    if (kind === 'green') this.sample('jade', 0.88, [1, 1.125, 1.25][hop % 3]);
    else if (kind === 'red') this.sample('landing', 0.65);
    else this.sample(count === 4 ? 'gold4' : count === 3 ? 'gold3' : 'gold2', 0.9);
  }
  foot(i: number) {
    this.drum(i % 2 === 0 ? 0.49 : 0.32, i % 2 === 0 ? 1.24 : 1.45);
    this.sample('stop', 0.19, 0.89 + i * 0.025);
  }
  ui() {
    this.sample('stop', 0.21, 1.56);
  }
  roar() {
    this.sample('brassClash', 0.22, 1.08);
    this.sample('lion', 0.42, 0.89);
    this.sample('cape', 0.22, 0.82);
  }
  announce() {
    if (this.enabled)
      this.bank.playVoice(this.ctx ?? null, this.bus ?? null, 'voice', {
        volume: 0.69,
        bgmGain: this.backing,
        rate: 1.02,
      });
  }
  silenceVoice() {
    this.bank.stopVoice(this.ctx);
    this.stopSpin();
    if (!this.ctx || !this.effects || !this.bus) return;
    const old = this.effects;
    old.gain.setTargetAtTime(0, this.ctx.currentTime, 0.009);
    window.setTimeout(() => old.disconnect(), 80);
    this.effects = this.ctx.createGain();
    this.effects.connect(this.bus);
  }
  riser() {
    return startHeartbeatSuspenseRiser(this.enabled ? (this.ctx ?? null) : null, this.bus ?? null, 0.88);
  }
  fanfare() {
    this.duck();
    this.sample('brassClash', 0.18);
    this.sample('crown', 0.78);
  }
}
