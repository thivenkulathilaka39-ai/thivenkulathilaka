import { Track, TrackMood } from '../types/thivify';

const NOTE_FREQS: Record<string, number> = {
  'C': 130.81,
  'C#': 138.59,
  'Db': 138.59,
  'D': 146.83,
  'Eb': 155.56,
  'E': 164.81,
  'F': 174.61,
  'F#': 185.0,
  'G': 196.0,
  'Ab': 207.65,
  'A': 220.0,
  'Bb': 233.08,
  'B': 246.94,
};

function getRootFreq(musicalKey?: string): number {
  if (!musicalKey) return 146.83;
  const token = musicalKey.split(' ')[0];
  return NOTE_FREQS[token] || 146.83;
}

function getChordIntervals(mood: TrackMood, step: number): number[] {
  const progressions: Record<TrackMood, number[][]> = {
    warm: [
      [0, 4, 7, 11],
      [5, 9, 12, 16],
      [7, 11, 14, 17],
      [2, 5, 9, 12],
    ],
    calm: [
      [0, 4, 7, 14],
      [9, 12, 16, 19],
      [5, 9, 12, 16],
      [7, 11, 14, 19],
    ],
    energetic: [
      [0, 3, 7, 10],
      [8, 12, 15, 19],
      [5, 8, 12, 15],
      [7, 10, 14, 17],
    ],
    melancholic: [
      [0, 3, 7, 11],
      [5, 8, 12, 15],
      [3, 7, 10, 14],
      [7, 10, 14, 17],
    ],
    groove: [
      [0, 3, 7, 10, 14],
      [5, 8, 12, 15, 19],
      [7, 10, 14, 17, 21],
      [2, 5, 9, 12, 16],
    ],
  };
  const prog = progressions[mood] || progressions.warm;
  return prog[step % prog.length];
}

function midiRatio(semitones: number): number {
  return Math.pow(2, semitones / 12);
}

class ThivifySynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private stepTimer: number | null = null;
  private progressTimer: number | null = null;

  private currentTrack: Track | null = null;
  private isPlaying = false;
  private elapsedSec = 0;
  private volume = 0.72;
  private muted = false;
  private stepIndex = 0;

  private onTickCallback: ((elapsed: number) => void) | null = null;
  private onEndedCallback: (() => void) | null = null;
  private htmlAudio: HTMLAudioElement | null = null;

  private ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.78;

      this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.45;
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private stopHtmlAudio() {
    if (this.htmlAudio) {
      this.htmlAudio.pause();
      this.htmlAudio.src = '';
      this.htmlAudio = null;
    }
  }

  public setCallbacks(onTick: (elapsed: number) => void, onEnded: () => void) {
    this.onTickCallback = onTick;
    this.onEndedCallback = onEnded;
  }

  public startTrack(track: Track, startAtSec = 0) {
    this.stopTimers();
    this.stopHtmlAudio();
    this.currentTrack = track;
    this.elapsedSec = Math.max(0, Math.min(startAtSec, track.durationSec));
    this.stepIndex = Math.floor(this.elapsedSec * 2);
    this.isPlaying = true;

    if (track.previewUrl) {
      const audio = new Audio(track.previewUrl);
      audio.volume = this.muted ? 0 : this.volume;
      audio.currentTime = Math.min(startAtSec, 28);
      audio.ontimeupdate = () => {
        this.elapsedSec = audio.currentTime;
        this.onTickCallback?.(this.elapsedSec);
      };
      audio.onended = () => {
        this.isPlaying = false;
        this.onEndedCallback?.();
      };
      this.htmlAudio = audio;
      void audio.play().catch(() => {});
      return;
    }

    if (track.source === 'youtube') {
      // YouTube playback runs via official YouTube embed player when expanded
      return;
    }

    this.ensureContext();
    this.startLoop();
  }

  public pause() {
    this.isPlaying = false;
    this.stopTimers();
    if (this.htmlAudio) {
      this.htmlAudio.pause();
    }
  }

  public resume() {
    if (!this.currentTrack) return;
    this.isPlaying = true;
    if (this.htmlAudio) {
      void this.htmlAudio.play().catch(() => {});
      return;
    }
    if (this.currentTrack.source === 'youtube') return;
    this.ensureContext();
    this.stopTimers();
    this.startLoop();
  }

  public seek(sec: number) {
    if (!this.currentTrack) return;
    this.elapsedSec = Math.max(0, Math.min(sec, this.currentTrack.durationSec));
    if (this.htmlAudio) {
      this.htmlAudio.currentTime = Math.min(this.elapsedSec, 29);
    }
    this.stepIndex = Math.floor(this.elapsedSec * 2);
    this.onTickCallback?.(this.elapsedSec);
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.htmlAudio) {
      this.htmlAudio.volume = this.muted ? 0 : this.volume;
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume * 0.45,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.htmlAudio) {
      this.htmlAudio.muted = muted;
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume * 0.45,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.isPlaying) {
      target.fill(0);
      return false;
    }
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  private stopTimers() {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
    if (this.progressTimer !== null) {
      window.clearInterval(this.progressTimer);
      this.progressTimer = null;
    }
  }

  private startLoop() {
    if (!this.currentTrack) return;
    const bpm = Math.max(60, Math.min(180, this.currentTrack.bpm || 96));
    const eighthNoteMs = Math.round((60 / bpm / 2) * 1000);

    // Trigger immediate first musical step
    this.triggerStep();

    this.stepTimer = window.setInterval(() => {
      if (!this.isPlaying || !this.currentTrack) return;
      this.triggerStep();
    }, eighthNoteMs);

    let lastTick = performance.now();
    this.progressTimer = window.setInterval(() => {
      if (!this.isPlaying || !this.currentTrack) return;
      const now = performance.now();
      const delta = (now - lastTick) / 1000;
      lastTick = now;
      this.elapsedSec += delta;
      if (this.elapsedSec >= this.currentTrack.durationSec) {
        this.elapsedSec = this.currentTrack.durationSec;
        this.onTickCallback?.(this.elapsedSec);
        this.pause();
        this.onEndedCallback?.();
      } else {
        this.onTickCallback?.(this.elapsedSec);
      }
    }, 250);
  }

  private triggerStep() {
    if (!this.ctx || !this.masterGain || !this.currentTrack) return;
    const now = this.ctx.currentTime;
    const track = this.currentTrack;
    const root = getRootFreq(track.musicalKey);
    const barStep = this.stepIndex % 8;
    const barNumber = Math.floor(this.stepIndex / 8);
    const chord = getChordIntervals(track.mood, barNumber);

    // Chord pad on downbeat of each bar
    if (barStep === 0) {
      const padDuration = (60 / track.bpm) * 3.8;
      chord.forEach((semi, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc.type = track.mood === 'energetic' ? 'sawtooth' : idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(root * midiRatio(semi + 12), now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(track.mood === 'calm' ? 750 : 1250, now);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.08, now + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + padDuration);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);

        osc.start(now);
        osc.stop(now + padDuration + 0.05);
      });

      // Warm sub bass
      const bassOsc = this.ctx.createOscillator();
      const bassGain = this.ctx.createGain();
      bassOsc.type = 'triangle';
      bassOsc.frequency.setValueAtTime(root * midiRatio(chord[0]) * 0.5, now);
      bassGain.gain.setValueAtTime(0.0001, now);
      bassGain.gain.linearRampToValueAtTime(0.18, now + 0.03);
      bassGain.gain.exponentialRampToValueAtTime(0.001, now + padDuration * 0.75);
      bassOsc.connect(bassGain);
      bassGain.connect(this.masterGain);
      bassOsc.start(now);
      bassOsc.stop(now + padDuration * 0.8);
    }

    // Melodic arpeggio / pluck
    const arpPattern = [0, 2, 1, 3, 2, 1, 3, 0];
    const shouldPluck =
      track.mood === 'energetic' ||
      track.mood === 'groove' ||
      barStep % 2 === 0 ||
      barStep === 5;
    if (shouldPluck) {
      const noteIdx = arpPattern[barStep] % chord.length;
      const semi = chord[noteIdx] + (barStep === 6 ? 24 : 12);
      const pluckOsc = this.ctx.createOscillator();
      const pluckGain = this.ctx.createGain();
      pluckOsc.type = track.mood === 'warm' || track.mood === 'calm' ? 'sine' : 'triangle';
      pluckOsc.frequency.setValueAtTime(root * midiRatio(semi), now);

      pluckGain.gain.setValueAtTime(0.0001, now);
      pluckGain.gain.linearRampToValueAtTime(0.075, now + 0.015);
      pluckGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.42);

      pluckOsc.connect(pluckGain);
      pluckGain.connect(this.masterGain);
      pluckOsc.start(now);
      pluckOsc.stop(now + 0.45);
    }

    // Gentle analog kick & hi-hat groove
    if (track.mood !== 'calm') {
      if (barStep === 0 || barStep === 4 || (track.mood === 'groove' && barStep === 5)) {
        const kick = this.ctx.createOscillator();
        const kickGain = this.ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(115, now);
        kick.frequency.exponentialRampToValueAtTime(42, now + 0.12);
        kickGain.gain.setValueAtTime(0.22, now);
        kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        kick.connect(kickGain);
        kickGain.connect(this.masterGain);
        kick.start(now);
        kick.stop(now + 0.18);
      }

      if (barStep % 2 === 1 && (track.mood === 'energetic' || track.mood === 'groove')) {
        const hatBuffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.05, this.ctx.sampleRate);
        const data = hatBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.25));
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = hatBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 6500;
        const hatGain = this.ctx.createGain();
        hatGain.gain.value = 0.045;
        noise.connect(hp);
        hp.connect(hatGain);
        hatGain.connect(this.masterGain);
        noise.start(now);
      }
    }

    this.stepIndex += 1;
  }

  public dispose() {
    this.stopTimers();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export const synthEngine = new ThivifySynthEngine();

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}
