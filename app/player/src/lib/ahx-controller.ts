import type {
  AudioPlayerController,
  AudioPlayerStatus,
} from "#/hooks/use-audio-player";

import { AHXOutput } from "./ahx-output";
import { AHXPlayer } from "./ahx-player";
import type { AHXSong } from "./ahx-song";

export class AHXMaster implements AudioPlayerController {
  private Output: AHXOutput;
  private AudioContext: AudioContext | null;
  private AudioNode: ScriptProcessorNode | null;
  private bufferSize: number;
  private bufferFull: number;
  private bufferOffset: number;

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
    return this.Output.Player.PosNr;
  }

  get duration() {
    return this.Output.Player.Song.PositionNr - 1;
  }

  get buffered() {
    return 0;
  }

  get volume() {
    return 1;
  }

  get muted() {
    return false;
  }

  get playbackRate() {
    return 1;
  }

  get loop() {
    return false;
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
    // Initialisierung des AudioContext erst bei Play-Aufruf
    if (!this.AudioContext) {
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      this.AudioContext = new AudioCtxClass();
    }

    // Sicherstellen, dass der Context läuft (Browser Autoplay Policy)
    if (this.AudioContext.state === "suspended") {
      this.AudioContext.resume();
    }

    this.status = "playing";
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
  }

  pause() {
    if (this.AudioNode) {
      this.AudioNode.disconnect();
      this.AudioNode = null;
    }
    if (this.AudioContext) {
      this.AudioContext.suspend();
    }
    this.status = "paused";
  }

  async toggle() {
    if (this.status === "ready") this.play();
    else if (this.status === "ended") this.play();
    else if (this.status === "paused") this.play();
    else if (this.status === "playing") this.pause();
  }

  seek(seconds: number) {}

  setVolume(volume: number) {}

  setMuted(muted: boolean) {}

  setPlaybackRate(rate: number) {}

  setLoop(loop: boolean) {}

  setSong(song: AHXSong) {
    this.status = "loading";
    this.Output.Player.InitSong(song);
    this.Output.Player.InitSubsong(0);
    this.status = "ready";
  }

  mixer(e: AudioProcessingEvent) {
    let want = this.bufferSize;
    const buffer = e.outputBuffer;
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    let out = 0;

    while (want > 0) {
      if (this.bufferFull == 0) {
        this.Output.MixBuffer();
        this.bufferFull = this.Output.BufferSize;
        this.bufferOffset = 0;
      }

      let can = Math.min(this.bufferFull - this.bufferOffset, want);
      want -= can;
      while (can-- > 0) {
        // Zuweisung auf den linken und rechten Audio-Kanal
        left[out] = this.Output.MixingBufferL[this.bufferOffset] / (128 * 4);
        right[out] = this.Output.MixingBufferR[this.bufferOffset] / (128 * 4);
        this.bufferOffset++;
        out++;
      }
      if (this.bufferOffset >= this.bufferFull) {
        this.bufferOffset = this.bufferFull = 0;
      }
    }
  }
}
