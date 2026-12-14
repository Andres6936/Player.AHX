import type {
  AudioPlayerController,
  AudioPlayerStatus,
} from "#/hooks/use-audio-player";

import { AHXOutput, setAHXMasterVolume } from "./ahx-output";
import { AHXPlayer } from "./ahx-player";
import type { AHXSong } from "./ahx-song";

export class AHXMaster implements AudioPlayerController {
  private Output: AHXOutput;
  private AudioContext: AudioContext | null;
  private AudioNode: ScriptProcessorNode | null;
  private bufferSize: number;
  private bufferFull: number;
  private bufferOffset: number;
  private listeners = new Set<() => void>();

  private _volume = 1;
  private _muted = false;
  private _loop = false;
  private fadeTotalSamples = 0;
  private fadeSamplesRemaining = 0;
  private waitFinalSilence = false;
  public status: AudioPlayerStatus = "idle";

  constructor() {
    this.Output = new AHXOutput(new AHXPlayer());
    this.AudioContext = null;
    this.AudioNode = null;
    this.bufferSize = 8192;
    this.bufferFull = 0;
    this.bufferOffset = 0;
  }

  get element() {
    return null;
  }

  get playing() {
    return this.status === "playing";
  }

  get currentTime() {
    if (this.status === "ended") return this.duration;

    const speed = this.Output.Player.Song.SpeedMultiplier || 1;
    const rawTime = this.Output.Player.PlayingTime / (50 * speed);

    if (!this.playing || !this.AudioContext) {
      return Math.min(rawTime, this.duration);
    }
    const bufferLatency = this.bufferSize / this.AudioContext.sampleRate;
    const hardwareLatency =
      this.AudioContext.outputLatency || this.AudioContext.baseLatency || 0;

    return Math.max(
      0,
      Math.min(rawTime - bufferLatency - hardwareLatency, this.duration),
    );
  }

  get duration() {
    const totalTicks = this.Output.Player.totalTicks;
    if (!totalTicks) return 0;
    const speed = this.Output.Player.Song.SpeedMultiplier || 1;
    return totalTicks / (50 * speed);
  }

  get buffered() {
    return 0;
  }

  get volume() {
    return this._volume;
  }

  get muted() {
    return this._muted;
  }

  get playbackRate() {
    return 1;
  }

  get loop() {
    return this._loop;
  }

  get error() {
    return null;
  }

  get time() {
    return {
      subscribe: (listener: (frame: number) => void) => {
        listener(0);
        return () => {};
      },
    };
  }

  async play() {
    this.fadeSamplesRemaining = 0;
    this.fadeTotalSamples = 0;
    this.waitFinalSilence = false;

    if (this.status === "paused" && this.AudioContext && this.AudioNode) {
      await this.AudioContext.resume();
      this.status = "playing";
      this.notify();
    } else {
      // Initialisierung des AudioContext erst bei Play-Aufruf
      if (!this.AudioContext) {
        this.AudioContext = new window.AudioContext();
      }

      if (this.AudioContext.state === "suspended") {
        await this.AudioContext.resume();
      }

      if (this.status === "ended") {
        this.Output.Player.InitSubsong(0);
      }

      this.Output.Init(this.AudioContext.sampleRate);

      this.bufferFull = 0;
      this.bufferOffset = 0;

      if (this.AudioNode) this.AudioNode.disconnect();

      // ScriptProcessor ist deprecated, aber für diesen Port die einfachste Lösung
      // ohne kompletten Rewrite auf AudioWorklet
      this.AudioNode = this.AudioContext.createScriptProcessor(
        this.bufferSize,
        0,
        2,
      );

      const self = this;
      this.AudioNode.onaudioprocess = function (e) {
        self.mixer(e);
      };

      this.AudioNode.connect(this.AudioContext.destination);
      this.status = "playing";
      this.notify();
    }
  }

  pause() {
    if (this.AudioContext) {
      this.AudioContext.suspend();
    }
    this.status = "paused";
    this.notify();
  }

  async toggle() {
    if (this.status === "ready") this.play();
    else if (this.status === "ended") this.play();
    else if (this.status === "paused") this.play();
    else if (this.status === "playing") this.pause();
  }

  seek(seconds: number) {
    if (this.duration <= 0) return;
    const clampedSeconds = Math.max(0, Math.min(seconds, this.duration));
    const speed = this.Output.Player.Song.SpeedMultiplier || 1;
    const targetTicks = Math.floor(clampedSeconds * 50 * speed);
    if (targetTicks < 0) return;
    this.Output.Player.InitSubsong(0);
    const dryArgs = { dryRun: true };
    while (
      this.Output.Player.PlayingTime < targetTicks - 1 &&
      this.Output.Player.SongEndReached === 0 &&
      this.Output.Player.Tempo > 0
    ) {
      this.Output.Player.PlayIRQ(dryArgs);
    }

    if (targetTicks > 0 && this.Output.Player.SongEndReached === 0) {
      this.Output.Player.PlayIRQ();
    }

    this.bufferFull = 0;
    this.bufferOffset = 0;
    this.fadeSamplesRemaining = 0;
    this.fadeTotalSamples = 0;
    this.waitFinalSilence = false;

    if (this.status === "ended" && clampedSeconds < this.duration) {
      this.status = "paused";
    }

    this.notify();
  }

  setVolume(volume: number) {
    this._volume = Math.max(0, Math.min(1, volume));
    setAHXMasterVolume(this._muted ? 0 : this._volume);
    this.notify();
  }

  setMuted(muted: boolean) {
    this._muted = muted;
    setAHXMasterVolume(muted ? 0 : this._volume);
    this.notify();
  }

  setPlaybackRate(rate: number) {}

  setLoop(loop: boolean) {
    this._loop = loop;
    this.notify();
  }

  setSong(song: AHXSong) {
    this.fadeTotalSamples = 0;
    this.fadeSamplesRemaining = 0;
    this.waitFinalSilence = false;
    this.bufferFull = 0;
    this.bufferOffset = 0;
    this.status = "loading";
    this.notify();
    this.Output.Player.InitSong(song);
    this.Output.Player.InitSubsong(0);
    this.Output.Player.calculateTotalTicks();
    this.status = "ready";
    this.notify();
  }

  mixer(e: AudioProcessingEvent) {
    let want = this.bufferSize;
    const buffer = e.outputBuffer;
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    let out = 0;

    if (this.waitFinalSilence) {
      left.fill(0);
      right.fill(0);
      this.waitFinalSilence = false;
      this.AudioContext?.suspend();
      this.AudioNode?.disconnect();
      this.AudioNode = null;
      this.status = "ended";
      this.notify();
      return;
    }

    while (want > 0) {
      if (this.bufferFull == 0) {
        this.Output.MixBuffer();
        this.bufferFull = this.Output.BufferSize;
        this.bufferOffset = 0;
      }

      let can = Math.min(this.bufferFull - this.bufferOffset, want);
      want -= can;

      while (can-- > 0) {
        if (
          this.fadeTotalSamples === 0 &&
          !this.loop &&
          this.isSongFinished()
        ) {
          // Freeze pattern stepping so Restart notes do not bleed in while envelopes decay
          this.Output.Player.Tempo = 0;
          this.fadeTotalSamples = Math.floor(
            (this.AudioContext?.sampleRate || 44100) * 0.5,
          );
          this.fadeSamplesRemaining = this.fadeTotalSamples;
        }

        let gain = 1;
        if (this.fadeTotalSamples > 0) {
          gain = this.fadeSamplesRemaining / this.fadeTotalSamples;
          if (this.fadeSamplesRemaining > 0) {
            this.fadeSamplesRemaining--;
          }
        }

        left[out] =
          (this.Output.MixingBufferL[this.bufferOffset] / (128 * 4)) * gain;
        right[out] =
          (this.Output.MixingBufferR[this.bufferOffset] / (128 * 4)) * gain;
        this.bufferOffset++;
        out++;
      }

      if (this.bufferOffset >= this.bufferFull) {
        this.bufferOffset = this.bufferFull = 0;
      }
    }

    if (this.loop && this.isSongFinished()) {
      if (this.Output.Player.Tempo === 0) {
        this.Output.Player.InitSubsong(0);
      } else {
        this.Output.Player.SongEndReached = 0;
      }
    } else if (this.fadeTotalSamples > 0 && this.fadeSamplesRemaining === 0) {
      this.fadeTotalSamples = 0;
      this.waitFinalSilence = true;
    }
  }

  private isSongFinished() {
    const player = this.Output.Player;
    if (player.SongEndReached === 1 || player.Tempo === 0) {
      return true;
    }

    if (
      !this.loop &&
      player.totalTicks > 0 &&
      player.PlayingTime >= player.totalTicks
    ) {
      return true;
    }

    return false;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    for (const listener of this.listeners) {
      listener();
    }
  }
}
